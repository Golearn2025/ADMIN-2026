"use client";

import type { ReactNode } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { apiFetch } from "@/lib/api/apiClient";
import { evaluateLessonAnswer } from "@/lib/academy/assessment";
import type { CertificateSettings } from "@/lib/academy/programme/types";
import { toPreviewLesson, type Workspace, type WorkspaceLesson } from "@/lib/academy/programme/workspace";
import { AcademyDevicePreview, type AcademyPreviewDevice } from "@/components/academy/admin/AcademyDevicePreview";
import { AcademyLessonPlayer } from "@/components/academy/chauffeur/AcademyLessonPlayer";

export const api = (courseId: string, path = "") => `/api/admin/academy/courses/${courseId}/programme${path}`;
export const page = (courseId: string, section: string, query = "") => `/academy/courses/${courseId}/programme/${section}${query ? `?${query}` : ""}`;

/** Set only while viewing a version other than the working one. */
export function versionQuery(w: Workspace) {
  const lc = w.lifecycle;
  return lc && w.source === "course" && lc.versionId !== (lc.draftVersionId ?? lc.publishedVersionId) ? lc.versionId : null;
}
export const viewQuery = (w: Workspace) => `source=${w.source}${versionQuery(w) ? `&version=${versionQuery(w)}` : ""}`;
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

export async function request<T>(url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(url, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
  } catch {
    throw new Error("Connection lost. Please try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as T;
}

export async function downloadCertificate(w: Workspace, certificate?: CertificateSettings, learnerName?: string) {
  const response = await apiFetch(api(w.courseId, "/certificate"), { method: "POST", body: JSON.stringify({ source: w.source, versionId: versionQuery(w), certificate, learnerName }) });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The PDF could not be created.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "vantage-lane-sample-certificate.pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export type Edit = (body: Record<string, unknown>) => Promise<boolean>;
export type PanelProps = { w: Workspace; edit: Edit; saving: boolean; go?: string | null; onChange?: (w: Workspace) => void };

export function Card({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="academy-studio-card ap-card">
      {title ? <div className="academy-row"><h2>{title}</h2>{actions}</div> : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "good" | "warn" }) {
  return <div className="ap-stat" data-tone={tone}><strong>{value}</strong><span>{label}</span></div>;
}

export function Tag({ children, tone }: { children: ReactNode; tone?: "good" | "warn" | "bad" }) {
  return <span className="academy-tag ap-tag" data-tone={tone}>{children}</span>;
}

export function NumberField({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="academy-field">
      <label className="academy-label" htmlFor={id}>{label}</label>
      <input id={id} className="academy-input" type="number" min={min} max={max} value={Number.isNaN(value) ? "" : value} onChange={(e) => onChange(e.target.valueAsNumber)} />
    </div>
  );
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <label className="academy-check"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  return (
    <select className="academy-input academy-input-auto" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

const DEVICES = [["phone", "Phone preview", Smartphone], ["tablet", "Tablet preview", Tablet], ["desktop", "Desktop preview", Monitor]] as const;

export function DeviceSwitch({ device, onChange }: { device: AcademyPreviewDevice; onChange: (d: AcademyPreviewDevice) => void }) {
  return (
    <div className="academy-actions" role="group" aria-label="Preview device">
      {DEVICES.map(([id, label, Icon]) => (
        <button key={id} type="button" className="academy-icon-btn" data-active={device === id ? "true" : "false"} aria-pressed={device === id} aria-label={label} title={label} onClick={() => onChange(id)}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}

/** Isolated single-lesson preview for administrators. */
export function LessonPeek({ w, lesson, onClose }: { w: Workspace; lesson: WorkspaceLesson; onClose: () => void }) {
  return (
    <aside className="ap-peek" aria-label="Lesson preview">
      <div className="academy-row"><strong>Lesson preview</strong><button type="button" className="academy-ghost-btn" onClick={onClose}>Close preview</button></div>
      <div className="academy-device-single">
        <AcademyDevicePreview device="phone" active>
          <AcademyLessonPlayer key={lesson.id} lesson={toPreviewLesson(w, lesson)} exitLabel="Close" onBack={onClose} onExit={onClose}
            onSubmitAnswer={(id) => evaluateLessonAnswer(lesson.content, id)} onComplete={() => onClose()} />
        </AcademyDevicePreview>
      </div>
    </aside>
  );
}
