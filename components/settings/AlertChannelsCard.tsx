"use client";

import { useEffect, useState } from "react";
import { BellOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Channels = {
  alertCallEnabled: boolean;
  alertSmsEnabled: boolean;
  alertWhatsappEnabled: boolean;
};

type Outcome = "sent" | "failed" | "off";
type Report = { call: Outcome; sms: Outcome; whatsapp: Outcome };

const OUTCOME_LABEL: Record<Outcome, string> = {
  sent: "sent",
  failed: "failed",
  off: "switched off",
};

const ROWS: { key: keyof Channels; label: string; hint: string }[] = [
  {
    key: "alertCallEnabled",
    label: "Phone call",
    hint: "Rings the dispatch numbers on a new booking, and again as a reminder.",
  },
  {
    key: "alertSmsEnabled",
    label: "SMS",
    hint: "Sends the dispatch numbers a text on a new booking.",
  },
  {
    key: "alertWhatsappEnabled",
    label: "WhatsApp",
    hint: "Sends the dispatch numbers a WhatsApp message on a new booking.",
  },
];

/** The three new-booking alerts, each on or off. Saved at once; the site reads them before every alert. */
export function AlertChannelsCard() {
  const [channels, setChannels] = useState<Channels | null>(null);
  const [saving, setSaving] = useState<keyof Channels | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<Report | null>(null);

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
      .catch(() => active && setError("Could not load the alert settings."));
    return () => {
      active = false;
    };
  }, []);

  const toggle = async (key: keyof Channels) => {
    if (!channels || saving) return;
    const next = !channels[key];
    setError(null);
    setSaving(key);
    setChannels({ ...channels, [key]: next });
    try {
      const res = await fetch("/api/admin/dispatch/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      if (!res.ok) throw new Error("save");
    } catch {
      setChannels({ ...channels, [key]: !next });
      setError("Could not save. The switch was put back.");
    } finally {
      setSaving(null);
    }
  };

  const sendTest = async () => {
    setError(null);
    setReport(null);
    setTesting(true);
    try {
      const res = await fetch("/api/admin/dispatch/test-alert", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.report) throw new Error(data.error || "test");
      setReport(data.report as Report);
    } catch (err) {
      setError(
        err instanceof Error && err.message !== "test"
          ? err.message
          : "The test alert could not be sent."
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="sm:col-span-2 lg:col-span-2">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellOff className="h-4 w-4 text-muted-foreground" />
          Alerts
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          What the team receives when a new booking arrives. Switch one off
          while testing.
        </p>
        <ul className="divide-y rounded-md border">
          {ROWS.map((row) => {
            const on = channels?.[row.key] ?? false;
            return (
              <li
                key={row.key}
                className="flex items-center justify-between gap-4 p-3"
              >
                <div>
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-muted-foreground">{row.hint}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={row.label}
                  disabled={!channels || saving !== null}
                  onClick={() => toggle(row.key)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                    on ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-background shadow transition-transform ${
                      on ? "translate-x-5" : ""
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={sendTest}
            disabled={!channels || testing}
            className="rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50"
          >
            {testing ? "Sending…" : "Send a test alert"}
          </button>
          <p className="text-xs text-muted-foreground">
            Rings, texts and WhatsApps the dispatch numbers once, for a made-up
            booking. Alerts that are switched off are skipped.
          </p>
        </div>
        {report ? (
          <ul className="space-y-1 text-sm" aria-live="polite">
            {ROWS.map((row) => {
              const key =
                row.key === "alertCallEnabled"
                  ? "call"
                  : row.key === "alertSmsEnabled"
                    ? "sms"
                    : "whatsapp";
              return (
                <li key={key}>
                  {row.label}: <strong>{OUTCOME_LABEL[report[key]]}</strong>
                </li>
              );
            })}
          </ul>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
