export function EnforcementOffBanner() {
  return (
    <div className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs">
      <span className="font-medium">Job Eligibility comes from the central engine.</span>{" "}
      <span className="text-muted-foreground">
        Offers, acceptance and trip start follow Job Eligibility. Legal Compliance, commercial standards and administrative review are shown separately.
      </span>
    </div>
  );
}
