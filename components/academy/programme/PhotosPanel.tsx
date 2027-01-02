"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useState } from "react";
import { DEFAULT_OBJECT_POSITION } from "@/lib/academy/media-library/framing";
import { lessonMedia, NEUTRAL_PHOTO, photoStatus, TEMPORARY_PHOTOS, temporaryAsset, temporaryMediaView, type PhotoStatus } from "@/lib/academy/programme/photos";
import type { WorkspaceLesson } from "@/lib/academy/programme/workspace";
import { AcademyFramingControls } from "@/components/academy/admin/AcademyMediaFrame";
import { AcademyMediaPicker } from "@/components/academy/admin/AcademyMediaPicker";
import { Field } from "@/components/academy/admin/lesson-editors";
import { AcademyHeroImage } from "@/components/academy/chauffeur/AcademyHeroImage";
import { Card, Select, Tag, type PanelProps } from "./client";

const LABEL: Record<PhotoStatus, [string, "good" | "warn" | "bad" | undefined]> = {
  permanent: ["Permanent", "good"], temporary: ["Temporary", "warn"], missing: ["Missing", "bad"], none: ["None", undefined],
};

function Row({ lesson, module, w, edit, saving }: PanelProps & { lesson: WorkspaceLesson; module: string }) {
  const status = photoStatus(lesson);
  const meta = lesson.content.meta ?? {};
  const media = lessonMedia(lesson.media, lesson.content);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState(meta.photoSuggestion ?? "");
  const [framing, setFraming] = useState<string | null>(null);
  const current = lesson.mediaId ? { mediaId: lesson.mediaId, objectPosition: media?.objectPosition ?? DEFAULT_OBJECT_POSITION } : { asset: meta.temporaryPhoto?.asset ?? NEUTRAL_PHOTO, objectPosition: meta.temporaryPhoto?.objectPosition };
  const save = (body: object) => edit({ action: "photo", lessonId: lesson.id, suggestion, ...body });
  const [replacing, setReplacing] = useState(false);
  const replace = (body: object) => {
    setReplacing(true);
    void save(body).finally(() => setReplacing(false));
  };

  return (
    <li className="academy-studio-card ap-photo">
      <div className="academy-c ap-thumb"><AcademyHeroImage media={media ?? temporaryMediaView({ asset: NEUTRAL_PHOTO, objectPosition: "50% 50%" })} /></div>
      <div className="ap-stack-sm">
        <p className="academy-hint">{module}</p>
        <div className="academy-actions"><strong>{lesson.title}</strong><Tag tone={LABEL[status][1]}>{LABEL[status][0]}</Tag></div>
        <p className="academy-hint">Current: {lesson.mediaId ? media?.alt : temporaryAsset(meta.temporaryPhoto?.asset)?.label ?? "None"}</p>
        {w.canEdit ? (
          <>
            <Field id={`s-${lesson.id}`} label="Suggested replacement" multiline maxLength={600} value={suggestion} onChange={setSuggestion} />
            <div className="academy-actions">
              <AcademyButton className="academy-primary-btn academy-primary-btn-compact" loading={replacing} disabled={saving} onClick={() => { setError(null); setPicker(true); }}>Replace</AcademyButton>
              <Select label={`Temporary image for ${lesson.title}`} value={lesson.mediaId ? "" : meta.temporaryPhoto?.asset ?? ""}
                options={[...(lesson.mediaId || !meta.temporaryPhoto ? [["", "Use a temporary image…"] as [string, string]] : []), ...TEMPORARY_PHOTOS.map((a): [string, string] => [a.key, `Temporary: ${a.label}`])]}
                onChange={(asset) => asset && !saving && replace({ asset })} />
              {media?.src ? <button type="button" className="academy-outline-btn" onClick={() => setFraming(framing ? null : media.objectPosition ?? DEFAULT_OBJECT_POSITION)}>Adjust framing</button> : null}
              {suggestion !== (meta.photoSuggestion ?? "") ? <AcademyButton className="academy-outline-btn" disabled={saving} onClick={() => save(current)}>Save suggestion</AcademyButton> : null}
            </div>
            {framing && media?.src ? (
              <>
                <AcademyFramingControls src={media.src} alt={media.alt} objectPosition={framing} onChange={setFraming} />
                <AcademyButton className="academy-outline-btn w-fit" disabled={saving} onClick={async () => { if (await save({ ...current, objectPosition: framing })) setFraming(null); }}>Save framing</AcademyButton>
              </>
            ) : null}
            {error ? <p className="academy-error" role="alert">{error}</p> : null}
          </>
        ) : <p className="ap-text"><strong>Suggested replacement:</strong> {meta.photoSuggestion || "—"}</p>}
      </div>
      {picker ? (
        <AcademyMediaPicker currentId={lesson.mediaId ?? ""} onClose={() => setPicker(false)} onSelect={(item) => {
          setPicker(false);
          if (!item.durable) return setError("Choose a photograph stored in the Media Library, or upload one.");
          // Keep the framing already chosen for this lesson.
          replace({ mediaId: item.id, objectPosition: media?.src ? media.objectPosition ?? item.objectPosition : item.objectPosition });
        }} />
      ) : null}
    </li>
  );
}

export function PhotosPanel(props: PanelProps) {
  const [filter, setFilter] = useState("");
  const [only, setOnly] = useState(props.go ?? "");
  const rows = props.w.modules.flatMap((m) => m.lessons.map((lesson) => ({ lesson, module: m.title, status: photoStatus(lesson) }))).filter((r) => r.status !== "none" || r.lesson.id === only);
  const n = (s: PhotoStatus) => rows.filter((r) => r.status === s).length;
  return (
    <div className="ap-stack">
      <Card>
        <div className="academy-row">
          <p className="ap-text">Temporary images come from the built-in Academy set and are never uploaded. Replacing one keeps the lesson and its framing.</p>
          <Select label="Filter photographs" value={filter} onChange={(v) => { setOnly(""); setFilter(v); }} options={[["", `All (${rows.length})`], ["permanent", `Permanent (${n("permanent")})`], ["temporary", `Temporary (${n("temporary")})`], ["missing", `Missing (${n("missing")})`]]} />
        </div>
        {only ? <button type="button" className="academy-link w-fit" onClick={() => setOnly("")}>Show all photographs</button> : null}
      </Card>
      <ul className="ap-stack-sm">
        {rows.filter((r) => (only ? r.lesson.id === only : !filter || r.status === filter)).map((r) => <Row key={`${r.lesson.id}-${r.lesson.mediaId}-${r.lesson.content.meta?.temporaryPhoto?.asset}`} {...props} lesson={r.lesson} module={r.module} />)}
      </ul>
      {!rows.length ? <p className="academy-hint">No lessons use photographs yet.</p> : null}
    </div>
  );
}
