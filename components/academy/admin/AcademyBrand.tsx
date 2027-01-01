export function AcademyBrand({
  compact = false,
  stacked = false,
}: {
  compact?: boolean;
  stacked?: boolean;
}) {
  return (
    <span className={stacked ? "academy-brand academy-brand-stacked" : "academy-brand"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="academy-brand-monogram"
        src="/academy/brand/vantage-lane-monogram.png"
        alt=""
        width={compact ? 18 : 22}
        height={compact ? 24 : 28}
      />
      <span className="academy-brand-wordmark">VANTAGE LANE</span>
    </span>
  );
}
