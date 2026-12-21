import { NextResponse } from "next/server";
import { CANONICAL_VEHICLE_CATEGORIES } from "@/lib/chauffeur-profile/questionnaire/vehicle-categories";
import { createAdminClient } from "@/lib/supabase/admin";

function withCanonicalExamples(
  categories: Array<{ id: string; name: string; examples?: readonly string[] }>
) {
  return categories.map((category) => {
    const canonical = CANONICAL_VEHICLE_CATEGORIES.find((item) => item.id === category.id);
    return {
      id: category.id,
      name: category.name,
      examples: category.examples?.length ? category.examples : [...(canonical?.examples ?? [])],
    };
  });
}

export async function GET() {
  const canonicalIds = new Set(CANONICAL_VEHICLE_CATEGORIES.map((item) => item.id));
  const admin = createAdminClient();
  if (admin) {
    const [{ data: categoryRows, error: categoryError }, { data: modelRows }] = await Promise.all([
      admin.from("vehicle_categories").select("id, name, is_active").eq("is_active", true).order("name"),
      admin
        .from("vehicle_model_catalog")
        .select("category_id, label, is_active")
        .eq("is_active", true)
        .order("label"),
    ]);

    if (!categoryError && categoryRows?.length) {
      const examplesByCategory = new Map<string, string[]>();
      for (const model of modelRows ?? []) {
        if (!model.category_id || !model.label) continue;
        const list = examplesByCategory.get(model.category_id) ?? [];
        if (!list.includes(model.label)) list.push(model.label);
        examplesByCategory.set(model.category_id, list);
      }

      const categories = withCanonicalExamples(
        categoryRows
          .filter((row) => canonicalIds.has(row.id as (typeof CANONICAL_VEHICLE_CATEGORIES)[number]["id"]))
          .map((row) => ({
            id: row.id,
            name: row.name,
            examples: examplesByCategory.get(row.id) ?? [],
          }))
      );

      if (categories.length) {
        return NextResponse.json({ categories });
      }
    }
  }

  return NextResponse.json({
    categories: withCanonicalExamples(
      CANONICAL_VEHICLE_CATEGORIES.map((item) => ({
        id: item.id,
        name: item.name,
        examples: [...item.examples],
      }))
    ),
  });
}
