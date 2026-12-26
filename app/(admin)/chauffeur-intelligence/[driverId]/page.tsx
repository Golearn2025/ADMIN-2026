"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ReviewPanel } from "@/components/driver-profile/questionnaire/ReviewPanel";
import { buildAdminAnswerPreview } from "@/lib/chauffeur-profile/questionnaire/admin-summary";
import { SCORE_LABELS, type ScoreCode } from "@/lib/chauffeur-profile/scoring/v1";
import { isPhase1Placeholder, validateDraft } from "@/lib/chauffeur-profile/questionnaire/validation";
import { formatUkDateTime } from "@/lib/utils/uk-date";

type ProfileDetail = {
  driverId: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  driverStatus: string;
  questionnaireStatus: string;
  cycleNumber: number | null;
  lastSubmittedAt: string | null;
  submissionCount: number;
  completionPct: number;
  experienceLabel: string | null;
  languagesLabel: string | null;
  locationLabel: string | null;
  vehicleCategoriesLabel: string | null;
  weeklyVolumeLabel: string | null;
  heathrowLuxuryLabel: string | null;
  overallScore: number | null;
  scores: Record<string, number | null> | null;
  scoresReady: boolean;
  scoreNotes: string[];
  evidenceLevel: string | null;
  submissions: Array<{
    id: string;
    submittedAt: string;
    cycleId: string;
    answers?: Record<string, unknown>;
  }>;
  reopenHistory: Array<{
    previousCycleId: string;
    newCycleId: string;
    reason: string | null;
    createdAt: string;
  }>;
  notes: Array<{
    id: string;
    note: string;
    createdAt: string;
    createdBy: string;
  }>;
};

