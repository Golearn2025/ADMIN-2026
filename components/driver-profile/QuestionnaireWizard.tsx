"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProfileSpinner } from "@/components/driver-profile/ProfileSpinner";
import { LanguageFields } from "@/components/driver-profile/questionnaire/LanguageFields";
import { RankingEditor } from "@/components/driver-profile/questionnaire/RankingEditor";
import { RatesEditor } from "@/components/driver-profile/questionnaire/RatesEditor";
import { RatingGroup } from "@/components/driver-profile/questionnaire/RatingGroup";
import { ReviewPanel } from "@/components/driver-profile/questionnaire/ReviewPanel";
import { SelectionCards } from "@/components/driver-profile/questionnaire/SelectionCards";
import { getQuestion } from "@/lib/chauffeur-profile/questionnaire/questions";
import {
  completionPercent,
  emptyAnswers,
  isQuestionComplete,
  normalisePostcodeDistrict,
  validateDraft,
  validateSubmission,
} from "@/lib/chauffeur-profile/questionnaire/validation";
import type { QuestionnaireAnswers, VehicleCategoryOption } from "@/lib/chauffeur-profile/questionnaire/types";

type SaveState = "idle" | "saving" | "saved" | "error";

function toggleValue(values: string[], id: string, exclusiveIds: string[], max?: number) {
  if (values.includes(id)) return values.filter((value) => value !== id);
  if (exclusiveIds.includes(id)) return [id];
  const next = values.filter((value) => !exclusiveIds.includes(value));
  if (max && next.length >= max) return next;
  return [...next, id];
}

