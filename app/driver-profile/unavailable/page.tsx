import Link from "next/link";
import { BrandShell } from "@/components/driver-profile/BrandShell";

export default function UnavailablePage() {
  return (
    <BrandShell eyebrow="Unavailable" title="This questionnaire is not available">
      <div className="space-y-6 text-[15px] leading-7 text-[#F7F5F0]/80">
        <p>This questionnaire is not available for the details provided.</p>
        <p>
          If you believe this is unexpected, please contact the Vantage Lane
          team using the channel already used for your onboarding.
        </p>
        <Link
          href="/driver-profile/identify"
          className="ghost-button inline-flex w-full items-center justify-center rounded-full px-6 py-4 text-xs uppercase"
        >
          Try again
        </Link>
      </div>
    </BrandShell>
  );
}
