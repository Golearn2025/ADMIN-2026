"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseListItem } from "@/lib/academy/contracts";

export default function AcademyStudioIndexPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/admin/academy/courses?page=1&pageSize=20")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to open Studio.");
        const courses = (body.courses ?? []) as CourseListItem[];
        if (courses[0]) router.replace(`/academy/courses/${courses[0].id}`);
        else router.replace("/academy/courses");
      })
      .catch((err: Error) => setError(err.message));
  }, [router]);

  return error ? <p className="p-6 text-sm text-destructive">{error}</p> : <p className="p-6 text-sm text-[#716e68]">Opening Studio…</p>;
}
