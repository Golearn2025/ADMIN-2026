"use client";

import { useParams } from "next/navigation";
import { AcademyLearnerProfile } from "@/components/academy/admin/AcademyLearners";
import "@/components/academy/programme/programme.css";

export default function AcademyLearnerDetailPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <AcademyLearnerProfile key={learnerId} id={learnerId} />;
}
