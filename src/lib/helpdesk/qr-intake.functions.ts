import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sbAny } from "@/lib/supabase/untyped";
import { qrIntakeSubmissionSchema } from "./qr-intake.validation";

async function getAdminWorkspace(supabase: unknown, userId: string): Promise<string> {
  const { resolveActiveWorkspaceId } = await import("@/lib/auth/active-workspace.server");
  const workspaceId = await resolveActiveWorkspaceId(sbAny(supabase), userId);
  if (!workspaceId) throw new Error("No workspace found");

  const { data, error } = await sbAny(supabase)
    .from("workspace_members")
    .select("workspace_id, role")
    .eq("user_id", userId)
    .eq("workspace_id", workspaceId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !["owner", "admin"].includes(data.role as string)) {
    throw new Error("Hanya admin atau pemilik workspace yang dapat mengelola QR helpdesk.");
  }
  return workspaceId;
}

export const listQrIntakeOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const db = sbAny(context.supabase);
    const [
      { data: departments, error: departmentError },
      { data: policies, error: policyError },
      { data: units, error: unitError },
      { data: members, error: memberError },
    ] = await Promise.all([
      db
        .from("departments")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
      db
        .from("sla_policies")
        .select(
          "id, name, first_response_minutes, resolution_minutes, business_hours_only, priorities",
        )
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("priority_rank", { ascending: false }),
      db
        .from("helpdesk_units")
        .select("id, department_id, name, location")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name"),
      db.from("workspace_members").select("user_id, role").eq("workspace_id", workspaceId),
    ]);
    if (departmentError) throw new Error(departmentError.message);
    if (policyError) throw new Error(policyError.message);
    if (unitError) throw new Error(unitError.message);
    if (memberError) throw new Error(memberError.message);

    const memberRows = (members ?? []) as Array<{ user_id: string; role: string }>;
    const memberIds = memberRows.map((member) => member.user_id);
    let profileRows: Array<{
      id: string;
      display_name: string | null;
      full_name: string | null;
      avatar_url: string | null;
      email: string | null;
    }> = [];
    if (memberIds.length) {
      const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
      const { data: profiles, error: profileError } = await sbAny(supabaseAdmin)
        .from("profiles")
        .select("id, display_name, full_name, avatar_url, email")
        .in("id", memberIds);
      if (profileError) throw new Error(profileError.message);
      profileRows = (profiles ?? []) as typeof profileRows;
    }
    const profilesById = new Map(profileRows.map((profile) => [profile.id, profile]));
    const memberOptions = memberRows.map((member) => ({
      user_id: member.user_id,
      role: member.role,
      profile: profilesById.get(member.user_id) ?? null,
    }));

    return {
      departments: departments ?? [],
      units: units ?? [],
      members: memberOptions,
      policies: (policies ?? []).filter((policy) => {
        const priorities = policy.priorities as string[] | null;
        return (
          priorities?.includes("normal") &&
          policy.first_response_minutes != null &&
          policy.resolution_minutes != null
        );
      }),
    };
  });

export const listQrIntakes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const { data, error } = await sbAny(context.supabase)
      .from("helpdesk_qr_intakes")
      .select(
        "id, department_id, unit_id, sla_policy_id, is_active, created_at, last_submitted_at, department:departments(name), unit:helpdesk_units(name, location), policy:sla_policies(name, first_response_minutes, resolution_minutes, business_hours_only)",
      )
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      ...row,
      department: Array.isArray(row.department) ? (row.department[0] ?? null) : row.department,
      unit: Array.isArray(row.unit) ? (row.unit[0] ?? null) : row.unit,
      policy: Array.isArray(row.policy) ? (row.policy[0] ?? null) : row.policy,
    }));
  });

export const createQrIntake = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        departmentId: z.string().uuid(),
        unitId: z.string().uuid(),
        slaPolicyId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const db = sbAny(context.supabase);
    const [{ data: department, error: departmentError }, { data: policy, error: policyError }] =
      await Promise.all([
        db
          .from("departments")
          .select("id")
          .eq("id", data.departmentId)
          .eq("workspace_id", workspaceId)
          .eq("is_active", true)
          .maybeSingle(),
        db
          .from("sla_policies")
          .select("id, priorities, first_response_minutes, resolution_minutes")
          .eq("id", data.slaPolicyId)
          .eq("workspace_id", workspaceId)
          .eq("is_active", true)
          .maybeSingle(),
      ]);
    if (departmentError) throw new Error(departmentError.message);
    if (policyError) throw new Error(policyError.message);
    const priorities = (policy?.priorities ?? []) as string[];
    if (!department || !policy || !priorities.includes("normal")) {
      throw new Error("Pilih unit aktif dan kebijakan SLA aktif untuk prioritas normal.");
    }
    if (policy.first_response_minutes == null || policy.resolution_minutes == null) {
      throw new Error("Kebijakan SLA harus memiliki batas waktu respons dan penyelesaian.");
    }
    if (data.unitId) {
      const { data: unit, error: unitError } = await db
        .from("helpdesk_units")
        .select("id")
        .eq("id", data.unitId)
        .eq("department_id", data.departmentId)
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .maybeSingle();
      if (unitError) throw new Error(unitError.message);
      if (!unit) throw new Error("Unit tidak terkait dengan departemen yang dipilih.");
    }

    const { createQrToken } = await import("./qr-intake.server");
    const { token, tokenHash } = createQrToken();
    const { data: intake, error } = await db
      .from("helpdesk_qr_intakes")
      .insert({
        workspace_id: workspaceId,
        department_id: data.departmentId,
        unit_id: data.unitId ?? null,
        sla_policy_id: data.slaPolicyId,
        token_hash: tokenHash,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: intake.id as string, token };
  });

