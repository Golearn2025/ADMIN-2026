import type { PracticeFeedbackView } from "./contracts";
import type { LessonContent, PracticeDefinition } from "./domain";

export function evaluatePractice(
  practice: PracticeDefinition | null,
  answerId: string | null
): PracticeFeedbackView {
  if (!practice) {
    return {
      correct: false,
      title: "Practice unavailable",
      body: "This lesson has no practice question.",
      approvedReply: null,
    };
  }
  if (!answerId) {
    return {
      correct: false,
      title: "Choose a reply",
      body: "Select one reply before checking the answer.",
      approvedReply: null,
    };
  }
  const known = practice.answers.some((answer) => answer.id === answerId);
  if (!known) {
    return {
      correct: false,
      title: "Choose a listed reply",
      body: "Select one of the replies shown for this lesson.",
      approvedReply: null,
    };
  }
  if (answerId === practice.correctAnswerId) {
    return {
      correct: true,
      title: practice.feedbackCorrectTitle,
      body: practice.feedbackCorrectBody,
      approvedReply: practice.approvedReply,
    };
  }
  return {
    correct: false,
    title: practice.feedbackReviewTitle,
    body: practice.answers.find((answer) => answer.id === answerId)?.feedback || practice.feedbackReviewBody,
    approvedReply: practice.approvedReply,
  };
}

export function toPlayerPractice(practice: PracticeDefinition | null) {
  if (!practice) return null;
  return {
    id: practice.id,
    label: practice.label,
    heading: practice.heading,
    quote: practice.quote,
    prompt: practice.prompt,
    answers: practice.answers.map((answer) => ({ id: answer.id, label: answer.label })),
  };
}

/** Finds the question an answer belongs to. Answer IDs are unique across a multi-question lesson. */
export function practiceForAnswer(content: Pick<LessonContent, "practice" | "questions">, answerId: string | null) {
  const extra = (content.questions ?? []).find((item) => item.answers.some((answer) => answer.id === answerId));
  return extra ?? content.practice;
}

export function evaluateLessonAnswer(content: Pick<LessonContent, "practice" | "questions">, answerId: string | null) {
  return evaluatePractice(practiceForAnswer(content, answerId), answerId);
}

export function playerExtras(content: Pick<LessonContent, "questions" | "objective">) {
  return {
    ...(content.questions?.length ? { questions: content.questions.map((item) => toPlayerPractice(item)!) } : {}),
    ...(content.objective ? { objective: content.objective } : {}),
  };
}
