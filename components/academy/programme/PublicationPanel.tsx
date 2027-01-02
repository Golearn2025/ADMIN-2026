"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import { AcademyButton } from "@/components/academy/AcademySpinner";
import { STATUS_LABEL, type ReadinessIssue } from "@/lib/academy/programme/readiness";
import { assessmentLesson, type reviewWorkspace, type Workspace } from "@/lib/academy/programme/workspace";
import { api, Card, page, request, Tag, versionQuery, when } from "./client";

type Action = "publish" | "new-draft" | "archive";

/** Scrolls to an element and highlights it. */
export function focusTarget(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el instanceof HTMLDetailsElement) el.open = true;
  el.scrollIntoView({ block: "center" });
  el.setAttribute("data-target", "true");
  el.querySelector<HTMLElement>("input, button, summary")?.focus({ preventScroll: true });
}

export function PublicationPanel({ w, r, go, onReview, onChange }: { w: Workspace; r: ReturnType<typeof reviewWorkspace>["publication"]; go?: string | null; onReview: (id: string) => void; onChange?: (w: Workspace) => void }) {
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lc = w.lifecycle;
  useEffect(() => { if (go?.startsWith("check-")) focusTarget(go); }, [go]);

  const issue = (i: ReadinessIssue, n: number) => {
    const anchor = i.href.split("#")[1];
    return <li key={n}>{anchor ? <a className="academy-link" href={`#${anchor}`} onClick={(e) => { e.preventDefault(); onReview(anchor); }}>{i.message}</a> : <Link className="academy-link" href={i.href}>{i.message}</Link>}</li>;
  };
  const failing = r.checks.filter((c) => !c.ok).length;
  const checklist = (
    <ul className="ap-checks">
      {r.checks.map((c) => (
        <li key={c.id}>
          {c.ok ? <CircleCheck size={18} color="#4f6329" aria-label="Ready" /> : <CircleAlert size={18} color="#9a5b12" aria-label="Blocked" />}
          <div>
            <strong>{c.label}</strong>
            {c.ok ? <p className="academy-hint">{c.summary}</p>
              : c.issues.length === 1 ? <ul className="ap-issues">{c.issues.map(issue)}</ul>
              : <details id={`check-${c.id}`}><summary>{c.summary}</summary><ul className="ap-issues">{c.issues.map(issue)}</ul></details>}
          </div>
        </li>
      ))}
    </ul>
  );
  if (!lc || w.source === "package") return <Card title="Publication blockers">{checklist}</Card>;

  const working = lc.draftVersionId ?? lc.publishedVersionId;
  const active = lc.courseStatus !== "archived" && lc.versionId === working;
  const draft = lc.versionStatus === "draft";
  const previous = lc.versions.find((v) => v.id === lc.publishedVersionId);
  const text: Record<Action, [string, string]> = {
    publish: ["Confirm publication", `Version ${lc.versionNumber} will be frozen and open for enrolment.${previous ? ` It replaces version ${previous.versionNumber} for new enrolments. Learners already enrolled keep their version and progress.` : ""}${assessmentLesson(w) ? " Learners can study every lesson now. The official exam and certificates open in a later Academy step." : ""}`],
    "new-draft": ["Confirm new draft", `A copy of version ${lc.versionNumber} becomes an editable draft. Learners keep using the published version.`],
    archive: ["Confirm archiving", "Archiving is permanent. The course takes no new enrolments or edits. Enrolled learners can finish, and all history is kept."],
  };
  async function run(action: Action) {
    setError(null);
    try {
      onChange?.(await request<Workspace>(api(w.courseId, "/lifecycle"), { action, confirmed: true, versionId: lc!.versionId, token: lc!.token }));
      setConfirm(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const off = Boolean(lc.unavailable);

  return (
    <>
      <Card title={draft && active ? "Publication blockers" : "Publication"} actions={<Tag tone={lc.versionStatus === "published" ? "good" : draft && active ? "warn" : undefined}>{STATUS_LABEL[lc.courseStatus === "archived" ? "archived" : lc.versionStatus]} · Version {lc.versionNumber}</Tag>}>
        {lc.unavailable ? <p className="academy-notice">{lc.unavailable}</p> : null}
        {draft && active ? <>
          <p className="ap-text">{r.ready ? "Everything is ready to publish." : `${failing} of ${r.checks.length} checks need attention. Select an item to fix it.`}</p>
          {checklist}
        </> : <p className="ap-text">{lc.courseStatus === "archived" ? "This course is archived. Its content and history are kept read-only." : draft ? "This draft is read-only." : `This version is frozen.${active ? " Create a new draft to make changes." : ""}`}</p>}
        {confirm ? (
          <div className="ap-ask" role="alertdialog" aria-label={text[confirm][0]}>
            <p className="ap-text">{text[confirm][1]}</p>
            <div className="academy-actions">
              <AcademyButton className="academy-primary-btn" onClick={() => run(confirm)}>{text[confirm][0]}</AcademyButton>
              <button type="button" className="academy-ghost-btn" onClick={() => { setConfirm(null); setError(null); }}>Cancel</button>
            </div>
          </div>
        ) : active ? (
          <div className="academy-actions">
            {draft ? <button type="button" className="academy-primary-btn" disabled={off || !r.ready} onClick={() => setConfirm("publish")}>Publish version {lc.versionNumber}</button>
              : <><button type="button" className="academy-primary-btn" disabled={off} onClick={() => setConfirm("new-draft")}>Create new draft</button>
                <Link className="academy-outline-btn" href={`/academy/learners?course=${w.courseId}`}>View learners</Link></>}
            <button type="button" className="academy-ghost-btn" disabled={off} onClick={() => setConfirm("archive")}>Archive course</button>
          </div>
        ) : working && working !== lc.versionId ? <Link className="academy-outline-btn w-fit" href={page(w.courseId, "review", "source=course")}>Back to the current version</Link> : null}
        {error ? <p className="academy-error" role="alert">{error}</p> : null}
      </Card>
      <Card title="Version history">
        <ul className="ap-list">
          {lc.versions.map((v) => (
            <li key={v.id}>
              <span><strong>Version {v.versionNumber}</strong> <Tag tone={v.status === "published" ? "good" : undefined}>{STATUS_LABEL[v.status]}</Tag>
                <span className="academy-hint ap-block">{v.publishedAt ? `Published ${when(v.publishedAt)}` : `Created ${when(v.createdAt)}`} · {v.lessons} lessons · {v.enrolments} {v.enrolments === 1 ? "enrolment" : "enrolments"}{v.contentHash ? ` · ${v.contentHash.slice(0, 10)}` : ""}</span></span>
              <span className="academy-actions">
                {v.id === lc.versionId ? <span className="academy-hint">Viewing</span> : <Link className="academy-link" href={page(w.courseId, "review", v.id === working ? "source=course" : `source=course&version=${v.id}`)}>View</Link>}
                <a className="academy-link" href={api(w.courseId, `/export?version=${v.id}`)} download>Export</a>
              </span>
            </li>
          ))}
        </ul>
        {lc.history.length ? <details><summary className="academy-hint">Activity ({lc.history.length})</summary><ul className="ap-list">{lc.history.map((h) => <li key={h.id}><span>{h.label}</span><span className="academy-hint">{when(h.createdAt)}</span></li>)}</ul></details> : null}
        {versionQuery(w) ? <p className="academy-hint">You are viewing an earlier version.</p> : null}
      </Card>
    </>
  );
}
