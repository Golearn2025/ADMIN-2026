"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReviewPanel } from "@/components/driver-profile/questionnaire/ReviewPanel";
import { isPhase1Placeholder, validateDraft } from "@/lib/chauffeur-profile/questionnaire/validation";
import { formatUkDateTime } from "@/lib/utils/uk-date";

type ProfileDetail = {
  questionnaireStatus: string;
  cycleNumber: number | null;
  lastSubmittedAt: string | null;
  submissionCount: number;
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
  scoresReady: boolean;
  overallScore: number | null;
  scores: Record<string, number | null> | null;
};

export function DriverIntelligenceTab({ driverId }: { driverId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schemaReady, setSchemaReady] = useState(true);
  const [dataMode, setDataMode] = useState("memory");
  const [profile, setProfile] = useState<ProfileDetail | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load profile");
      setSchemaReady(Boolean(data.schemaReady));
      setDataMode(data.dataMode || "memory");
      setProfile(data.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to load profile");
        if (cancelled) return;
        setSchemaReady(Boolean(data.schemaReady));
        setDataMode(data.dataMode || "memory");
        setProfile(data.profile);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load profile");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  async function reopen() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/chauffeur-intelligence/${driverId}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Reopened by Admin" }),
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

  const canReopen =
    profile?.questionnaireStatus === "SUBMITTED" ||
    profile?.questionnaireStatus === "REVIEWED";

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Chauffeur Intelligence</h3>
        <p className="text-sm text-muted-foreground">
          Professional questionnaire status, submitted answers and internal
          self-declared compatibility scores.
        </p>
      </div>

      {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {profile ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{profile.questionnaireStatus}</Badge>
            <Badge variant="secondary">Cycle {profile.cycleNumber ?? "—"}</Badge>
            <Badge variant="secondary">{profile.submissionCount} submissions</Badge>
            {profile.overallScore != null ? (
              <Badge>Overall {profile.overallScore}</Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Last submitted:{" "}
            {profile.lastSubmittedAt
              ? formatUkDateTime(profile.lastSubmittedAt)
              : "Not submitted"}
          </p>
          <p className="text-sm text-muted-foreground">
            Storage: {dataMode}
            {!schemaReady ? " · questionnaire tables are not applied yet" : ""}
          </p>
          <Link className="text-sm text-primary underline" href={`/chauffeur-intelligence/${driverId}`}>
            Open full profile answers
          </Link>
          {profile.submissions.map((submission) => (
            <div key={submission.id} className="rounded-md border px-3 py-2">
              <p className="mb-3 text-sm">
                Submitted {formatUkDateTime(submission.submittedAt)}
              </p>
              {isPhase1Placeholder(submission.answers) ? (
                <p className="text-sm text-muted-foreground">
                  Phase 1 foundation submission. Reopen to collect the 20 professional questions.
                </p>
              ) : (
                <ReviewPanel
                  variant="admin"
                  answers={validateDraft(submission.answers ?? {}).answers}
                />
              )}
            </div>
          ))}
          {canReopen ? (
            <Button className="w-full sm:w-auto" onClick={() => void reopen()} disabled={busy}>
              {busy ? "Reopening…" : "Reopen questionnaire"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
