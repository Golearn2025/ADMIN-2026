/** Assembles the built-in Foundation package from authored data. Server-side only: it contains answer keys. */
import type { LessonContent, PracticeDefinition } from "../../domain";
import { seededRandom } from "../../programme/exam";
import { temporaryPhoto } from "../../programme/photos";
import { PACKAGE_FORMAT, type BankQuestion, type ContentPackage, type LessonMeta, type PackageLesson, type PackageModule, type QuestionDifficulty, type ReviewKind } from "../../programme/types";
import { DEFAULT_ASSESSMENT_CONFIG } from "../../programme/validate";
import type { LessonTemplateId } from "../../templates";
import { emptyLessonContent } from "../../validation/lesson";
import { PREPARED_LESSONS } from "../prepared-lessons";
import { FOUNDATION_MODULES } from "./modules";

export const FOUNDATION_PACKAGE_ID = "vl-foundation";
export const FOUNDATION_COURSE_CODE = "VL-CF-001";
export const FOUNDATION_FIRST_LESSON = "VL-FOUNDATION-M01-L01";

type Pair = [string, string];
type Choice = { quote?: string; prompt: string; correct: string; why: string; wrong: Pair[] };
type AuthoredLesson = {
  type: string; title: string; minutes: number; objective: string; statement: string; body: string[];
  review?: Array<{ kind: ReviewKind; note: string }>;
  points?: Array<[string, string, string]>; photo?: string; photoBrief?: string;
  do?: Pair[]; dont?: Pair[]; choice?: Choice; setting?: string; turns?: Pair[]; approvedReply?: string;
  checks?: Pair[]; steps?: Pair[]; rules?: Pair[]; closing?: string;
};
type AuthoredModule = {
  number: number; title: string; summary: string; lessons: AuthoredLesson[];
  questions: Array<{ lesson: number; q: string; correct: string; wrong: string[]; why: string; difficulty: QuestionDifficulty; critical: boolean }>;
};

const TEMPLATES: Record<string, LessonTemplateId> = {
  TXT: "text", IMG: "image", DD: "do_dont", SC: "interactive_scenario", CON: "conversation_simulation",
  CL: "interactive_checklist", TL: "process_timeline", POL: "rules_policy",
};

const CHECK_INTROS: Pair[] = [
  ["Show that you understand what Vantage Lane stands for.", "Think back to the values and the standard you have just explored."],
  ["Are you ready to make the right first impression?", "Picture yourself preparing for a working day as you answer."],
  ["Prove you can prepare a vehicle to the Vantage Lane standard.", "Recall what belongs in the cabin and what you check before setting off."],
  ["Put your hospitality skills to the test.", "Choose the response that would make a passenger feel most at ease."],
  ["Discretion is a habit. Check yours.", "Consider what each situation asks you to protect."],
  ["Check how you would protect the client relationship.", "Look for the answer that is both courteous and loyal to Vantage Lane."],
  ["Review your airport preparation.", "Think through each collection from the flight details to the meeting point."],
  ["Test your judgement on timing and journey planning.", "Remember that safety always comes before speed."],
  ["Confirm that safety guides your decisions.", "Read each situation carefully before you choose."],
  ["Review what to do when plans change.", "Keep communication, evidence and dispatch in mind."],
  ["Check how you would handle the unexpected.", "Focus on clear communication and the right next step."],
];

const two = (n: number) => String(n).padStart(2, "0");
const items = (prefix: string, rows: Pair[] = []) => rows.map(([title, body], i) => ({ id: `${prefix}-${i + 1}`, title, body }));

/** Rotates the correct answer through every position in a fixed, uneven order. */
function placer(seed: number) {
  const random = seededRandom(seed);
  let bag: number[] = [];
  let last = -1;
  return <T,>(correct: T, wrong: T[]): { list: T[]; index: number } => {
    const size = wrong.length + 1;
    bag = bag.filter((n) => n < size);
    if (!bag.length) {
      bag = Array.from({ length: size }, (_, i) => i).sort(() => random() - 0.5);
      if (bag[0] === last) bag.push(bag.shift()!);
    }
    const index = bag.shift()!;
    last = index;
    const list = [...wrong];
    list.splice(index, 0, correct);
    return { list, index };
  };
}

