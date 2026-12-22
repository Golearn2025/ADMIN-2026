"use client";

import { useEffect, useMemo, useState } from "react";
import type { QuestionnaireAnswers, VehicleCategoryOption } from "@/lib/chauffeur-profile/questionnaire/types";

type RateField = { id: string; label: string; unit: string };

function penceToInput(value: number | null | undefined): string {
  return typeof value === "number" ? (value / 100).toFixed(2) : "";
}

function parsePoundsToPence(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

function deriveFromHourly(
  current: Record<string, number | null> | undefined,
  hourlyPence: number | null
): Record<string, number | null> {
  const next = { ...(current ?? {}) };
  if (hourlyPence === null) return next;

  const fillIfEmpty = (fieldId: string, value: number) => {
    if (next[fieldId] === null || next[fieldId] === undefined) {
      next[fieldId] = value;
    }
  };

  fillIfEmpty("additional_hour", hourlyPence);
  fillIfEmpty("half_day_5_hours", hourlyPence * 5);
  fillIfEmpty("full_day_10_hours", hourlyPence * 10);
  return next;
}

export function RatesEditor({
  fields,
  categories,
  value,
  onChange,
}: {
  fields: RateField[];
  categories: VehicleCategoryOption[];
  value: QuestionnaireAnswers["q17"];
  onChange: (value: QuestionnaireAnswers["q17"]) => void;
}) {
  const preference = value?.ratePreference === "industry" || value?.ratePreference === "own"
    ? value.ratePreference
    : null;
  const selected = useMemo(() => value?.vehicleCategoryIds ?? [], [value?.vehicleCategoryIds]);
  const selectedKey = selected.join("|");
  const ratesByCategory = value?.ratesByCategory;
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const categoryId of selected) {
      for (const field of fields) {
        next[`${categoryId}:${field.id}`] = penceToInput(ratesByCategory?.[categoryId]?.[field.id]);
      }
    }
    setDrafts(next);
  }, [fields, ratesByCategory, selected, selectedKey]);

  function patch(next: Partial<NonNullable<QuestionnaireAnswers["q17"]>>) {
    onChange({
      ratePreference: preference,
      vehicleCategoryIds: selected,
      ratesByCategory: value?.ratesByCategory ?? {},
      vatRegistered: value?.vatRegistered ?? null,
      ...next,
    });
  }

  function commitRate(categoryId: string, fieldId: string, raw: string) {
    const nextValue = parsePoundsToPence(raw);
    if (raw.trim() && nextValue === null) return;

    let categoryRates: Record<string, number | null> = {
      ...(value?.ratesByCategory?.[categoryId] ?? {}),
      [fieldId]: nextValue,
    };

    if (fieldId === "hourly_rate") {
      categoryRates = deriveFromHourly(categoryRates, nextValue);
    }

    patch({
      ratePreference: "own",
      ratesByCategory: {
        ...(value?.ratesByCategory ?? {}),
        [categoryId]: categoryRates,
      },
    });
  }

  const hasAnyRate = selected.some((categoryId) =>
    Object.values(value?.ratesByCategory?.[categoryId] ?? {}).some(
      (amount) => typeof amount === "number" && amount > 0
    )
  );

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <button
          type="button"
          className="choice-card rounded-2xl px-4 py-3 text-left"
          data-selected={preference === "industry"}
          aria-pressed={preference === "industry"}
          onClick={() => patch({ ratePreference: "industry" })}
        >
          <span className="block text-[#F7F5F0]">I accept the industry rates</span>
          <span className="mt-1 block text-xs leading-5 text-[#B5B5B5]">
            You can continue without entering your own prices.
          </span>
        </button>
        <button
          type="button"
          className="choice-card rounded-2xl px-4 py-3 text-left"
          data-selected={preference === "own"}
          aria-pressed={preference === "own"}
          onClick={() => patch({ ratePreference: "own" })}
        >
          <span className="block text-[#F7F5F0]">I prefer to enter my own rates</span>
          <span className="mt-1 block text-xs leading-5 text-[#B5B5B5]">
            Enter the rates you would like us to consider.
          </span>
        </button>
      </div>

      {preference === "industry" ? (
        <p className="rounded-2xl border border-[#C9AD7F]/20 bg-[#1C1C1C] px-4 py-3 text-sm leading-6 text-[#F7F5F0]/90">
          Accepting these rates does not oblige you to take any job. If an assignment does not
          suit you, you can decline it.
        </p>
      ) : null}

      {preference === "own" ? (
        <>
          <p className="text-sm text-[#B5B5B5]">
            Select one or more vehicle categories. Example models are shown for guidance only.
            Enter your own preferred rates — nothing is prefilled by Vantage Lane.
          </p>
          <div className="space-y-3">
            {categories.map((category) => {
              const active = selected.includes(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  className="choice-card rounded-2xl px-4 py-3 text-left"
                  data-selected={active}
                  aria-pressed={active}
                  onClick={() => {
                    const vehicleCategoryIds = active
                      ? selected.filter((id) => id !== category.id)
                      : [...selected, category.id];
                    const nextRates = { ...(value?.ratesByCategory ?? {}) };
                    if (active) delete nextRates[category.id];
                    patch({
                      ratePreference: "own",
                      vehicleCategoryIds,
                      ratesByCategory: nextRates,
                    });
                  }}
                >
                  <span className="block text-[#F7F5F0]">{category.name}</span>
                  {category.examples?.length ? (
                    <span className="mt-1 block text-xs leading-5 text-[#B5B5B5]">
                      e.g. {category.examples.slice(0, 4).join(", ")}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {selected.map((categoryId) => {
            const category = categories.find((item) => item.id === categoryId);
            return (
              <div key={categoryId} className="space-y-3">
                <div>
                  <p className="text-sm uppercase tracking-[0.16em] text-[#C9AD7F]">
                    {category?.name ?? categoryId}
                  </p>
                  {category?.examples?.length ? (
                    <p className="mt-1 text-xs text-[#B5B5B5]">
                      Examples: {category.examples.slice(0, 4).join(", ")}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-[#B5B5B5]">
                    If you enter an hourly rate, Additional Hour, Half Day and Full Day are
                    calculated automatically when those fields are still empty. You can edit them.
                  </p>
                </div>
                {fields.map((field) => {
                  const key = `${categoryId}:${field.id}`;
                  return (
                    <label key={field.id} className="block space-y-2">
                      <span className="text-sm text-[#F7F5F0]">
                        {field.label}
                        {field.unit === "gbp_per_hour" ? " (£/hour)" : ""}
                        {field.unit === "gbp_per_mile" ? " (£/mile)" : ""}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 text-[#C9AD7F]">£</span>
                        <input
                          className="luxury-input min-w-0 flex-1 rounded-2xl px-4"
                          inputMode="decimal"
                          autoComplete="off"
                          value={drafts[key] ?? ""}
                          onChange={(event) => {
                            const raw = event.target.value.replace(/[^\d.]/g, "");
                            setDrafts((current) => ({ ...current, [key]: raw }));
                          }}
                          onBlur={(event) => commitRate(categoryId, field.id, event.target.value)}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
            );
          })}
        </>
      ) : null}

      {preference ? (
        <div className="space-y-3">
          <p className="text-sm text-[#F7F5F0]">Are you VAT registered?</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: true, label: "Yes" },
              { id: false, label: "No" },
            ].map((option) => (
              <button
                key={String(option.id)}
                type="button"
                className="choice-card rounded-2xl px-4 py-3 text-center"
                data-selected={value?.vatRegistered === option.id}
                aria-pressed={value?.vatRegistered === option.id}
                onClick={() => patch({ vatRegistered: option.id })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {preference === "own" && selected.length > 0 && (!hasAnyRate || value?.vatRegistered === null || value?.vatRegistered === undefined) ? (
        <p className="text-sm text-[#C9AD7F]/85">
          To continue, enter at least one rate and select Yes or No for VAT registration.
        </p>
      ) : null}
      {preference === "industry" && (value?.vatRegistered === null || value?.vatRegistered === undefined) ? (
        <p className="text-sm text-[#C9AD7F]/85">
          To continue, select Yes or No for VAT registration.
        </p>
      ) : null}
    </div>
  );
}
