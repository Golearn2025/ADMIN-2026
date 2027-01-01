/**
 * Assessment engine. Pure and deterministic for a given seed. `Attempt` holds answer keys
 * and stays on the server; clients receive `AttemptView` and `AttemptResult` only.
 */
import type { AssessmentConfig, BankQuestion } from "./types";

export type AttemptMode = "simulation" | "official";

export type AttemptQuestion = BankQuestion;

export type AttemptResult = {
  attemptId: string;
  mode: AttemptMode;
  number: number;
  correct: number;
  total: number;
  required: number;
  percent: number;
  passed: boolean;
  criticalFailed: number;
  expired: boolean;
  submittedAt: number;
  recommendations: Array<{ moduleKey: string; moduleTitle: string; missed: number; lessons: Array<{ contentId: string; title: string }> }>;
};

export type Attempt = {
  id: string;
  mode: AttemptMode;
  ownerKey: string;
  number: number;
  config: AssessmentConfig;
  questions: AttemptQuestion[];
  answers: Record<string, string>;
  flagged: string[];
  startedAt: number;
  expiresAt: number;
  result: AttemptResult | null;
};

export type AttemptView = {
  id: string;
  mode: AttemptMode;
  number: number;
  expiresAt: number;
  serverNow: number;
  required: number;
  questions: Array<{ id: string; text: string; options: Array<{ id: string; label: string }> }>;
  answers: Record<string, string>;
  flagged: string[];
};

export class ExamError extends Error {}

export function requiredCorrect(config: Pick<AssessmentConfig, "questionCount" | "passMarkPercent">) {
  return Math.ceil((config.questionCount * config.passMarkPercent) / 100);
}

export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/** Practice questions are known to learners, so neither mode draws them. Official exams need approval. */
export function examPool(questions: BankQuestion[], mode: AttemptMode) {
  return questions.filter((q) => !q.practice && (mode === "simulation" || q.status === "approved"));
}

export function examProblems(questions: BankQuestion[], config: AssessmentConfig, mode: AttemptMode): string[] {
  const pool = examPool(questions, mode);
  const problems: string[] = [];
  const label = mode === "official" ? "approved exam questions" : "exam questions";
  if (pool.length < config.questionCount) problems.push(`${pool.length} of ${config.questionCount} ${label} are available.`);
  const critical = pool.filter((q) => q.critical).length;
  if (critical < config.criticalCount) problems.push(`${critical} of ${config.criticalCount} critical ${label} are available.`);
  return problems;
}

