"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ShareProfileLink } from "@/components/driver-profile/ShareProfileLink";
import { LANGUAGE_OPTIONS } from "@/lib/chauffeur-profile/questionnaire/languages";
import { CANONICAL_VEHICLE_CATEGORIES } from "@/lib/chauffeur-profile/questionnaire/vehicle-categories";
import { formatUkDateTime } from "@/lib/utils/uk-date";

type IntelligenceRow = {
  driverId: string;
  email: string | null;
  driverStatus: string;
  firstName: string | null;
  lastName: string | null;
  questionnaireStatus: string;
  cycleNumber: number | null;
  lastSubmittedAt: string | null;
  submissionCount: number;
  completionPct: number;
  experienceLabel: string | null;
  languagesLabel: string | null;
  locationLabel: string | null;
  vehicleCategoriesLabel: string | null;
  weeklyVolumeLabel: string | null;
  heathrowLuxuryLabel: string | null;
  overallScore: number | null;
};

type Counts = {
  total: number;
  submitted: number;
  reviewed: number;
  inProgress: number;
  scored: number;
};

type MedianRow = {
  vehicleCategoryId: string;
  vehicleCategoryName: string;
  rateType: string;
  rateLabel: string;
  count: number;
  minGbp: number | null;
  medianGbp: number | null;
  maxGbp: number | null;
  meanGbp: number | null;
};

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "SUBMITTED", label: "Submitted" },
  { id: "REVIEWED", label: "Reviewed" },
  { id: "IN_PROGRESS", label: "In progress" },
  { id: "REOPENED", label: "Reopened" },
  { id: "NOT_STARTED", label: "Not started" },
] as const;

const EXPERIENCE_FILTERS = [
  "Less than 1 year",
  "1–2 years",
  "3–4 years",
  "5–9 years",
  "10–14 years",
  "15+ years",
];

function gbp(value: number | null) {
  return value == null ? "—" : `£${value.toFixed(2)}`;
}

