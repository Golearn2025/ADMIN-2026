"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseBuilderView } from "@/lib/academy/contracts";
import { LESSON_TEMPLATES } from "@/lib/academy/templates";

export default function CourseBuilderPage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const [data, setData] = useState<CourseBuilderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    audience: "vl_chauffeur",
    estimatedDurationMinutes: 20,
    required: true,
    language: "en-GB",
    coverMediaId: "",
  });
  const [moduleTitle, setModuleTitle] = useState("");
  const [lessonTitle, setLessonTitle] = useState("New lesson");
  const [lessonTemplate, setLessonTemplate] = useState("text");

  const load = useCallback(async () => {
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}`);
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to load course.");
      return;
    }
    setData(body);
    setForm({
      title: body.course.title,
      description: body.course.description,
      category: body.course.category,
      audience: body.course.audience,
      estimatedDurationMinutes: body.course.estimatedDurationMinutes,
      required: body.course.required,
      language: body.course.language,
      coverMediaId: body.course.coverMediaId ?? "",
    });
  }, [params.courseId]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  async function saveCourse() {
    setSaving(true);
    setError(null);
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}`, {
      method: "PATCH",
      body: JSON.stringify({
        ...form,
        coverMediaId: form.coverMediaId || null,
      }),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to save course.");
      return;
    }
    setData(body);
  }

  async function addModule() {
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}/modules`, {
      method: "POST",
      body: JSON.stringify({ title: moduleTitle, summary: "" }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to add module.");
      return;
    }
    setModuleTitle("");
    setData(body);
  }

  async function addLesson(moduleId: string) {
    const response = await apiFetch(
      `/api/admin/academy/courses/${params.courseId}/modules/${moduleId}/lessons`,
      {
        method: "POST",
        body: JSON.stringify({ title: lessonTitle, template: lessonTemplate }),
      }
    );
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to add lesson.");
      return;
    }
    setData(body.course);
    router.push(`/academy/lessons/${body.lessonId}`);
  }

  async function moveLesson(moduleId: string, lessonIds: string[], index: number, direction: -1 | 1) {
    const next = [...lessonIds];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const response = await apiFetch(
      `/api/admin/academy/courses/${params.courseId}/modules/${moduleId}/lessons`,
      {
        method: "PATCH",
        body: JSON.stringify({ orderedIds: next }),
      }
    );
    const body = await response.json();
    if (response.ok) setData(body);
    else setError(body.error || "Unable to reorder lessons.");
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title={data?.course.title ?? "Course builder"}
        subtitle="Draft editing stays local. A published snapshot is immutable and is not sent to production."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href={`/academy/courses/${params.courseId}/preview`}>Preview</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/academy/learn/${params.courseId}`}>Chauffeur journey</Link>
            </Button>
            <Button onClick={saveCourse} disabled={saving || !data?.canEdit}>
              Save draft
            </Button>
          </div>
        }
      />
      <div className="grid gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:px-6 md:px-8">
        {error ? <p className="text-sm text-destructive lg:col-span-2">{error}</p> : null}
        <section className="space-y-4 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Course details</h2>
            {data ? <Badge variant="outline">{data.course.versionStatus}</Badge> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="duration">Estimated duration (minutes)</Label>
              <Input
                id="duration"
                type="number"
                value={form.estimatedDurationMinutes}
                onChange={(event) =>
                  setForm({ ...form, estimatedDurationMinutes: Number(event.target.value) })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="audience">Audience</Label>
              <select
                id="audience"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.audience}
                onChange={(event) => setForm({ ...form, audience: event.target.value })}
              >
                <option value="vl_chauffeur">VL chauffeur</option>
                <option value="partner_chauffeur">Partner chauffeur</option>
                <option value="external_learner">External learner</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="language">Language</Label>
              <Input id="language" value={form.language} readOnly />
            </div>
            <div className="space-y-2">
              <Label htmlFor="required">Requirement</Label>
              <select
                id="required"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.required ? "required" : "optional"}
                onChange={(event) => setForm({ ...form, required: event.target.value === "required" })}
              >
                <option value="required">Required</option>
                <option value="optional">Optional</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cover">Cover image reference</Label>
              <select
                id="cover"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.coverMediaId}
                onChange={(event) => setForm({ ...form, coverMediaId: event.target.value })}
              >
                <option value="">No cover image</option>
                {(data?.mediaLibrary ?? []).map((media) => (
                  <option key={media.id} value={media.id}>
                    {media.alt}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Version {data?.course.versionNumber ?? "—"} · language {form.language} · draft status is local only.
          </p>
        </section>
        <section className="space-y-4 rounded-lg border border-border bg-card p-4">
          <h2 className="font-semibold">Modules and lessons</h2>
          {(data?.modules ?? []).map((module) => (
            <div key={module.id} className="space-y-2 rounded-md border border-border p-3">
              <p className="font-medium">{module.title}</p>
              {module.lessons.map((lesson, index) => (
                <div key={lesson.id} className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/academy/lessons/${lesson.id}`} className="hover:underline">
                    {index + 1}. {lesson.title} · {lesson.template}
                  </Link>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        moveLesson(
                          module.id,
                          module.lessons.map((item) => item.id),
                          index,
                          -1
                        )
                      }
                    >
                      Up
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        moveLesson(
                          module.id,
                          module.lessons.map((item) => item.id),
                          index,
                          1
                        )
                      }
                    >
                      Down
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2 pt-2">
                <Input value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} />
                <select
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={lessonTemplate}
                  onChange={(event) => setLessonTemplate(event.target.value)}
                >
                  {LESSON_TEMPLATES.filter((item) => item.implemented).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.number} {item.title}
                    </option>
                  ))}
                </select>
                <Button variant="outline" onClick={() => addLesson(module.id)} disabled={!data?.canEdit}>
                  Add lesson
                </Button>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              placeholder="New module title"
              value={moduleTitle}
              onChange={(event) => setModuleTitle(event.target.value)}
            />
            <Button variant="outline" onClick={addModule} disabled={!data?.canEdit}>
              Add module
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
