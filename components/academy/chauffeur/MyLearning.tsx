"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { AcademyButton } from "@/components/academy/AcademySpinner";
import type { CourseProgressView, PracticeFeedbackView } from "@/lib/academy/contracts";
import type { EnrolmentView } from "@/lib/academy/learning";
import { formatMinutes } from "@/lib/academy/programme/workspace";
import type { LearnerCompletion, LearnerCourse, LearnerLesson } from "@/lib/academy/services/learning";
import { AcademyHeader } from "./AcademyHeader";
import { AcademyHeroImage } from "./AcademyHeroImage";
import { AcademyLessonPlayer } from "./AcademyLessonPlayer";
import { AcademyLessonRow } from "./AcademyLessonRow";
import { AcademyPrimaryButton } from "./AcademyPrimaryButton";
import { AcademyProgress } from "./AcademyProgress";

/** Uses the signed-in session cookie. The server decides who the learner is. */
async function call<T>(path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/academy/learn${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  } catch {
    throw new Error("Connection lost. Please try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as T;
}

const Progress = ({ p }: { p: CourseProgressView }) => <AcademyProgress percent={p.percent} label={`${p.completed} of ${p.total} lessons · ${p.percent}% complete`} />;
const startLabel = (e: EnrolmentView) => (e.started ? "Continue learning" : "Start course");
const finished = (e: EnrolmentView) => (e.examReady ? "You have finished every lesson and are ready for the final assessment. It will open here soon." : "You have completed this course.");

type Loaded = { key: string; courses?: EnrolmentView[]; course?: LearnerCourse; lesson?: LearnerLesson; error?: string };

/** The enrolled learner's journey. All progress is stored on the server. */
export function MyLearning() {
  const router = useRouter();
  const q = useSearchParams();
  const courseId = q.get("course");
  const lessonId = courseId ? q.get("lesson") : null;
  const key = `${courseId ?? ""}/${lessonId ?? ""}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [milestone, setMilestone] = useState<{ title: string; result: LearnerCompletion } | null>(null);

  const go = useCallback((course?: string | null, lesson?: string | null) => {
    setMilestone(null);
    const next = new URLSearchParams();
    if (course) next.set("course", course);
    if (course && lesson) next.set("lesson", lesson);
    router.push(`/academy/my-learning${next.size ? `?${next}` : ""}`);
  }, [router]);

  useEffect(() => {
    let live = true;
    const base = `/${encodeURIComponent(courseId ?? "")}`;
    const load: Promise<Omit<Loaded, "key">> = !courseId ? call<{ courses: EnrolmentView[] }>("")
      : lessonId ? Promise.all([call<LearnerCourse>(base), call<LearnerLesson>(`${base}/lessons/${encodeURIComponent(lessonId)}`, { action: "open" })]).then(([course, lesson]) => ({ course, lesson }))
      : call<LearnerCourse>(base).then((course) => ({ course }));
    load.then((d) => live && setLoaded({ key, ...d }), (e: Error) => live && setLoaded({ key, error: e.message }));
    window.scrollTo({ top: 0 });
    return () => { live = false; };
  }, [key, courseId, lessonId, attempt]);

  const shell = (children: ReactNode, center = false) => <div className="academy-c academy-c-phone vl-live academy-fade-in"><main className={`academy-c-shell vl-stack${center ? " vl-center" : ""}`}><AcademyHeader variant="home" />{children}</main></div>;
  const d = loaded?.key === key ? loaded : null;
  if (!d) return shell(<p className="support" role="status">Loading Academy…</p>);
  if (d.error) return shell(<>
    <p className="vl-box" role="alert">{d.error}</p>
    <AcademyPrimaryButton onClick={() => { setLoaded(null); setAttempt(attempt + 1); }}>Try again</AcademyPrimaryButton>
    {courseId ? <button type="button" className="vl-secondary" onClick={() => go()}>My Academy</button> : null}
  </>);

  if (d.courses) return shell(<>
    <h1>My Academy</h1>
    {!d.courses.length ? <p className="vl-box">You have no courses yet. Courses assigned to you will appear here.</p> : null}
    {d.courses.map((c) => (
      <section key={c.id} className="vl-stack">
        <h2 className="academy-c-course-name">{c.courseTitle}</h2>
        <Progress p={c.progress} />
        {c.resumeLessonId ? <AcademyPrimaryButton onClick={() => go(c.id, c.resumeLessonId)}>{startLabel(c)}</AcademyPrimaryButton> : c.materialComplete ? <p className="vl-box">{finished(c)}</p> : null}
        <button type="button" className="vl-secondary" onClick={() => go(c.id)}>View course overview</button>
      </section>
    ))}
  </>);

  const c = d.course!;
  if (milestone) return shell(<>
    <CircleCheck size={56} strokeWidth={1.4} color="#967232" aria-hidden />
    <p className="kicker">{milestone.result.nextLessonId ? "Module complete" : "All lessons complete"}</p>
    <h1>{milestone.result.nextLessonId ? milestone.title : c.courseTitle}</h1>
    <Progress p={milestone.result.progress} />
    {milestone.result.nextLessonId ? <AcademyPrimaryButton onClick={() => go(c.id, milestone.result.nextLessonId)}>Continue learning</AcademyPrimaryButton>
      : <p className="vl-box">{finished({ ...c, examReady: c.hasExam })}</p>}
    <button type="button" className="vl-secondary" onClick={() => go(c.id)}>Back to curriculum</button>
  </>, true);

  if (d.lesson) {
    const l = d.lesson;
    const url = `/${encodeURIComponent(c.id)}/lessons/${encodeURIComponent(l.lesson.id)}`;
    return (
      <div className="vl-live">
        <AcademyLessonPlayer key={l.lesson.id} lesson={l.lesson} answered={l.completed ? 0 : l.answered} onBack={() => go(c.id)} onExit={() => go()}
          onSubmitAnswer={(answerId) => call<PracticeFeedbackView>(url, { action: "answer", answerId })}
          onComplete={async (checkedItemIds) => {
            const result = await call<LearnerCompletion>(url, { action: "complete", checkedItemIds });
            if (result.moduleCompleted && !result.duplicate) {
              setMilestone({ title: c.modules.find((m) => m.id === l.moduleId)?.title ?? l.lesson.moduleTitle, result });
              window.scrollTo({ top: 0 });
            } else go(c.id, result.nextLessonId);
          }} />
      </div>
    );
  }

  return shell(<>
    <p className="kicker">Course overview</p>
    <h1>{c.courseTitle}</h1>
    <AcademyHeroImage media={c.cover} />
    {c.description ? <p className="support">{c.description}</p> : null}
    <dl className="vl-facts"><div><dt>Modules</dt><dd>{c.modules.length}</dd></div><div><dt>Lessons</dt><dd>{c.progress.total}</dd></div><div><dt>Duration</dt><dd>{formatMinutes(c.minutes)}</dd></div></dl>
    <Progress p={c.progress} />
    {c.resumeLessonId ? <AcademyPrimaryButton onClick={() => go(c.id, c.resumeLessonId)}>{startLabel(c)}</AcademyPrimaryButton> : c.materialComplete ? <p className="vl-box">{finished(c)}</p> : null}
    <h2>Curriculum</h2>
    {c.modules.map((m, i) => (
      <details key={m.id} className="vl-module" open={m.lessons.some((l) => l.id === c.resumeLessonId) || undefined}>
        <summary><span>{i + 1}</span><strong>{m.title}</strong><small>{m.completed ? "Complete" : `${m.progress.completed}/${m.progress.total}`}</small></summary>
        {m.lessons.map((l) => <AcademyLessonRow key={l.id} title={l.title} status={l.status} onClick={() => go(c.id, l.id)} />)}
      </details>
    ))}
    <AcademyButton className="vl-secondary" onClick={() => go()}>My Academy</AcademyButton>
  </>);
}
