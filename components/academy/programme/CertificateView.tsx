import { Award, Lock } from "lucide-react";
import { BADGES, CERTIFICATE_WORDING as W, formatDate, SAMPLE_MARK, type IssuedCertificate } from "@/lib/academy/programme/certificates";

export function CertificateView({ c }: { c: IssuedCertificate }) {
  const facts: Array<[string, string]> = [["Reference", c.reference], ["Version", c.programmeVersion], ["Completed", formatDate(c.completedAt)], ["Issued", formatDate(c.issuedAt)]];
  if (c.expiresAt) facts.push(["Valid until", formatDate(c.expiresAt)]);
  return (
    <div className="vl-cert-wrap">
      <article className="vl-cert" aria-label="Certificate of Completion">
        {c.sample ? <p className="vl-cert-sample">{SAMPLE_MARK}</p> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/academy/brand/vantage-lane-monogram.png" alt="Vantage Lane" />
        <p className="vl-cert-academy">{W.academy}</p>
        <p className="vl-cert-heading">{W.heading}</p>
        <p className="vl-cert-small"><em>{W.intro}</em></p>
        <p className="vl-cert-name">{c.learnerName}</p>
        <p className="vl-cert-small">{W.completed}</p>
        <p className="vl-cert-title">{c.programmeTitle}</p>
        <p className="vl-cert-small">{W.closing}</p>
        <div className="vl-cert-foot">
          <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="vl-cert-sign">{c.signatoryTitle}</p>
        </div>
        <p className="vl-cert-note">{W.disclaimer}</p>
      </article>
    </div>
  );
}

export function BadgeGrid({ earned }: { earned: string[] }) {
  return (
    <ul className="vl-badges">
      {BADGES.map((b) => {
        const on = earned.includes(b.id);
        return (
          <li key={b.id} data-earned={on}>
            <span className="vl-badge-icon">{on ? <Award size={24} aria-hidden /> : <Lock size={18} aria-hidden />}</span>
            <strong>{b.title}</strong>
            <small>{b.rule}</small>
            <em>{on ? "Earned (preview)" : "Locked"}</em>
          </li>
        );
      })}
    </ul>
  );
}
