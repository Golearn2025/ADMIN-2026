"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, CircleX, Flag } from "lucide-react";
import { requiredCorrect, type AttemptResult, type AttemptView } from "@/lib/academy/programme/exam";
import type { AssessmentConfig } from "@/lib/academy/programme/types";
import { AcademyAnswerOption } from "@/components/academy/chauffeur/AcademyAnswerOption";
import { AcademyPrimaryButton } from "@/components/academy/chauffeur/AcademyPrimaryButton";
import { AcademyProgress } from "@/components/academy/chauffeur/AcademyProgress";

export type ExamReply = { attempt?: AttemptView | null; history?: AttemptResult[]; result?: AttemptResult };
export type ExamState = {
  attempt: AttemptView | null; history: AttemptResult[]; result: AttemptResult | null; error: string | null; busy: boolean;
  call: (action: string, extra?: Record<string, unknown>) => Promise<ExamReply | null>;
  update: (questionId: string, patch: { optionId?: string; flagged?: boolean }) => void;
  clear: () => void;
};

/** Client side of an exam. It never holds answer keys; the server scores. */
export function useExam(send: (body: Record<string, unknown>) => Promise<ExamReply>, enabled: boolean): ExamState {
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [history, setHistory] = useState<AttemptResult[]>([]);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const lock = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  const call = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    if (lock.current) return null;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await queue.current;
      const reply = await sendRef.current({ action, ...extra });
      // Convert the server deadline to the local clock.
      setAttempt(reply.attempt ? { ...reply.attempt, expiresAt: Date.now() + (reply.attempt.expiresAt - reply.attempt.serverNow) } : null);
      setHistory(reply.history ?? []);
      setResult(reply.result ?? null);
      return reply;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => { if (enabled) void call("state"); }, [enabled, call]);

  const update: ExamState["update"] = (questionId, patch) => {
    if (!attempt) return;
    const id = attempt.id;
    setAttempt((a) => a && {
      ...a,
      answers: patch.optionId ? { ...a.answers, [questionId]: patch.optionId } : a.answers,
      flagged: patch.flagged === undefined ? a.flagged : patch.flagged ? [...a.flagged, questionId] : a.flagged.filter((f) => f !== questionId),
    });
    queue.current = queue.current.then(() => sendRef.current({ action: "answer", attemptId: id, questionId, ...patch })).catch((e: Error) => setError(e.message));
  };
  return { attempt, history, result, error, busy, call, update, clear: () => setResult(null) };
}

function Timer({ until, onEnd }: { until: number; onEnd: () => void }) {
  const [left, setLeft] = useState(() => Math.max(0, until - Date.now()));
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const t = setInterval(() => {
      const ms = Math.max(0, until - Date.now());
      setLeft(ms);
      if (!ms) { clearInterval(t); end.current(); }
    }, 1000);
    return () => clearInterval(t);
  }, [until]);
  const s = Math.ceil(left / 1000);
  return <span className="vl-timer" role="timer" aria-label="Time remaining">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

function Running({ exam, attempt }: { exam: ExamState; attempt: AttemptView }) {
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<"question" | "review" | "confirm">("question");
  const qs = attempt.questions;
  const q = qs[i];
  const answered = qs.filter((x) => attempt.answers[x.id]).length;
  const open = qs.length - answered;
  const flagged = attempt.flagged.includes(q.id);
  const submit = () => void exam.call("submit", { attemptId: attempt.id });
  const go = (n: number) => { setI(n); setMode("question"); };
  return (
    <section className="vl-exam">
      <div className="vl-exam-bar"><strong>{mode === "question" ? `Question ${i + 1} of ${qs.length}` : "Review your answers"}</strong><Timer until={attempt.expiresAt} onEnd={submit} /></div>
      <AcademyProgress percent={Math.round((answered / qs.length) * 100)} label={`${answered} of ${qs.length} answered`} />
      {mode === "question" ? (
        <>
          <p className="academy-c-prompt">{q.text}</p>
          <div className="academy-c-answers">{q.options.map((o) => <AcademyAnswerOption key={o.id} label={o.label} selected={attempt.answers[q.id] === o.id} onSelect={() => exam.update(q.id, { optionId: o.id })} />)}</div>
          <button type="button" className="vl-secondary" aria-pressed={flagged} onClick={() => exam.update(q.id, { flagged: !flagged })}><Flag size={16} aria-hidden /> {flagged ? "Flagged for review" : "Flag for review"}</button>
          <div className="vl-pair">
            <button type="button" className="vl-secondary" disabled={i === 0} onClick={() => go(i - 1)}>Previous</button>
            {i < qs.length - 1 ? <AcademyPrimaryButton onClick={() => go(i + 1)}>Next</AcademyPrimaryButton> : <AcademyPrimaryButton onClick={() => setMode("review")}>Review</AcademyPrimaryButton>}
          </div>
          <button type="button" className="vl-link" onClick={() => setMode("review")}>All questions</button>
        </>
      ) : (
        <>
          <p>{open} unanswered · {attempt.flagged.length} flagged</p>
          <div className="vl-qgrid">
            {qs.map((x, n) => (
              <button key={x.id} type="button" data-answered={Boolean(attempt.answers[x.id])} data-flagged={attempt.flagged.includes(x.id)}
                aria-label={`Question ${n + 1}, ${attempt.answers[x.id] ? "answered" : "unanswered"}${attempt.flagged.includes(x.id) ? ", flagged" : ""}`} onClick={() => go(n)}>{n + 1}</button>
            ))}
          </div>
          {open ? <button type="button" className="vl-secondary" onClick={() => go(qs.findIndex((x) => !attempt.answers[x.id]))}>Go to first unanswered</button> : null}
          {mode === "confirm" ? (
            <div className="vl-box" role="alertdialog" aria-label="Confirm submission">
              <strong>Submit your assessment?</strong>
              <p>{open ? `${open} unanswered questions will be marked incorrect. ` : ""}You cannot change your answers afterwards.</p>
              <div className="vl-pair">
                <button type="button" className="vl-secondary" disabled={exam.busy} onClick={() => setMode("review")}>Keep working</button>
                <AcademyPrimaryButton loading={exam.busy} onClick={submit}>Yes, submit</AcademyPrimaryButton>
              </div>
            </div>
          ) : <AcademyPrimaryButton onClick={() => setMode("confirm")}>Submit assessment</AcademyPrimaryButton>}
        </>
      )}
    </section>
  );
}

