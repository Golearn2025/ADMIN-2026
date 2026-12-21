"use client";

export function RatingGroup({
  categories,
  ratings,
  onRate,
}: {
  categories: Array<{ id: string; label: string }>;
  ratings: Record<string, number>;
  onRate: (categoryId: string, rating: number) => void;
}) {
  const rated = categories.filter((category) => ratings[category.id]).length;
  return (
    <div className="space-y-5">
      <p className="text-xs uppercase tracking-[0.16em] text-[#B5B5B5]">
        {rated} of {categories.length} categories rated
      </p>
      {categories.map((category) => (
        <div key={category.id} className="space-y-2">
          <p className="text-sm text-[#F7F5F0]">{category.label}</p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((rating) => (
              <button
                key={rating}
                type="button"
                className="rating-btn w-full rounded-full"
                data-selected={ratings[category.id] === rating}
                aria-pressed={ratings[category.id] === rating}
                aria-label={`${category.label}: ${rating}`}
                onClick={() => onRate(category.id, rating)}
              >
                {rating}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
