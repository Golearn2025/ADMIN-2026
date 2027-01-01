import type { LessonWriteInput } from "../contracts";
import type {
  ChecklistItem,
  ConversationTurn,
  DoDontItem,
  InstructionBlock,
  LessonContent,
  PolicyRule,
  PracticeDefinition,
  TimelineStep,
} from "../domain";
import { isImplementedLessonTemplate, isLessonTemplateId, isProgrammeTemplate, type LessonTemplateId } from "../templates";
import { parseAssessment, parseCertificate, parseMeta } from "../programme/validate";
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
      errors.push({ field: `instructions.${index}`, message: "Each instruction needs a title and supporting text." });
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
    errors.push({ field, message: "Provide a list of examples." });
    return [];
  }
  return value.slice(0, 8).map((item, index) => {
    const record = asRecord(item) ?? {};
    const title = asTrimmedString(record.title);
    const body = asTrimmedString(record.body);
    if (!title) errors.push({ field: `${field}.${index}`, message: "Each example needs a title." });
    return { id: asTrimmedString(record.id) || `${field}-${index + 1}`, title, body };
  });
}

function parsePractice(value: unknown, errors: FieldError[]): PracticeDefinition | null {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "practice", message: "The question must be structured." });
    return null;
  }
  const answersRaw = Array.isArray(record.answers) ? record.answers : [];
  const answers = answersRaw.slice(0, 6).map((item, index) => {
    const answer = asRecord(item) ?? {};
    const feedback = asOptionalString(answer.feedback);
    return {
      id: asTrimmedString(answer.id) || `answer-${index + 1}`,
      label: asTrimmedString(answer.label),
      ...(feedback ? { feedback } : {}),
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
    errors.push({ field: "practice.correctAnswerId", message: "Select the approved reply from the listed answers." });
  }
  const prompt = asTrimmedString(record.prompt);
  if (!prompt) errors.push({ field: "practice.prompt", message: "Enter the question prompt." });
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

function parseConversation(value: unknown, errors: FieldError[]) {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "conversation", message: "Conversation content must be structured." });
    return null;
  }
  const turnsRaw = Array.isArray(record.turns) ? record.turns : [];
  const turns: ConversationTurn[] = turnsRaw.slice(0, 12).map((item, index) => {
    const turn = asRecord(item) ?? {};
    const speaker = asTrimmedString(turn.speaker);
    const text = asTrimmedString(turn.text);
    if (!speaker || !text) {
      errors.push({ field: `conversation.turns.${index}`, message: "Each turn needs a speaker and spoken text." });
    }
    return { id: asTrimmedString(turn.id) || `turn-${index + 1}`, speaker, text };
  });
  if (turns.length < 2) {
    errors.push({ field: "conversation.turns", message: "Add at least two conversation turns." });
  }
  return { setting: asTrimmedString(record.setting), turns };
}

function parseChecklist(value: unknown, errors: FieldError[]) {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "checklist", message: "Checklist content must be structured." });
    return null;
  }
  const itemsRaw = Array.isArray(record.items) ? record.items : [];
  const items: ChecklistItem[] = itemsRaw.slice(0, 12).map((item, index) => {
    const row = asRecord(item) ?? {};
    const title = asTrimmedString(row.title);
    if (!title) errors.push({ field: `checklist.items.${index}`, message: "Each checklist item needs a title." });
    return {
      id: asTrimmedString(row.id) || `check-${index + 1}`,
      title,
      body: asTrimmedString(row.body),
      required: row.required !== false,
    };
  });
  if (items.length < 2) {
    errors.push({ field: "checklist.items", message: "Add at least two checklist items." });
  }
  return { items };
}

