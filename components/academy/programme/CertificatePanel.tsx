"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useState } from "react";
import { BADGES, certificateState, formatDate, RECERTIFICATION, registerCertificate, reminderSchedule, replaceCertificate, revokeCertificate, SAMPLE_NAME, sampleCertificate, startRenewalCycle, type CertificateRegister, type Cycle } from "@/lib/academy/programme/certificates";
import type { CertificateSettings } from "@/lib/academy/programme/types";
import { parseCertificate } from "@/lib/academy/programme/validate";
import { certificateLesson } from "@/lib/academy/programme/workspace";
import type { FieldError } from "@/lib/academy/validation/shared";
import { Field } from "@/components/academy/admin/lesson-editors";
import { BadgeGrid, CertificateView } from "./CertificateView";
import { Card, Check, downloadCertificate, NumberField, Select, Tag, type PanelProps } from "./client";
import { IntroCard } from "./QuestionsPanel";

const DAY = 86_400_000;

/** Sample-only lifecycle demo held in component state. */
function LifecycleDemo({ settings, now }: { settings: CertificateSettings; now: string }) {
  const initial = (): { reg: CertificateRegister; cycles: Cycle[] } => ({
    reg: registerCertificate({ certificates: [], audit: [] }, sampleCertificate(settings, now)),
    cycles: [{ number: 1, status: "completed", startedAt: now, completedAt: now, mode: "initial" }],
  });
  const [demo, setDemo] = useState(initial);
  const [offset, setOffset] = useState(0);
  const [reason, setReason] = useState("");
  const [name, setName] = useState(SAMPLE_NAME);
  const [error, setError] = useState<string | null>(null);
  const at = new Date(Date.parse(now) + offset * DAY).toISOString();
  const latest = demo.reg.certificates[demo.reg.certificates.length - 1];
  const active = demo.cycles.find((c) => c.status === "active");
  const ref = `SAMPLE-${String(demo.reg.certificates.length + 1).padStart(4, "0")}`;
  const act = (fn: () => typeof demo) => {
    try { setDemo(fn()); setError(null); setReason(""); } catch (e) { setError((e as Error).message); }
  };
  const daysToExpiry = latest.expiresAt ? Math.round((Date.parse(latest.expiresAt) - Date.parse(now)) / DAY) : 0;

  return (
    <Card title="Certificate history and renewal (demo)" actions={<button type="button" className="academy-ghost-btn" onClick={() => { setDemo(initial()); setOffset(0); setError(null); }}>Reset demo</button>}>
      <p className="academy-notice">No real certificates exist. This demo uses sample records that disappear when you leave the page.</p>
      <div className="academy-actions">
        <span className="academy-label">Demo date: {formatDate(at)}</span>
        {latest.expiresAt ? (
          <Select label="Move demo date" value={String(offset)} onChange={(v) => setOffset(Number(v))}
            options={[["0", "Today"], ...RECERTIFICATION.reminderDays.map((d): [string, string] => [String(daysToExpiry - d), `${d} days before expiry`]), [String(daysToExpiry), "On expiry"], ...([0, daysToExpiry, ...RECERTIFICATION.reminderDays.map((d) => daysToExpiry - d)].includes(offset) ? [] : [[String(offset), "Current"] as [string, string]])]} />
        ) : null}
      </div>
      <div className="ap-table"><table>
        <thead><tr><th>Reference</th><th>Learner</th><th>Cycle</th><th>Issued</th><th>Expires</th><th>Status</th></tr></thead>
        <tbody>{demo.reg.certificates.map((c) => { const s = certificateState(c, at); return <tr key={c.reference}><td>{c.reference}</td><td>{c.learnerName}</td><td>{c.cycle}</td><td>{formatDate(c.issuedAt)}</td><td>{formatDate(c.expiresAt)}</td><td><Tag tone={s === "valid" ? "good" : s === "revoked" ? "bad" : "warn"}>{s}</Tag></td></tr>; })}</tbody>
      </table></div>
      <div className="ap-fields">
        <Field id="demo-reason" label="Reason" value={reason} onChange={setReason} />
        <Field id="demo-name" label="Corrected name" value={name} onChange={setName} />
      </div>
      <div className="academy-actions">
        <button type="button" className="academy-outline-btn" onClick={() => act(() => ({ ...demo, reg: replaceCertificate(demo.reg, latest.reference, { reference: ref, learnerName: name }, reason, at) }))}>Replace certificate</button>
        <button type="button" className="academy-outline-btn" onClick={() => act(() => ({ ...demo, reg: revokeCertificate(demo.reg, latest.reference, reason, at) }))}>Revoke certificate</button>
        {active
          ? <button type="button" className="academy-outline-btn" onClick={() => act(() => ({ cycles: demo.cycles.map((c) => (c === active ? { ...c, status: "completed", completedAt: at } : c)), reg: registerCertificate(demo.reg, { ...sampleCertificate(settings, at, latest.learnerName, demo.reg.certificates.length + 1), cycle: active.number }) }))}>Complete renewal cycle</button>
          : <button type="button" className="academy-outline-btn" onClick={() => act(() => ({ ...demo, cycles: startRenewalCycle(demo.cycles, latest, at) }))}>Start renewal cycle</button>}
      </div>
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
      <div className="ap-grid">
        <div><h3>Audit trail</h3><ul className="ap-bullets">{demo.reg.audit.map((e, i) => <li key={i}>{formatDate(e.at)} · {e.reference} {e.action}: {e.reason}</li>)}</ul></div>
        <div><h3>Cycles</h3><ul className="ap-bullets">{demo.cycles.map((c) => <li key={c.number}>Cycle {c.number} · {c.mode === "initial" ? "first course" : "full retake"} · {c.status}</li>)}</ul></div>
        <div><h3>Reminders (inactive)</h3><ul className="ap-bullets">{latest.expiresAt ? reminderSchedule(latest.expiresAt).map((r) => <li key={r.days}>{r.days} days before: {formatDate(r.dueAt)}{Date.parse(r.dueAt) <= Date.parse(at) ? " · would be due" : ""}</li>) : <li>None</li>}</ul></div>
      </div>
    </Card>
  );
}

