"use client";

import { ChevronRight, Shield } from "lucide-react";

type AcademyLessonRowProps = {
  title: string;
  minutes?: number;
  status?: string;
  onClick?: () => void;
};

export function AcademyLessonRow({ title, minutes, status, onClick }: AcademyLessonRowProps) {
  return (
    <button type="button" className="academy-c-lesson-row" onClick={onClick}>
      <Shield className="academy-c-lesson-icon" size={22} strokeWidth={1.7} />
      <span>
        <span className="academy-c-lesson-title">{title}</span>
        <span className="support">
          {[minutes ? `${minutes} min` : null, status ? status.replace("_", " ") : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <ChevronRight size={18} strokeWidth={1.7} />
    </button>
  );
}
