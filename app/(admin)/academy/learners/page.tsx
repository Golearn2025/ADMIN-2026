"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api/apiClient";

type LearnerRow = {
  id: string;
  kind: "driver" | "learner";
  displayName: string;
  status: string;
  openEnrolments: number;
  completedEnrolments: number;
};

export default function AcademyLearnersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<LearnerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: "1",
      pageSize: "50",
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
    });
    apiFetch(`/api/admin/academy/learners?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load learners.");
        setRows(body.learners ?? []);
        setTotal(body.total ?? 0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [debounced]);

  const openEnrolments = useMemo(() => rows.reduce((sum, row) => sum + row.openEnrolments, 0), [rows]);
  const completedEnrolments = useMemo(() => rows.reduce((sum, row) => sum + row.completedEnrolments, 0), [rows]);

  return (
    <div className="academy-page">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Learners</h1>
          <p className="academy-studio-lead">Academy learners and enrolled identities only. VL drivers are not counted as enrolled until an enrolment exists.</p>
        </div>
      </div>
      <section className="academy-studio-card academy-stat-row">
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Learner records</span>
            <strong>{loading ? "—" : total}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Open enrolments</span>
            <strong>{loading ? "—" : openEnrolments}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Completed</span>
            <strong>{loading ? "—" : completedEnrolments}</strong>
          </div>
        </div>
      </section>
      <div className="academy-studio-card academy-toolbar-card">
        <input
          className="h-11 w-full max-w-xl rounded-xl border bg-white px-3 text-sm"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search learners"
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="academy-studio-muted text-sm">Loading learners…</p> : null}
      {!loading && rows.length === 0 ? (
        <div className="academy-studio-card academy-empty-card">
          <p className="font-semibold">No enrolled Academy learners</p>
          <p className="academy-studio-muted text-sm">Driver and learner activation stays off. Existing VL drivers are not treated as Academy enrolments.</p>
        </div>
      ) : null}
      <div className="academy-list">
        {rows.map((row) => (
          <button key={row.id} type="button" className="academy-studio-card academy-list-row" onClick={() => router.push(`/academy/learners/${row.id}`)}>
            <div>
              <p className="font-semibold">{row.displayName}</p>
              <p className="academy-studio-muted text-sm">{row.kind === "driver" ? "VL driver" : "External learner"} · {row.status}</p>
            </div>
            <span className="text-sm">{row.openEnrolments} open</span>
          </button>
        ))}
      </div>
    </div>
  );
}
