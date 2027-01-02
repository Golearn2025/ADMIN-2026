"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useState } from "react";
import Link from "next/link";
import { examPool, examProblems, requiredCorrect } from "@/lib/academy/programme/exam";
import type { AssessmentConfig, BankQuestion } from "@/lib/academy/programme/types";
import { CONFIG_LIMITS, parseConfig } from "@/lib/academy/programme/validate";
import { assessmentLesson, type WorkspaceLesson } from "@/lib/academy/programme/workspace";
import { isProgrammeTemplate } from "@/lib/academy/templates";
import type { FieldError } from "@/lib/academy/validation/shared";
import { Field, newId } from "@/components/academy/admin/lesson-editors";
import { Card, Check, NumberField, page, Select, Stat, Tag, type PanelProps, viewQuery } from "./client";

function QuestionForm({ initial, w, edit, saving, onDone }: PanelProps & { initial: BankQuestion; onDone: () => void }) {
  const [q, setQ] = useState(initial);
  const set = (patch: Partial<BankQuestion>) => setQ({ ...q, ...patch });
  const modules = w.modules.filter((m) => m.lessons.some((l) => !isProgrammeTemplate(l.template)));
  const bank = assessmentLesson(w)!.content.assessment!.questions;
  const keyFor = (m: (typeof modules)[number]) => bank.find((b) => m.lessons.some((l) => l.contentId === b.lessonContentId))?.moduleKey ?? bank.find((b) => b.moduleTitle === m.title)?.moduleKey ?? m.id;
  const mod = modules.find((m) => keyFor(m) === q.moduleKey);
  return (
    <Card title={bank.some((b) => b.id === q.id) ? `Edit ${q.id}` : "New question"}>
      <div className="academy-actions">
        <Select label="Module" value={q.moduleKey} options={[["", "Choose a module"], ...modules.map((m): [string, string] => [keyFor(m), m.title])]}
          onChange={(k) => set({ moduleKey: k, moduleTitle: modules.find((m) => keyFor(m) === k)?.title ?? "", lessonContentId: "", lessonTitle: "" })} />
        <Select label="Related lesson" value={q.lessonContentId} options={[["", "No related lesson"], ...(mod?.lessons ?? []).map((l): [string, string] => [l.contentId, l.title])]}
          onChange={(id) => set({ lessonContentId: id, lessonTitle: mod?.lessons.find((l) => l.contentId === id)?.title ?? "" })} />
        <Select label="Difficulty" value={q.difficulty} options={[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]]} onChange={(d) => set({ difficulty: d as BankQuestion["difficulty"] })} />
      </div>
      <Field id="q-text" label="Question" multiline value={q.text} onChange={(text) => set({ text })} />
      <div className="ap-stack-sm" role="radiogroup" aria-label="Answers">
        <span className="academy-label">Answers (select the correct one)</span>
        {q.options.map((o, i) => (
          <div key={o.id} className="ap-option">
            <input type="radio" name="q-correct" aria-label={`Answer ${i + 1} is correct`} checked={q.correctOptionId === o.id} onChange={() => set({ correctOptionId: o.id })} />
            <input className="academy-input" aria-label={`Answer ${i + 1}`} value={o.label} onChange={(e) => set({ options: q.options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })} />
            <button type="button" className="academy-ghost-btn" disabled={q.options.length <= 2} onClick={() => set({ options: q.options.filter((x) => x.id !== o.id) })}>Remove</button>
          </div>
        ))}
        {q.options.length < 6 ? <button type="button" className="academy-link w-fit" onClick={() => set({ options: [...q.options, { id: newId("o"), label: "" }] })}>Add answer</button> : null}
      </div>
      <Field id="q-why" label="Explanation" multiline value={q.explanation} onChange={(explanation) => set({ explanation })} />
      <div className="academy-actions">
        <Check label="Critical (must be answered correctly)" checked={q.critical} onChange={(critical) => set({ critical })} />
        <Check label="Practice only (kept out of exams)" checked={q.practice} onChange={(practice) => set({ practice })} />
        <Check label="Approved" checked={q.status === "approved"} onChange={(a) => set({ status: a ? "approved" : "draft" })} />
      </div>
      {q.practice ? <p className="academy-hint">This question is shared with its module knowledge check. Changes here appear there too. Unticking practice removes it from that lesson.</p> : null}
      <div className="academy-actions">
        <AcademyButton className="academy-primary-btn" disabled={saving} onClick={async () => { if (await edit({ action: "question", question: q })) onDone(); }}>Save question</AcademyButton>
        <button type="button" className="academy-outline-btn" onClick={onDone}>Cancel</button>
      </div>
    </Card>
  );
}