export function CertificatePanel(props: PanelProps) {
  const { w, edit, saving } = props;
  const lesson = certificateLesson(w);
  const [s, setS] = useState<CertificateSettings | null>(lesson?.content.certificate ?? null);
  const [name, setName] = useState(SAMPLE_NAME);
  const [now] = useState(() => new Date().toISOString());
  const [error, setError] = useState<string | null>(null);
  const [years, setYears] = useState("0");
  if (!lesson || !s) return <p className="academy-notice">This course has no certificate yet. Import a package that includes one.</p>;
  const errors: FieldError[] = [];
  parseCertificate(s, errors);
  const safe = errors.length ? lesson.content.certificate! : s;
  const set = (patch: Partial<CertificateSettings>) => setS({ ...s, ...patch });
  return (
    <div className="ap-stack">
      <div className="ap-grid">
        <Card title="Certificate settings">
          <fieldset className="ap-stack-sm" disabled={!w.canEdit}>
            <Field id="c-title" label="Programme title" maxLength={80} value={s.programmeTitle} onChange={(programmeTitle) => set({ programmeTitle })} />
            <div className="ap-fields">
              <Field id="c-version" label="Version" maxLength={20} value={s.programmeVersion} onChange={(programmeVersion) => set({ programmeVersion })} />
              <NumberField id="c-valid" label="Validity in months (0 = none)" min={0} max={120} value={s.validityMonths} onChange={(validityMonths) => set({ validityMonths })} />
            </div>
            <Field id="c-sign" label="Title under the signature line" maxLength={60} value={s.signatoryTitle} onChange={(signatoryTitle) => set({ signatoryTitle })} hint="The signature line is left blank." />
            <Check label="I approve this certificate" checked={s.approved} onChange={(approved) => set({ approved })} />
          </fieldset>
          {errors.map((e) => <p key={e.field} className="academy-error">{e.message}</p>)}
          {w.canEdit ? <AcademyButton className="academy-primary-btn w-fit" disabled={saving || errors.length > 0} onClick={() => edit({ action: "certificate", certificate: s })}>Save settings</AcademyButton> : null}
          <p className="ap-text"><strong>Verification:</strong> not available. A QR code will be added only when a protected verification service exists.</p>
        </Card>
        <Card title="Preview">
          <CertificateView c={sampleCertificate(safe, now, name || SAMPLE_NAME)} />
          <Field id="c-name" label="Sample name" maxLength={80} value={name} onChange={setName} />
          <AcademyButton className="academy-outline-btn w-fit" disabled={errors.length > 0} onClick={() => { setError(null); return downloadCertificate(w, s, name).catch((e: Error) => setError(e.message)); }}>Download sample PDF</AcademyButton>
          {error ? <p className="academy-error" role="alert">{error}</p> : null}
        </Card>
      </div>
      <IntroCard {...props} lesson={lesson} />
      <Card title="Recertification">
        <p className="ap-text">Certificates are valid for {RECERTIFICATION.validityMonths} months by default. Reminders are planned {RECERTIFICATION.reminderDays.join(", ")} days before expiry. Renewal opens a new cycle with a full retake, and earlier completions, attempts and certificates are kept.</p>
        <p className="academy-notice">Prepared only. No reminders, scheduled jobs or eligibility restrictions are active.</p>
      </Card>
      <LifecycleDemo key={JSON.stringify(safe)} settings={safe} now={now} />
      <Card title="Badges" actions={<Select label="Preview badges after" value={years} onChange={setYears} options={[0, 1, 2, 3, 5, 7, 10].map((y): [string, string] => [String(y), y ? `After ${y} year${y > 1 ? "s" : ""}` : "On completion"])} />}>
        <p className="academy-hint">Real badges are awarded only from verified completions and continuous valid certification.</p>
        <BadgeGrid earned={BADGES.filter((b) => b.years <= Number(years)).map((b) => b.id)} />
      </Card>
    </div>
  );
}
