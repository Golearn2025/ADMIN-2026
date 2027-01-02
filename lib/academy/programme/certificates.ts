/** Certificate, recertification and badge rules. Pure functions; nothing here issues or sends anything. */
import type { CertificateSettings } from "./types";

export const SAMPLE_MARK = "SAMPLE — NOT VALID";
export const SAMPLE_NAME = "Alex Morgan";

export const CERTIFICATE_WORDING = {
  academy: "VANTAGE LANE ACADEMY",
  heading: "CERTIFICATE OF COMPLETION",
  intro: "This is to certify that",
  completed: "has successfully completed the",
  closing: "and has demonstrated the knowledge and professional standards required by the Vantage Lane Academy assessment.",
  disclaimer: "Internal Vantage Lane training certificate.",
};

export type CertificateState = "valid" | "expired" | "revoked" | "replaced";

export type IssuedCertificate = {
  reference: string;
  learnerName: string;
  programmeTitle: string;
  programmeVersion: string;
  signatoryTitle: string;
  cycle: number;
  completedAt: string;
  issuedAt: string;
  expiresAt: string | null;
  status: "issued" | "revoked" | "replaced";
  replaces: string | null;
  sample: boolean;
};

export type CertificateAudit = { at: string; action: "issued" | "revoked" | "replaced"; reference: string; reason: string };
export type CertificateRegister = { certificates: IssuedCertificate[]; audit: CertificateAudit[] };

export function addMonths(iso: string, months: number) {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString();
}

export function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "No expiry";
}

export function certificateState(c: IssuedCertificate, now: string): CertificateState {
  if (c.status !== "issued") return c.status;
  return c.expiresAt && Date.parse(c.expiresAt) <= Date.parse(now) ? "expired" : "valid";
}

export function buildCertificate(settings: CertificateSettings, input: { reference: string; learnerName: string; completedAt: string; issuedAt?: string; cycle?: number; sample: boolean }): IssuedCertificate {
  return {
    reference: input.reference,
    learnerName: input.learnerName,
    programmeTitle: settings.programmeTitle,
    programmeVersion: settings.programmeVersion,
    signatoryTitle: settings.signatoryTitle,
    cycle: input.cycle ?? 1,
    completedAt: input.completedAt,
    issuedAt: input.issuedAt ?? input.completedAt,
    expiresAt: settings.validityMonths ? addMonths(input.completedAt, settings.validityMonths) : null,
    status: "issued",
    replaces: null,
    sample: input.sample,
  };
}

export function sampleCertificate(settings: CertificateSettings, now: string, learnerName = SAMPLE_NAME, sequence = 1) {
  return buildCertificate(settings, { reference: `SAMPLE-${String(sequence).padStart(4, "0")}`, learnerName, completedAt: now, sample: true });
}

export function registerCertificate(register: CertificateRegister, certificate: IssuedCertificate): CertificateRegister {
  if (register.certificates.some((c) => c.reference === certificate.reference)) throw new Error("Duplicate certificate reference.");
  if (register.certificates.some((c) => c.cycle === certificate.cycle && c.status === "issued")) throw new Error("This cycle already has a certificate.");
  return {
    certificates: [...register.certificates, certificate],
    audit: [...register.audit, { at: certificate.issuedAt, action: "issued", reference: certificate.reference, reason: "Assessment passed" }],
  };
}

function changeable(register: CertificateRegister, reference: string, reason: string) {
  const found = register.certificates.find((c) => c.reference === reference);
  if (!found || found.status !== "issued") throw new Error("Only an issued certificate can be changed.");
  if (!reason.trim()) throw new Error("Enter a reason.");
  return found;
}

export function revokeCertificate(register: CertificateRegister, reference: string, reason: string, at: string): CertificateRegister {
  changeable(register, reference, reason);
  return {
    certificates: register.certificates.map((c) => (c.reference === reference ? { ...c, status: "revoked" } : c)),
    audit: [...register.audit, { at, action: "revoked", reference, reason: reason.trim() }],
  };
}

/** A replacement corrects details and keeps the original completion and expiry dates. */
export function replaceCertificate(register: CertificateRegister, reference: string, next: { reference: string; learnerName: string }, reason: string, at: string): CertificateRegister {
  const old = changeable(register, reference, reason);
  if (!next.learnerName.trim()) throw new Error("Enter the learner name.");
  if (register.certificates.some((c) => c.reference === next.reference)) throw new Error("Duplicate certificate reference.");
  return {
    certificates: [
      ...register.certificates.map((c) => (c.reference === reference ? { ...c, status: "replaced" as const } : c)),
      { ...old, reference: next.reference, learnerName: next.learnerName.trim(), issuedAt: at, replaces: reference },
    ],
    audit: [...register.audit, { at, action: "replaced", reference, reason: `${reason.trim()} (replaced by ${next.reference})` }],
  };
}

