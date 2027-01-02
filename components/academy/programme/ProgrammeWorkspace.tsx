"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { Workspace } from "@/lib/academy/programme/workspace";
import { AcademyPageIntro } from "@/components/academy/admin/AcademyPageIntro";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { AssessmentPanel, QuestionsPanel } from "./QuestionsPanel";
import { CertificatePanel } from "./CertificatePanel";
import { STATUS_LABEL } from "@/lib/academy/programme/readiness";
import { api, page, request, viewQuery, type Edit, type PanelProps } from "./client";
import { ImportPanel } from "./ImportPanel";
import { LearnerPreview } from "./LearnerPreview";
import { PhotosPanel } from "./PhotosPanel";
import { ReviewPanel } from "./ReviewPanel";

const SECTIONS: Array<[string, string, ((p: PanelProps) => ReactNode) | null]> = [
  ["review", "Review", ReviewPanel],
  ["import", "Import & export", null],
  ["photos", "Photography", PhotosPanel],
  ["questions", "Question bank", QuestionsPanel],
  ["assessment", "Assessment", AssessmentPanel],
  ["certificate", "Certificate", CertificatePanel],
  ["learn", "Chauffeur preview", null],
];

export function ProgrammeWorkspace({ courseId, section, source, go, pkg, version }: { courseId: string; section: string; version?: string | null; source?: string | null; go?: string | null; pkg?: string | null }) {
  const { setChrome } = useAcademyStudioChrome();
  const [w, setW] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const entry = SECTIONS.find(([id]) => id === section);

  const load = useCallback(() => {
    setError(null);
    request<Workspace>(api(courseId, version ? `?version=${encodeURIComponent(version)}` : source ? `?source=${encodeURIComponent(source)}` : "")).then(setW).catch((e: Error) => setError(e.message));
  }, [courseId, source, version]);
  useEffect(load, [load]);
  useEffect(() => { setChrome({ saved: true, saving, canEdit: Boolean(w?.canEdit) }); }, [saving, w?.canEdit, setChrome]);

  const edit: Edit = async (body) => {
    if (!w || lock.current) return false;
    lock.current = true;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      setW(await request<Workspace>(api(courseId), { ...body, revision: w.revision }));
      setSaved(true);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const Panel = entry?.[2];
  const query = w ? viewQuery(w) : "";
  return (
    <div className="ap-page">
      <Link className="academy-ghost-btn w-fit" href={`/academy/courses/${courseId}`}><ChevronLeft size={16} /> Back to Studio</Link>
      <AcademyPageIntro kicker={w?.title ?? "Course programme"} title={entry?.[1] ?? "Page not found"} />
      <nav className="ap-tabs" aria-label="Course programme">
        {SECTIONS.map(([id, label]) => <Link key={id} href={page(courseId, id, id === "import" ? "" : query)} aria-current={id === section ? "page" : undefined}>{label}</Link>)}
      </nav>
      {w && section !== "import" ? (
        w.source === "package" ? (
          <div className="academy-notice academy-row">
            <span><strong>Preview of {w.packageName}.</strong> Nothing here is saved to the course. Import it to start editing.</span>
            <span className="academy-actions">
              <Link className="academy-link" href={page(courseId, "import", "package=vl-foundation")}>Review and import</Link>
              <Link className="academy-link" href={page(courseId, section, "source=course")}>Show saved course</Link>
            </span>
          </div>
        ) : (
          <div className="academy-notice academy-row">
            <span>{w.canEdit ? `Saved draft${w.hosted ? " in the live database" : ""}. Changes you save here update the draft and are not published.` : w.lifecycle ? `${STATUS_LABEL[w.lifecycle.courseStatus === "archived" ? "archived" : w.lifecycle.versionStatus]} version ${w.lifecycle.versionNumber} is read-only.` : "This course version is published and read-only."}</span>
            {w.hasPackage ? <Link className="academy-link" href={page(courseId, section, "source=package")}>Show prepared package</Link> : null}
          </div>
        )
      ) : null}
      {error ? <div className="academy-actions ap-toast" role="alert"><p className="academy-error">{error}</p><AcademyButton className="academy-link" onClick={load}>Reload</AcademyButton></div> : null}
      {saved ? <p className="ap-saved ap-toast" role="status">Saved</p> : null}
      {!entry ? <Link className="academy-link" href={page(courseId, "review")}>Open course review</Link>
        : section === "import" ? <ImportPanel courseId={courseId} autoOpen={pkg} />
        : !w ? (error ? null : <p className="academy-hint">Loading…</p>)
        : Panel ? <Panel key={`${w.source}-${go ?? ""}`} w={w} edit={edit} saving={saving} go={go} onChange={setW} />
        : <LearnerPreview key={`${w.source}-${go ?? ""}`} w={w} go={go} />}
    </div>
  );
}
