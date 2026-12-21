import { NextRequest, NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { collectRateSamples, FEATURED_RATE_TYPES } from "@/lib/chauffeur-profile/scoring/insights";
import { getProfileDataMode, getProfileStore } from "@/lib/chauffeur-profile/store";
import type { QuestionnaireStatus } from "@/lib/chauffeur-profile/types";

export async function GET(request: NextRequest) {
  const admin = await requireAdminAccess();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getProfileStore();
  const schemaReady = await store.schemaReady();
  if (schemaReady) {
    try {
      await store.backfillIntelligence();
    } catch {
      // Listing still works from submitted answers if projection tables are unavailable.
    }
  }

  const status = request.nextUrl.searchParams.get("status");
  const query = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const language = (request.nextUrl.searchParams.get("language") || "").trim().toLowerCase();
  const location = (request.nextUrl.searchParams.get("location") || "").trim().toLowerCase();
  const category = (request.nextUrl.searchParams.get("category") || "").trim().toLowerCase();
  const experience = (request.nextUrl.searchParams.get("experience") || "").trim();
  const minScoreRaw = request.nextUrl.searchParams.get("minScore");
  const minScore = minScoreRaw ? Number(minScoreRaw) : null;
  const sort = request.nextUrl.searchParams.get("sort") || "submitted";

  const all = schemaReady ? await store.listAdminProfiles() : [];
  let items = all;

  if (status && status !== "ALL") {
    items = items.filter((item) => item.questionnaireStatus === status);
  }

  if (query) {
    items = items.filter((item) => {
      const haystack = [
        item.email,
        item.firstName,
        item.lastName,
        item.experienceLabel,
        item.languagesLabel,
        item.locationLabel,
        item.vehicleCategoriesLabel,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  if (language) {
    items = items.filter(
      (item) =>
        item.languageCodes.some((code) => code.toLowerCase() === language) ||
        (item.languagesLabel || "").toLowerCase().includes(language)
    );
  }

  if (location) {
    items = items.filter((item) => {
      const haystack = `${item.locationLabel ?? ""} ${item.locationDistrict ?? ""}`.toLowerCase();
      return haystack.includes(location);
    });
  }

  if (category) {
    items = items.filter((item) =>
      item.vehicleCategoryIds.some((id) => id.toLowerCase() === category)
    );
  }

  if (experience) {
    items = items.filter((item) => (item.experienceLabel || "") === experience || item.experienceLabel?.includes(experience));
  }

  if (minScore != null && Number.isFinite(minScore)) {
    items = items.filter((item) => (item.overallScore ?? -1) >= minScore);
  }

  if (sort === "score") {
    items = [...items].sort((a, b) => (b.overallScore ?? -1) - (a.overallScore ?? -1));
  }

  const counts = {
    total: all.length,
    submitted: all.filter((item) => item.questionnaireStatus === "SUBMITTED").length,
    reviewed: all.filter((item) => item.questionnaireStatus === "REVIEWED").length,
    inProgress: all.filter((item) =>
      (["IN_PROGRESS", "NOT_STARTED", "REOPENED"] as QuestionnaireStatus[]).includes(
        item.questionnaireStatus as QuestionnaireStatus
      )
    ).length,
    scored: all.filter((item) => item.overallScore != null).length,
  };

  const latestAnswers = schemaReady ? await store.listLatestSubmittedAnswers() : [];
  const medians = collectRateSamples(latestAnswers.map((row) => row.answers)).filter((row) =>
    (FEATURED_RATE_TYPES as readonly string[]).includes(row.rateType)
  );

  return NextResponse.json({
    schemaReady,
    dataMode: getProfileDataMode(),
    publicPath: "/driver-profile",
    counts,
    items,
    medians,
    scoreVersion: "v1",
  });
}