export const RECERTIFICATION = { validityMonths: 12, reminderDays: [60, 30, 7], mode: "full_retake" as const, remindersActive: false };

const DAY = 86_400_000;

export function reminderSchedule(expiresAt: string) {
  return RECERTIFICATION.reminderDays.map((days) => ({ days, dueAt: new Date(Date.parse(expiresAt) - days * DAY).toISOString() }));
}

export type Cycle = { number: number; status: "active" | "completed"; startedAt: string; completedAt: string | null; mode: "initial" | "full_retake" };

/** Opens the next cycle from the first reminder date. Earlier cycles are returned untouched. */
export function startRenewalCycle(cycles: Cycle[], certificate: IssuedCertificate, now: string): Cycle[] {
  if (cycles.some((c) => c.status === "active")) throw new Error("A cycle is already in progress.");
  if (!certificate.expiresAt) throw new Error("This certificate does not expire.");
  if (certificate.status !== "issued") throw new Error("Only an issued certificate can be renewed.");
  if (Date.parse(now) < Date.parse(reminderSchedule(certificate.expiresAt)[0].dueAt)) throw new Error("Renewal opens 60 days before expiry.");
  const number = Math.max(0, ...cycles.map((c) => c.number)) + 1;
  return [...cycles, { number, status: "active", startedAt: now, completedAt: null, mode: RECERTIFICATION.mode }];
}

export const BADGES = [
  { id: "foundation-completed", title: "Foundation Completed", rule: "Complete every Foundation lesson.", years: 0 },
  { id: "academy-certified", title: "Academy Certified", rule: "Pass the final assessment and hold a valid certificate.", years: 0 },
  ...[1, 2, 3, 5, 7, 10].map((years) => ({
    id: `years-${years}`,
    title: years === 1 ? "1 Year" : `${years} Years`,
    rule: `Hold continuous Academy certification for ${years} ${years === 1 ? "year" : "years"}.`,
    years,
  })),
];

/** Days of gap allowed between one certificate expiring and the next being earned. */
export const CONTINUITY_GRACE_DAYS = 0;

/**
 * OWNER DECISION PENDING: whether a revoked certificate also ends the badge continuity earned
 * before it. The current behaviour is provisional. Certification history is never deleted.
 */
export const REVOCATION_RULE_STATUS = "OWNER DECISION PENDING";

/**
 * Start of the unbroken certification period that covers `now`, or null when none does.
 * Expiry followed by a gap ends a period. Provisionally (see REVOCATION_RULE_STATUS), a revoked
 * certificate and everything before it stop counting for badges. This only reads history. Replaced certificates are ignored because their replacement keeps the same dates.
 */
export function certifiedSince(certificates: IssuedCertificate[], now: string): string | null {
  const at = Date.parse(now);
  const real = certificates.filter((c) => !c.sample && c.status !== "replaced" && Date.parse(c.completedAt) <= at);
  const cut = Math.max(-Infinity, ...real.filter((c) => c.status === "revoked").map((c) => Date.parse(c.completedAt)));
  const chain = real.filter((c) => c.status === "issued" && Date.parse(c.completedAt) > cut)
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt) || a.reference.localeCompare(b.reference));
  let since: string | null = null;
  let until = -Infinity;
  for (const c of chain) {
    if (since === null || Date.parse(c.completedAt) > until + CONTINUITY_GRACE_DAYS * DAY) since = c.completedAt;
    until = Math.max(until, c.expiresAt ? Date.parse(c.expiresAt) : Infinity);
  }
  return until > at ? since : null;
}

/** Awards are derived only from verified records. Sample certificates never qualify. */
export function earnedBadges(input: { lessonsCompleted: boolean; certificates: IssuedCertificate[]; now: string }): string[] {
  const earned: string[] = input.lessonsCompleted ? ["foundation-completed"] : [];
  const since = certifiedSince(input.certificates, input.now);
  if (!since) return earned;
  earned.push("academy-certified");
  for (const badge of BADGES) if (badge.years && Date.parse(addMonths(since, badge.years * 12)) <= Date.parse(input.now)) earned.push(badge.id);
  return earned;
}
