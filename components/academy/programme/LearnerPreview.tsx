"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { evaluateLessonAnswer } from "@/lib/academy/assessment";
import { sampleCertificate } from "@/lib/academy/programme/certificates";
import { allLessons, assessmentLesson, certificateLesson, formatMinutes, toPreviewLesson, type Workspace, type WorkspaceLesson } from "@/lib/academy/programme/workspace";
import { isProgrammeTemplate } from "@/lib/academy/templates";
import { AcademyDevicePreview, type AcademyPreviewDevice } from "@/components/academy/admin/AcademyDevicePreview";
import { ACADEMY_PRESENTATION, AcademyPhoto } from "@/components/academy/admin/AcademyMedia";
import { AcademyHeader } from "@/components/academy/chauffeur/AcademyHeader";
import { AcademyHeroImage } from "@/components/academy/chauffeur/AcademyHeroImage";
import { AcademyLearnerNav, type AcademyLearnerTab } from "@/components/academy/chauffeur/AcademyLearnerNav";
import { AcademyLessonPlayer } from "@/components/academy/chauffeur/AcademyLessonPlayer";
import { AcademyLessonRow } from "@/components/academy/chauffeur/AcademyLessonRow";
import { AcademyPrimaryButton } from "@/components/academy/chauffeur/AcademyPrimaryButton";
import { AcademyProgress } from "@/components/academy/chauffeur/AcademyProgress";
import { BadgeGrid, CertificateView } from "./CertificateView";
import { api, DeviceSwitch, downloadCertificate, request, versionQuery } from "./client";
import { ExamPlayer, useExam, type ExamReply } from "./ExamPlayer";

type Screen = { at: "home" | "courses" | "awards" } | { at: "lesson"; id: string } | { at: "module"; id: string };

