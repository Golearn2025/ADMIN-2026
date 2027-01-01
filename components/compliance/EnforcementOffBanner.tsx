export function EnforcementOffBanner() {
  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs">
      <span className="font-medium">Job eligibility uses the central engine.</span>{" "}
      <span className="text-muted-foreground">
        Live offers, acceptance and trip start follow driver eligibility after the production functions are applied. Admin dispatch uses the same engine after the Render deploy.
      </span>
    </div>
  );
}
