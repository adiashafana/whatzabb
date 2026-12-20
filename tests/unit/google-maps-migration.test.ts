import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/20261207190000_marketing_google_place_ids.sql",
);

describe("Google Maps prospect migration", () => {
  it("enables RLS and restricts access to workspace members", () => {
    const sql = readFileSync(migrationPath, "utf8");

    expect(sql).toContain("ALTER TABLE public.google_maps_prospect_ids ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FROM public.workspace_members");
    expect(sql).toContain("WHERE user_id = auth.uid()");
    expect(sql).toContain("WITH CHECK");
  });

  it("grants only authenticated CRUD and service-role access", () => {
    const sql = readFileSync(migrationPath, "utf8");

    expect(sql).toContain(
      "GRANT SELECT, INSERT, DELETE ON public.google_maps_prospect_ids TO authenticated",
    );
    expect(sql).toContain("GRANT ALL ON public.google_maps_prospect_ids TO service_role");
  });

  it("extends prospect storage with campaign contact and rating details", () => {
    const sql = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/20261219220000_marketing_google_prospect_details.sql",
      ),
      "utf8",
    );

    expect(sql).toContain("ADD COLUMN IF NOT EXISTS business_name text");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS address text");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS phone text");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS rating numeric(2,1)");
    expect(sql).toContain("GRANT UPDATE ON public.google_maps_prospect_ids TO authenticated");
  });
});
