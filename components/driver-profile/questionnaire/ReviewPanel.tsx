"use client";

import { formatQuestionAnswer } from "@/lib/chauffeur-profile/questionnaire/format";
import { QUESTIONS, QUESTIONNAIRE_SECTIONS } from "@/lib/chauffeur-profile/questionnaire/questions";
import type { QuestionnaireAnswers } from "@/lib/chauffeur-profile/questionnaire/types";

export function ReviewPanel({
  answers,
  confirmed,
  onConfirm,
  onEdit,
  variant = "luxury",
}: {
  answers: QuestionnaireAnswers;
  confirmed?: boolean;
  onConfirm?: (value: boolean) => void;
  onEdit?: (questionNumber: number) => void;
  variant?: "luxury" | "admin";
}) {
  const isAdmin = variant === "admin";

  return (
    <div className="space-y-5">
      {!isAdmin ? (
        <p className="text-[15px] leading-7 text-[#F7F5F0]/85">
          Please take a moment to review your information before submitting your professional profile.
        </p>
      ) : null}
      {QUESTIONNAIRE_SECTIONS.map((section) => (
        <details
          key={section.id}
          className={
            isAdmin
              ? "rounded-lg border bg-card px-4 py-3"
              : "rounded-2xl border border-[#C9AD7F]/15 bg-[#1C1C1C] px-4 py-3"
          }
          open
        >
          <summary
            className={
              isAdmin
                ? "cursor-pointer text-sm font-medium uppercase tracking-[0.12em] text-muted-foreground"
                : "cursor-pointer text-sm uppercase tracking-[0.16em] text-[#C9AD7F]"
            }
          >
            {section.number} — {section.label}
          </summary>
          <div className="mt-4 space-y-4">
            {QUESTIONS.filter((question) => question.sectionId === section.id).map((question) => (
              <div
                key={question.id}
                className={isAdmin ? "border-t pt-3" : "border-t border-white/5 pt-3"}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <p className={isAdmin ? "text-sm text-foreground" : "text-sm leading-6 text-[#F7F5F0]"}>
                    {String(question.number).padStart(2, "0")} — {question.prompt}
                  </p>
                  {onEdit ? (
                    <button
                      type="button"
                      className={
                        isAdmin
                          ? "min-h-11 self-start text-xs uppercase tracking-[0.16em] text-primary"
                          : "min-h-11 self-start text-xs uppercase tracking-[0.16em] text-[#C9AD7F]"
                      }
                      onClick={() => onEdit(question.number)}
                    >
                      Edit
                    </button>
                  ) : null}
                </div>
                <ul
                  className={
                    isAdmin
                      ? "mt-2 space-y-1 text-sm text-muted-foreground"
                      : "mt-2 space-y-1 break-words text-sm text-[#B5B5B5]"
                  }
                >
                  {formatQuestionAnswer(question.id, answers).map((line) => (
                    <li key={`${question.id}-${line}`}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ))}
      {onConfirm ? (
        <label
          className={
            isAdmin
              ? "flex items-start gap-3 text-sm text-foreground"
              : "flex items-start gap-3 text-sm text-[#F7F5F0]/85"
          }
        >
          <input
            type="checkbox"
            className="mt-1 h-5 w-5"
            checked={Boolean(confirmed)}
            onChange={(event) => onConfirm(event.target.checked)}
          />
          I confirm that the information provided is accurate to the best of my knowledge.
        </label>
      ) : null}
    </div>
  );
}
