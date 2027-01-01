"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/apiClient";

type ProfileV2Payload = {
  version: string;
  productionActive: boolean;
  profilingQuestionCount: number;
};

export default function AcademySettingsPage() {
  const [data, setData] = useState<ProfileV2Payload | null>(null);

  useEffect(() => {
    apiFetch("/api/admin/academy/profile-v2")
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) setData(body);
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="academy-studio-title">Settings</h1>
      <div className="academy-studio-card space-y-3 p-5">
        <p className="font-semibold">Academy activation</p>
        <p className="academy-studio-muted text-sm">Driver and learner activation stays off. Production publishing is disabled.</p>
        <p className="text-sm">Language: English (UK)</p>
        <p className="text-sm">Audience: VL chauffeur</p>
      </div>
      <div className="academy-studio-card space-y-3 p-5">
        <p className="font-semibold">Professional Profile {data?.version ?? "v2"}</p>
        <p className="academy-studio-muted text-sm">
          {data?.productionActive ? "Active" : "Defined and inactive"}. {data?.profilingQuestionCount ?? 30} profiling questions remain unused for approval or payout.
        </p>
      </div>
    </div>
  );
}
