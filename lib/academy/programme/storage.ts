import type { LessonContent, LessonRecord } from "../domain";
import { isProgrammeTemplate, type LessonTemplateId } from "../templates";

type StoredContent = LessonContent & { storedTemplate?: LessonTemplateId };

/**
 * The applied schema accepts only templates 01–09 and requires media_id on image lessons.
 * Lessons it cannot hold are stored as `text`, with the real template kept in content.
 * Once a permanent photograph is attached the row is written as a normal image lesson.
 */
export function encodeStoredLesson(lesson: Pick<LessonRecord, "template" | "mediaId" | "content">): { template: LessonTemplateId; content: StoredContent } {
  const { storedTemplate: _ignored, ...content } = lesson.content as StoredContent;
  void _ignored;
  const needsFallback = isProgrammeTemplate(lesson.template) || (lesson.template === "image" && !lesson.mediaId && Boolean(content.meta?.temporaryPhoto));
  return needsFallback ? { template: "text", content: { ...content, storedTemplate: lesson.template } } : { template: lesson.template, content };
}

export function decodeStoredLesson(template: LessonTemplateId, stored: StoredContent): { template: LessonTemplateId; content: LessonContent } {
  if (!stored.storedTemplate) return { template, content: stored };
  const { storedTemplate, ...content } = stored;
  const valid = template === "text" && (isProgrammeTemplate(storedTemplate) || storedTemplate === "image");
  return { template: valid ? storedTemplate : template, content };
}

/** A copy is a new lesson, so it must not share the original's stable identity. */
export function duplicateContent(content: LessonContent): LessonContent {
  if (!content.meta) return content;
  const { temporaryPhoto, photoSuggestion, review } = content.meta;
  const { meta: _meta, ...rest } = content;
  void _meta;
  const meta = { ...(temporaryPhoto ? { temporaryPhoto } : {}), ...(photoSuggestion ? { photoSuggestion } : {}), ...(review ? { review } : {}) };
  return Object.keys(meta).length ? { ...rest, meta } : rest;
}
