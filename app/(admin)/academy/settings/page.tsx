"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api/apiClient";

type ProfileV2Payload = {
  version: string;
  productionActive: boolean;
  profilingQuestionCount: number;
  questions: Array<{ id: string; number: string; prompt: string; type: string; required: boolean }>;
  integrity: Array<{ id: string; title: string }>;
  mapping: Array<{ v2Id: string; v2Number: string; action: string; autoConvert: boolean; notes: string }>;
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
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Academy settings"
        subtitle="Professional Profile V2 is defined locally and is not active in production."
      />
      <div className="space-y-6 px-4 py-6 sm:px-6 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Questionnaire {data?.version ?? "v2"}</Badge>
          <Badge variant="warning">Production inactive</Badge>
          <Badge variant="outline">{data?.profilingQuestionCount ?? 30} profiling questions</Badge>
          <Badge variant="outline">{data?.integrity.length ?? 5} integrity scenarios</Badge>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          V1 remains the live questionnaire. Requested rates stay informational and do not determine payout.
          Self-declared scores do not approve, reject or restrict chauffeurs.
        </p>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Profiling questions</h2>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {(data?.questions ?? []).map((question) => (
              <li key={question.id}>
                {question.number} · {question.id} · {question.prompt}
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">V1 → V2 mapping</h2>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {(data?.mapping ?? []).map((row) => (
              <li key={`${row.v2Id}-${row.v2Number}`}>
                {row.v2Number} · {row.action} · auto-convert {row.autoConvert ? "yes" : "no"} · {row.notes}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
