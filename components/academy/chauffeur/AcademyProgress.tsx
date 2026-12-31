type AcademyProgressProps = {
  percent: number;
  label?: string;
};

export function AcademyProgress({ percent, label }: AcademyProgressProps) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div>
      {label ? <p className="support">{label}</p> : null}
      <div className="academy-c-progress" role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