function parseTimeline(value: unknown, errors: FieldError[]) {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "timeline", message: "Timeline content must be structured." });
    return null;
  }
  const stepsRaw = Array.isArray(record.steps) ? record.steps : [];
  const steps: TimelineStep[] = stepsRaw.slice(0, 10).map((item, index) => {
    const step = asRecord(item) ?? {};
    const title = asTrimmedString(step.title);
    const body = asTrimmedString(step.body);
    if (!title || !body) {
      errors.push({ field: `timeline.steps.${index}`, message: "Each step needs a title and supporting text." });
    }
    return { id: asTrimmedString(step.id) || `step-${index + 1}`, title, body };
  });
  if (steps.length < 2) {
    errors.push({ field: "timeline.steps", message: "Add at least two process steps." });
  }
  return { steps };
}

function parsePolicy(value: unknown, errors: FieldError[]) {
  if (value == null) return null;
  const record = asRecord(value);
  if (!record) {
    errors.push({ field: "policy", message: "Policy content must be structured." });
    return null;
  }
  const rulesRaw = Array.isArray(record.rules) ? record.rules : [];
  const rules: PolicyRule[] = rulesRaw.slice(0, 12).map((item, index) => {
    const rule = asRecord(item) ?? {};
    const title = asTrimmedString(rule.title);
    const body = asTrimmedString(rule.body);
    if (!title || !body) {
      errors.push({ field: `policy.rules.${index}`, message: "Each rule needs a title and explanation." });
    }
    return { id: asTrimmedString(rule.id) || `rule-${index + 1}`, title, body };
  });
  if (rules.length < 1) {
    errors.push({ field: "policy.rules", message: "Add at least one rule." });
  }
  return { rules, closing: asOptionalString(record.closing) };
}

export function emptyLessonContent(): LessonContent {
  return {
    statement: null,
    body: null,
    instructions: [],
    comparison: null,
    practice: null,
    conversation: null,
    checklist: null,
    timeline: null,
    policy: null,
  };
}

export function normaliseLessonContent(content: Partial<LessonContent> | null | undefined): LessonContent {
  return {
    ...emptyLessonContent(),
    ...(content ?? {}),
    instructions: content?.instructions ?? [],
    comparison: content?.comparison ?? null,
    practice: content?.practice ?? null,
    conversation: content?.conversation ?? null,
    checklist: content?.checklist ?? null,
    timeline: content?.timeline ?? null,
    policy: content?.policy ?? null,
  };
}

/**
 * `programme` is set only by content import and the programme workspace. Ordinary lesson
 * edits keep the stored identity, review notes and exam data and cannot supply their own.
 */
