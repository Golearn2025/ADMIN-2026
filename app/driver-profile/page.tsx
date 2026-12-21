import Link from "next/link";
import { BrandShell } from "@/components/driver-profile/BrandShell";
import { QUESTIONNAIRE_SECTIONS } from "@/lib/chauffeur-profile/questionnaire/questions";

export default function WelcomePage() {
  return (
    <BrandShell title="Chauffeur Professional Profile">
      <div className="space-y-6 text-[15px] leading-7 text-[#F7F5F0]/85">
        <p>
          Every chauffeur brings a unique combination of experience, expertise
          and personal qualities.
        </p>
        <p>
          By understanding your professional background and preferences, we can
          better match you with suitable assignments, create more relevant
          opportunities and build a lasting partnership.
        </p>
        <p className="text-sm text-[#B5B5B5]">Estimated completion time: 5–7 minutes.</p>
        <div className="space-y-3">
          {QUESTIONNAIRE_SECTIONS.map((section) => (
            <div
              key={section.id}
              className="rounded-2xl border border-[#C9AD7F]/15 bg-[#1C1C1C] px-4 py-3 text-sm"
            >
              <span className="text-[#C9AD7F]">{section.number}</span>
              <span className="mx-2 text-[#B5B5B5]">—</span>
              {section.label}
            </div>
          ))}
        </div>
        <p className="text-sm leading-6 text-[#B5B5B5]">
          The information you provide will be used to understand your
          professional experience, operational preferences and suitability for
          relevant assignments.
        </p>
        <p className="text-sm leading-6 text-[#B5B5B5]">
          Please read the{" "}
          <a
            href="https://vantage-lane.com/privacy"
            target="_blank"
            rel="noreferrer"
            className="text-[#C9AD7F] underline"
          >
            Vantage Lane Privacy Notice
          </a>
          .
        </p>
        <Link
          href="/driver-profile/identify"
          className="luxury-button mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full px-4 py-3 text-center text-xs font-medium uppercase leading-5"
        >
          Begin My Professional Profile
        </Link>
      </div>
    </BrandShell>
  );
}