export function ExamPlayer({ exam, config, onLesson, onCertificate }: { exam: ExamState; config: AssessmentConfig; onLesson: (contentId: string) => void; onCertificate?: () => void }) {
  const r = exam.result;
  const start = () => exam.call("start");
  return (
    <div className="vl-stack">
      <p className="vl-sim">Admin simulation · no official record is created</p>
      {exam.error ? <div className="vl-box" role="alert"><p>{exam.error}</p><AcademyButton className="vl-link" onClick={() => exam.call("state")}>Reload</AcademyButton></div> : null}
      {exam.attempt ? <Running key={exam.attempt.id} exam={exam} attempt={exam.attempt} /> : r ? (
        <>
          <section className={`academy-c-feedback ${r.passed ? "is-correct" : "is-review"}`} role="status">
            {r.passed ? <CircleCheck size={32} aria-hidden /> : <CircleX size={32} aria-hidden />}
            <h2>{r.passed ? "You passed" : "Not passed this time"}</h2>
            <p className="vl-score">{r.correct} / {r.total} <small>({r.percent}%)</small></p>
            <p>{r.required} correct answers are needed to pass.{r.expired ? " Time ran out, so your saved answers were marked." : ""}</p>
            {r.criticalFailed && config.requireAllCritical ? <p>{r.criticalFailed} essential safety or confidentiality {r.criticalFailed === 1 ? "question was" : "questions were"} missed. All of these must be correct.</p> : null}
          </section>
          {r.passed && onCertificate ? <AcademyPrimaryButton onClick={onCertificate}>View certificate</AcademyPrimaryButton> : null}
          {r.recommendations.length ? (
            <section>
              <h2>Recommended review</h2>
              {r.recommendations.map((m) => (
                <div key={m.moduleKey} className="vl-box">
                  <strong>{m.moduleTitle}</strong> <span className="vl-muted">· {m.missed} missed</span>
                  {m.lessons.map((l) => <button key={l.contentId} type="button" className="vl-link" onClick={() => onLesson(l.contentId)}>{l.title}</button>)}
                </div>
              ))}
            </section>
          ) : null}
          {r.passed ? <AcademyButton className="vl-secondary" disabled={exam.busy} onClick={start}>Run another simulation</AcademyButton> : <AcademyPrimaryButton loading={exam.busy} onClick={start}>Try again</AcademyPrimaryButton>}
        </>
      ) : (
        <>
          <dl className="vl-facts">
            <div><dt>Questions</dt><dd>{config.questionCount}</dd></div>
            <div><dt>To pass</dt><dd>{requiredCorrect(config)} ({config.passMarkPercent}%)</dd></div>
            <div><dt>Time</dt><dd>{config.timeLimitMinutes} min</dd></div>
            <div><dt>Attempts</dt><dd>{config.maxAttempts}</dd></div>
          </dl>
          {config.requireAllCritical && config.criticalCount ? <p className="vl-box">Some questions cover essential safety and confidentiality. You must answer all of them correctly.</p> : null}
          <AcademyPrimaryButton loading={exam.busy} onClick={start}>Start assessment</AcademyPrimaryButton>
        </>
      )}
      {!exam.attempt && exam.history.length ? (
        <section>
          <h2>Attempt history</h2>
          <ul className="vl-history">{[...exam.history].reverse().map((h) => <li key={h.attemptId}><span>Attempt {h.number}</span><span>{h.correct}/{h.total}</span><strong>{h.passed ? "Passed" : "Failed"}</strong></li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