export function validateLessonWrite(
  input: LessonWriteInput,
  current?: ValidLessonWrite,
  programme?: Pick<LessonContent, "meta" | "assessment" | "certificate">
): ValidationResult<ValidLessonWrite> {
  const errors: FieldError[] = [];
  const title = input.title === undefined && current ? current.title : asTrimmedString(input.title);
  const templateRaw = input.template === undefined && current ? current.template : asTrimmedString(input.template);
  const minutes =
    input.minutes === undefined && current ? current.minutes : asPositiveInt(input.minutes, 1, 180);
  const icon = input.icon === undefined && current ? current.icon : asTrimmedString(input.icon) || "shield";
  const mediaId = input.mediaId === undefined && current ? current.mediaId : asOptionalString(input.mediaId);
  const currentContent = current ? normaliseLessonContent(current.content) : emptyLessonContent();

  if (title.length < 2 || title.length > 120) {
    errors.push({ field: "title", message: "Enter a lesson title between 2 and 120 characters." });
  }
  if (!isLessonTemplateId(templateRaw)) {
    errors.push({ field: "template", message: "Choose a lesson template." });
  } else if (!isImplementedLessonTemplate(templateRaw) && !(programme && isProgrammeTemplate(templateRaw))) {
    errors.push({
      field: "template",
      message: "This template is prepared for a later phase and cannot be used yet.",
    });
  }
  if (minutes < 1) {
    errors.push({ field: "minutes", message: "Enter a duration of at least 1 minute." });
  }

  const statement =
    input.statement === undefined && current ? currentContent.statement : asOptionalString(input.statement);
  const body = input.body === undefined && current ? currentContent.body : asOptionalString(input.body);
  const instructions =
    input.instructions === undefined && current
      ? currentContent.instructions
      : parseInstructions(input.instructions, errors);

  let comparison = currentContent.comparison;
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

  let practice = currentContent.practice;
  if (input.practice !== undefined) {
    practice = parsePractice(input.practice, errors);
  }

  let conversation = currentContent.conversation;
  if (input.conversation !== undefined) conversation = parseConversation(input.conversation, errors);

  let checklist = currentContent.checklist;
  if (input.checklist !== undefined) checklist = parseChecklist(input.checklist, errors);

  let timeline = currentContent.timeline;
  if (input.timeline !== undefined) timeline = parseTimeline(input.timeline, errors);

  let policy = currentContent.policy;
  if (input.policy !== undefined) policy = parsePolicy(input.policy, errors);

  let questions = currentContent.questions ?? [];
  if (input.questions !== undefined) {
    const list = Array.isArray(input.questions) ? input.questions : [];
    if (input.questions != null && !Array.isArray(input.questions)) errors.push({ field: "questions", message: "Questions must be a list." });
    if (list.length > 19) errors.push({ field: "questions", message: "A knowledge check can hold up to 20 questions." });
    questions = list.slice(0, 19).flatMap((item) => {
      const parsed = parsePractice(item ?? {}, errors);
      return parsed ? [parsed] : [];
    });
  }
  if (questions.length) {
    const ids = [practice, ...questions].flatMap((item) => item?.answers.map((answer) => answer.id) ?? []);
    if (new Set(ids).size !== ids.length) errors.push({ field: "questions", message: "Each answer in a knowledge check needs its own ID." });
  }
  const objective = input.objective === undefined ? currentContent.objective ?? null : asOptionalString(input.objective);
  const meta = parseMeta(programme ? programme.meta : currentContent.meta, errors);
  if (!programme && input.photoSuggestion !== undefined) {
    const suggestion = asOptionalString(input.photoSuggestion);
    if (suggestion) meta.photoSuggestion = suggestion.slice(0, 600);
    else delete meta.photoSuggestion;
  }
  const assessment = programme && templateRaw === "final_assessment" ? parseAssessment(programme.assessment, errors) : null;
  const certificate = programme && templateRaw === "certificate_presentation" ? parseCertificate(programme.certificate, errors) : null;

  if (isImplementedLessonTemplate(templateRaw)) {
    if ((templateRaw === "text" || templateRaw === "image") && !statement && !body) {
      errors.push({ field: "body", message: "This lesson needs a statement or supporting text." });
    }
    if (templateRaw === "image" && !mediaId && !meta.temporaryPhoto) {
      errors.push({ field: "mediaId", message: "An image lesson needs a photograph." });
    }
    if (templateRaw === "do_dont") {
      if (!comparison || comparison.doItems.length === 0 || comparison.dontItems.length === 0) {
        errors.push({ field: "comparison", message: "Add at least one correct example and one incorrect example." });
      }
    }
    if (templateRaw === "interactive_scenario" || templateRaw === "knowledge_check") {
      if (!practice) {
        errors.push({ field: "practice", message: "This template requires a question." });
      }
    }
    if (templateRaw === "conversation_simulation" && !conversation) {
      errors.push({ field: "conversation", message: "Add the conversation turns." });
    }
    if (templateRaw === "interactive_checklist" && !checklist) {
      errors.push({ field: "checklist", message: "Add the checklist items." });
    }
    if (templateRaw === "process_timeline" && !timeline) {
      errors.push({ field: "timeline", message: "Add the process steps." });
    }
    if (templateRaw === "rules_policy" && !policy) {
      errors.push({ field: "policy", message: "Add the policy rules." });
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
        conversation,
        checklist,
        timeline,
        policy,
        ...(questions.length ? { questions } : {}),
        ...(objective ? { objective } : {}),
        ...(Object.keys(meta).length ? { meta } : {}),
        ...(assessment ? { assessment } : {}),
        ...(certificate ? { certificate } : {}),
      },
    },
  };
}
