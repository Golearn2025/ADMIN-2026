import Link from "next/link";

export function BrandShell({
  eyebrow,
  title,
  children,
  wide = false,
}: {
  eyebrow?: string;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-dvh px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-10">
      <div
        className={`mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full flex-col ${
          wide ? "max-w-2xl" : "max-w-xl"
        }`}
      >
        <header className="mb-6 flex flex-col items-center text-center sm:mb-8">
          <Link href="/driver-profile" className="mb-3 inline-flex items-center justify-center sm:mb-4">
            <img
              src="/api/driver-profile/logo"
              alt="Vantage Lane"
              className="h-16 w-auto max-w-[220px] object-contain sm:h-28"
            />
          </Link>
          <p className="mb-3 text-[10px] uppercase tracking-[0.22em] text-[#C9AD7F] sm:text-[11px] sm:tracking-[0.32em]">
            Chauffeur Professional Profile
          </p>
          <div className="gold-line mb-4 w-24 sm:mb-5" />
          {eyebrow ? (
            <p className="mb-3 text-[11px] uppercase tracking-[0.22em] text-[#C9AD7F]/85 sm:tracking-[0.28em]">
              {eyebrow}
            </p>
          ) : null}
          <h1
            className="px-1 text-[1.7rem] leading-tight text-[#F7F5F0] sm:text-4xl"
            style={{ fontFamily: "var(--font-profile-display), Georgia, serif" }}
          >
            {title}
          </h1>
        </header>
        <main className="luxury-card flex-1 rounded-3xl px-4 py-6 sm:px-8 sm:py-9">
          {children}
        </main>
        <footer className="mt-5 text-center text-[10px] uppercase tracking-[0.18em] text-[#B5B5B5]/70 sm:mt-6 sm:text-[11px] sm:tracking-[0.22em]">
          Private chauffeur onboarding
        </footer>
      </div>
    </div>
  );
}
