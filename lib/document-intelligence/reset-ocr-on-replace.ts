import { createAdminClient } from "@/lib/supabase/admin";

/** Replacement must OCR the new file. Historical confirmations stay protected until review. */
export async function resetOcrExtractionForReplacement(documentId: string) {
  const supabase = createAdminClient();
  if (!supabase) return;
  await supabase.from("document_field_sets").delete().eq("document_id", documentId).eq("layer", "ocr_extracted");
}
