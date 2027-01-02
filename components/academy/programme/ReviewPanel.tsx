"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useEffect, useState } from "react";
import { reviewAnchor } from "@/lib/academy/programme/readiness";
import Link from "next/link";
import { formatMinutes, reviewWorkspace, type Workspace, type WorkspaceLesson } from "@/lib/academy/programme/workspace";
import { TEMPLATE_GALLERY_TITLES } from "@/components/academy/admin/TemplateCardPreview";
import { api, Card, LessonPeek, page, Select, Stat, Tag, versionQuery, viewQuery, type PanelProps } from "./client";
import { focusTarget, PublicationPanel } from "./PublicationPanel";

const KIND = { policy: "Policy", operational: "Operations", legal: "Legal" };

export function editHref(w: Workspace, l: WorkspaceLesson) {
  if (l.template === "final_assessment") return page(w.courseId, "assessment", `source=${w.source}`);
  if (l.template === "certificate_presentation") return page(w.courseId, "certificate", `source=${w.source}`);
  return `/academy/courses/${w.courseId}?lesson=${l.id}`;
}

function ReviewRow({ item, w, edit, saving, onPeek }: PanelProps & { item: ReturnType<typeof reviewWorkspace>["reviews"][number]; onPeek: () => void }) {
  const [note, setNote] = useState(item.resolution ?? "");
  const done = item.status === "confirmed";
  return (
    <li className="ap-review" id={reviewAnchor(item.lesson.id, item.id)}>
      <div className="academy-actions"><Tag tone={done ? "good" : item.kind === "legal" ? "bad" : "warn"}>{done ? "Confirmed" : KIND[item.kind]}</Tag><strong>{item.lesson.title}</strong><span className="academy-hint">{item.module}</span></div>
      <p className="ap-text">{item.note}</p>
      {w.canEdit ? <input className="academy-input" aria-label={`Decision for ${item.lesson.title}`} placeholder="Decision or source checked (optional)" value={note} onChange={(e) => setNote(e.target.value)} /> : item.resolution ? <p className="academy-hint">{item.resolution}</p> : null}
      <div className="academy-actions">
        {w.canEdit ? <AcademyButton className="academy-outline-btn" disabled={saving} onClick={() => edit({ action: "review", lessonId: item.lesson.id, reviewId: item.id, confirmed: !done, resolution: note })}>{done ? "Reopen" : "Mark as confirmed"}</AcademyButton> : null}
        <button type="button" className="academy-link" onClick={onPeek}>Preview lesson</button>
        {w.canEdit ? <Link className="academy-link" href={editHref(w, item.lesson)}>Edit lesson</Link> : null}
      </div>
    </li>
  );
}

