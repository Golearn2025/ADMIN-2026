"use client";

import { cn } from "@/lib/utils";
import type { BookingView } from "@/lib/bookings/list-view";

const TABS: Array<{ id: BookingView; label: string; hint: string }> = [
  { id: "today", label: "Today", hint: "Today, live, overdue" },
  { id: "upcoming", label: "Upcoming", hint: "After today" },
  { id: "all", label: "All", hint: "Archive" },
];

export function BookingViewTabs({
  view,
  onChange,
}: {
  view: BookingView;
  onChange: (view: BookingView) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const active = tab.id === view;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              "rounded-lg border px-3 py-2 text-left transition",
              active
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted/40"
            )}
          >
            <div className="text-xs font-semibold">{tab.label}</div>
            <div className="text-[10px]">{tab.hint}</div>
          </button>
        );
      })}
    </div>
  );
}
