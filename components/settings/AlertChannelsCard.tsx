"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertSwitch } from "./AlertSwitch";
import { AlertToast, type AlertToastMessage } from "./AlertToast";

type Channels = {
  alertCallEnabled: boolean;
  alertSmsEnabled: boolean;
  alertWhatsappEnabled: boolean;
};

type Outcome = "sent" | "failed" | "off";
type Report = { call: Outcome; sms: Outcome; whatsapp: Outcome };

const OUTCOME_LABEL: Record<Outcome, string> = {
  sent: "Sent",
  failed: "Failed",
  off: "Switched off",
};

const OUTCOME_STYLE: Record<Outcome, string> = {
  sent: "border-green-500/40 bg-green-500/10 text-green-500",
  failed: "border-destructive/40 bg-destructive/10 text-destructive",
  off: "border-border bg-muted text-muted-foreground",
};

const ROWS: {
  key: keyof Channels;
  report: keyof Report;
  label: string;
  hint: string;
  Icon: LucideIcon;
}[] = [
  {
    key: "alertCallEnabled",
    report: "call",
    label: "Phone call",
    hint: "Rings the dispatch numbers on a new booking, and again as a reminder.",
    Icon: Phone,
  },
  {
    key: "alertSmsEnabled",
    report: "sms",
    label: "SMS",
    hint: "Sends the dispatch numbers a text on a new booking.",
    Icon: MessageSquare,
  },
  {
    key: "alertWhatsappEnabled",
    report: "whatsapp",
    label: "WhatsApp",
    hint: "Sends the dispatch numbers a WhatsApp message on a new booking.",
    Icon: MessageCircle,
  },
];

const KEYS = ROWS.map((row) => row.key);

/** The three new-booking alerts, each on or off, plus one switch for all. Saved at once; the site reads them before every alert. */
export function AlertChannelsCard() {
  const [channels, setChannels] = useState<Channels | null>(null);
  const [saving, setSaving] = useState<keyof Channels | "all" | null>(null);
  const [toast, setToast] = useState<AlertToastMessage | null>(null);
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<Report | null>(null);

  const notify = useCallback((tone: "success" | "error", text: string) => {
    setToast({ id: Date.now(), tone, text });
  }, []);
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/dispatch/settings")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((data) => {
        if (!active) return;
        const s = data.settings;
        setChannels({
          alertCallEnabled: s.alertCallEnabled !== false,
          alertSmsEnabled: s.alertSmsEnabled !== false,
          alertWhatsappEnabled: s.alertWhatsappEnabled !== false,
        });
      })
      .catch(
        () => active && notify("error", "Could not load the alert settings.")
      );
    return () => {
      active = false;
    };
  }, [notify]);

  const save = async (
    change: Partial<Channels>,
    who: keyof Channels | "all",
    done: string
  ) => {
    if (!channels || saving) return;
    const before = channels;
    setSaving(who);
    setChannels({ ...channels, ...change });
    try {
      const res = await fetch("/api/admin/dispatch/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      if (!res.ok) throw new Error("save");
      notify("success", done);
    } catch {
      setChannels(before);
      notify("error", "Could not save. The switch was put back.");
    } finally {
      setSaving(null);
    }
  };

  const toggleOne = (row: (typeof ROWS)[number]) => {
    if (!channels) return;
    const next = !channels[row.key];
    save(
      { [row.key]: next },
      row.key,
      `${row.label} alerts ${next ? "on" : "off"}`
    );
  };

  const onCount = channels ? KEYS.filter((k) => channels[k]).length : 0;
  const allOn = onCount === KEYS.length;
  const allOff = channels !== null && onCount === 0;

  const toggleAll = () => {
    const next = !allOn;
    save(
      {
        alertCallEnabled: next,
        alertSmsEnabled: next,
        alertWhatsappEnabled: next,
      },
      "all",
      next ? "All alerts on" : "All alerts off"
    );
  };

  const sendTest = async () => {
    setReport(null);
    setTesting(true);
    try {
      const res = await fetch("/api/admin/dispatch/test-alert", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.report) throw new Error(data.error || "test");
      setReport(data.report as Report);
      notify("success", "Test alert sent");
    } catch (err) {
      notify(
        "error",
        err instanceof Error && err.message !== "test"
          ? err.message
          : "The test alert could not be sent."
      );
    } finally {
      setTesting(false);
    }
  };

  const status = !channels
    ? "Loading"
    : allOn
      ? "All on"
      : allOff
        ? "All off"
        : `${onCount} of ${KEYS.length} on`;

  return (
    <Card className="sm:col-span-2 lg:col-span-2">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="h-4 w-4 text-muted-foreground" />
          Alerts
          <span
            className={`ml-auto rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              allOff
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : allOn
                  ? "border-green-500/40 bg-green-500/10 text-green-500"
                  : "border-border bg-muted text-muted-foreground"
            }`}
          >
            {status}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          What the team receives when a new booking arrives. Changes are saved
          as soon as you switch.
        </p>

        <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/40 p-3">
          <div>
            <p className="text-sm font-semibold">All alerts</p>
            <p className="text-xs text-muted-foreground">
              One switch for the three channels below.
            </p>
          </div>
          <AlertSwitch
            on={allOn}
            label="All alerts"
            disabled={!channels || saving !== null}
            busy={saving === "all"}
            onToggle={toggleAll}
          />
        </div>

        {allOff ? (
          <p
            className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-500"
            role="status"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Every alert is off. A new booking will not notify the team.
          </p>
        ) : null}

        <ul className="divide-y rounded-lg border">
          {ROWS.map((row) => (
            <li key={row.key} className="flex items-center gap-3 p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                <row.Icon className="h-4 w-4 text-muted-foreground" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{row.label}</p>
                <p className="text-xs text-muted-foreground">{row.hint}</p>
              </div>
              <AlertSwitch
                on={channels?.[row.key] ?? false}
                label={row.label}
                disabled={!channels || saving !== null}
                busy={saving === row.key}
                onToggle={() => toggleOne(row)}
              />
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={sendTest}
            disabled={!channels || testing}
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {testing ? "Sending…" : "Send a test alert"}
          </button>
          <p className="text-xs text-muted-foreground">
            Rings, texts and WhatsApps the dispatch numbers once, for a made-up
            booking. Alerts that are switched off are skipped.
          </p>
        </div>

        {report ? (
          <ul className="flex flex-wrap gap-2" aria-live="polite">
            {ROWS.map((row) => (
              <li
                key={row.report}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${OUTCOME_STYLE[report[row.report]]}`}
              >
                <row.Icon className="h-3 w-3" />
                {row.label}: {OUTCOME_LABEL[report[row.report]]}
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
      <AlertToast message={toast} onDone={clearToast} />
    </Card>
  );
}
