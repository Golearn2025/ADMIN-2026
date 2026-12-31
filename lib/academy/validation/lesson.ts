import type { LessonWriteInput } from "../contracts";
import type { DoDontItem, InstructionBlock, LessonContent, PracticeDefinition } from "../domain";
import { isImplementedLessonTemplate, isLessonTemplateId, type LessonTemplateId } from "../templates";
import { asOptionalString, asPositiveInt, asTrimmedString, type FieldError, type ValidationResult } from "./shared";

export type ValidLessonWrite = {
  title: string;
  template: LessonTemplateId;
  minutes: number;
  icon: string;
  mediaId: string | null;
  content: LessonContent;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function parseInstructions(value: unknown, errors: FieldError[]): InstructionBlock[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    errors.push({ field: "instructions", message: "Instructions must be a list." });
    return [];
  }
  return value.slice(0, 12).map((item, index) => {
    const record = asRecord(item) ?? {};
    const tone = record.tone === "negative" ? "negative" : "positive";
    const title = asTrimmedString(record.title);
    const body = asTrimmedString(record.body);
    if (!title || !body) {
      errors.push({ field: `instructions.${index}`, message: "Each instruction needs a title and body." });
    }
    return {
      id: asTrimmedString(record.id) || `instruction-${index + 1}`,
      tone,
      title,
      body,
    };
  });
}

function parseItems(value: unknown, field: string, errors: FieldError[]): DoDontItem[] {
  if (!Array.isArray(value)) {
    errors.push({ field, message: "Provide a list of items." });
    return [];
  }
  return value.slice(0, 8).map((item, index) => {
    const record = asRecord(item) ?? {};
    const title = asTrimmedString(record.title);
    const body = asTrimmedString(record.body);
    if (!title) errors.push({ field: `${field}.${index}`, message: "Each item needs a title." });
    return { id: asTrimmedString(record.id) || `${field}-${index + 1}`, title, body };
  });
}

function parsePractice(value: unknown, errors: FieldError[]): PracticeDefinition | null {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "practice", message: "Practice must be an object." });
    return null;
  }
  const answersRaw = Array.isArray(record.answers) ? record.answers : [];
  const answers = answersRaw.slice(0, 6).map((item, index) => {
    const answer = asRecord(item) ?? {};
    return {
      id: asTrimmedString(answer.id) || `answer-${index + 1}`,
      label: asTrimmedString(answer.label),
    };
  });
  if (answers.length < 2) {
    errors.push({ field: "practice.answers", message: "Provide at least two replies." });
  }
  if (answers.some((answer) => !answer.label)) {
    errors.push({ field: "practice.answers", message: "Each reply needs a label." });
  }
  const correctAnswerId = asTrimmedString(record.correctAnswerId);
  if (!answers.some((answer) => answer.id === correctAnswerId)) {
    errors.push({ field: "practice.correctAnswerId", message: "Choose the approved reply from the listed answers." });
  }
  const prompt = asTrimmedString(record.prompt);
  if (!prompt) errors.push({ field: "practice.prompt", message: "Enter the practice prompt." });
  return {
    id: asTrimmedString(record.id) || "practice-1",
    label: asTrimmedString(record.label) || "PRACTICE",
    heading: asTrimmedString(record.heading) || "What would you say?",
    quote: asOptionalString(record.quote),
    prompt,
    answers,
    correctAnswerId,
    feedbackCorrectTitle: asTrimmedString(record.feedbackCorrectTitle) || "That is the approved reply",
    feedbackCorrectBody: asTrimmedString(record.feedbackCorrectBody) || "This follows the Vantage Lane standard.",
    feedbackReviewTitle: asTrimmedString(record.feedbackReviewTitle) || "Please review the professional reply",
    feedbackReviewBody:
      asTrimmedString(record.feedbackReviewBody) || "Review the approved reply and try the lesson again.",
    approvedReply: asOptionalString(record.approvedReply),
  };
}

export function emptyLessonContent(): LessonContent {
  return {
    statement: null,
    body: null,
    instructions: [],
    comparison: null,
    practice: null,
  };
}

export function validateLessonWrite(input: LessonWriteInput, current?: ValidLessonWrite): ValidationResult<ValidLessonWrite> {
  const errors: FieldError[] = [];
  const title = input.title === undefined && current ? current.title : asTrimmedString(input.title);
  const templateRaw = input.template === undefined && current ? current.template : asTrimmedString(input.template);
  const minutes =
    input.minutes === undefined && current ? current.minutes : asPositiveInt(input.minutes, 1, 180);
  const icon = input.icon === undefined && current ? current.icon : asTrimmedString(input.icon) || "shield";
  const mediaId = input.mediaId === undefined && current ? current.mediaId : asOptionalString(input.mediaId);

  if (title.length < 2 || title.length > 120) {
    errors.push({ field: "title", message: "Enter a lesson title between 2 and 120 characters." });
  }
  if (!isLessonTemplateId(templateRaw)) {
    errors.push({ field: "template", message: "Choose a lesson template." });
  } else if (!isImplementedLessonTemplate(templateRaw)) {
    errors.push({
      field: "template",
      message: "This template is prepared for a later phase and cannot be used yet.",
    });
  }
  if (minutes < 1) {
    errors.push({ field: "minutes", message: "Enter a duration of at least 1 minute." });
  }

  const statement =
    input.statement === undefined && current ? current.content.statement : asOptionalString(input.statement);
  const body = input.body === undefined && current ? current.content.body : asOptionalString(input.body);
  const instructions =
    input.instructions === undefined && current
      ? current.content.instructions
      : parseInstructions(input.instructions, errors);

  let comparison = current?.content.comparison ?? null;
  if (input.comparison !== undefined) {
    if (input.comparison == null) comparison = null;
    else {
      const record = asRecord(input.comparison);
      comparison = {
        doItems: parseItems(record?.doItems, "comparison.doItems", errors),
        dontItems: parseItems(record?.dontItems, "comparison.dontItems", errors),
      };
    }
  }

  let practice = current?.content.practice ?? null;
  if (input.practice !== undefined) {
    practice = parsePractice(input.practice, errors);
  }

  if (isImplementedLessonTemplate(templateRaw)) {
    if (templateRaw === "text" && !statement && !body) {
      errors.push({ field: "body", message: "A text lesson needs a statement or body." });
    }
    if (templateRaw === "do_dont") {
      if (!comparison || comparison.doItems.length === 0 || comparison.dontItems.length === 0) {
        errors.push({ field: "comparison", message: "Add at least one Do item and one Don't item." });
      }
    }
    if (templateRaw === "interactive_scenario" || templateRaw === "knowledge_check") {
      if (!practice) {
        errors.push({ field: "practice", message: "This template requires a practice question." });
      }
    }
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      template: templateRaw as LessonTemplateId,
      minutes,
      icon,
      mediaId,
      content: {
        statement,
        body,
        instructions,
        comparison,
        practice,
      },
    },
  };
}