function practice(id: string, kind: "SC" | "CON" | "KC", choice: Choice, place: ReturnType<typeof placer>, heading?: string, approvedReply?: string): PracticeDefinition {
  const { list, index } = place<Pair>([choice.correct, ""], choice.wrong);
  const answers = list.map(([label, feedback], i) => ({ id: `${id}-${"abcd"[i]}`, label, ...(feedback ? { feedback } : {}) }));
  return {
    id,
    label: kind === "KC" ? "KNOWLEDGE CHECK" : "PRACTICE",
    heading: heading ?? (kind === "CON" ? "How would you reply?" : "What would you do?"),
    quote: choice.quote?.replace(/^[“"]|[”"]$/g, "") || null,
    prompt: choice.prompt,
    answers,
    correctAnswerId: answers[index].id,
    feedbackCorrectTitle: kind === "KC" ? "Correct" : "Well judged",
    feedbackCorrectBody: choice.why,
    feedbackReviewTitle: "Not quite",
    feedbackReviewBody: kind === "KC" ? `Look again at the lesson. ${choice.why}` : "Consider another approach and try again.",
    approvedReply: approvedReply ?? null,
  };
}

function lessonContent(l: AuthoredLesson, contentId: string, place: ReturnType<typeof placer>): LessonContent {
  const meta: LessonMeta = { contentId };
  if (l.photo) meta.temporaryPhoto = temporaryPhoto(l.photo);
  if (l.photoBrief) meta.photoSuggestion = l.photoBrief;
  if (l.review?.length) meta.review = l.review.map((r, i) => ({ id: `review-${i + 1}`, kind: r.kind, note: r.note, status: "open" }));
  const content: LessonContent = { ...emptyLessonContent(), statement: l.statement, body: l.body.join("\n\n"), objective: l.objective, meta };
  if (l.points) content.instructions = l.points.map(([tone, title, body], i) => ({ id: `point-${i + 1}`, tone: tone === "avoid" ? "negative" : "positive", title, body }));
  if (l.type === "DD") content.comparison = { doItems: items("do", l.do), dontItems: items("dont", l.dont) };
  if (l.type === "CON") content.conversation = { setting: l.setting ?? "", turns: (l.turns ?? []).map(([speaker, text], i) => ({ id: `turn-${i + 1}`, speaker, text })) };
  if (l.choice) content.practice = practice(contentId, l.type === "CON" ? "CON" : "SC", l.choice, place, undefined, l.approvedReply);
  if (l.type === "CL") content.checklist = { items: items("check", l.checks).map((item) => ({ ...item, required: true })) };
  if (l.type === "TL") content.timeline = { steps: items("step", l.steps) };
  if (l.type === "POL") content.policy = { rules: items("rule", l.rules), closing: l.closing ?? null };
  return content;
}

