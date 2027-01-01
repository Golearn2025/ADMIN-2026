"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Settings } from "lucide-react";
import { AcademyBrand } from "./AcademyBrand";
import { AcademySubnav } from "./AcademySubnav";
import { AcademyAccountControls } from "./AcademyAccountControls";
import { useAcademyStudioChrome } from "./AcademyStudioChrome";

function isStudioPath(pathname: string) {
  return (
    pathname.startsWith("/academy/studio") ||
    /^\/academy\/courses\/[^/]+/.test(pathname) ||
    pathname.startsWith("/academy/templates")
  );
}

export function AcademyShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const studio = isStudioPath(pathname);
  const { chrome } = useAcademyStudioChrome();
  return (
    <div className="academy-studio flex min-h-full min-w-0 w-full flex-1 flex-col">
      <header className="academy-studio-header">
        <Link href="/academy" className="academy-studio-brand">
          <AcademyBrand compact />
          <span className="academy-studio-divider" />
          <span className="academy-studio-product">{studio ? "Academy Studio" : "Academy"}</span>
        </Link>
        <div className="academy-studio-header-actions">
          {studio ? (
            <>
              <span className="academy-studio-saved">
                <Check size={14} strokeWidth={2.2} />
                {chrome.saving ? "Saving" : chrome.saved ? "Saved" : "Unsaved"}
              </span>
              {chrome.onSettings ? (
                <button type="button" className="academy-studio-header-link" onClick={chrome.onSettings}>
                  <Settings size={15} strokeWidth={1.8} />
                  Course settings
                </button>
              ) : null}
              {chrome.onSave ? (
                <button type="button" className="academy-primary-btn academy-primary-btn-compact" onClick={chrome.onSave} disabled={chrome.saving || !chrome.canEdit}>
                  Save draft
                </button>
              ) : null}
            </>
          ) : null}
          <AcademyAccountControls />
        </div>
      </header>
      {studio ? null : <AcademySubnav pathname={pathname} />}
      <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${studio ? "academy-studio-main-flush" : "academy-studio-main"}`}>{children}</div>
    </div>
  );
}
