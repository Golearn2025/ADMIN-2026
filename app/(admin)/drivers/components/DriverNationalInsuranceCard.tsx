"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type NinoPayload = {
  status?: string;
  masked?: string | null;
  review_reason?: string | null;
  national_insurance_number?: string | null;
};

export function DriverNationalInsuranceCard({ driverId }: { driverId: string }) {
  const [payload, setPayload] = useState<NinoPayload | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/admin/drivers/${driverId}/national-insurance`)
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) setPayload(data);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load National Insurance Number");
      });
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  const status = payload?.status || "missing";

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h3 className="mb-4 text-lg font-semibold">National Insurance Number</h3>
      <p className="mb-3 text-sm text-muted-foreground">
        Required for operator record-keeping. Format validation is not official verification.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={status === "declared" ? "success" : status === "review_required" ? "warning" : "outline"}>
          {status === "declared" ? "Declared" : status === "review_required" ? "Review required" : "Missing"}
        </Badge>
        <span className="font-mono text-sm">{revealed || payload?.masked || "Not provided"}</span>
      </div>
      {payload?.review_reason ? (
        <p className="mt-2 text-sm text-muted-foreground">{payload.review_reason}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void fetch(`/api/admin/drivers/${driverId}/national-insurance?reveal=1`)
              .then((response) => response.json())
              .then((data) => setRevealed(data.national_insurance_number || null));
          }}
        >
          Reveal full number
        </Button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="AB 12 34 56 C"
          autoComplete="off"
        />
        <Button
          type="button"
          onClick={() => {
            setError(null);
            void fetch(`/api/admin/drivers/${driverId}/national-insurance`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ national_insurance_number: draft }),
            })
              .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Save failed");
                setPayload({ status: data.status, masked: data.masked });
                setDraft("");
                setRevealed(null);
              })
              .catch((err: Error) => setError(err.message));
          }}
        >
          Save correction
        </Button>
      </div>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
