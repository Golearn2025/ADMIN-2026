/** Academy practice rules. Separate from the initial integrity diagnostic. */

import { ACADEMY_COURSE, lessonById } from "./academy-content.mjs";

export const VIP_CORRECT_ANSWER = "request_through_vl";

export function defaultAcademyState() {
  return {
    completedCount: ACADEMY_COURSE.baselineCompleted,
    totalLessons: ACADEMY_COURSE.totalLessons,
    completedLessonIds: [],
    currentLessonId: "vip-discretion",
    selectedAnswer: null,
    result: null,
    attempts: 0,
  };
}

export function normaliseAcademyState(value) {
  const base = defaultAcademyState();
  if (!value || typeof value !== "object") return base;
  return {
    ...base,
    ...value,
    completedLessonIds: Array.isArray(value.completedLessonIds) ? value.completedLessonIds : [],
    selectedAnswer: value.selectedAnswer ?? null,
    result: value.result ?? null,
    attempts: Number(value.attempts) || 0,
    completedCount: Number.isFinite(value.completedCount) ? value.completedCount : base.completedCount,
    totalLessons: ACADEMY_COURSE.totalLessons,
  };
}

export function academyProgress(academy) {
  const state = normaliseAcademyState(academy);
  const completed = Math.min(state.completedCount, state.totalLessons);
  return {
    completed,
    total: state.totalLessons,
    percent: Math.round((completed / state.totalLessons) * 100),
    label: `${completed} of ${state.totalLessons} lessons`,
  };
}

export function assessPractice(lessonId, answerId) {
  const lesson = lessonById(lessonId);
  if (!lesson?.practice) {
    return { correct: false, title: "Practice unavailable", body: "This lesson has no practice question in the prototype." };
  }
  if (!answerId) {
    return { correct: false, title: "Choose a reply", body: "Select one reply before checking the answer." };
  }
  if (lesson.id === "vip-discretion" && answerId === VIP_CORRECT_ANSWER) {
    return {
      correct: true,
      title: "That is the approved reply",
      body: "Future bookings should be arranged through Vantage Lane. A passenger may request the same chauffeur, subject to availability.",
      approvedReply: "You can request me through Vantage Lane.",
    };
  }
  return {
    correct: false,
    title: "Please review the professional reply",
    body: "A private number or a personal confirmation would take the booking outside Vantage Lane. The approved reply is: You can request me through Vantage Lane. Future bookings stay with the company, and a passenger may still request the same chauffeur, subject to availability.",
    approvedReply: "You can request me through Vantage Lane.",
  };
}

export function completeLesson(academy, lessonId) {
  const state = normaliseAcademyState(academy);
  if (state.completedLessonIds.includes(lessonId)) return state;
  const completedLessonIds = [...state.completedLessonIds, lessonId];
  return {
    ...state,
    completedLessonIds,
    completedCount: Math.min(state.totalLessons, ACADEMY_COURSE.baselineCompleted + completedLessonIds.length),
    selectedAnswer: null,
    result: null,
  };
}
