"use client";

import { useState } from "react";
import { LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY } from "@/lib/chauffeur-profile/questionnaire/languages";
import type { LanguageAnswer } from "@/lib/chauffeur-profile/questionnaire/types";

export function LanguageFields({
  languages,
  onChange,
}: {
  languages: LanguageAnswer[];
  onChange: (languages: LanguageAnswer[]) => void;
}) {
  const rows = languages.length ? languages : [{ code: "", proficiency: "" }];
  const [queries, setQueries] = useState<Record<number, string>>({});

  return (
    <div className="space-y-4">
      {rows.map((row, index) => {
        const taken = new Set(
          rows
            .filter((_, rowIndex) => rowIndex !== index)
            .map((item) => (item.code === "other" ? `other:${(item.customName ?? "").toLowerCase()}` : item.code))
            .filter(Boolean)
        );
        const needle = (queries[index] ?? "").trim().toLowerCase();
        const filtered = needle
          ? LANGUAGE_OPTIONS.filter((language) => language.label.toLowerCase().includes(needle))
          : LANGUAGE_OPTIONS;
        return (
          <div key={`language-${index}`} className="space-y-3 rounded-2xl border border-[#C9AD7F]/15 p-4">
            <label className="block space-y-2">
              <span className="text-xs uppercase tracking-[0.16em] text-[#C9AD7F]">Language</span>
              <input
                className="luxury-input rounded-2xl px-4"
                placeholder="Search languages"
                value={queries[index] ?? ""}
                onChange={(event) =>
                  setQueries((current) => ({ ...current, [index]: event.target.value }))
                }
              />
              <select
                className="luxury-select rounded-2xl px-4"
                value={row.code}
                onChange={(event) => {
                  const next = [...rows];
                  next[index] = { ...row, code: event.target.value };
                  onChange(next);
                }}
              >
                <option value="">Select language</option>
                {filtered.map((language) => {
                  const disabled =
                    language.id !== "other" && taken.has(language.id) && row.code !== language.id;
                  return (
                    <option key={language.id} value={language.id} disabled={disabled}>
                      {language.label}
                    </option>
                  );
                })}
              </select>
            </label>
            {row.code === "other" ? (
              <input
                className="luxury-input rounded-2xl px-4"
                placeholder="Enter language"
                value={row.customName ?? ""}
                onChange={(event) => {
                  const next = [...rows];
                  next[index] = { ...row, customName: event.target.value };
                  onChange(next);
                }}
              />
            ) : null}
            <label className="block space-y-2">
              <span className="text-xs uppercase tracking-[0.16em] text-[#C9AD7F]">Proficiency</span>
              <select
                className="luxury-select rounded-2xl px-4"
                value={row.proficiency}
                onChange={(event) => {
                  const next = [...rows];
                  next[index] = { ...row, proficiency: event.target.value };
                  onChange(next);
                }}
              >
                <option value="">Select proficiency</option>
                {LANGUAGE_PROFICIENCY.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.label}
                  </option>
                ))}
              </select>
            </label>
            {rows.length > 1 ? (
              <button
                type="button"
                className="min-h-11 text-xs uppercase tracking-[0.16em] text-[#C9AD7F]"
                onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
              >
                Remove
              </button>
            ) : null}
          </div>
        );
      })}
      <button
        type="button"
        className="ghost-button w-full rounded-full px-4 text-xs uppercase"
        onClick={() => onChange([...rows, { code: "", proficiency: "" }])}
      >
        + Add another language
      </button>
    </div>
  );
}
