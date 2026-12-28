"use client";

import { useState, useEffect } from "react";
import { Menu } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { OrganizationSwitcher } from "@/components/OrganizationSwitcher";
import { Button } from "@/components/ui/button";
import { DocumentAutoReviewPoller } from "@/components/document-intelligence/DocumentAutoReviewPoller";
import { AdminNotificationBell } from "./admin-notification-bell";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";

export function Topbar() {
  const [currentOrgId, setCurrentOrgId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const savedOrgId = localStorage.getItem("currentOrganizationId");
    if (savedOrgId) setCurrentOrgId(savedOrgId);

    let cancelled = false;
    void fetch("/api/admin/switch-organization")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || cancelled) return;
        const nextOrgId = data.currentOrganizationId || savedOrgId || null;
        if (nextOrgId) {
          setCurrentOrgId(nextOrgId);
          localStorage.setItem("currentOrganizationId", nextOrgId);
        } else if (!savedOrgId) {
          setCurrentOrgId("ALL");
        }
      })
      .catch(() => {
        if (!savedOrgId) setCurrentOrgId(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleOrganizationChange = (orgId: string) => {
    setCurrentOrgId(orgId);
    localStorage.setItem("currentOrganizationId", orgId);
  };

  return (
    <>
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:px-4 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 md:gap-4">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 lg:hidden"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Deschide meniul"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex shrink-0 items-center gap-2">
            <BrandLogo className="h-8 w-8 rounded-md sm:h-9 sm:w-9" />
            <h1 className="hidden truncate text-base font-semibold text-primary sm:inline sm:text-lg">
              Vantage Lane
            </h1>
          </div>
          <div className="min-w-0 flex-1 md:flex-none md:max-w-[280px]">
            <OrganizationSwitcher
              currentOrgId={currentOrgId}
              onOrganizationChange={handleOrganizationChange}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <AdminNotificationBell />
          <UserMenu />
        </div>
      </div>
      <DocumentAutoReviewPoller />
      <MobileNav open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
    </>
  );
}