export function QuestionnaireWizard() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(emptyAnswers());
  const [step, setStep] = useState(1);
  const [review, setReview] = useState(false);
  const [editingFromReview, setEditingFromReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<VehicleCategoryOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const revisionRef = useRef(0);
  const saveTimer = useRef<number | null>(null);
  const retryTimer = useRef<number | null>(null);
  const latestAnswers = useRef(answers);
  const saveInFlight = useRef(false);
  const pendingAfterFlight = useRef<QuestionnaireAnswers | null>(null);

  const question = getQuestion(step);
  const progress = completionPercent(answers);

  useEffect(() => {
    latestAnswers.current = answers;
  }, [answers]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [sessionResponse, categoryResponse] = await Promise.all([
        fetch("/api/driver-profile/session"),
        fetch("/api/driver-profile/categories"),
      ]);
      if (cancelled) return;
      if (sessionResponse.status === 401) {
        const data = (await sessionResponse.json()) as { reason?: string };
        router.replace(
          data.reason === "expired" ? "/driver-profile/session-expired" : "/driver-profile/unavailable"
        );
        return;
      }
      const session = (await sessionResponse.json()) as { answers?: QuestionnaireAnswers };
      const categoryData = (await categoryResponse.json()) as { categories?: VehicleCategoryOption[] };
      const loaded = validateDraft(session.answers ?? {}).answers;
      revisionRef.current = loaded.revision || 0;
      setAnswers(loaded);
      setStep(loaded.currentQuestion || 1);
      setReview(Boolean(loaded.reviewMode));
      setCategories(categoryData.categories ?? []);
      setReady(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function persist(next: QuestionnaireAnswers, attempt = 0): Promise<boolean> {
    if (saveInFlight.current) {
      pendingAfterFlight.current = next;
      return false;
    }
    saveInFlight.current = true;
    const revision = revisionRef.current + 1;
    setSaveState("saving");
    try {
      const response = await fetch("/api/driver-profile/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { ...next, revision }, revision }),
      });
      if (response.status === 401) {
        const data = (await response.json()) as { reason?: string };
        router.replace(
          data.reason === "expired" ? "/driver-profile/session-expired" : "/driver-profile/unavailable"
        );
        return false;
      }
      if (response.status === 409) {
        const sessionResponse = await fetch("/api/driver-profile/session");
        if (sessionResponse.ok) {
          const session = (await sessionResponse.json()) as { answers?: QuestionnaireAnswers };
          const loaded = validateDraft(session.answers ?? {}).answers;
          revisionRef.current = loaded.revision || revisionRef.current;
          setAnswers(loaded);
        }
        setSaveState("error");
        return false;
      }
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("Retry-After") || "2");
        if (attempt < 3) {
          if (retryTimer.current) window.clearTimeout(retryTimer.current);
          retryTimer.current = window.setTimeout(() => {
            void persist(latestAnswers.current, attempt + 1);
          }, Math.max(1000, retryAfter * 1000));
          setSaveState("saving");
          return false;
        }
        setSaveState("error");
        return false;
      }
      if (!response.ok) {
        setSaveState("error");
        return false;
      }
      const data = (await response.json()) as { revision?: number };
      revisionRef.current = data.revision ?? revision;
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("error");
      return false;
    } finally {
      saveInFlight.current = false;
      const queued = pendingAfterFlight.current;
      pendingAfterFlight.current = null;
      if (queued) {
        scheduleSave(queued);
      }
    }
  }

  function scheduleSave(next: QuestionnaireAnswers) {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaveState("saving");
    // Longer debounce while typing free-text so we do not flood the API.
    saveTimer.current = window.setTimeout(() => {
      void persist(next);
    }, 900);
  }

  function updateAnswers(patch: Partial<QuestionnaireAnswers>) {
    setAnswers((current) => {
      const next = { ...current, ...patch };
      scheduleSave(next);
      return next;
    });
  }

  function setQuestionValue(id: string, value: unknown) {
    updateAnswers({
      [id]: value,
      currentQuestion: step,
      reviewMode: review,
    } as Partial<QuestionnaireAnswers>);
  }

  const currentComplete = useMemo(() => {
    if (!question) return false;
    return isQuestionComplete(question, validateDraft(answers).answers);
  }, [answers, question]);

  async function goNext() {
    setError(null);
    if (!question) return;
    if (!currentComplete) {
      if (question.type === "text") {
        const length = (answers.q10?.text ?? "").trim().length;
        const minLength = question.minLength ?? 20;
        setError(
          length > 0 && length < minLength
            ? `You have written too little. Please write at least ${minLength} characters.`
            : `Please write at least ${minLength} characters before continuing.`
        );
        return;
      }
      setError("Please complete this question before continuing.");
      return;
    }
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setNavigating(true);
    const startedAt = Date.now();
    try {
      if (editingFromReview) {
        const next = { ...latestAnswers.current, currentQuestion: 20, reviewMode: true };
        setAnswers(next);
        await persist(next);
        setEditingFromReview(false);
        setReview(true);
        setStep(20);
        return;
      }
      if (step < 20) {
        const nextStep = step + 1;
        const next = { ...latestAnswers.current, currentQuestion: nextStep, reviewMode: false };
        setAnswers(next);
        await persist(next);
        setStep(nextStep);
        setReview(false);
        return;
      }
      const next = { ...latestAnswers.current, currentQuestion: 20, reviewMode: true };
      setAnswers(next);
      await persist(next);
      setReview(true);
    } finally {
      const remaining = 400 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
      setNavigating(false);
    }
  }

  async function goBack() {
    setError(null);
    setNavigating(true);
    const startedAt = Date.now();
    try {
      if (review) {
        setReview(false);
        setStep(20);
        updateAnswers({ currentQuestion: 20, reviewMode: false });
        return;
      }
      if (step === 1) {
        router.push("/driver-profile");
        return;
      }
      const previous = step - 1;
      setStep(previous);
      updateAnswers({ currentQuestion: previous, reviewMode: false });
    } finally {
      const remaining = 400 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
      setNavigating(false);
    }
  }

  async function submit() {
    setError(null);
    const validated = validateSubmission(latestAnswers.current);
    if (!validated.ok) {
      setError("Please complete every question before submitting.");
      return;
    }
    if (!confirmed) {
      setError("Please confirm that the information is accurate.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/driver-profile/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: validated.answers,
          completionPct: 100,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (response.ok) {
        router.replace("/driver-profile/confirmation");
        return;
      }
      if (response.status === 401) {
        const data = (await response.json()) as { reason?: string };
        router.replace(
          data.reason === "expired" ? "/driver-profile/session-expired" : "/driver-profile/unavailable"
        );
        return;
      }
      setError("Unable to submit the profile. Please review your answers and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!ready || !question) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <ProfileSpinner label="Preparing your private session. Please wait." />
      </div>
    );
  }

  const raw = ((answers as Record<string, unknown>)[question.id] ?? {}) as Record<string, unknown>;

  return (
    <div className="min-h-dvh px-4 pb-[calc(7.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pt-6">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-5 flex flex-col items-center text-center sm:mb-6">
          <img
            src="/api/driver-profile/logo"
            alt="Vantage Lane"
            className="h-14 w-auto max-w-[200px] object-contain sm:h-20"
          />
          <p className="mt-3 text-[10px] uppercase tracking-[0.18em] text-[#C9AD7F] sm:text-[11px] sm:tracking-[0.28em]">
            Chauffeur Professional Profile
          </p>
        </div>

        <div className="mb-5 space-y-3">
          <div className="flex flex-col gap-1 text-[11px] uppercase tracking-[0.14em] text-[#B5B5B5] sm:flex-row sm:items-center sm:justify-between sm:text-xs sm:tracking-[0.18em]">
            <span className="leading-5">{review ? "Review" : question.sectionLabel}</span>
            <span>{progress}% Complete</span>
          </div>
          <div className="progress-track rounded-full" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex flex-col gap-1 text-sm text-[#B5B5B5] sm:flex-row sm:items-center sm:justify-between">
            <span>
              {review ? "Review Your Professional Profile" : `Question ${String(step).padStart(2, "0")} of 20`}
            </span>
            <span aria-live="polite">
              {saveState === "saving" ? "Saving" : null}
              {saveState === "saved" ? "Saved" : null}
              {saveState === "error" ? "Save failed" : null}
            </span>
          </div>
        </div>

        <section className="luxury-card rounded-3xl px-4 py-5 sm:px-8 sm:py-8">
          {review ? (
            <ReviewPanel
              answers={answers}
              confirmed={confirmed}
              onConfirm={setConfirmed}
              onEdit={(number) => {
                setReview(false);
                setEditingFromReview(true);
                setStep(number);
                updateAnswers({ currentQuestion: number, reviewMode: false });
              }}
            />
          ) : (
            <div className="space-y-5">
              <h2
                className="text-[1.45rem] leading-snug text-[#F7F5F0] sm:text-3xl"
                style={{ fontFamily: "var(--font-profile-display), Georgia, serif" }}
              >
                {question.prompt}
              </h2>
              {question.supportingText ? (
                <p className="text-sm leading-6 text-[#B5B5B5]">{question.supportingText}</p>
              ) : null}
              {question.hint ? <p className="text-sm text-[#C9AD7F]/85">{question.hint}</p> : null}

              {question.type === "single" || question.type === "multiple" || question.type === "max_three" ? (
                <div className="space-y-3">
                  {question.type === "max_three" ? (
                    <p className="text-xs uppercase tracking-[0.16em] text-[#B5B5B5]">
                      {Array.isArray(raw.values) ? raw.values.length : 0} of 3 selected
                    </p>
                  ) : null}
                  <SelectionCards
                    options={question.options ?? []}
                    selectedIds={
                      question.type === "single"
                        ? typeof raw.value === "string"
                          ? [raw.value]
                          : []
                        : Array.isArray(raw.values)
                          ? (raw.values as string[])
                          : []
                    }
                    onToggle={(id) => {
                      if (question.type === "single") {
                        setQuestionValue(question.id, { value: id });
                        return;
                      }
                      const exclusive = (question.options ?? [])
                        .filter((item) => item.exclusive)
                        .map((item) => item.id);
                      const values = toggleValue(
                        Array.isArray(raw.values) ? (raw.values as string[]) : [],
                        id,
                        exclusive,
                        question.maxSelections
                      );
                      setQuestionValue(question.id, {
                        values,
                        other: values.includes("other") ? raw.other ?? "" : "",
                      });
                    }}
                  />
                  {Array.isArray(raw.values) && raw.values.includes("other") ? (
                    <input
                      className="luxury-input rounded-2xl px-4"
                      placeholder="Please specify"
                      value={typeof raw.other === "string" ? raw.other : ""}
                      onChange={(event) =>
                        setQuestionValue(question.id, { values: raw.values, other: event.target.value })
                      }
                    />
                  ) : null}
                </div>
              ) : null}

              {question.type === "languages" ? (
                <LanguageFields
                  languages={answers.q05?.languages ?? []}
                  onChange={(languages) => setQuestionValue("q05", { languages })}
                />
              ) : null}

              {question.type === "ratings" ? (
                <RatingGroup
                  categories={question.categories ?? []}
                  ratings={answers.q08?.ratings ?? {}}
                  onRate={(categoryId, rating) =>
                    setQuestionValue("q08", {
                      ratings: { ...(answers.q08?.ratings ?? {}), [categoryId]: rating },
                    })
                  }
                />
              ) : null}

              {question.type === "text" ? (
                <div>
                  <textarea
                    className="luxury-textarea rounded-2xl px-4 py-3"
                    maxLength={question.maxLength ?? 1500}
                    value={answers.q10?.text ?? ""}
                    onChange={(event) => setQuestionValue("q10", { text: event.target.value })}
                  />
                  <p className="mt-2 text-sm text-[#C9AD7F]/90">
                    Minimum {question.minLength ?? 20} characters.
                  </p>
                  {(answers.q10?.text ?? "").trim().length > 0 &&
                  (answers.q10?.text ?? "").trim().length < (question.minLength ?? 20) ? (
                    <p className="mt-2 text-sm text-[#E7C9C9]">
                      You have written too little. Please write at least {question.minLength ?? 20}{" "}
                      characters.
                    </p>
                  ) : null}
                  <p className="mt-2 text-right text-xs text-[#B5B5B5]">
                    {(answers.q10?.text ?? "").length} / {question.maxLength ?? 1500}
                  </p>
                </div>
              ) : null}

              {question.type === "location" ? (
                <div className="space-y-4">
                  <label className="block space-y-2">
                    <span className="text-xs uppercase tracking-[0.16em] text-[#C9AD7F]">Town / City</span>
                    <input
                      className="luxury-input rounded-2xl px-4"
                      value={answers.q11?.town ?? ""}
                      onChange={(event) =>
                        setQuestionValue("q11", { ...answers.q11, town: event.target.value })
                      }
                    />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-xs uppercase tracking-[0.16em] text-[#C9AD7F]">
                      Postcode District
                    </span>
                    <input
                      className="luxury-input rounded-2xl px-4"
                      placeholder="HA8 or TW6"
                      value={answers.q11?.postcodeDistrict ?? ""}
                      onChange={(event) =>
                        setQuestionValue("q11", {
                          ...answers.q11,
                          postcodeDistrict: event.target.value.toUpperCase(),
                        })
                      }
                      onBlur={(event) =>
                        setQuestionValue("q11", {
                          ...answers.q11,
                          postcodeDistrict: normalisePostcodeDistrict(event.target.value),
                        })
                      }
                    />
                  </label>
                </div>
              ) : null}

              {question.type === "rates" ? (
                <RatesEditor
                  fields={question.rateFields ?? []}
                  categories={categories}
                  value={answers.q17}
                  onChange={(value) => setQuestionValue("q17", value)}
                />
              ) : null}

              {question.type === "ranking" ? (
                <RankingEditor
                  options={question.options ?? []}
                  ranked={answers.q20?.ranked ?? []}
                  onChange={(ranked) => setQuestionValue("q20", { ranked })}
                />
              ) : null}
            </div>
          )}
          {error ? <p className="mt-5 text-sm text-[#E7C9C9]">{error}</p> : null}
        </section>
      </div>

      {navigating ? (
        <ProfileSpinner overlay label="Loading the next question. Please wait." />
      ) : null}

      <div className="sticky-nav fixed inset-x-0 bottom-0 border-t border-[#C9AD7F]/15 bg-[#090909]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-2xl gap-3">
          <button
            type="button"
            className="ghost-button flex-1 rounded-full px-3 text-xs uppercase sm:px-4"
            disabled={navigating}
            onClick={() => void goBack()}
          >
            Back
          </button>
          {review ? (
            <button
              type="button"
              className="luxury-button min-h-12 flex-[1.4] rounded-full px-3 text-center text-xs font-medium uppercase leading-4 sm:px-4"
              disabled={submitting}
              onClick={() => void submit()}
            >
              {submitting ? (
                "Submitting"
              ) : (
                <>
                  <span className="sm:hidden">Submit</span>
                  <span className="hidden sm:inline">Submit Professional Profile</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              className="luxury-button flex-[1.4] rounded-full px-3 text-xs font-medium uppercase sm:px-4"
              disabled={navigating}
              onClick={() => void goNext()}
            >
              {editingFromReview ? "Return to review" : "Continue"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
