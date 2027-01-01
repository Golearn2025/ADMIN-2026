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
    <div className="academy-page">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Settings</h1>
          <p className="academy-studio-lead">Academy stays unpublished. Activation and production publishing remain off.</p>
        </div>
      </div>
      <div className="academy-settings-grid">
        <section className="academy-studio-card p-4">
          <p className="mb-2 font-semibold">Academy activation</p>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Driver and learner activation</span>
            <strong>Off</strong>
          </div>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Production publishing</span>
            <strong>Disabled</strong>
          </div>
        </section>
        <section className="academy-studio-card p-4">
          <p className="mb-2 font-semibold">Course defaults</p>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Language</span>
            <strong>English (UK)</strong>
          </div>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Audience</span>
            <strong>VL chauffeur</strong>
          </div>
        </section>
        <section className="academy-studio-card p-4">
          <p className="mb-2 font-semibold">Professional Profile {data?.version ?? "v2"}</p>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Status</span>
            <strong>{data?.productionActive ? "Active" : "Defined and inactive"}</strong>
          </div>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Profiling questions</span>
            <strong>{data?.profilingQuestionCount ?? 30}</strong>
          </div>
          <p className="academy-studio-muted mt-2 text-sm">Questions remain unused for approval or payout.</p>
        </section>
        <section className="academy-studio-card p-4">
          <p className="mb-2 font-semibold">Preview and awards</p>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Learner preview</span>
            <strong>No completion credit</strong>
          </div>
          <div className="academy-settings-row">
            <span className="academy-studio-muted">Certificate presentation</span>
            <strong>Locked</strong>
          </div>
        </section>
      </div>
    </div>
  );
}
