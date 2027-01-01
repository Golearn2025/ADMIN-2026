import type { LessonContent } from "../domain";

/** A copy is a new lesson, so it must not share the original's stable identity. */
export function duplicateContent(content: LessonContent): LessonContent {
  if (!content.meta) return content;
  const { temporaryPhoto, photoSuggestion, review } = content.meta;
  const { meta: _meta, ...rest } = content;
  void _meta;
  const meta = { ...(temporaryPhoto ? { temporaryPhoto } : {}), ...(photoSuggestion ? { photoSuggestion } : {}), ...(review ? { review } : {}) };
  return Object.keys(meta).length ? { ...rest, meta } : rest;
}