export function ReviewPanel(props: PanelProps) {
  const { w } = props;
  const r = reviewWorkspace(w);
  const [filter, setFilter] = useState("open");
  const [peek, setPeek] = useState<string | null>(null);
  const peeked = w.modules.flatMap((m) => m.lessons).find((l) => l.id === peek);
  const [target, setTarget] = useState<{ id: string } | null>(props.go?.startsWith("review-") ? { id: props.go } : null);
  useEffect(() => { if (target) focusTarget(target.id); }, [target]);
  const go = (s: string) => page(w.courseId, s, viewQuery(w));
  const shown = r.reviews.filter((x) => (filter === "done" ? x.status === "confirmed" : x.status === "open" && (filter === "open" || (filter === "legal") === (x.kind === "legal"))));
  const list = (items: string[], ok: string) => (items.length ? <ul className="ap-bullets">{items.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="ap-text">{ok}</p>);

  return (
    <div className="ap-stack">
      <div className="ap-stats">
        <Stat label="Modules" value={r.modules} />
        <Stat label="Lessons" value={r.lessons} />
        <Stat label="Duration" value={formatMinutes(r.minutes)} />
        <Stat label="Missing content" value={r.gaps.length} tone={r.gaps.length ? "warn" : "good"} />
        <Stat label="Permanent photos" value={r.photos.permanent} />
        <Stat label="Temporary photos" value={r.photos.temporary} tone={r.photos.temporary ? "warn" : "good"} />
        <Stat label="Missing photos" value={r.photos.missing} tone={r.photos.missing ? "warn" : "good"} />
        <Stat label="Questions prepared" value={r.questions.total} />
        <Stat label="Unconfirmed policies" value={r.policy} tone={r.policy ? "warn" : "good"} />
        <Stat label="Legal points to verify" value={r.legal} tone={r.legal ? "warn" : "good"} />
      </div>
      <PublicationPanel w={w} r={r.publication} go={props.go} onChange={props.onChange} onReview={(id) => { setFilter("open"); setTarget({ id }); }} />
      <div className="ap-grid">
        <Card title="Assessment readiness" actions={<Tag tone={r.assessmentProblems.length ? "warn" : "good"}>{r.assessmentProblems.length ? "Not ready" : "Ready"}</Tag>}>
          <p className="ap-text">{r.questions.approved} of {r.questions.total} questions approved. {r.questions.exam} reserved for the exam, {r.questions.critical} of them critical.</p>
          {list(r.assessmentProblems, "Enough approved questions for official exams.")}
          <p className="academy-hint">{r.simulationProblems.length ? r.simulationProblems.join(" ") : "Admin simulation is available now."}</p>
          <div className="academy-actions"><Link className="academy-link" href={go("questions")}>Question bank</Link><Link className="academy-link" href={go("assessment")}>Assessment rules</Link></div>
        </Card>
        <Card title="Certificate readiness" actions={<Tag tone={r.certificateProblems.length ? "warn" : "good"}>{r.certificateProblems.length ? "Not ready" : "Ready"}</Tag>}>
          {list(r.certificateProblems, "Certificate settings approved.")}
          <Link className="academy-link w-fit" href={go("certificate")}>Certificate settings</Link>
        </Card>
        <Card title="Content and photography">
          {r.gaps.length > 8 ? <details><summary>{r.gaps.length} content gaps</summary>{list(r.gaps, "")}</details> : list(r.gaps, "All content is present.")}
          <div className="academy-actions">
            {w.missing.length ? <Link className="academy-link" href={page(w.courseId, "import", "package=vl-foundation")}>Import missing lessons</Link> : null}
            <Link className="academy-link" href={go("photos")}>Photography list</Link>
          </div>
        </Card>
      </div>
      <div className={peeked ? "ap-split" : "ap-stack"}>
        <div className="ap-stack">
          <Card title="Points to confirm" actions={<Select label="Filter review points" value={filter} onChange={setFilter} options={[["open", "All open"], ["policy", "Policy and operations"], ["legal", "Legal"], ["done", "Confirmed"]]} />}>
            {shown.length ? <ul className="ap-list">{shown.map((x) => <ReviewRow key={`${x.lesson.id}-${x.id}-${x.status}`} {...props} item={x} onPeek={() => setPeek(x.lesson.id)} />)}</ul> : <p className="academy-hint">Nothing here.</p>}
          </Card>
          <Card title="Curriculum">
            {w.modules.map((m, i) => (
              <details key={m.id} className="ap-module">
                <summary><strong>{i + 1}. {m.title}</strong><span className="academy-hint">{m.lessons.length} lessons · {formatMinutes(m.lessons.reduce((s, l) => s + l.minutes, 0))}</span></summary>
                <ul className="ap-list">
                  {m.lessons.map((l) => (
                    <li key={l.id}>
                      <span>{l.title} <span className="academy-hint">· {TEMPLATE_GALLERY_TITLES[l.template]} · {l.minutes} min</span></span>
                      <span className="academy-actions">
                        <button type="button" className="academy-link" aria-label={`Preview ${l.title}`} onClick={() => setPeek(l.id)}>Preview</button>
                        {w.canEdit ? <Link className="academy-link" href={editHref(w, l)}>Edit</Link> : null}
                        {w.source === "course" ? <a className="academy-link" href={api(w.courseId, `/export?lessonId=${l.id}${versionQuery(w) ? `&version=${versionQuery(w)}` : ""}`)} download>Export</a> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </Card>
        </div>
        {peeked ? <LessonPeek w={w} lesson={peeked} onClose={() => setPeek(null)} /> : null}
      </div>
    </div>
  );
}