export const rotateQrIntakeToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const { createQrToken } = await import("./qr-intake.server");
    const { token, tokenHash } = createQrToken();
    const { data: updated, error } = await sbAny(context.supabase)
      .from("helpdesk_qr_intakes")
      .update({ token_hash: tokenHash })
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("QR tidak ditemukan atau sudah dinonaktifkan.");
    return { id: updated.id as string, token };
  });

export const revokeQrIntake = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const { data: updated, error } = await sbAny(context.supabase)
      .from("helpdesk_qr_intakes")
      .update({ is_active: false })
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("QR tidak ditemukan atau sudah dinonaktifkan.");
    return { ok: true };
  });

export const createHelpdeskUnit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        departmentId: z.string().uuid(),
        name: z.string().trim().min(2).max(60),
        location: z.string().trim().max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const { data: department, error: departmentError } = await sbAny(context.supabase)
      .from("departments")
      .select("id")
      .eq("id", data.departmentId)
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .maybeSingle();
    if (departmentError) throw new Error(departmentError.message);
    if (!department) throw new Error("Departemen tidak ditemukan atau tidak aktif.");

    const { data: unit, error } = await sbAny(context.supabase)
      .from("helpdesk_units")
      .insert({
        workspace_id: workspaceId,
        department_id: data.departmentId,
        name: data.name,
        location: data.location || null,
        is_active: true,
        created_by: context.userId,
      })
      .select("id, department_id, name, location")
      .single();
    if (error) {
      const constraint = (error as unknown as { constraint?: string }).constraint;
      if (
        error.code === "23505" &&
        constraint === "helpdesk_units_workspace_id_department_id_name_key"
      ) {
        throw new Error(
          "Nama unit sudah terdaftar pada departemen ini. Pilih unit yang ada saat membuat QR, atau gunakan nama lain.",
        );
      }
      throw new Error(error.message);
    }
    return unit;
  });

export const createHelpdeskDepartment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(2).max(60),
        description: z.string().trim().max(400).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    const { data: department, error } = await sbAny(context.supabase)
      .from("departments")
      .insert({
        workspace_id: workspaceId,
        name: data.name,
        description: data.description || null,
        is_active: true,
        created_by: context.userId,
      })
      .select("id, name")
      .single();
    if (error) {
      const constraint = (error as unknown as { constraint?: string }).constraint;
      if (error.code === "23505" && constraint === "departments_workspace_id_name_key") {
        throw new Error("Nama departemen sudah digunakan di workspace ini.");
      }
      throw new Error(error.message);
    }
    return department as { id: string; name: string };
  });

export const createDutyRoster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        departmentId: z.string().uuid(),
        unitId: z.string().uuid().optional(),
        managerUserId: z.string().uuid(),
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const workspaceId = await getAdminWorkspace(context.supabase, context.userId);
    if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
      throw new Error("Waktu selesai jadwal harus setelah waktu mulai.");
    }
    if (data.unitId) {
      const { data: unit, error: unitError } = await sbAny(context.supabase)
        .from("helpdesk_units")
        .select("id")
        .eq("id", data.unitId)
        .eq("department_id", data.departmentId)
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .maybeSingle();
      if (unitError) throw new Error(unitError.message);
      if (!unit) throw new Error("Unit tidak terkait dengan departemen yang dipilih.");
    }

    const { data: member, error: memberError } = await sbAny(context.supabase)
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", data.managerUserId)
      .maybeSingle();
    if (memberError) throw new Error(memberError.message);
    if (!member) throw new Error("Manager harus merupakan anggota workspace.");

    const { data: roster, error } = await sbAny(context.supabase)
      .from("helpdesk_unit_duty_rosters")
      .insert({
        workspace_id: workspaceId,
        department_id: data.departmentId,
        unit_id: data.unitId ?? null,
        manager_user_id: data.managerUserId,
        starts_at: data.startsAt,
        ends_at: data.endsAt,
        is_active: true,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return roster;
  });

export const loadPublicQrIntake = createServerFn({ method: "GET" })
  .validator((input: unknown) =>
    z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{40,100}$/) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { loadPublicQrIntake: load } = await import("./qr-intake.server");
    return load(data.token);
  });

export const submitPublicQrIntake = createServerFn({ method: "POST" })
  .validator((input: unknown) => qrIntakeSubmissionSchema.parse(input))
  .handler(async ({ data }) => {
    if (data.website) throw new Error("Formulir tidak dapat diproses.");
    const { submitPublicQrIntake: submit } = await import("./qr-intake.server");
    return submit(data);
  });
