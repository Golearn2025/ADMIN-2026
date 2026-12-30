export function EnforcementOffBanner() {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <p className="font-medium">Enforcement is off.</p>
      <p className="text-muted-foreground">
        Account Status, Compliance Status and Job Eligibility are calculated by the central engine.
        Live Driver App jobs still use the current production rules until enforcement is authorised.
      </p>
    </div>
  );
}