export default function ChauffeurIntelligencePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schemaReady, setSchemaReady] = useState(true);
  const [dataMode, setDataMode] = useState("memory");
  const [items, setItems] = useState<IntelligenceRow[]>([]);
  const [medians, setMedians] = useState<MedianRow[]>([]);
  const [counts, setCounts] = useState<Counts>({
    total: 0,
    submitted: 0,
    reviewed: 0,
    inProgress: 0,
    scored: 0,
  });
  const [status, setStatus] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [language, setLanguage] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [experience, setExperience] = useState("");
  const [minScore, setMinScore] = useState("");
  const [sort, setSort] = useState("submitted");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status && status !== "ALL") params.set("status", status);
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (language) params.set("language", language);
      if (location.trim()) params.set("location", location.trim());
      if (category) params.set("category", category);
      if (experience) params.set("experience", experience);
      if (minScore) params.set("minScore", minScore);
      if (sort) params.set("sort", sort);
      const response = await fetch(`/api/admin/chauffeur-intelligence?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load");
      setSchemaReady(Boolean(data.schemaReady));
      setDataMode(data.dataMode || "memory");
      setItems(data.items || []);
      setMedians(data.medians || []);
      setCounts(
        data.counts || {
          total: 0,
          submitted: 0,
          reviewed: 0,
          inProgress: 0,
          scored: 0,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, debouncedQuery, language, category, experience, minScore, sort]);

  const stats = useMemo(
    () => [
      { label: "Profiles", value: counts.total },
      { label: "Submitted", value: counts.submitted },
      { label: "Reviewed", value: counts.reviewed },
      { label: "Scored", value: counts.scored },
    ],
    [counts]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chauffeur Intelligence"
        subtitle="Internal compatibility scores, filters and requested-rate medians. Scores are self-declared and never shown to drivers."
      />

      <div className="grid grid-cols-2 gap-3 px-4 sm:px-6 lg:grid-cols-4 md:px-8">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg border bg-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{stat.label}</p>
            <p className="mt-2 text-2xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      <ShareProfileLink />

      <div className="mx-4 rounded-lg border bg-card p-4 text-sm text-muted-foreground sm:mx-6 md:mx-8">
        Local preview:{" "}
        <Link className="text-primary underline" href="/driver-profile" target="_blank">
          /driver-profile
        </Link>
        . Data mode: <span className="text-foreground">{dataMode}</span>. Score version v1.
        Scores do not penalise higher rates and are not used for automatic exclusion.
        {!schemaReady ? " Questionnaire tables are not available yet." : null}
      </div>

      <div className="flex flex-col gap-3 px-4 lg:flex-row lg:items-center lg:justify-between sm:px-6 md:px-8">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((filter) => (
            <Button
              key={filter.id}
              size="sm"
              className="min-h-10"
              variant={status === filter.id ? "default" : "outline"}
              onClick={() => setStatus(filter.id)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
        <div className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
          <Input
            className="h-11"
            placeholder="Search name, email, language, location…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button className="w-full sm:w-auto" variant="outline" onClick={() => void load()}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-3 px-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 sm:px-6 md:px-8">
        <select
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="">All languages</option>
          {LANGUAGE_OPTIONS.filter((item) => item.id !== "other").map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <Input
          className="h-11"
          placeholder="Location / district, e.g. HA8"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          onBlur={() => void load()}
        />
        <select
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {CANONICAL_VEHICLE_CATEGORIES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={experience}
          onChange={(event) => setExperience(event.target.value)}
        >
          <option value="">All experience</option>
          {EXPERIENCE_FILTERS.map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={minScore}
          onChange={(event) => setMinScore(event.target.value)}
        >
          <option value="">Any overall score</option>
          <option value="50">Overall 50+</option>
          <option value="65">Overall 65+</option>
          <option value="80">Overall 80+</option>
        </select>
        <select
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          <option value="submitted">Sort by submitted</option>
          <option value="score">Sort by overall score</option>
        </select>
      </div>

      {loading ? <p className="px-4 text-sm text-muted-foreground sm:px-6 md:px-8">Loading profiles…</p> : null}
      {error ? <p className="px-4 text-sm text-destructive sm:px-6 md:px-8">{error}</p> : null}

      <div className="space-y-3 px-4 lg:hidden sm:px-6 md:px-8">
        {items.map((item) => (
          <article key={item.driverId} className="space-y-3 rounded-lg border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {[item.firstName, item.lastName].filter(Boolean).join(" ") || "Unnamed"}
                </p>
                <p className="break-all text-xs text-muted-foreground">{item.email}</p>
              </div>
              <Badge variant="outline">{item.questionnaireStatus}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs uppercase text-muted-foreground">Score</p>
                <p className="font-medium">{item.overallScore != null ? item.overallScore : "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Complete</p>
                <p>{item.completionPct}%</p>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Experience</p>
                <p>{item.experienceLabel ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Location</p>
                <p>{item.locationLabel ?? "—"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs uppercase text-muted-foreground">Languages</p>
                <p>{item.languagesLabel ?? "—"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs uppercase text-muted-foreground">Categories</p>
                <p>{item.vehicleCategoriesLabel ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">LHR Luxury</p>
                <p>{item.heathrowLuxuryLabel ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Submitted</p>
                <p>
                  {item.lastSubmittedAt
                    ? formatUkDateTime(item.lastSubmittedAt)
                    : "—"}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Driver: {item.driverStatus} · Cycle {item.cycleNumber ?? "—"}
            </p>
            <Button className="w-full" asChild>
              <Link href={`/chauffeur-intelligence/${item.driverId}`}>Open profile</Link>
            </Button>
          </article>
        ))}
        {!loading && items.length === 0 ? (
          <p className="rounded-lg border bg-card px-4 py-6 text-sm text-muted-foreground">
            No professional profiles match these filters.
          </p>
        ) : null}
      </div>

      <div className="mx-4 hidden overflow-x-auto rounded-lg border lg:mx-6 lg:block md:mx-8">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Chauffeur</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Experience</th>
              <th className="px-4 py-3 font-medium">Languages</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Categories</th>
              <th className="px-4 py-3 font-medium">LHR Luxury</th>
              <th className="px-4 py-3 font-medium">Submitted</th>
              <th className="px-4 py-3 font-medium">Profile</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.driverId} className="border-t align-top">
                <td className="px-4 py-3">
                  <div className="font-medium">
                    {[item.firstName, item.lastName].filter(Boolean).join(" ") || "Unnamed"}
                  </div>
                  <div className="text-xs text-muted-foreground">{item.email}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Driver: {item.driverStatus} · Cycle {item.cycleNumber ?? "—"}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="outline">{item.questionnaireStatus}</Badge>
                  <div className="mt-1 text-xs text-muted-foreground">{item.completionPct}%</div>
                </td>
                <td className="px-4 py-3 font-medium">
                  {item.overallScore != null ? item.overallScore : "—"}
                </td>
                <td className="px-4 py-3">{item.experienceLabel ?? "—"}</td>
                <td className="px-4 py-3 max-w-[220px]">{item.languagesLabel ?? "—"}</td>
                <td className="px-4 py-3">{item.locationLabel ?? "—"}</td>
                <td className="px-4 py-3">{item.vehicleCategoriesLabel ?? "—"}</td>
                <td className="px-4 py-3">{item.heathrowLuxuryLabel ?? "—"}</td>
                <td className="px-4 py-3">
                  {item.lastSubmittedAt
                    ? formatUkDateTime(item.lastSubmittedAt)
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <Link
                    className="text-primary underline"
                    href={`/chauffeur-intelligence/${item.driverId}`}
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-muted-foreground" colSpan={10}>
                  No professional profiles match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <section className="mx-4 mb-8 space-y-3 sm:mx-6 md:mx-8">
        <div>
          <h2 className="text-lg font-semibold">Requested rate medians</h2>
          <p className="text-sm text-muted-foreground">
            Natural requested rates from submitted profiles. Blank answers are excluded and never treated as zero.
          </p>
        </div>
        <div className="space-y-3 lg:hidden">
          {medians.map((row) => (
            <article
              key={`${row.vehicleCategoryId}-${row.rateType}`}
              className="rounded-lg border bg-card p-4"
            >
              <p className="font-medium">{row.vehicleCategoryName}</p>
              <p className="text-sm text-muted-foreground">{row.rateLabel}</p>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Median</p>
                  <p className="font-medium">{gbp(row.medianGbp)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Average</p>
                  <p>{gbp(row.meanGbp)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Min</p>
                  <p>{gbp(row.minGbp)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Max</p>
                  <p>{gbp(row.maxGbp)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Profiles</p>
                  <p>{row.count}</p>
                </div>
              </div>
            </article>
          ))}
          {!medians.length ? (
            <p className="rounded-lg border bg-card px-4 py-6 text-sm text-muted-foreground">
              No submitted rates are available yet.
            </p>
          ) : null}
        </div>
        <div className="hidden overflow-x-auto rounded-lg border lg:block">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/40 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Rate</th>
                <th className="px-4 py-3 font-medium">Profiles</th>
                <th className="px-4 py-3 font-medium">Median</th>
                <th className="px-4 py-3 font-medium">Average</th>
                <th className="px-4 py-3 font-medium">Min</th>
                <th className="px-4 py-3 font-medium">Max</th>
              </tr>
            </thead>
            <tbody>
              {medians.map((row) => (
                <tr key={`${row.vehicleCategoryId}-${row.rateType}`} className="border-t">
                  <td className="px-4 py-3">{row.vehicleCategoryName}</td>
                  <td className="px-4 py-3">{row.rateLabel}</td>
                  <td className="px-4 py-3">{row.count}</td>
                  <td className="px-4 py-3 font-medium">{gbp(row.medianGbp)}</td>
                  <td className="px-4 py-3">{gbp(row.meanGbp)}</td>
                  <td className="px-4 py-3">{gbp(row.minGbp)}</td>
                  <td className="px-4 py-3">{gbp(row.maxGbp)}</td>
                </tr>
              ))}
              {!medians.length ? (
                <tr>
                  <td className="px-4 py-6 text-muted-foreground" colSpan={7}>
                    No submitted rates are available yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
