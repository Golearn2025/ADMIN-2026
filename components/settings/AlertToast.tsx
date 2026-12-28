"use client";

import { useEffect } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

export type AlertToastMessage = {
  id: number;
  tone: "success" | "error";
  text: string;
};

type AlertToastProps = {
  message: AlertToastMessage | null;
  onDone: () => void;
};

const SHOW_MS = 3000;

/** A small notice in the corner that goes away by itself. */
export function AlertToast({ message, onDone }: AlertToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  if (!message) return null;
  const ok = message.tone === "success";
  const Icon = ok ? CheckCircle2 : XCircle;

  return (
    <div
      role={ok ? "status" : "alert"}
      aria-live={ok ? "polite" : "assertive"}
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg border bg-background px-4 py-3 text-sm font-medium shadow-lg animate-in fade-in slide-in-from-bottom-2 ${
        ok ? "border-green-500/40" : "border-destructive/40"
      }`}
    >
      <Icon
        className={`h-4 w-4 ${ok ? "text-green-500" : "text-destructive"}`}
      />
      {message.text}
    </div>
  );
}
