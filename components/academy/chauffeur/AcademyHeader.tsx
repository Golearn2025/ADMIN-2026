"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { ChevronLeft } from "lucide-react";
import { AcademyBrand } from "@/components/academy/admin/AcademyBrand";

type AcademyHeaderProps = {
  variant: "home" | "lesson";
  onBack?: () => void;
  onExit?: () => void;
  exitLabel?: string;
  pending?: "back" | "exit" | null;
};

export function AcademyHeader({ variant, onBack, onExit, exitLabel, pending }: AcademyHeaderProps) {
  if (variant === "home") {
    return (
      <header className="academy-c-header academy-c-header-home">
        <AcademyBrand stacked />
      </header>
    );
  }

  return (
    <header className="academy-c-header academy-c-header-lesson">
      <AcademyButton className="academy-c-icon-btn" loading={pending === "back"} disabled={Boolean(pending)} onClick={onBack} aria-label="Back">
        <ChevronLeft size={24} strokeWidth={1.7} />
      </AcademyButton>
      <AcademyBrand stacked />
      <AcademyButton className="academy-c-exit" loading={pending === "exit"} disabled={Boolean(pending)} onClick={onExit}>
        {exitLabel ?? "Save & exit"}
      </AcademyButton>
    </header>
  );
}
