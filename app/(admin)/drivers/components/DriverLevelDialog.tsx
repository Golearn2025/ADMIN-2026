"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { driverLevelLabel, normalizeDriverLevel, type DriverLevel } from "@/lib/features/drivers/fleet-table";

const LEVELS: DriverLevel[] = ["STANDARD", "PREFERRED", "VIP", "ELITE"];

export function DriverLevelDialog({
  open,
  onOpenChange,
  driverName,
  currentLevel,
  enabled,
  isProcessing,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driverName: string;
  currentLevel: string | null | undefined;
  enabled: boolean;
  isProcessing: boolean;
  onConfirm: (level: DriverLevel, reason: string) => void;
}) {
  const [level, setLevel] = useState<DriverLevel>(normalizeDriverLevel(currentLevel));
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setLevel(normalizeDriverLevel(currentLevel));
    setReason("");
  }, [open, currentLevel]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setReason("");
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change driver level</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-sm text-muted-foreground">{driverName}</p>
          <p className="text-sm">Current level: {driverLevelLabel(normalizeDriverLevel(currentLevel))}</p>
          {!enabled ? (
            <p className="text-sm text-muted-foreground">
              Level assignment becomes available after the prepared migration is applied.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="driver-level">New level</Label>
                <select
                  id="driver-level"
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={level}
                  onChange={(event) => setLevel(event.target.value as DriverLevel)}
                  disabled={isProcessing}
                >
                  {LEVELS.map((item) => (
                    <option key={item} value={item}>
                      {driverLevelLabel(item)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="driver-level-reason">Reason</Label>
                <textarea
                  id="driver-level-reason"
                  className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isProcessing}>
            Cancel
          </Button>
          {enabled ? (
            <Button
              type="button"
              disabled={isProcessing || !reason.trim()}
              onClick={() => onConfirm(level, reason.trim())}
            >
              {isProcessing ? "Saving…" : "Confirm change"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
