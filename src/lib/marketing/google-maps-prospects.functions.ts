import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { sbAny } from "@/lib/supabase/untyped";

const workspaceSchema = z.object({ workspaceId: z.string().uuid() });
const searchSchema = workspaceSchema.extend({
  query: z.string().trim().min(2).max(200),
});
const saveSchema = workspaceSchema.extend({
  placeIds: z.array(z.string().trim().min(5).max(255)).min(1).max(20),
});
const removeSchema = workspaceSchema.extend({
  placeId: z.string().trim().min(5).max(255),
});
const httpUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  });

const placeSchema = z.object({
  id: z.string().min(1),
  displayName: z.object({ text: z.string().optional() }).optional(),
  formattedAddress: z.string().optional(),
  nationalPhoneNumber: z.string().optional(),
  websiteUri: httpUrlSchema.optional(),
  googleMapsUri: httpUrlSchema.optional(),
});

const searchResponseSchema = z.object({ places: z.array(placeSchema).optional() });
const googlePlacesErrorSchema = z.object({
  error: z
    .object({
      code: z.number().optional(),
      message: z.string().optional(),
      status: z.string().optional(),
    })
    .passthrough(),
});

async function assertWorkspaceMember(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  userId: string,
) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Workspace access denied.");
}

export const searchGoogleMapsPlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => searchSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);

    const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        "Google Places API belum dikonfigurasi. Tambahkan GOOGLE_MAPS_API_KEY di environment server.",
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let response: Response;
    try {
      response = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri",
        },
        body: JSON.stringify({ textQuery: data.query, pageSize: 20 }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorBody = await response.text();
      let errorPayload: unknown;
      if (errorBody) {
        try {
          errorPayload = JSON.parse(errorBody);
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      }

      const googleError = googlePlacesErrorSchema.safeParse(errorPayload);
      const details = googleError.success
        ? [
            googleError.data.error.status ??
              (googleError.data.error.code ? `kode ${googleError.data.error.code}` : undefined),
            googleError.data.error.message?.slice(0, 500),
          ]
            .filter(Boolean)
            .join(": ")
        : "";
      throw new Error(
        details
          ? `Google Places API gagal (${response.status}): ${details}`
          : `Google Places API gagal (${response.status}). Periksa konfigurasi API, billing, dan pembatasan API key.`,
      );
    }

    const payload = searchResponseSchema.parse(await response.json());
    return (payload.places ?? []).map((place) => ({
      placeId: place.id,
      name: place.displayName?.text ?? "Nama tidak tersedia",
      address: place.formattedAddress ?? "",
      phone: place.nationalPhoneNumber ?? "",
      website: place.websiteUri ?? "",
      mapsUrl:
        place.googleMapsUri ??
        `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(place.id)}`,
    }));
  });

export const listGoogleMapsPlaceIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => workspaceSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const { data: rows, error } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .select("place_id, created_at")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (rows ?? []) as Array<{ place_id: string; created_at: string }>;
  });

export const saveGoogleMapsPlaceIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => saveSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const placeIds = [...new Set(data.placeIds)];
    const { data: rows, error } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .upsert(
        placeIds.map((place_id) => ({
          workspace_id: data.workspaceId,
          place_id,
          added_by: context.userId,
        })),
        { onConflict: "workspace_id,place_id" },
      )
      .select("place_id");
    if (error) throw error;
    return { saved: rows?.length ?? 0 };
  });

export const removeGoogleMapsPlaceId = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => removeSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const { error } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .delete()
      .eq("workspace_id", data.workspaceId)
      .eq("place_id", data.placeId);
    if (error) throw error;
    return { ok: true };
  });
