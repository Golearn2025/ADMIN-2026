import { BrandShell } from "@/components/driver-profile/BrandShell";

export default function ConfirmationPage() {
  return (
    <BrandShell title="Professional Profile Completed">
      <div className="space-y-6 text-[15px] leading-7 text-[#F7F5F0]/85">
        <div className="check-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#C9AD7F]">
          <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
            <path
              d="M5 12.5 9.5 17 19 7.5"
              fill="none"
              stroke="#C9AD7F"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <p>Thank you for taking the time to complete your professional profile.</p>
        <p>
          At Vantage Lane, we believe exceptional client experiences begin with
          exceptional chauffeur partnerships.
        </p>
        <p>
          Your insights will help us understand your strengths, respect your
          preferences and create more meaningful opportunities for you.
        </p>
        <p className="text-sm uppercase tracking-[0.18em] text-[#C9AD7F]">
          Profile Completion: 100%
        </p>
        <div className="gold-line" />
        <p className="text-sm text-[#B5B5B5]">
          Vantage Lane
          <br />
          Chauffeur Relations
          <br />
          drivers@vantage-lane.com
        </p>
      </div>
    </BrandShell>
  );
}
