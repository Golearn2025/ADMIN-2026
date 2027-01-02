"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ProgrammeWorkspace } from "@/components/academy/programme/ProgrammeWorkspace";
import "@/components/academy/chauffeur/concept-c.css";
import "@/components/academy/programme/programme.css";

function Inner() {
  const { courseId, section } = useParams<{ courseId: string; section: string }>();
  const q = useSearchParams();
  return <ProgrammeWorkspace key={`${courseId}-${section}-${q.get("source")}-${q.get("version")}`} version={q.get("version")} courseId={courseId} section={section} source={q.get("source")} go={q.get("go")} pkg={q.get("package")} />;
}

export default function ProgrammePage() {
  return <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}><Inner /></Suspense>;
}
