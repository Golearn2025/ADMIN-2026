"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api/apiClient";
import { AcademyButton } from "@/components/academy/AcademySpinner";
import { Card, request, Select, Tag, when } from "@/components/academy/programme/client";
import { filterLearners, LEARNING_FILTERS, learningCounts, STAGE_LABEL, type EnrolmentDetail, type EnrolmentView, type LearnerProfile, type LearningCounts, type LearningFilter, type LearningOverview, type Person } from "@/lib/academy/learning";
import type { EnrolOutcome } from "@/lib/academy/services/learning";

const API = "/api/admin/academy/enrolments";
const COUNTS: Array<[keyof LearningCounts, string]> = [["enrolled", "Enrolled"], ["started", "Started"], ["progressing", "In progress"], ["material", "Material completed"], ["exam", "Ready for exam"]];
const nice = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const kindOf = (p: Person) => `${p.kind === "driver" ? "VL driver" : "External learner"} · ${nice(p.status)}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function LearningStats({ counts, active, onPick }: { counts: LearningCounts; active?: LearningFilter; onPick?: (f: LearningFilter) => void }) {
  return (
    <div className="ap-stats" aria-label="Learner progress">
      {COUNTS.map(([k, label]) => {
        const body = <><strong>{counts[k]}</strong><span>{label}</span></>;
        return onPick
          ? <button key={k} type="button" className="ap-stat" aria-pressed={active === k} onClick={() => onPick(active === k ? "" : k)}>{body}</button>
          : <Link key={k} className="ap-stat" href={`/academy/learners?show=${k}`}>{body}</Link>;
      })}
    </div>
  );
}

const StageTag = ({ e }: { e: EnrolmentView }) => (
  <Tag tone={e.materialComplete && e.stage !== "closed" ? "good" : e.stage === "in_progress" ? "warn" : undefined}>{e.examReady ? "Ready for exam" : e.stage === "closed" ? nice(e.status) : STAGE_LABEL[e.stage]}</Tag>
);
const Bar = ({ percent }: { percent: number }) => <span className="ap-bar" role="progressbar" aria-label="Progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></span>;

function useLoad<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    return request<T>(url).then(setData).catch((e: Error) => setError(e.message));
  }, [url]);
  useEffect(() => { void load(); }, [load]);
  const state = error ? <div className="academy-actions" role="alert"><p className="academy-error">{error}</p><AcademyButton className="academy-link" onClick={load}>Try again</AcademyButton></div>
    : data ? null : <p className="academy-hint">Loading learners…</p>;
  return { data, load, state };
}

function Ask({ text, label, onYes, onNo }: { text: string; label: string; onYes: () => Promise<unknown>; onNo: () => void }) {
  return (
    <div className="ap-ask" role="alertdialog" aria-label={label}>
      <p className="ap-text">{text}</p>
      <div className="academy-actions">
        <AcademyButton className="academy-primary-btn" onClick={onYes}>{label}</AcademyButton>
        <button type="button" className="academy-ghost-btn" onClick={onNo}>Cancel</button>
      </div>
    </div>
  );
}

function EnrolForm({ data, initial, onDone, onClose }: { data: LearningOverview; initial: string; onDone: (message: string) => Promise<unknown>; onClose: () => void }) {
  const [courseId, setCourseId] = useState(data.courses.find((c) => c.id === initial)?.id ?? data.courses[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const course = data.courses.find((c) => c.id === courseId);
  if (!course) return <Card title="Enrol learners" actions={<button type="button" className="academy-ghost-btn" onClick={onClose}>Close</button>}><p className="ap-text">Publish a course before enrolling learners.</p></Card>;
  const taken = (id: string) => data.rows.find((r) => r.id === id)?.enrolments.some((e) => e.courseId === courseId);
  const shown = filterLearners(data.rows, { search, kind, status });
  const free = shown.filter((r) => !r.blocked && !taken(r.id));
  const chosen = data.rows.filter((r) => picked.includes(r.id));
  const noLogin = chosen.filter((r) => r.canSignIn === false).length;
  const statuses = [...new Set(data.rows.map((r) => r.status))].sort();
  async function enrol() {
    setError(null);
    try {
      const out = await request<EnrolOutcome>(API, { action: "enrol", confirmed: true, courseId, versionId: course!.versionId, personIds: picked });
      await onDone(`${out.enrolled} enrolled${out.skipped ? `, ${out.skipped} already enrolled and skipped` : ""}.`);
    } catch (e) {
      setError((e as Error).message);
      setAsking(false);
    }
  }
  return (
    <Card title="Enrol learners" actions={<button type="button" className="academy-ghost-btn" onClick={onClose}>Close</button>}>
      <fieldset className="ap-stack-sm" disabled={asking}>
        <div className="academy-actions">
          <Select label="Course to enrol on" value={courseId} onChange={(v) => { setCourseId(v); setPicked([]); }} options={data.courses.map((c) => [c.id, `${c.title} · v${c.versionNumber}`])} />
          <input className="academy-input academy-input-auto" type="search" aria-label="Search people to enrol" placeholder="Search people" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select label="Type of person" value={kind} onChange={setKind} options={[["", "All types"], ["driver", "VL drivers"], ["learner", "External learners"]]} />
          <Select label="Status of person" value={status} onChange={setStatus} options={[["", "All statuses"], ...statuses.map((s): [string, string] => [s, nice(s)])]} />
        </div>
        <div className="academy-actions">
          <button type="button" className="academy-link" disabled={!free.length} onClick={() => setPicked([...new Set([...picked, ...free.map((r) => r.id)])].slice(0, 200))}>{free.length > 200 ? "Select the first 200" : `Select all ${free.length} shown`}</button>
          {picked.length ? <button type="button" className="academy-link" onClick={() => setPicked([])}>Clear selection</button> : null}
        </div>
        <div className="ap-pick">
          {shown.map((r) => {
            const why = r.blocked ?? (taken(r.id) ? "Already enrolled" : null);
            return (
              <label key={r.id}>
                <input type="checkbox" disabled={Boolean(why)} checked={picked.includes(r.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.id] : picked.filter((x) => x !== r.id))} />
                <span>{r.displayName}</span>
                <span className="academy-hint">{why ?? `${kindOf(r)}${r.canSignIn === false ? " · No sign-in" : ""}`}</span>
              </label>
            );
          })}
          {!shown.length ? <p className="academy-hint">Nobody matches these filters.</p> : null}
        </div>
      </fieldset>
      {asking ? <Ask label="Confirm enrolment" onYes={enrol} onNo={() => setAsking(false)}
        text={`Enrol ${chosen.length === 1 ? chosen[0].displayName : `${chosen.length} learners`} on ${course.title}, version ${course.versionNumber}? They stay on this version.${noLogin ? ` ${noLogin} of them cannot sign in yet.` : ""}`} />
        : <button type="button" className="academy-primary-btn w-fit" disabled={!picked.length || picked.length > 200} onClick={() => setAsking(true)}>{picked.length ? `Enrol ${picked.length} selected` : "Select learners"}</button>}
      {picked.length > 200 || free.length > 200 ? <p className="academy-hint">Up to 200 learners can be enrolled at once.</p> : null}
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
    </Card>
  );
}

export function AcademyLearners({ show, course }: { show?: string | null; course?: string | null }) {
  const { data, load, state } = useLoad<LearningOverview>(API);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [courseId, setCourseId] = useState(course ?? "");
  const [filter, setFilter] = useState<LearningFilter>(LEARNING_FILTERS.find(([f]) => f === show)?.[0] ?? "");
  const [enrolling, setEnrolling] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);

  // Drivers appear once enrolled, or when searched for or chosen by type.
  const everyone = data?.rows ?? [];
  const listed = everyone.filter((r) => r.enrolments.length || r.kind === "learner" || kind === "driver" || search.trim());
  const rows = filterLearners(listed, { search, kind, status, courseId, filter });
  const courses = [...new Map(everyone.flatMap((r) => r.enrolments.map((e): [string, string] => [e.courseId, e.courseTitle])).concat((data?.courses ?? []).map((c): [string, string] => [c.id, c.title])))];
  const statuses = [...new Set(everyone.map((r) => r.status))].sort();

  return (
    <div className="academy-page ap-embed">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Learners</h1>
          <p className="academy-studio-lead">Enrolled VL drivers and external learners.</p>
        </div>
        <button type="button" className="academy-gold-btn" disabled={!data || Boolean(data.unavailable) || enrolling} onClick={() => { setDone(null); setEnrolling(true); }}>Enrol learners</button>
      </div>
      {state}
      {data ? <>
        {data.unavailable ? <p className="academy-notice">{data.unavailable}</p> : null}
        {done ? <p className="academy-notice" role="status">{done}</p> : null}
        {enrolling ? <EnrolForm data={data} initial={courseId} onClose={() => setEnrolling(false)} onDone={async (m) => { await load(); setEnrolling(false); setDone(m); }} /> : null}
        <LearningStats counts={learningCounts(data.rows, courseId)} active={filter} onPick={setFilter} />
        <div className="academy-studio-card academy-toolbar-card academy-actions">
          <input className="academy-input academy-input-auto" type="search" aria-label="Search learners" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select label="Filter by progress" value={filter} onChange={(v) => setFilter(v as LearningFilter)} options={LEARNING_FILTERS} />
          <Select label="Filter by course" value={courseId} onChange={setCourseId} options={[["", "All courses"], ...courses]} />
          <Select label="Filter by type" value={kind} onChange={setKind} options={[["", "All types"], ["driver", "VL drivers"], ["learner", "External learners"]]} />
          <Select label="Filter by status" value={status} onChange={setStatus} options={[["", "All statuses"], ...statuses.map((s): [string, string] => [s, nice(s)])]} />
        </div>
        {rows.length ? <p className="academy-hint">{rows.length} {rows.length === 1 ? "person" : "people"}</p> : (
          <div className="academy-studio-card academy-empty-card">
            <p className="font-semibold">{listed.length || filter || courseId ? "No learners match these filters" : "No enrolled Academy learners"}</p>
            <p className="academy-studio-muted text-sm">Search by name or choose VL drivers to find someone who is not enrolled yet.</p>
          </div>
        )}
        <div className="ap-stack-sm">
          {rows.slice(0, limit).map((r) => (
            <Link key={r.id} className="academy-studio-card ap-person" href={`/academy/learners/${r.id}`}>
              <span><strong>{r.displayName}</strong><span className="academy-hint ap-block">{kindOf(r)}</span></span>
              <span className="ap-stack-sm">
                {r.enrolments.filter((e) => e.current && (!courseId || e.courseId === courseId)).map((e) => (
                  <span key={e.id} className="ap-stack-sm" style={{ gap: 6 }}>
                    <span className="academy-actions"><span>{e.courseTitle} · v{e.versionNumber}</span><StageTag e={e} /><span className="academy-hint">{e.progress.percent}% · {e.progress.label}</span></span>
                    <Bar percent={e.progress.percent} />
                  </span>
                ))}
                {!r.enrolments.length ? <span className="academy-hint">Not enrolled</span> : null}
              </span>
              <span className="academy-hint">Last activity<span className="ap-block">{when(r.lastActivityAt)}</span></span>
            </Link>
          ))}
        </div>
        {rows.length > limit ? <button type="button" className="academy-outline-btn w-fit" onClick={() => setLimit(limit + 50)}>Show more</button> : null}
      </> : null}
    </div>
  );
}

function Enrolment({ e, p, act }: { e: EnrolmentDetail; p: LearnerProfile; act: (body: object) => Promise<unknown> }) {
  const [ask, setAsk] = useState<"recertify" | "withdraw" | null>(null);
  const course = p.courses.find((c) => c.id === e.courseId);
  const lessons = e.modules.flatMap((m) => m.lessons);
  const resume = lessons.find((l) => l.id === e.resumeLessonId);
  const open = e.status === "active" || e.status === "invited";
  const send = async (body: object) => { await act(body); setAsk(null); };
  return (
    <Card title={e.courseTitle} actions={<StageTag e={e} />}>
      <p className="academy-hint">Version {e.versionNumber} · Cycle {e.cycleNumber} · Enrolled {when(e.enrolledAt)} · Last activity {when(e.lastActivityAt)}{e.completedAt ? ` · Completed ${when(e.completedAt)}` : ""}</p>
      <div className="ap-stack-sm" style={{ gap: 6 }}>
        <p className="ap-text"><strong>{e.progress.percent}%</strong> · {e.progress.completed} completed · {e.progress.total - e.progress.completed} remaining{resume ? ` · Next: ${resume.title}` : ""}</p>
        <Bar percent={e.progress.percent} />
      </div>
      {e.examReady ? <p className="academy-notice">All lessons are complete. The official exam opens in a later Academy step.</p> : null}
      <div>
        {e.modules.map((m, i) => (
          <details key={m.id} className="ap-module">
            <summary><strong>{i + 1}. {m.title}</strong>{m.completed ? <Tag tone="good">Completed</Tag> : <span className="academy-hint">{m.progress.completed} of {m.progress.total}</span>}</summary>
            <ul className="ap-list">{m.lessons.map((l) => <li key={l.id}><span>{l.title}</span><span className="academy-hint">{l.status === "completed" ? `Completed ${when(l.completedAt)}` : nice(l.status)}</span></li>)}</ul>
          </details>
        ))}
      </div>
      {e.current ? <p className="ap-text"><strong>Recertification:</strong> {e.renewal.label}{e.renewal.dueAt ? ` (${day(e.renewal.dueAt)})` : ""}</p> : null}
      {e.history.length ? <details><summary className="academy-hint">Activity ({e.history.length})</summary><ul className="ap-list">{e.history.map((h) => <li key={h.id}><span>{h.label}</span><span className="academy-hint">{when(h.createdAt)}</span></li>)}</ul></details> : null}
      {p.unavailable ? null : ask === "recertify" && course ? <Ask label="Confirm new cycle" text={`Start cycle ${e.cycleNumber + 1} on version ${course.versionNumber}? This cycle and its progress are kept.`} onNo={() => setAsk(null)} onYes={() => send({ action: "recertify", courseId: course.id, versionId: course.versionId, personIds: [p.id] })} />
        : ask === "withdraw" ? <Ask label="Confirm withdrawal" text="Withdraw this enrolment? Access ends and recorded progress is kept." onNo={() => setAsk(null)} onYes={() => send({ action: "withdraw", enrolmentId: e.id })} />
        : <div className="academy-actions">
          {e.renewal.allowed && course && !p.blocked ? <button type="button" className="academy-outline-btn" onClick={() => setAsk("recertify")}>Start new cycle</button> : null}
          {open ? <button type="button" className="academy-ghost-btn" onClick={() => setAsk("withdraw")}>Withdraw enrolment</button> : null}
        </div>}
    </Card>
  );
}

export function AcademyLearnerProfile({ id }: { id: string }) {
  const { data: p, load, state } = useLoad<LearnerProfile>(`${API}?person=${encodeURIComponent(id)}`);
  const [courseId, setCourseId] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const act = async (body: object) => {
    setError(null);
    try { await request(API, { ...body, confirmed: true }); await load(); } catch (e) { setError((e as Error).message); }
  };
  const saveName = async () => {
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/academy/learners/${id}`, { method: "PATCH", body: JSON.stringify({ displayName: name }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Unable to save learner.");
      await load();
      setName(null);
    } catch (e) { setError((e as Error).message); }
  };
  const free = p?.courses.filter((c) => !p.enrolments.some((e) => e.courseId === c.id)) ?? [];
  const course = free.find((c) => c.id === courseId) ?? free[0];
  const current = p?.enrolments.filter((e) => e.current) ?? [];
  const earlier = p?.enrolments.filter((e) => !e.current) ?? [];
  return (
    <div className="academy-page ap-embed">
      <Link className="academy-ghost-btn w-fit" href="/academy/learners">Back to learners</Link>
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">{p?.displayName ?? "Learner"}</h1>
          {p ? <p className="academy-studio-lead">{kindOf(p)}{p.converted ? " · Historical learner kept" : ""} · Last activity {when(p.lastActivityAt)}</p> : null}
        </div>
      </div>
      {state}
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
      {p ? <>
        {p.unavailable ? <p className="academy-notice">{p.unavailable}</p> : null}
        {p.canSignIn === false && !p.blocked ? <p className="academy-notice">This person has no sign-in linked, so they cannot open their courses yet.</p> : null}
        {p.kind === "learner" ? (
          <div className="academy-actions">
            <input className="academy-input academy-input-auto" aria-label="Display name" value={name ?? p.displayName} onChange={(e) => setName(e.target.value)} />
            <AcademyButton className="academy-outline-btn" disabled={!name?.trim() || name === p.displayName} onClick={saveName}>Save name</AcademyButton>
            <button type="button" className="academy-ghost-btn" disabled title="Conversion stays off">Convert to existing VL driver</button>
          </div>
        ) : null}
        {!p.unavailable && !p.blocked && course ? (
          <Card title="Enrol on a course">
            {asking ? <Ask label="Confirm enrolment" text={`Enrol ${p.displayName} on ${course.title}, version ${course.versionNumber}?`} onNo={() => setAsking(false)} onYes={async () => { await act({ action: "enrol", courseId: course.id, versionId: course.versionId, personIds: [p.id] }); setAsking(false); }} />
              : <div className="academy-actions"><Select label="Course" value={course.id} onChange={setCourseId} options={free.map((c) => [c.id, `${c.title} · v${c.versionNumber}`])} /><button type="button" className="academy-primary-btn academy-primary-btn-compact" onClick={() => setAsking(true)}>Enrol</button></div>}
          </Card>
        ) : null}
        <h2 className="text-xl">Assigned courses</h2>
        {current.length ? current.map((e) => <Enrolment key={e.id} e={e} p={p} act={act} />) : <p className="academy-hint">No enrolments yet.{!p.courses.length ? " Publish a course to enrol learners." : ""}</p>}
        {p.enrolments.length ? (
          <Card title="Enrolment history">
            <ul className="ap-list">{p.enrolments.map((e) => <li key={e.id}><span>{e.courseTitle} · v{e.versionNumber} · cycle {e.cycleNumber}</span><span className="academy-hint">{nice(e.status)} · {e.progress.percent}% · {day(e.enrolledAt)}</span></li>)}</ul>
          </Card>
        ) : null}
        {earlier.length ? <details className="ap-stack"><summary className="academy-link">Earlier cycles ({earlier.length})</summary><div className="ap-stack" style={{ marginTop: 12 }}>{earlier.map((e) => <Enrolment key={e.id} e={e} p={p} act={act} />)}</div></details> : null}
      </> : null}
    </div>
  );
}
