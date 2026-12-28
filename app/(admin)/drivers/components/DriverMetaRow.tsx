"use client";

import type { ReactNode } from "react";
import { MapPin, Smartphone } from "lucide-react";
import { formatUkDateTime } from "@/lib/utils/uk-date";

interface DriverMetaRowProps {
  onlineStatus?: string;
  lastOnlineAt?: string;
  lastDeviceLoginAt?: string;
  locationUpdatedAt?: string;
}

function formatTimeAgo(dateString: string | undefined) {
  if (!dateString) return null;

  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins} min ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

export function DriverMetaRow({
  onlineStatus,
  lastOnlineAt,
  lastDeviceLoginAt,
  locationUpdatedAt,
}: DriverMetaRowProps) {
  const items = [
    {
      key: "status",
      node: (
        <div className="flex items-center gap-2">
          <div
            className={`h-2 w-2 rounded-full ${
              onlineStatus === "online" ? "bg-green-500 shadow-lg shadow-green-500/50" : "bg-gray-500"
            }`}
          />
          <span className={onlineStatus === "online" ? "font-medium text-green-500" : "text-muted-foreground"}>
            {onlineStatus === "online" ? "Online" : onlineStatus === "busy" ? "Busy" : "Offline"}
          </span>
        </div>
      ),
    },
    lastOnlineAt
      ? {
          key: "seen",
          node: (
            <span className="text-muted-foreground">
              Last seen: {formatUkDateTime(lastOnlineAt)} ({formatTimeAgo(lastOnlineAt)})
            </span>
          ),
        }
      : null,
    lastDeviceLoginAt
      ? {
          key: "login",
          node: (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Smartphone className="h-3.5 w-3.5" />
              <span>
                Last sign-in: {formatUkDateTime(lastDeviceLoginAt)} ({formatTimeAgo(lastDeviceLoginAt)})
              </span>
            </div>
          ),
        }
      : null,
    locationUpdatedAt
      ? {
          key: "location",
          node: (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" />
              <span>
                Last location: {formatUkDateTime(locationUpdatedAt)} ({formatTimeAgo(locationUpdatedAt)})
              </span>
            </div>
          ),
        }
      : null,
  ].filter(Boolean) as { key: string; node: ReactNode }[];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs md:text-sm">
      {items.map((item, index) => (
        <div key={item.key} className="flex items-center gap-3">
          {index > 0 ? <div className="hidden h-4 w-px bg-border sm:block" /> : null}
          {item.node}
        </div>
      ))}
    </div>
  );
}
