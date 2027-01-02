"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api/apiClient";

type LearnerDetail = {
  id: string;
  kind: "driver" | "learner";
  displayName: string;
  status: string;
  linkedDriverId: string | null;
  linkedDriverName: string | null;
  historicalLearnerId: string | null;
  enrolments: Array<{
    id: string;
    courseId: string;
    courseTitle: string;
    versionNumber: number;
    cycleNumber: number;
    status: string;
    completedAt: string | null;
    progressPercent: number;
    firstLessonId: string | null;
  }>;
};

export default function AcademyLearnerDetailPage() {
  const params = useParams<{ learnerId: string }>();
  const router = useRouter();
  const [data, setData] = useState<LearnerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [driverId, setDriverId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [courses, setCourses] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [drivers, setDrivers] = useState<Array<{ id: string; displayName: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [simulationNote, setSimulationNote] = useState<string | null>(null);

  function load() {
    setLoading(true);
    setError(null);
    apiFetch(`/api/admin/academy/learners/${params.learnerId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load learner.");
        setData(body);
        setDisplayName(body.displayName ?? "");
        setDirty(false);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    apiFetch("/api/admin/academy/courses?pageSize=50")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) return;
        const listed = (body.courses ?? []) as Array<{ id: string; title: string; status?: string }>;
        setCourses(
          listed.map((course) => ({
            id: course.id,
            title: course.title,
            status: course.status ?? "draft",
          }))
        );
        const nextId = listed.find((course) => course.status === "published")?.id ?? listed[0]?.id;
        if (nextId) setCourseId(nextId);
      })
      .catch(() => undefined);
    apiFetch("/api/admin/academy/learners?kind=driver&pageSize=50")
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) setDrivers(body.learners ?? []);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.learnerId]);

  async function save() {
    if (!data || data.kind !== "learner") return;
    setSaving(true);
    let response: Response;
    let body;
    try {
      response = await apiFetch(`/api/admin/academy/learners/${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({ displayName }),
      });
      body = await response.json();
    } catch {
      setError("Unable to save learner. Please try again.");
      return;
    } finally {
      setSaving(false);
    }
    if (!response.ok) {
      setError(body.error || "Unable to save learner.");
      return;
    }
    setData(body);
    setDirty(false);
  }

  async function convert() {
    if (!data) return;
    setSaving(true);
    const response = await apiFetch(`/api/admin/academy/learners/${data.id}/convert`, {
      method: "POST",
      body: JSON.stringify({ driverId }),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to convert learner.");
      return;
    }
    setData(body);
  }

  async function enrol() {
    if (!data || !courseId) return;
    setSaving(true);
    const payload =
      data.kind === "driver" || data.linkedDriverId
        ? { courseId, driverId: data.kind === "driver" ? data.id : data.linkedDriverId }
        : { courseId, learnerId: data.id };
    const response = await apiFetch("/api/admin/academy/enrolments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to enrol.");
      return;
    }
    load();
  }

  async function simulate() {
    const enrolment = data?.enrolments.find((item) => item.status === "active" || item.status === "invited");
    if (!enrolment?.firstLessonId) {
      setError("Open an enrolment before running the local learning simulation.");
      return;
    }
    setSaving(true);
    setSimulationNote(null);
    const response = await apiFetch("/api/admin/academy/simulation", {
      method: "POST",
      body: JSON.stringify({
        enrolmentId: enrolment.id,
        lessonId: enrolment.firstLessonId,
        action: "complete",
      }),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to run the local learning simulation.");
      return;
    }
    setSimulationNote("Local simulation saved progress for the designated synthetic learner.");
    load();
  }

  async function recertify() {
    if (!data || !courseId) return;
    setSaving(true);
    const payload =
      data.kind === "driver" || data.linkedDriverId
        ? { action: "recertify", courseId, driverId: data.kind === "driver" ? data.id : data.linkedDriverId }
        : { action: "recertify", courseId, learnerId: data.id };
    const response = await apiFetch("/api/admin/academy/enrolments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to start recertification.");
      return;
    }
    load();
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="academy-studio-title">{data?.displayName ?? "Learner"}</h1>
          <p className="academy-studio-lead">Enrolment history stays on the original identity and course version.</p>
        </div>
        <button type="button" className="academy-ghost-btn" onClick={() => router.push("/academy/learners")}>
          Back to learners
        </button>
      </div>
      <div className="space-y-6">
        {loading ? <p className="academy-studio-muted text-sm">Loading learner…</p> : null}
        {error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-destructive">{error}</p>
            <button type="button" className="academy-ghost-btn" onClick={load}>
              Retry
            </button>
          </div>
        ) : null}
        {data ? (
          <>
            <div className="flex flex-wrap gap-2">
              <span className="academy-required-pill">{data.kind === "driver" ? "VL driver" : "External learner"}</span>
              <span className="academy-required-pill">{data.status}</span>
              {data.linkedDriverName ? <span className="academy-required-pill">Linked: {data.linkedDriverName}</span> : null}
              {data.historicalLearnerId && data.kind === "driver" ? (
                <span className="academy-required-pill">Historical learner kept</span>
              ) : null}
            </div>
            {data.kind === "learner" ? (
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="learner-name">
                  Display name
                </label>
                <input
                  id="learner-name"
                  className="h-10 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm"
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    setDirty(true);
                  }}
                />
                {dirty ? <p className="text-sm text-muted-foreground">Unsaved changes</p> : null}
                <AcademyButton loading={saving} className="academy-gold-btn" onClick={save} disabled={saving || !dirty}>
                  Save learner
                </AcademyButton>
              </div>
            ) : null}
            {data.kind === "learner" && !data.linkedDriverId ? (
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="driver-id">
                  Convert to existing VL driver
                </label>
                <select
                  id="driver-id"
                  className="h-10 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm"
                  value={driverId}
                  onChange={(event) => setDriverId(event.target.value)}
                >
                  <option value="">Choose an existing VL driver</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.displayName}
                    </option>
                  ))}
                </select>
                <button type="button" className="academy-ghost-btn" onClick={convert} disabled>
                  Convert learner
                </button>
              </div>
            ) : null}
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="course-id">
                Course
              </label>
              <select
                id="course-id"
                className="h-10 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm"
                value={courseId}
                onChange={(event) => setCourseId(event.target.value)}
              >
                <option value="">Choose a course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="academy-gold-btn" onClick={enrol} disabled>
                Enrol on current published version
              </button>
              <button type="button" className="academy-ghost-btn" onClick={recertify} disabled>
                Start recertification cycle
              </button>
              <button type="button" className="academy-ghost-btn" onClick={simulate} disabled>
                Run local learning simulation
              </button>
              <p className="academy-studio-muted text-sm">Enrolment and activation stay off.</p>
            </div>
            {simulationNote ? <p className="academy-studio-muted text-sm">{simulationNote}</p> : null}
            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide academy-studio-muted">Enrolment history</h2>
              {data.enrolments.length === 0 ? (
                <p className="academy-studio-muted text-sm">No enrolments yet.</p>
              ) : (
                data.enrolments.map((enrolment) => (
                  <div key={enrolment.id} className="academy-studio-card px-4 py-3">
                    <p className="font-medium">{enrolment.courseTitle}</p>
                    <p className="academy-studio-muted text-sm">
                      Version {enrolment.versionNumber} · cycle {enrolment.cycleNumber} · {enrolment.status} ·{" "}
                      {enrolment.progressPercent}%{enrolment.completedAt ? ` · completed ${enrolment.completedAt}` : ""}
                    </p>
                  </div>
                ))
              )}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
