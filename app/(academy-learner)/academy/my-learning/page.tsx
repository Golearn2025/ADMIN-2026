import { Suspense } from "react";
import { MyLearning } from "@/components/academy/chauffeur/MyLearning";

export default function MyLearningPage() {
  return <Suspense fallback={<p className="p-6">Loading Academy…</p>}><MyLearning /></Suspense>;
}
