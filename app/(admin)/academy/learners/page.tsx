"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AcademyLearners } from "@/components/academy/admin/AcademyLearners";
import "@/components/academy/programme/programme.css";

function Inner() {
  const q = useSearchParams();
  return <AcademyLearners key={q.toString()} show={q.get("show")} course={q.get("course")} />;
}

export default function AcademyLearnersPage() {
  return <Suspense fallback={<p className="academy-hint">Loading learners…</p>}><Inner /></Suspense>;
}
