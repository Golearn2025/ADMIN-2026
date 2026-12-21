import Link from "next/link";
import { BrandShell } from "@/components/driver-profile/BrandShell";

export default function SessionExpiredPage() {
  return (
    <BrandShell eyebrow="Session" title="Your private session has expired">
      <div className="space-y-6 text-[15px] leading-7 text-[#F7F5F0]/80">
        <p>
          For your security, questionnaire sessions are short-lived. Please
          confirm your registered email again to continue, if the profile
          remains available.
        </p>
        <Link
          href="/driver-profile/identify"
          className="luxury-button inline-flex w-full items-center justify-center rounded-full px-6 py-4 text-xs font-medium uppercase"
        >
          Start again
        </Link>
      </div>
    </BrandShell>
  );
}
