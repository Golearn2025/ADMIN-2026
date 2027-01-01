"use client";

import { ChevronLeft } from "lucide-react";
import { AcademyBrand } from "@/components/academy/admin/AcademyBrand";

type AcademyHeaderProps = {
  variant: "home" | "lesson";
  onBack?: () => void;
  onExit?: () => void;
  exitLabel?: string;
};

export function AcademyHeader({ variant, onBack, onExit, exitLabel }: AcademyHeaderProps) {
  if (variant === "home") {
    return (
      <header className="academy-c-header academy-c-header-home">
        <AcademyBrand stacked />
      </header>
    );
  }

  return (
    <header className="academy-c-header academy-c-header-lesson">
      <button type="button" className="academy-c-icon-btn" onClick={onBack} aria-label="Back">
        <ChevronLeft size={24} strokeWidth={1.7} />
      </button>
      <AcademyBrand stacked />
      <button type="button" className="academy-c-exit" onClick={onExit}>
        {exitLabel ?? "Save & exit"}
      </button>
    </header>
  );
}