export default function ChauffeurIntelligenceDetailPage() {
  const params = useParams<{ driverId: string }>();
  const driverId = params.driverId;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [reopenReason, setReopenReason] = useState("Authorised reopen for further testing");
  const [note, setNote] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load profile");
      setProfile(data.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverId]);

  async function reopen() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reopenReason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to reopen");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reopen");
    } finally {
      setBusy(false);
    }
  }

  async function markReviewed() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}/review`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to mark as reviewed");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to mark as reviewed");
    } finally {
      setBusy(false);
    }
  }

  async function saveNote(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save note");
      setNote("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save note");
    } finally {
      setBusy(false);
    }
  }

  const canReopen =
    profile?.questionnaireStatus === "SUBMITTED" ||
    profile?.questionnaireStatus === "REVIEWED";
  const canReview = profile?.questionnaireStatus === "SUBMITTED";
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
  const latestAnswers = profile?.submissions[0]?.answers;
  const preview = latestAnswers ? buildAdminAnswerPreview(latestAnswers) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={name || "Chauffeur profile"}
        subtitle="Submitted professional profile answers and internal self-declared compatibility scores."
      />
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 md:px-8">
        <Link className="text-sm text-primary underline" href="/chauffeur-intelligence">
          Back to profiles
        </Link>
        {profile ? (
          <Link className="text-sm text-primary underline" href="/drivers">
            Open Drivers workspace
          </Link>
        ) : null}
      </div>

      {loading ? <p className="px-4 text-sm text-muted-foreground sm:px-6 md:px-8">Loading…</p> : null}
      {error ? <p className="px-4 text-sm text-destructive sm:px-6 md:px-8">{error}</p> : null}

      {profile ? (
        <div className="space-y-4 px-4 pb-8 sm:px-6 md:px-8">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{profile.questionnaireStatus}</Badge>
            <Badge variant="secondary">Cycle {profile.cycleNumber ?? "—"}</Badge>
            <Badge variant="secondary">{profile.submissionCount} submissions</Badge>
            <Badge variant="secondary">{profile.completionPct}% complete</Badge>
            <Badge variant="secondary">Driver {profile.driverStatus}</Badge>
            {profile.overallScore != null ? (
              <Badge>Overall {profile.overallScore}</Badge>
            ) : null}
          </div>

          {profile.scoresReady && profile.scores ? (
            <section className="space-y-3 rounded-lg border p-4">
              <div>
                <h2 className="font-medium">Internal compatibility scores</h2>
                <p className="text-sm text-muted-foreground">
                  Self-declared only. Not verified performance. Higher requested rates do not reduce scores.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {(Object.keys(SCORE_LABELS) as ScoreCode[]).map((code) => (
                  <div key={code} className="rounded-md border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {SCORE_LABELS[code]}
                    </p>
                    <p className="mt-1 text-xl font-semibold">
                      {profile.scores?.[code] ?? "—"}
                    </p>
                  </div>
                ))}
              </div>
              {profile.scoreNotes?.length ? (
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {profile.scoreNotes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          <div className="grid grid-cols-1 gap-3 rounded-lg border p-4 sm:grid-cols-2 xl:grid-cols-3">
            <SummaryItem label="Email" value={profile.email} />
            <SummaryItem
              label="Experience"
              value={profile.experienceLabel ?? preview?.experienceLabel}
            />
            <SummaryItem
              label="Languages"
              value={profile.languagesLabel ?? preview?.languagesLabel}
            />
            <SummaryItem
              label="Location"
              value={profile.locationLabel ?? preview?.locationLabel}
            />
            <SummaryItem
              label="Vehicle categories"
              value={profile.vehicleCategoriesLabel ?? preview?.vehicleCategoriesLabel}
            />
            <SummaryItem
              label="Weekly volume"
              value={profile.weeklyVolumeLabel ?? preview?.weeklyVolumeLabel}
            />
            <SummaryItem
              label="Luxury Heathrow rate"
              value={profile.heathrowLuxuryLabel ?? preview?.heathrowLuxuryLabel}
            />
            <SummaryItem
              label="Last submitted"
              value={
                profile.lastSubmittedAt
                  ? formatUkDateTime(profile.lastSubmittedAt)
                  : null
              }
            />
          </div>

          <div className="flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-end">
            {canReview ? (
              <Button className="w-full md:w-auto" onClick={() => void markReviewed()} disabled={busy}>
                {busy ? "Saving…" : "Mark as reviewed"}
              </Button>
            ) : null}
            {canReopen ? (
              <div className="flex w-full flex-col gap-2 md:max-w-xl">
                <Input
                  className="h-11"
                  value={reopenReason}
                  onChange={(event) => setReopenReason(event.target.value)}
                  placeholder="Reason for reopening"
                />
                <Button className="w-full md:w-auto" variant="outline" onClick={() => void reopen()} disabled={busy}>
                  {busy ? "Reopening…" : "Reopen questionnaire"}
                </Button>
              </div>
            ) : null}
          </div>

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-medium">Admin notes</h2>
            <form className="space-y-3" onSubmit={(event) => void saveNote(event)}>
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Internal note for Chauffeur Relations…"
                rows={3}
              />
              <Button className="w-full sm:w-auto" type="submit" disabled={busy || !note.trim()}>
                Save note
              </Button>
            </form>
            {profile.notes?.length ? (
              <ul className="space-y-2 text-sm text-muted-foreground">
                {profile.notes.map((row) => (
                  <li key={row.id} className="rounded-md border px-3 py-2">
                    <p className="text-foreground">{row.note}</p>
                    <p className="mt-1 text-xs">
                      {formatUkDateTime(row.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No notes yet.</p>
            )}
          </section>

          {profile.submissions.map((submission) => {
            const placeholder = isPhase1Placeholder(submission.answers);
            return (
              <section key={submission.id} className="space-y-3 rounded-lg border p-4">
                <h2 className="font-medium">
                  Submitted {formatUkDateTime(submission.submittedAt)}
                </h2>
                {placeholder ? (
                  <p className="text-sm text-muted-foreground">
                    This is a Phase 1 foundation submission. The 20 professional
                    questions were not collected yet. Reopen the profile to allow
                    a complete Phase 2 submission. The original record is kept.
                  </p>
                ) : (
                  <ReviewPanel
                    variant="admin"
                    answers={validateDraft(submission.answers ?? {}).answers}
                  />
                )}
              </section>
            );
          })}

          {profile.reopenHistory.length ? (
            <section className="rounded-lg border p-4">
              <h2 className="mb-2 font-medium">Reopen history</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {profile.reopenHistory.map((row) => (
                  <li key={`${row.previousCycleId}-${row.createdAt}`}>
                    {formatUkDateTime(row.createdAt)}
                    {row.reason ? ` — ${row.reason}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm text-foreground">{value || "—"}</p>
    </div>
  );
}
