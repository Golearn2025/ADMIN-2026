type AcademySegmentedProgressProps = {
  current: number;
  total: number;
};

export function AcademySegmentedProgress({ current, total }: AcademySegmentedProgressProps) {
  const count = Math.max(total, 1);
  return (
    <div
      className="academy-c-segmented"
      style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}
      aria-label={`Lesson ${current} of ${count}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={index < current ? "is-filled" : undefined} />
      ))}
    </div>
  );
}
