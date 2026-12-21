"use client";

export function RankingEditor({
  options,
  ranked,
  onChange,
}: {
  options: Array<{ id: string; label: string }>;
  ranked: string[];
  onChange: (ranked: string[]) => void;
}) {
  const labels = ["First Priority", "Second Priority", "Third Priority"];

  function move(index: number, direction: -1 | 1) {
    const next = [...ranked];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="space-y-5">
      {ranked.length ? (
        <div className="space-y-2">
          {ranked.map((id, index) => (
            <div
              key={id}
              className="space-y-3 rounded-2xl border border-[#C9AD7F]/25 px-4 py-3"
            >
              <p className="text-sm leading-6">
                <span className="mr-2 text-[#C9AD7F]">0{index + 1}</span>
                {labels[index]} — {options.find((option) => option.id === id)?.label}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  className="ghost-button rounded-full px-2 text-xs uppercase"
                  onClick={() => move(index, -1)}
                >
                  Up
                </button>
                <button
                  type="button"
                  className="ghost-button rounded-full px-2 text-xs uppercase"
                  onClick={() => move(index, 1)}
                >
                  Down
                </button>
                <button
                  type="button"
                  className="ghost-button rounded-full px-2 text-xs uppercase"
                  onClick={() => onChange(ranked.filter((value) => value !== id))}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="space-y-3">
        {options.map((option) => {
          const selected = ranked.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              className="choice-card rounded-2xl px-4 py-3"
              data-selected={selected}
              aria-pressed={selected}
              onClick={() => {
                if (selected) {
                  onChange(ranked.filter((value) => value !== option.id));
                  return;
                }
                if (ranked.length >= 3) return;
                onChange([...ranked, option.id]);
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
