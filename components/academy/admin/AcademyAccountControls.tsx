"use client";

import { useEffect, useState } from "react";
import { OrganizationSwitcher } from "@/components/OrganizationSwitcher";
import { UserMenu } from "@/components/layout/user-menu";

export function AcademyAccountControls() {
  const [currentOrgId, setCurrentOrgId] = useState<string | null>(null);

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

  return (
    <div className="academy-account-controls">
      <div className="academy-org-switcher">
        <OrganizationSwitcher
          currentOrgId={currentOrgId}
          onOrganizationChange={(orgId) => {
            setCurrentOrgId(orgId);
            localStorage.setItem("currentOrganizationId", orgId);
          }}
        />
      </div>
      <UserMenu />
    </div>
  );
}