const Missing = () => <p className="academy-notice">This course has no final assessment yet. Import a package that includes one.</p>;

export function QuestionsPanel(props: PanelProps) {
  const { w, edit, saving } = props;
  const [mod, setMod] = useState("");
  const linked = props.go === "exam" || props.go === "critical" ? props.go : "";
  const [kind, setKind] = useState(linked);
  const [search, setSearch] = useState(linked ? "" : props.go ?? "");
  const [editing, setEditing] = useState<BankQuestion | null>(null);
  const a = assessmentLesson(w)?.content.assessment;
  if (!a) return <Missing />;
  if (editing) return <QuestionForm {...props} initial={editing} onDone={() => setEditing(null)} />;
  const modules = [...new Map(a.questions.map((q) => [q.moduleKey, q.moduleTitle])).entries()];
  const shown = a.questions.filter((q) => (!mod || q.moduleKey === mod)
    && (!kind || (kind === "critical" ? q.critical : kind === "practice" ? q.practice : kind === "exam" ? !q.practice : q.status === kind))
    && `${q.id} ${q.text} ${q.lessonTitle}`.toLowerCase().includes(search.toLowerCase()));
  const drafts = shown.filter((q) => q.status === "draft");
  const create = () => {
    const id = newId("Q");
    const options = [1, 2, 3, 4].map((n) => ({ id: `${id}-${n}`, label: "" }));
    setEditing({ id, moduleKey: mod, moduleTitle: modules.find(([k]) => k === mod)?.[1] ?? "", lessonContentId: "", lessonTitle: "", text: "", options, correctOptionId: options[0].id, explanation: "", difficulty: "medium", critical: false, status: "draft", version: 1, practice: false });
  };
  return (
    <div className="ap-stack">
      <div className="ap-stats">
        <Stat label="Questions" value={a.questions.length} />
        <Stat label="Approved" value={a.questions.filter((q) => q.status === "approved").length} />
        <Stat label="Exam pool" value={examPool(a.questions, "simulation").length} />
        <Stat label="Practice" value={a.questions.filter((q) => q.practice).length} />
        <Stat label="Critical" value={a.questions.filter((q) => q.critical).length} />
      </div>
      <div className="academy-actions">
        <input className="academy-input academy-input-auto" type="search" aria-label="Search questions" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Filter by module" value={mod} onChange={setMod} options={[["", "All modules"], ...modules]} />
        <Select label="Filter by type" value={kind} onChange={setKind} options={[["", "All types"], ["draft", "Draft"], ["approved", "Approved"], ["exam", "Exam pool"], ["practice", "Practice"], ["critical", "Critical"]]} />
        {w.canEdit ? <>
          <button type="button" className="academy-primary-btn academy-primary-btn-compact" onClick={create}>New question</button>
          <AcademyButton className="academy-outline-btn" disabled={!drafts.length || saving} onClick={() => window.confirm(`Approve ${drafts.length} questions?`) && edit({ action: "approve-questions", ids: drafts.map((q) => q.id) })}>Approve {drafts.length} shown</AcademyButton>
        </> : null}
      </div>
      <p className="academy-hint">{shown.length} shown. Practice questions appear in module knowledge checks and are kept out of exams.</p>
      <ul className="ap-stack-sm">
        {shown.map((q) => (
          <li key={q.id}>
            <details className="academy-studio-card ap-module">
              <summary><strong>{q.text}</strong><span className="academy-actions"><Tag tone={q.status === "approved" ? "good" : undefined}>{q.status}</Tag>{q.critical ? <Tag tone="bad">Critical</Tag> : null}{q.practice ? <Tag>Practice</Tag> : null}</span></summary>
              <div className="ap-stack-sm">
                <p className="academy-hint">{q.id} · v{q.version} · {q.difficulty} · {q.moduleTitle}{q.lessonTitle ? ` · ${q.lessonTitle}` : ""}</p>
                <ul className="ap-answers">{q.options.map((o) => <li key={o.id} data-correct={o.id === q.correctOptionId}>{o.id === q.correctOptionId ? "✓ " : ""}{o.label}{o.id === q.correctOptionId ? " (correct)" : ""}</li>)}</ul>
                <p className="ap-text">{q.explanation}</p>
                {w.canEdit ? <div className="academy-actions">
                  <button type="button" className="academy-outline-btn" onClick={() => { setEditing(q); window.scrollTo({ top: 0 }); }}>Edit</button>
                  <AcademyButton className="academy-outline-btn" disabled={saving} onClick={() => edit({ action: "approve-questions", ids: [q.id], approved: q.status !== "approved" })}>{q.status === "approved" ? "Return to draft" : "Approve"}</AcademyButton>
                  <AcademyButton className="academy-ghost-btn" disabled={saving} onClick={() => window.confirm(q.practice ? "Delete this question from the draft and from its knowledge check?" : "Delete this question from the draft?") && edit({ action: "delete-question", id: q.id })}>Delete</AcademyButton>
                </div> : null}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function IntroCard({ lesson, w, edit, saving }: PanelProps & { lesson: WorkspaceLesson }) {
  const [statement, setStatement] = useState(lesson.content.statement ?? "");
  const [body, setBody] = useState(lesson.content.body ?? "");
  return (
    <Card title="Introduction for learners">
      <fieldset className="ap-stack-sm" disabled={!w.canEdit}>
        <Field id="intro-s" label="Key message" value={statement} onChange={setStatement} />
        <Field id="intro-b" label="Text" multiline value={body} onChange={setBody} />
      </fieldset>
      {w.canEdit ? <AcademyButton className="academy-outline-btn w-fit" disabled={saving} onClick={() => edit({ action: "intro", lessonId: lesson.id, statement, body })}>Save introduction</AcademyButton> : null}
    </Card>
  );
}

const FLAGS: Array<["requireAllCritical" | "randomiseQuestions" | "randomiseAnswers" | "balanceModules", string]> = [
  ["requireAllCritical", "Every critical question must be correct to pass"],
  ["balanceModules", "Balance questions across modules"],
  ["randomiseQuestions", "Randomise questions"],
  ["randomiseAnswers", "Randomise answers"],
];

export function AssessmentPanel(props: PanelProps) {
  const { w, edit, saving } = props;
  const lesson = assessmentLesson(w);
  const a = lesson?.content.assessment;
  const [config, setConfig] = useState<AssessmentConfig | null>(a?.config ?? null);
  if (!lesson || !a || !config) return <Missing />;
  const errors: FieldError[] = [];
  parseConfig(config, errors);
  const problems = errors.length ? errors.map((e) => e.message) : examProblems(a.questions, config, "official");
  return (
    <div className="ap-grid">
      <Card title="Assessment rules">
        <fieldset className="ap-stack" disabled={!w.canEdit}>
          <div className="ap-fields">
            {(Object.keys(CONFIG_LIMITS) as Array<keyof typeof CONFIG_LIMITS>).map((k) => (
              <NumberField key={k} id={k} label={CONFIG_LIMITS[k][2]} min={CONFIG_LIMITS[k][0]} max={CONFIG_LIMITS[k][1]} value={config[k]} onChange={(n) => setConfig({ ...config, [k]: n })} />
            ))}
          </div>
          <div className="ap-stack-sm">{FLAGS.map(([k, label]) => <Check key={k} label={label} checked={config[k]} onChange={(v) => setConfig({ ...config, [k]: v })} />)}</div>
        </fieldset>
        {errors.length ? null : <p className="ap-text"><strong>{requiredCorrect(config)} of {config.questionCount}</strong> correct answers needed to pass.</p>}
        {problems.map((p) => <p key={p} className="academy-notice">{p}</p>)}
        <div className="academy-actions">
          {w.canEdit ? <AcademyButton className="academy-primary-btn" disabled={saving || errors.length > 0} onClick={() => edit({ action: "config", config })}>Save rules</AcademyButton> : null}
          <Link className="academy-outline-btn" href={page(w.courseId, "learn", `${viewQuery(w)}&go=exam`)}>Try the simulation</Link>
        </div>
      </Card>
      <div className="ap-stack">
        <IntroCard {...props} lesson={lesson} />
        <Card title="Three kinds of assessment">
          <ul className="ap-bullets">
            <li><strong>Practice knowledge check:</strong> inside each module, with instant feedback and no score.</li>
            <li><strong>Admin simulation:</strong> the full exam for you to try. Scored on the server and never recorded.</li>
            <li><strong>Official exam:</strong> uses approved questions only. It arrives in a later Academy step.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
