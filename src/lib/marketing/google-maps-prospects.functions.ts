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
  places: z
    .array(
      z.object({
        placeId: z.string().trim().min(5).max(255),
        name: z.string().trim().min(1).max(255),
        address: z.string().trim().max(500).default(""),
        phone: z.string().trim().max(100).default(""),
        website: z.string().trim().max(500).default(""),
        mapsUrl: z.string().trim().max(1000).default(""),
        rating: z.number().min(0).max(5).optional(),
        ratingCount: z.number().int().min(0).optional(),
      }),
    )
    .min(1)
    .max(20),
});
const removeSchema = workspaceSchema.extend({
  placeId: z.string().trim().min(5).max(255),
});
const convertSchema = workspaceSchema.extend({
  placeIds: z.array(z.string().trim().min(5).max(255)).min(1).max(20),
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
  rating: z.number().min(0).max(5).optional(),
  userRatingCount: z.number().int().min(0).optional(),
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
  if (!data) throw new Error("Akses workspace ditolak.");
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
            "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount",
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
      rating: place.rating,
      ratingCount: place.userRatingCount,
    }));
  });

export const listGoogleMapsPlaceIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => workspaceSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const { data: rows, error } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .select(
        "place_id, business_name, address, phone, website, maps_url, rating, rating_count, scraped_at, created_at",
      )
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (rows ?? []) as Array<{
      place_id: string;
      business_name: string | null;
      address: string | null;
      phone: string | null;
      website: string | null;
      maps_url: string | null;
      rating: number | null;
      rating_count: number | null;
      scraped_at: string | null;
      created_at: string;
    }>;
  });

export const saveGoogleMapsPlaceIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => saveSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const uniquePlaces = [...new Map(data.places.map((place) => [place.placeId, place])).values()];
    const scrapedAt = new Date().toISOString();
    const { data: rows, error } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .upsert(
        uniquePlaces.map((place) => ({
          workspace_id: data.workspaceId,
          place_id: place.placeId,
          business_name: place.name,
          address: place.address || null,
          phone: place.phone || null,
          website: place.website || null,
          maps_url: place.mapsUrl || null,
          rating: place.rating ?? null,
          rating_count: place.ratingCount ?? null,
          scraped_at: scrapedAt,
          updated_at: scrapedAt,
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

function normalizeCampaignPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export const convertGoogleMapsProspectsToContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => convertSchema.parse(value))
  .handler(async ({ data, context }) => {
    await assertWorkspaceMember(context.supabase, data.workspaceId, context.userId);
    const placeIds = [...new Set(data.placeIds)];

    const { data: prospects, error: prospectError } = await sbAny(context.supabase)
      .from("google_maps_prospect_ids")
      .select(
        "place_id, business_name, address, phone, website, maps_url, rating, rating_count, scraped_at",
      )
      .eq("workspace_id", data.workspaceId)
      .in("place_id", placeIds);
    if (prospectError) throw prospectError;

    const { data: existingContacts, error: contactReadError } = await sbAny(context.supabase)
      .from("contacts")
      .select("phone, custom_fields")
      .eq("workspace_id", data.workspaceId)
      .is("deleted_at", null);
    if (contactReadError) throw contactReadError;

    const existingPhones = new Set(
      (existingContacts ?? [])
        .map((contact: { phone: string | null }) =>
          contact.phone ? normalizeCampaignPhone(contact.phone) : null,
        )
        .filter((phone): phone is string => Boolean(phone)),
    );
    const existingPlaceIds = new Set(
      (existingContacts ?? [])
        .map((contact: { custom_fields: unknown }) => {
          if (
            typeof contact.custom_fields === "object" &&
            contact.custom_fields !== null &&
            "google_place_id" in contact.custom_fields
          ) {
            return String(
              (contact.custom_fields as { google_place_id?: unknown }).google_place_id ?? "",
            );
          }
          return "";
        })
        .filter(Boolean),
    );

    const payloads = (prospects ?? [])
      .filter((prospect: { place_id: string }) => !existingPlaceIds.has(prospect.place_id))
      .map(
        (prospect: {
          place_id: string;
          business_name: string | null;
          address: string | null;
          phone: string | null;
          website: string | null;
          maps_url: string | null;
          rating: number | null;
          rating_count: number | null;
          scraped_at: string | null;
        }) => {
          const phone = prospect.phone ? normalizeCampaignPhone(prospect.phone) : null;
          return { prospect, phone };
        },
      )
      .filter(({ prospect, phone }) => {
        if (existingPlaceIds.has(prospect.place_id)) return false;
        if (phone) {
          if (existingPhones.has(phone)) return false;
          existingPhones.add(phone);
        }
        existingPlaceIds.add(prospect.place_id);
        return true;
      })
      .map(({ prospect, phone }) => ({
        workspace_id: data.workspaceId,
        owner_id: context.userId,
        name: prospect.business_name,
        display_name: prospect.business_name,
        phone,
        phones: phone ? [{ number: phone, is_primary: true }] : [],
        whatsapp: phone,
        website: prospect.website,
        address: prospect.address ? { line1: prospect.address } : {},
        lifecycle_stage: "lead",
        status: "active",
        source: "google_maps",
        do_not_contact: false,
        custom_fields: {
          google_place_id: prospect.place_id,
          google_maps_url: prospect.maps_url,
          google_rating: prospect.rating,
          google_rating_count: prospect.rating_count,
          google_scraped_at: prospect.scraped_at,
        },
        notes: "Dikonversi dari prospek Google Maps.",
      }));

    if (payloads.length === 0) {
      return { created: 0, skipped: (prospects ?? []).length };
    }

    const { data: inserted, error } = await sbAny(context.supabase)
      .from("contacts")
      .insert(payloads)
      .select("id");
    if (error) throw error;
    return {
      created: inserted?.length ?? 0,
      skipped: (prospects ?? []).length - (inserted?.length ?? 0),
    };
  });
