"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DvlaCheckPublic } from "@/lib/document-intelligence/types";
import { formatUkDate, formatUkDateTime } from "@/lib/utils/uk-date";

export function DvlaCheckPanel({
  checks,
  documentId,
  isSaving,
  onStore,
  onRecord,
}: {
  checks: DvlaCheckPublic[];
  documentId: string | null;
  isSaving: boolean;
  onStore: (code: string, documentId: string | null) => Promise<void>;
  onRecord: (checkId: string, result: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div>
        <h3 className="text-base font-semibold">DVLA check code history</h3>
        <p className="text-sm text-muted-foreground">
          Check codes are stored encrypted, expire, and can be used once. The plain code is never shown again.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-2">
          <Label htmlFor="dvla-check-code">Check code</Label>
          <Input
            id="dvla-check-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="off"
            placeholder="Enter once, then verify"
          />
        </div>
        <Button
          type="button"
          disabled={isSaving || code.trim().length < 6}
          onClick={() => {
            void onStore(code.trim(), documentId).then(() => setCode(""));
          }}
        >
          Store check code
        </Button>
      </div>

      {checks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No DVLA checks recorded yet.</p>
      ) : (
        <div className="space-y-2">
          {checks.map((check) => (
            <div
              key={check.id}
              className="flex flex-col gap-2 rounded-md border border-border/70 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap gap-2">
                  <Badge variant={check.used ? "secondary" : "outline"} className="px-2 py-1 text-[10px]">
                    {check.used ? "Used" : "Unused"}
                  </Badge>
                  <Badge variant={check.expired ? "destructive" : "outline"} className="px-2 py-1 text-[10px]">
                    {check.expired ? "Expired" : "Valid window"}
                  </Badge>
                  <Badge variant="outline" className="px-2 py-1 text-[10px]">
                    {check.verificationResult || "pending"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Stored {formatUkDateTime(check.createdAt)} · expires{" "}
                  {formatUkDate(check.codeExpiresAt)}
                  {check.verificationDate ? ` · verified ${formatUkDate(check.verificationDate)}` : ""}
                </p>
              </div>
              {!check.used && !check.expired && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => void onRecord(check.id, "valid")}
                  >
                    Mark valid
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => void onRecord(check.id, "invalid")}
                  >
                    Mark invalid
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