function build(): ContentPackage {
  const place = placer(2027);
  const bank: BankQuestion[] = [];
  const modules: PackageModule[] = (FOUNDATION_MODULES as AuthoredModule[]).map((m) => {
    const key = `VL-FOUNDATION-M${two(m.number)}`;
    const lessons: PackageLesson[] = [];
    if (m.number === 1) {
      const first = PREPARED_LESSONS["foundation-1-1"];
      lessons.push({
        contentId: FOUNDATION_FIRST_LESSON, title: first.title, template: first.template, minutes: first.minutes,
        mediaId: first.mediaId, mediaObjectPosition: "50% 40%",
        // The temporary reference applies only if this photograph is absent from the target library.
        content: { ...emptyLessonContent(), statement: first.statement, body: first.paragraphs.join("\n\n"), meta: { contentId: FOUNDATION_FIRST_LESSON, temporaryPhoto: temporaryPhoto("welcome") } },
      });
    }
    for (const l of m.lessons) {
      const contentId = `${key}-L${two(lessons.length + 1)}`;
      lessons.push({ contentId, title: l.title, template: TEMPLATES[l.type], minutes: l.minutes, mediaId: null, content: lessonContent(l, contentId, place) });
    }

    // Critical questions are reserved for the exam so that learners have not seen them in practice.
    const practiceSet = new Set(m.questions.filter((q) => !q.critical).slice(0, 5));
    const checks: PracticeDefinition[] = [];
    m.questions.forEach((q, i) => {
      const id = `${key}-Q${two(i + 1)}`;
      const related = lessons[q.lesson - 1];
      const { list, index } = place(q.correct, q.wrong);
      const options = list.map((label, n) => ({ id: `${id}-${"abcd"[n]}`, label }));
      const isPractice = practiceSet.has(q);
      bank.push({
        id, moduleKey: key, moduleTitle: m.title, lessonContentId: related.contentId, lessonTitle: related.title,
        text: q.q, options, correctOptionId: options[index].id, explanation: q.why,
        difficulty: q.difficulty, critical: q.critical, status: "draft", version: 1, practice: isPractice,
      });
      if (isPractice) {
        checks.push({
          ...practice(id, "KC", { prompt: q.q, correct: q.correct, why: q.why, wrong: q.wrong.map((w): Pair => [w, ""]) }, place, "Knowledge check"),
          answers: options, correctAnswerId: options[index].id,
        });
      }
    });
    const contentId = `${key}-L${two(lessons.length + 1)}`;
    lessons.push({
      contentId, title: "Knowledge Check", template: "knowledge_check", minutes: 3, mediaId: null,
      content: {
        ...emptyLessonContent(),
        statement: CHECK_INTROS[m.number - 1][0],
        body: `${CHECK_INTROS[m.number - 1][1]} You can retry any answer, and this practice does not count towards your final assessment.`,
        practice: checks[0], questions: checks.slice(1), meta: { contentId },
      },
    });
    return { key, title: m.title, summary: m.summary, position: m.number, lessons };
  });

  const config = DEFAULT_ASSESSMENT_CONFIG;
  modules.push({
    key: "VL-FOUNDATION-M12", title: "Final Knowledge Assessment", position: 12,
    summary: "Demonstrate what you have learned and receive your Certificate of Completion.",
    replacesSummary: "Reserve the closing module for a later formal assessment. The examination system is not implemented in this draft.",
    lessons: [
      {
        contentId: "VL-FOUNDATION-M12-L01", title: "Final Assessment", template: "final_assessment", minutes: config.timeLimitMinutes, mediaId: null,
        content: {
          ...emptyLessonContent(),
          statement: "Show that you are ready to represent Vantage Lane.",
          body: "This assessment covers every module of the Foundation programme. Choose one answer for each question.\n\nYou can move between questions and flag any you want to revisit. Find a quiet moment before you begin, as the timer keeps running.",
          meta: { contentId: "VL-FOUNDATION-M12-L01", review: [{ id: "review-1", kind: "policy", note: "Confirm the assessment rules: 40 questions, 90% pass mark, 45 minutes, 4 critical questions, 3 attempts and 24 hours between attempts.", status: "open" }] },
          assessment: { config: { ...config }, questions: bank },
        },
      },
      {
        contentId: "VL-FOUNDATION-M12-L02", title: "Certificate Presentation", template: "certificate_presentation", minutes: 2, mediaId: null,
        content: {
          ...emptyLessonContent(),
          statement: "Congratulations on completing the Foundation programme.",
          body: "Your certificate recognises the knowledge you have shown. Carry these standards into every journey.",
          meta: { contentId: "VL-FOUNDATION-M12-L02", review: [{ id: "review-1", kind: "policy", note: "Confirm 12-month validity, the signatory title, who signs, and the rules for the yearly badges.", status: "open" }] },
          certificate: { programmeTitle: "Vantage Lane Chauffeur Foundation Programme", programmeVersion: "1.0", validityMonths: 12, signatoryTitle: "Authorised signatory, Vantage Lane", approved: false },
        },
      },
    ],
  });

  return {
    format: PACKAGE_FORMAT, schemaVersion: 1, id: FOUNDATION_PACKAGE_ID, name: "Vantage Lane Chauffeur Foundation — Version 1.0", version: "1.0",
    course: { code: FOUNDATION_COURSE_CODE, title: "Vantage Lane Chauffeur Foundation", description: "The complete introduction to the Vantage Lane chauffeur standard, from first impressions to your final assessment." },
    modules,
  };
}

let cached: ContentPackage | null = null;
export function foundationPackage(): ContentPackage {
  cached ??= build();
  return structuredClone(cached);
}

export const BUILT_IN_PACKAGES = [{ id: FOUNDATION_PACKAGE_ID, name: "Vantage Lane Chauffeur Foundation — Version 1.0", courseCode: FOUNDATION_COURSE_CODE }];

export function builtInPackage(id: unknown): ContentPackage | null {
  return id === FOUNDATION_PACKAGE_ID ? foundationPackage() : null;
}
