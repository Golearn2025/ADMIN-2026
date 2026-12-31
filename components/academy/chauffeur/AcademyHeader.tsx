"use client";

import { ChevronLeft } from "lucide-react";

type AcademyHeaderProps = {
  variant: "home" | "lesson";
  onBack?: () => void;
  onExit?: () => void;
};

export function AcademyHeader({ variant, onBack, onExit }: AcademyHeaderProps) {
  if (variant === "home") {
    return (
      <header className="academy-c-header academy-c-header-home">
        <div className="academy-c-brand">
          <img className="academy-c-monogram" src="/academy/brand/vantage-lane-monogram.png" alt="" />
          <span>VANTAGE LANE</span>
        </div>
      </header>
    );
  }

  return (
    <header className="academy-c-header academy-c-header-lesson">
      <button type="button" className="academy-c-icon-btn" onClick={onBack} aria-label="Back">
        <ChevronLeft size={24} strokeWidth={1.7} />
      </button>
      <img
        className="academy-c-monogram academy-c-monogram-centre"
        src="/academy/brand/vantage-lane-monogram.png"
        alt="Vantage Lane"
      />
      <button type="button" className="academy-c-exit" onClick={onExit}>
        Save & exit
      </button>
    </header>
  );
}