const newSession = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** End-to-end chauffeur preview. Progress lives in this browser tab only. */
export function LearnerPreview({ w, go }: { w: Workspace; go?: string | null }) {
  const lessons = allLessons(w);
  const learning = lessons.filter((l) => !isProgrammeTemplate(l.template));
  const examLesson = assessmentLesson(w);
  const certLesson = certificateLesson(w);
  const config = examLesson?.content.assessment?.config;
  const settings = certLesson?.content.certificate;
  const versionId = versionQuery(w);
  const key = `academy-preview:${w.courseId}:${w.source}${versionId ? `:${versionId}` : ""}`;
  const [device, setDevice] = useState<AcademyPreviewDevice>("phone");
  const [done, setDone] = useState<string[]>([]);
  const [session, setSession] = useState("");
  const [peekCert, setPeekCert] = useState(false);
  const [now] = useState(() => new Date().toISOString());
  const [pdfError, setPdfError] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const initial = (): Screen => {
    const id = go === "exam" ? examLesson?.id : go === "certificate" ? certLesson?.id : go === "lesson" ? lessons[0]?.id : lessons.find((l) => l.id === go || l.contentId === go)?.id;
    return id ? { at: "lesson", id } : { at: "home" };
  };
  const [screen, setScreen] = useState<Screen>(initial);

  useEffect(() => {
    let saved: { done?: string[]; session?: string } = {};
    try { saved = JSON.parse(sessionStorage.getItem(key) ?? "{}"); } catch { /* start fresh */ }
    setDone(Array.isArray(saved.done) ? saved.done : []);
    setSession(saved.session ?? newSession());
  }, [key]);
  useEffect(() => {
    if (session) try { sessionStorage.setItem(key, JSON.stringify({ done, session })); } catch { /* storage unavailable */ }
  }, [key, done, session]);
  useEffect(() => { frame.current?.querySelector(".academy-device-screen")?.scrollTo({ top: 0 }); }, [screen]);

  const send = useCallback((body: Record<string, unknown>) => request<ExamReply>(api(w.courseId, "/simulation"), { ...body, session, source: w.source, versionId }), [w.courseId, w.source, session, versionId]);
  const exam = useExam(send, Boolean(session && config));
  const passed = exam.history.some((h) => h.passed);

  const isDone = (l: WorkspaceLesson) => (isProgrammeTemplate(l.template) ? passed : done.includes(l.id));
  const count = learning.filter(isDone).length;
  const percent = learning.length ? Math.round((count / learning.length) * 100) : 0;
  const next = learning.find((l) => !isDone(l)) ?? (!passed ? examLesson : certLesson) ?? null;
  const open = (id: string) => { setPeekCert(false); setScreen({ at: "lesson", id }); };
  const nav = (at: AcademyLearnerTab) => setScreen({ at });
  const status = (l: WorkspaceLesson) => (isDone(l) ? "completed" : "not_started");
  const row = (l: WorkspaceLesson) => <AcademyLessonRow key={l.id} title={l.title} minutes={l.minutes} status={status(l)} onClick={() => open(l.id)} />;
  const cover = w.cover?.src ? <AcademyHeroImage media={w.cover} /> : <figure className="academy-c-hero academy-photo-frame"><AcademyPhoto {...ACADEMY_PRESENTATION.foundation} /></figure>;
  const progress = <AcademyProgress percent={percent} label={`${count} of ${learning.length} lessons · ${percent}% complete`} />;
  const cta = next ? <AcademyPrimaryButton onClick={() => open(next.id)}>{next === examLesson ? "Go to final assessment" : next === certLesson ? "View certificate" : count ? "Continue learning" : "Start course"}</AcademyPrimaryButton> : null;

  const certificate = settings ? (
    <div className="vl-stack">
      <CertificateView c={sampleCertificate(settings, now)} />
      <AcademyButton className="vl-secondary" onClick={() => { setPdfError(null); return downloadCertificate(w).catch((e: Error) => setPdfError(e.message)); }}>Download sample PDF</AcademyButton>
      {pdfError ? <p role="alert">{pdfError}</p> : null}
    </div>
  ) : null;

  function complete(l: WorkspaceLesson) {
    const updated = done.includes(l.id) ? done : [...done, l.id];
    setDone(updated);
    const mod = w.modules.find((m) => m.lessons.includes(l))!;
    if (!done.includes(l.id) && mod.lessons.every((x) => updated.includes(x.id))) return setScreen({ at: "module", id: mod.id });
    const after = lessons[lessons.indexOf(l) + 1];
    if (after) open(after.id); else nav("courses");
  }

  async function simulate(outcome: "pass" | "fail") {
    if (!examLesson) return;
    open(examLesson.id);
    await exam.call(outcome);
  }

  async function reset() {
    setDone([]);
    setPeekCert(false);
    nav("home");
    if (config) await exam.call("reset");
  }

  const shell = (tab: AcademyLearnerTab, children: ReactNode) => (
    <div className="academy-c academy-c-phone"><div className="academy-c-shell vl-stack"><AcademyHeader variant="home" />{children}</div><AcademyLearnerNav tab={tab} onTab={nav} /></div>
  );

  let body: ReactNode;
  const current = screen.at === "lesson" ? lessons.find((l) => l.id === screen.id) : undefined;
  if (current) {
    const special = isProgrammeTemplate(current.template);
    const view = toPreviewLesson(w, current);
    const hideIntro = (current === examLesson && (exam.attempt || exam.result)) || (current === certLesson && (passed || peekCert));
    body = (
      <AcademyLessonPlayer key={current.id} lesson={hideIntro ? { ...view, statement: null, body: null, objective: undefined, instructions: [] } : view} exitLabel="Exit" hideContinue={special}
        onBack={() => nav("courses")} onExit={() => nav("home")}
        onSubmitAnswer={(id) => evaluateLessonAnswer(current.content, id)} onComplete={() => complete(current)}>
        {current === examLesson && config ? (
          <>
            {count < learning.length && !exam.attempt && !exam.result ? <p className="vl-box">Learners unlock this after finishing every lesson. In preview you can start now.</p> : null}
            <ExamPlayer exam={exam} config={config} onLesson={(cid) => { const l = lessons.find((x) => x.contentId === cid); if (l) open(l.id); }} onCertificate={certLesson ? () => open(certLesson.id) : undefined} />
          </>
        ) : null}
        {current === certLesson ? (passed || peekCert ? certificate : <p className="vl-box">Your certificate unlocks when you pass the final assessment.</p>) : null}
      </AcademyLessonPlayer>
    );
  } else if (screen.at === "module") {
    const mod = w.modules.find((m) => m.id === screen.id)!;
    body = (
      <div className="academy-c academy-c-phone academy-fade-in"><div className="academy-c-shell vl-stack vl-center">
        <AcademyHeader variant="home" />
        <CircleCheck size={56} strokeWidth={1.4} color="#967232" aria-hidden />
        <p className="kicker">Module complete</p>
        <h1>{mod.title}</h1>
        {progress}
        {cta}
        <button type="button" className="vl-secondary" onClick={() => nav("courses")}>Back to curriculum</button>
      </div></div>
    );
  } else if (screen.at === "courses") {
    body = shell("courses", <>
      <p className="kicker">Course overview</p>
      <h1>{w.title}</h1>
      {cover}
      {w.description ? <p className="support">{w.description}</p> : null}
      <dl className="vl-facts"><div><dt>Modules</dt><dd>{w.modules.length}</dd></div><div><dt>Lessons</dt><dd>{learning.length}</dd></div><div><dt>Duration</dt><dd>{formatMinutes(lessons.reduce((s, l) => s + l.minutes, 0))}</dd></div></dl>
      {progress}{cta}
      <h2>Curriculum</h2>
      {w.modules.map((m, i) => (
        <details key={m.id} className="vl-module" open={m.lessons.some((l) => l === next) || undefined}>
          <summary><span>{i + 1}</span><strong>{m.title}</strong><small>{m.lessons.filter(isDone).length}/{m.lessons.length}</small></summary>
          {m.summary ? <p className="vl-muted">{m.summary}</p> : null}
          {m.lessons.map(row)}
        </details>
      ))}
    </>);
  } else if (screen.at === "awards") {
    body = shell("awards", <>
      <h1>My awards</h1>
      {passed ? certificate : <p className="vl-box">Pass the final assessment to earn your Certificate of Completion.</p>}
      <h2>Badges</h2>
      <BadgeGrid earned={[...(learning.length && count === learning.length ? ["foundation-completed"] : []), ...(passed ? ["academy-certified"] : [])]} />
    </>);
  } else {
    body = shell("home", <>
      <h1>My Academy</h1>
      {cover}
      <h2 className="academy-c-course-name">{w.title}</h2>
      {lessons.length ? <>{progress}{cta}</> : <p className="support">This course has no lessons yet.</p>}
      {next ? <section><h2>Up next</h2>{row(next)}</section> : null}
      <button type="button" className="vl-secondary" onClick={() => nav("courses")}>View course overview</button>
    </>);
  }

  return (
    <div className="ap-stack">
      <div className="academy-studio-card ap-controls">
        <DeviceSwitch device={device} onChange={setDevice} />
        <select className="academy-input academy-input-auto ap-jump" aria-label="Jump to module or lesson" value={current?.id ?? ""} onChange={(e) => e.target.value && open(e.target.value)}>
          <option value="">Jump to a module or lesson…</option>
          {w.modules.map((m, i) => <optgroup key={m.id} label={`${i + 1}. ${m.title}`}>{m.lessons.map((l, j) => <option key={l.id} value={l.id}>{i + 1}.{j + 1} {l.title}</option>)}</optgroup>)}
        </select>
        <div className="academy-actions">
          <button type="button" className="academy-outline-btn" disabled={!lessons.length} onClick={() => open(lessons[0].id)}>Start</button>
          <button type="button" className="academy-outline-btn" onClick={() => setDone(learning.map((l) => l.id))}>Complete all lessons</button>
          {config ? <>
            <AcademyButton className="academy-outline-btn" disabled={exam.busy || !session} onClick={() => simulate("pass")}>Simulate pass</AcademyButton>
            <AcademyButton className="academy-outline-btn" disabled={exam.busy || !session} onClick={() => simulate("fail")}>Simulate fail</AcademyButton>
          </> : null}
          {certLesson ? <button type="button" className="academy-outline-btn" onClick={() => { setPeekCert(true); setScreen({ at: "lesson", id: certLesson.id }); }}>Sample certificate</button> : null}
          <AcademyButton className="academy-ghost-btn" onClick={() => reset()}>Reset</AcademyButton>
        </div>
      </div>
      <p className="academy-hint ap-center">Preview only. Progress stays in this browser tab and no learner records are created.</p>
      <div className="academy-device-single vl-frame" ref={frame}><AcademyDevicePreview device={device} active>{body}</AcademyDevicePreview></div>
    </div>
  );
}
