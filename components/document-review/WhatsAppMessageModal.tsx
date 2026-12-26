"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { firstNameFromDriverName } from "@/lib/document-intelligence/notify-driver";
import { normalizePhoneForLink, openWhatsAppChat } from "@/lib/utils/phone-links";

export type WhatsAppIssue = {
  key: string;
  label: string;
  kind: "missing" | "expired" | "unreadable" | "incorrect" | "replacement" | "expiring";
};

function messageFor(firstName: string, issues: WhatsAppIssue[]) {
  if (issues.length === 0) {
    return `Hello ${firstName},\n\nWe are reviewing your Vantage Lane documents. Please check the Driver App if we need anything else.\n\nThank you,\nVantage Lane`;
  }
  return [
    `Hello ${firstName},`,
    "",
    "Please review the following documents for Vantage Lane:",
    "",
    ...issues.map((issue) => `- ${issue.label}`),
    "",
    "Thank you,",
    "Vantage Lane",
  ].join("\n");
}

export function WhatsAppMessageModal({
  open,
  onOpenChange,
  driverName,
  phone,
  issues,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driverName: string | null;
  phone?: string | null;
  issues: WhatsAppIssue[];
  onRecorded?: (message: string) => void;
}) {
  const firstName = firstNameFromDriverName(driverName);
  const [selected, setSelected] = useState<string[]>(issues.map((issue) => issue.key));
  const chosen = useMemo(
    () => issues.filter((issue) => selected.includes(issue.key)),
    [issues, selected]
  );
  const [message, setMessage] = useState(messageFor(firstName, issues));
  const canOpen = Boolean(normalizePhoneForLink(phone));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>WhatsApp message</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {issues.map((issue) => (
            <label key={issue.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(issue.key)}
                onChange={() => {
                  const next = selected.includes(issue.key)
                    ? selected.filter((key) => key !== issue.key)
                    : [...selected, issue.key];
                  setSelected(next);
                  setMessage(messageFor(firstName, issues.filter((item) => next.includes(item.key))));
                }}
              />
              {issue.label}
            </label>
          ))}
          <Textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={8} />
          <p className="text-xs text-muted-foreground">
            Opening WhatsApp does not mark the message as delivered.
          </p>
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(message);
              onRecorded?.(message);
            }}
          >
            Copy message
          </Button>
          <Button
            type="button"
            className="bg-emerald-500 text-white hover:bg-emerald-600"
            disabled={!canOpen}
            onClick={() => {
              openWhatsAppChat(phone, message);
              onRecorded?.(message);
            }}
          >
            Open WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
