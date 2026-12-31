"use client";

import { ChevronLeft } from "lucide-react";

type AcademyHeaderProps = {
  variant: "home" | "lesson";
  onBack?: () => void;
  onExit?: () => void;
};

function BrandMark({ labelled }: { labelled: boolean }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={labelled ? "academy-c-monogram academy-c-monogram-centre" : "academy-c-monogram"}
        src="/academy/brand/vantage-lane-monogram.png"
        alt={labelled ? "Vantage Lane" : ""}
        width={22}
        height={34}
      />
    </>
  );
}

export function AcademyHeader({ variant, onBack, onExit }: AcademyHeaderProps) {
  if (variant === "home") {
    return (
      <header className="academy-c-header academy-c-header-home">
        <div className="academy-c-brand">
          <BrandMark labelled={false} />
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
      <BrandMark labelled />
      <button type="button" className="academy-c-exit" onClick={onExit}>
        Save & exit
      </button>
    </header>
  );
}