export function selectQuestions(questions: BankQuestion[], config: AssessmentConfig, mode: AttemptMode, random: () => number): BankQuestion[] {
  const problems = examProblems(questions, config, mode);
  if (problems.length) throw new ExamError(problems.join(" "));
  const pool = examPool(questions, mode);
  const ordered = config.randomiseQuestions ? shuffle(pool, random) : pool;
  const chosen = ordered.filter((q) => q.critical).slice(0, config.criticalCount);
  const taken = new Set(chosen.map((q) => q.id));
  const rest = ordered.filter((q) => !taken.has(q.id));
  if (config.balanceModules) {
    const groups = new Map<string, BankQuestion[]>();
    for (const q of rest) groups.set(q.moduleKey, [...(groups.get(q.moduleKey) ?? []), q]);
    const counts = new Map<string, number>();
    for (const q of chosen) counts.set(q.moduleKey, (counts.get(q.moduleKey) ?? 0) + 1);
    const keys = config.randomiseQuestions ? shuffle([...groups.keys()], random) : [...groups.keys()];
    while (chosen.length < config.questionCount) {
      const key = keys.filter((k) => groups.get(k)!.length).reduce((best, k) => ((counts.get(k) ?? 0) < (counts.get(best) ?? 0) ? k : best));
      chosen.push(groups.get(key)!.shift()!);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  } else {
    chosen.push(...rest.slice(0, config.questionCount - chosen.length));
  }
  const final = config.randomiseQuestions ? shuffle(chosen, random) : chosen;
  return final.map((q) => ({ ...q, options: config.randomiseAnswers ? shuffle(q.options, random) : [...q.options] }));
}

export function retryBlock(history: Attempt[], config: AssessmentConfig, now: number): string | null {
  if (history.some((a) => a.result?.passed)) return "This assessment has already been passed.";
  if (history.length >= config.maxAttempts) return "No attempts remain.";
  const last = history[history.length - 1]?.result;
  if (last && now < last.submittedAt + config.retryDelayHours * 3_600_000) {
    return `A retry is available ${config.retryDelayHours} hours after the previous attempt.`;
  }
  return null;
}

export function scoreAttempt(attempt: Attempt, now: number, expired = false): AttemptResult {
  const total = attempt.questions.length;
  let correct = 0;
  let criticalFailed = 0;
  const missed = new Map<string, AttemptResult["recommendations"][number]>();
  for (const q of attempt.questions) {
    if (attempt.answers[q.id] === q.correctOptionId) {
      correct += 1;
      continue;
    }
    if (q.critical) criticalFailed += 1;
    const entry = missed.get(q.moduleKey) ?? { moduleKey: q.moduleKey, moduleTitle: q.moduleTitle, missed: 0, lessons: [] };
    entry.missed += 1;
    if (q.lessonTitle && !entry.lessons.some((l) => l.contentId === q.lessonContentId)) entry.lessons.push({ contentId: q.lessonContentId, title: q.lessonTitle });
    missed.set(q.moduleKey, entry);
  }
  const required = requiredCorrect({ questionCount: total, passMarkPercent: attempt.config.passMarkPercent });
  return {
    attemptId: attempt.id,
    mode: attempt.mode,
    number: attempt.number,
    correct,
    total,
    required,
    percent: total ? Math.round((correct / total) * 1000) / 10 : 0,
    passed: total > 0 && correct >= required && !(attempt.config.requireAllCritical && criticalFailed > 0),
    criticalFailed,
    expired,
    submittedAt: expired ? attempt.expiresAt : now,
    recommendations: [...missed.values()].sort((a, b) => b.missed - a.missed),
  };
}

export function attemptView(attempt: Attempt, now: number): AttemptView {
  return {
    id: attempt.id,
    mode: attempt.mode,
    number: attempt.number,
    expiresAt: attempt.expiresAt,
    serverNow: now,
    required: requiredCorrect({ questionCount: attempt.questions.length, passMarkPercent: attempt.config.passMarkPercent }),
    questions: attempt.questions.map((q) => ({ id: q.id, text: q.text, options: q.options.map(({ id, label }) => ({ id, label })) })),
    answers: { ...attempt.answers },
    flagged: [...attempt.flagged],
  };
}

/** In-memory attempt ledger for one learner or one admin simulation session. */
export class AttemptLedger {
  attempts: Attempt[] = [];

  constructor(readonly mode: AttemptMode, readonly ownerKey: string) {}

  private expire(now: number) {
    for (const a of this.attempts) if (!a.result && now >= a.expiresAt) a.result = scoreAttempt(a, now, true);
  }

  private find(id: unknown) {
    const attempt = this.attempts.find((a) => a.id === id);
    if (!attempt) throw new ExamError("This attempt is no longer available. Please start again.");
    return attempt;
  }

  history(now: number): AttemptResult[] {
    this.expire(now);
    return this.attempts.flatMap((a) => (a.result ? [a.result] : []));
  }

  active(now: number) {
    this.expire(now);
    return this.attempts.find((a) => !a.result) ?? null;
  }

  /** Resumes an interrupted attempt instead of opening a second one. */
  start(id: string, questions: BankQuestion[], config: AssessmentConfig, now: number, seed: number): Attempt {
    const open = this.active(now);
    if (open) return open;
    if (this.mode === "official") {
      const block = retryBlock(this.attempts, config, now);
      if (block) throw new ExamError(block);
    }
    const attempt: Attempt = {
      id, mode: this.mode, ownerKey: this.ownerKey, number: this.attempts.length + 1, config: { ...config },
      questions: selectQuestions(questions, config, this.mode, seededRandom(seed)),
      answers: {}, flagged: [], startedAt: now, expiresAt: now + config.timeLimitMinutes * 60_000, result: null,
    };
    this.attempts.push(attempt);
    return attempt;
  }

  answer(id: unknown, questionId: unknown, optionId: unknown, flagged: unknown, now: number) {
    const attempt = this.find(id);
    this.expire(now);
    if (attempt.result) throw new ExamError("This attempt has ended.");
    const q = attempt.questions.find((item) => item.id === questionId);
    if (!q) throw new ExamError("Unknown question.");
    if (optionId != null) {
      if (typeof optionId !== "string" || !q.options.some((o) => o.id === optionId)) throw new ExamError("Unknown answer.");
      attempt.answers[q.id] = optionId;
    }
    if (typeof flagged === "boolean") {
      attempt.flagged = attempt.flagged.filter((f) => f !== q.id);
      if (flagged) attempt.flagged.push(q.id);
    }
    return attempt;
  }

  /** Idempotent: a repeated submission returns the first result. */
  submit(id: unknown, now: number): AttemptResult {
    const attempt = this.find(id);
    this.expire(now);
    attempt.result ??= scoreAttempt(attempt, now);
    return attempt.result;
  }

  /** Admin simulation shortcut. */
  simulate(id: unknown, outcome: "pass" | "fail", now: number): AttemptResult {
    if (this.mode !== "simulation") throw new ExamError("Only simulations can be filled automatically.");
    const attempt = this.find(id);
    this.expire(now);
    if (attempt.result) return attempt.result;
    const required = requiredCorrect({ questionCount: attempt.questions.length, passMarkPercent: attempt.config.passMarkPercent });
    const keep = outcome === "pass" ? attempt.questions.length : Math.max(0, required - 1);
    const order = [...attempt.questions].sort((a, b) => Number(b.critical) - Number(a.critical));
    order.forEach((q, i) => {
      attempt.answers[q.id] = i < keep ? q.correctOptionId : q.options.find((o) => o.id !== q.correctOptionId)!.id;
    });
    return this.submit(id, now);
  }
}
