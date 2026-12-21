"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  PUBLIC_PROFILE_ADMIN_FALLBACK_URL,
  PUBLIC_PROFILE_SHARE_URL,
} from "@/lib/chauffeur-profile/types";

export function ShareProfileLink() {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(PUBLIC_PROFILE_SHARE_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-4 rounded-lg border bg-card p-4 sm:mx-6 md:mx-8">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        Link for chauffeurs
      </p>
      <p className="mt-2 break-all text-sm font-medium text-foreground">
        {PUBLIC_PROFILE_SHARE_URL}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Share this address with drivers. They open it on the phone, confirm the
        registered email and complete the professional profile.
      </p>
      <p className="mt-2 break-all text-xs text-muted-foreground">
        Until the profile domain is connected on Render, the same form is also
        available at {PUBLIC_PROFILE_ADMIN_FALLBACK_URL}.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button className="w-full sm:w-auto" onClick={() => void copyLink()}>
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button className="w-full sm:w-auto" variant="outline" asChild>
          <a href={PUBLIC_PROFILE_SHARE_URL} target="_blank" rel="noreferrer">
            Open form
          </a>
        </Button>
      </div>
    </div>
  );
}
