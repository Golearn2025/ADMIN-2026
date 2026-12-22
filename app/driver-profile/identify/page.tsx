"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandShell } from "@/components/driver-profile/BrandShell";
import { ProfileSpinner } from "@/components/driver-profile/ProfileSpinner";

export default function IdentifyPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/driver-profile/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, companyWebsite }),
      });
      const data = (await response.json()) as { available?: boolean };
      if (data.available) {
        router.push("/driver-profile/questionnaire");
        return;
      }
      router.push("/driver-profile/unavailable");
    } catch {
      setBusy(false);
      router.push("/driver-profile/unavailable");
    }
  }

  return (
    <BrandShell eyebrow="Eligibility" title="Confirm your registered email">
      {busy ? (
        <div className="py-8">
          <ProfileSpinner label="Checking your email in our database. Please wait." />
        </div>
      ) : (
        <form className="space-y-6" onSubmit={onSubmit}>
          <p className="text-[15px] leading-7 text-[#F7F5F0]/80">
            Enter the email address associated with your Vantage Lane chauffeur
            account. We will continue only if this profile is currently available.
          </p>
          <label className="block space-y-2">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#C9AD7F]/80">
              Registered email
            </span>
            <input
              className="luxury-input w-full rounded-2xl px-4 py-3.5 text-base"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <div className="hidden" aria-hidden="true">
            <label>
              Company website
              <input
                tabIndex={-1}
                autoComplete="off"
                value={companyWebsite}
                onChange={(event) => setCompanyWebsite(event.target.value)}
              />
            </label>
          </div>
          <button
            className="luxury-button w-full rounded-full px-6 py-4 text-xs font-medium uppercase"
            type="submit"
            disabled={busy}
          >
            Continue
          </button>
        </form>
      )}
    </BrandShell>
  );
}
