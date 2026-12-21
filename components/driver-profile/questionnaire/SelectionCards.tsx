"use client";

type Option = {
  id: string;
  label: string;
};

export function SelectionCards({
  options,
  selectedIds,
  onToggle,
}: {
  options: Option[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-3" role="group">
      {options.map((option) => {
        const selected = selectedIds.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            className="choice-card flex items-center justify-between rounded-2xl px-4 py-3"
            data-selected={selected}
            aria-pressed={selected}
            onClick={() => onToggle(option.id)}
          >
            <span className="pr-3 text-left leading-6">{option.label}</span>
            <span className="selected-mark" aria-hidden="true">
              ✓
            </span>
          </button>
        );
      })}
    </div>
  );
}
