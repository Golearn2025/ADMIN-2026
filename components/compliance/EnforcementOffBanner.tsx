export function EnforcementOffBanner() {
  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs">
      <span className="font-medium">Enforcement is off.</span>{" "}
      <span className="text-muted-foreground">
        Live jobs still use current production rules. Eligibility is informative until enforcement is authorised.
      </span>
    </div>
  );
}
