"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/apiClient";
import type { LessonBuilderView } from "@/lib/academy/contracts";

export default function LessonBuilderPage() {
  const params = useParams<{ lessonId: string }>();
  const [data, setData] = useState<LessonBuilderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("text");
  const [minutes, setMinutes] = useState(2);
  const [mediaId, setMediaId] = useState("");
  const [statement, setStatement] = useState("");
  const [body, setBody] = useState("");
  const [instructionsText, setInstructionsText] = useState("");
  const [doText, setDoText] = useState("");
  const [dontText, setDontText] = useState("");
  const [practicePrompt, setPracticePrompt] = useState("");
  const [practiceQuote, setPracticeQuote] = useState("");
  const [answersText, setAnswersText] = useState("");
  const [correctAnswerId, setCorrectAnswerId] = useState("");

  function hydrate(view: LessonBuilderView) {
    setData(view);
    setTitle(view.lesson.title);
    setTemplate(view.lesson.template);
    setMinutes(view.lesson.minutes);
    setMediaId(view.lesson.mediaId ?? "");
    setStatement(view.lesson.content.statement ?? "");
    setBody(view.lesson.content.body ?? "");
    setInstructionsText(
      view.lesson.content.instructions.map((item) => `${item.tone}|${item.title}|${item.body}`).join("\n")
    );
    setDoText((view.lesson.content.comparison?.doItems ?? []).map((item) => `${item.title}|${item.body}`).join("\n"));
    setDontText(
      (view.lesson.content.comparison?.dontItems ?? []).map((item) => `${item.title}|${item.body}`).join("\n")
    );
    setPracticePrompt(view.lesson.content.practice?.prompt ?? "");
    setPracticeQuote(view.lesson.content.practice?.quote ?? "");
    setAnswersText(
      (view.lesson.content.practice?.answers ?? []).map((item) => `${item.id}|${item.label}`).join("\n")
    );
    setCorrectAnswerId(view.lesson.content.practice?.correctAnswerId ?? "");
  }

  useEffect(() => {
    apiFetch(`/api/admin/academy/lessons/${params.lessonId}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load lesson.");
        hydrate(payload);
      })
      .catch((err: Error) => setError(err.message));
  }, [params.lessonId]);

  async function save() {
    setSaving(true);
    setError(null);
    const instructions = instructionsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [tone, itemTitle, itemBody] = line.split("|");
        return {
          id: `instruction-${index + 1}`,
          tone: tone === "negative" ? "negative" : "positive",
          title: itemTitle ?? "",
          body: itemBody ?? "",
        };
      });
    const parseItems = (value: string, prefix: string) =>
      value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, index) => {
          const [itemTitle, itemBody] = line.split("|");
          return { id: `${prefix}-${index + 1}`, title: itemTitle ?? "", body: itemBody ?? "" };
        });
    const answers = answersText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [id, label] = line.split("|");
        return { id: id || `answer-${index + 1}`, label: label ?? id ?? "" };
      });
    const payload = {
      title,
      template,
      minutes,
      mediaId: mediaId || null,
      statement,
      body,
      instructions,
      comparison:
        template === "do_dont"
          ? { doItems: parseItems(doText, "do"), dontItems: parseItems(dontText, "dont") }
          : data?.lesson.content.comparison ?? null,
      practice:
        template === "interactive_scenario" || template === "knowledge_check"
          ? {
              ...(data?.lesson.content.practice ?? {}),
              prompt: practicePrompt,
              quote: practiceQuote || null,
              answers,
              correctAnswerId,
            }
          : data?.lesson.content.practice ?? null,
    };
    const response = await apiFetch(`/api/admin/academy/lessons/${params.lessonId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(result.error || "Unable to save lesson.");
      return;
    }
    hydrate(result);
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title={data?.lesson.title ?? "Lesson builder"}
        subtitle={data ? `${data.lesson.courseTitle} · ${data.lesson.versionStatus}` : "Structured lesson content"}
        actions={
          <div className="flex gap-2">
            {data ? (
              <Button variant="outline" asChild>
                <Link href={`/academy/learn/${data.lesson.courseId}/lessons/${data.lesson.id}`}>Preview lesson</Link>
              </Button>
            ) : null}
            <Button onClick={save} disabled={saving || !data?.canEdit}>
              Save lesson
            </Button>
          </div>
        }
      />
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:px-6 md:px-8">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="space-y-2">
          <Label htmlFor="lesson-title">Title</Label>
          <Input id="lesson-title" value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="template">Template</Label>
            <select
              id="template"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={template}
              onChange={(event) => setTemplate(event.target.value)}
            >
              {(data?.templates ?? []).map((item) => (
                <option key={item.id} value={item.id} disabled={!item.implemented}>
                  {item.number} {item.title}
                  {item.implemented ? "" : " — deferred"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="minutes">Minutes</Label>
            <Input
              id="minutes"
              type="number"
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="media">Optional media reference</Label>
          <select
            id="media"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={mediaId}
            onChange={(event) => setMediaId(event.target.value)}
          >
            <option value="">No photograph</option>
            {(data?.mediaLibrary ?? []).map((media) => (
              <option key={media.id} value={media.id}>
                {media.alt}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="statement">Statement</Label>
          <Input id="statement" value={statement} onChange={(event) => setStatement(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="body">Body</Label>
          <Textarea id="body" value={body} onChange={(event) => setBody(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="instructions">Instructions (`positive|Title|Body` per line)</Label>
          <Textarea
            id="instructions"
            value={instructionsText}
            onChange={(event) => setInstructionsText(event.target.value)}
          />
        </div>
        {template === "do_dont" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="do-items">Do items (`Title|Body`)</Label>
              <Textarea id="do-items" value={doText} onChange={(event) => setDoText(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dont-items">Don&apos;t items (`Title|Body`)</Label>
              <Textarea id="dont-items" value={dontText} onChange={(event) => setDontText(event.target.value)} />
            </div>
          </>
        ) : null}
        {template === "interactive_scenario" || template === "knowledge_check" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="quote">Scenario quote</Label>
              <Input id="quote" value={practiceQuote} onChange={(event) => setPracticeQuote(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="prompt">Prompt</Label>
              <Input
                id="prompt"
                value={practicePrompt}
                onChange={(event) => setPracticePrompt(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="answers">Answers (`id|Label`)</Label>
              <Textarea id="answers" value={answersText} onChange={(event) => setAnswersText(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="correct">Approved answer id</Label>
              <Input
                id="correct"
                value={correctAnswerId}
                onChange={(event) => setCorrectAnswerId(event.target.value)}
              />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
