"use client";

import type { ReactNode } from "react";

export type AcademyPreviewDevice = "phone" | "tablet" | "desktop";

const LABELS: Record<AcademyPreviewDevice, string> = {
  phone: "Phone",
  tablet: "Tablet",
  desktop: "Desktop",
};

export function AcademyDevicePreview({
  device,
  children,
  compact = false,
  active = false,
}: {
  device: AcademyPreviewDevice;
  children: ReactNode;
  compact?: boolean;
  active?: boolean;
}) {
  return (
    <figure
      className={`academy-device academy-device-${device}${compact ? " academy-device-compact" : ""}`}
      data-active={active ? "true" : "false"}
    >
      <figcaption className="academy-device-label">{LABELS[device]}</figcaption>
      {device === "desktop" ? (
        <div className="academy-device-browserbar" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      <div className="academy-device-screen">{children}</div>
    </figure>
  );
}
