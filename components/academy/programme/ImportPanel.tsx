"use client";

import { AcademyButton, AcademySpinner } from "@/components/academy/AcademySpinner";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ImportIssue, ImportOutcome, ImportPlan, PlanLesson, PlanStatus } from "@/lib/academy/programme/import";
import { allLessons, formatMinutes, type Workspace } from "@/lib/academy/programme/workspace";
import { TEMPLATE_GALLERY_TITLES } from "@/components/academy/admin/TemplateCardPreview";
import { api, Card, Check, LessonPeek, page, request, Select, Stat, Tag } from "./client";

type Context = { courseTitle: string; hosted: boolean; pending?: string | null; canEdit: boolean; packages: Array<{ id: string; name: string; courseCode: string; matches: boolean }>; modules: Array<{ id: string; title: string }> };
type Source = { packageId: string } | { content: unknown };
type Preview = { errors: ImportIssue[]; plan: ImportPlan | null; workspace: Workspace | null; name?: string };
type Result = { outcomes: ImportOutcome[]; error: string | null; duration: number; atomic: boolean };

const STATUS: Record<PlanStatus, [string, "good" | "warn" | undefined]> = {
  new: ["Will be added", "good"], identical: ["Already in course", undefined], changed: ["Update available", "warn"], edited: ["Edited by hand", "warn"],
};
const MATCH: Record<string, string> = { new: "New module", chosen: "Chosen module", content: "Existing module", title: "Existing module", position: "Matched by position" };

export function ImportPanel({ courseId, autoOpen }: { courseId: string; autoOpen?: string | null }) {
  const [ctx, setCtx] = useState<Context | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [text, setText] = useState("");
  const [target, setTarget] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [peek, setPeek] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [exportModule, setExportModule] = useState("");
  const lock = useRef(false);
  const [opening, setOpening] = useState("");
  const url = api(courseId, "/import");

  async function guard(run: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try { await run(); } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(false); }
  }

  const open = (next: Source, targetModuleId = "") => guard(async () => {
    setOpening("packageId" in next ? next.packageId : "");
    const data = await request<Preview>(url, { ...next, targetModuleId });
    setSource(next);
    setTarget(targetModuleId);
    setPreview(data);
    setResult(null);
    setPeek(null);
    setConfirming(false);
    setSelected(new Set(data.plan?.modules.flatMap((m) => m.lessons).filter((l) => l.status === "new").map((l) => l.contentId) ?? []));
  });

  useEffect(() => {
    request<Context>(url).then((c) => {
      setCtx(c);
      if (autoOpen && c.packages.some((p) => p.id === autoOpen)) void open({ packageId: autoOpen });
    }).catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, autoOpen]);

  function readJson(raw: string) {
    try { return open({ content: JSON.parse(raw) }); } catch { setError("This is not valid JSON. Check the file and try again."); }
  }

  const plan = preview?.plan;
  const rows = plan?.modules.flatMap((m) => m.lessons) ?? [];
  const ids = (test: (l: PlanLesson) => boolean) => rows.filter((l) => selected.has(l.contentId) && test(l)).map((l) => l.contentId);
  const add = ids((l) => l.status === "new");
  const replace = ids((l) => l.status !== "new");
  const linkable = rows.filter((l) => l.matchedBy === "title").length;
  const toggle = (list: string[], on: boolean) => setSelected((cur) => {
    const next = new Set(cur);
    list.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });
  const peeked = preview?.workspace && peek ? allLessons(preview.workspace).find((l) => l.id === peek) : null;

  const confirm = () => guard(async () => {
    const done = await request<Result>(url, { ...source, targetModuleId: target, action: "confirm", confirmed: true, token: plan!.token, add, replace, link: linkable > 0 });
    setResult(done);
    setPreview(null);
    setConfirming(false);
    setCtx(await request<Context>(url));
    window.scrollTo({ top: 0 });
  });

  const count = (o: string) => result?.outcomes.filter((x) => x.outcome === o).length ?? 0;

  return (
    <div className="ap-stack">
      {error ? (
        <div className="academy-actions" role="alert">
          <p className="academy-error">{error}</p>
          {source && preview ? <AcademyButton className="academy-link" onClick={() => open(source, target)}>Review again</AcademyButton> : null}
        </div>
      ) : null}

      {result ? (
        <Card title={result.error ? "Import incomplete" : "Import complete"}>
          {result.error ? <p className="academy-error" role="alert">{result.error}</p> : null}
          <div className="ap-stats">
            <Stat label="Added" value={count("added")} tone="good" />
            <Stat label="Replaced" value={count("replaced")} />
            <Stat label="Linked" value={count("linked")} />
            <Stat label="Skipped" value={count("skipped")} />
            {count("failed") ? <Stat label="Failed" value={count("failed")} tone="warn" /> : null}
            {result.error ? null : <Stat label="Course duration" value={formatMinutes(result.duration)} />}
          </div>
          <div className="academy-actions">
            <Link className="academy-primary-btn" href={page(courseId, "review", "source=course")}>Review course</Link>
            <Link className="academy-outline-btn" href={page(courseId, "learn", "source=course")}>Preview as chauffeur</Link>
            <Link className="academy-outline-btn" href={`/academy/courses/${courseId}`}>Open Studio</Link>
            {result.error && source ? <AcademyButton className="academy-outline-btn" onClick={() => open(source, target)}>Resume import</AcademyButton> : null}
          </div>
          <details>
            <summary>Details for each lesson</summary>
            <ul className="ap-list">{result.outcomes.map((o) => <li key={o.contentId}><span>{o.module} · {o.title}</span><Tag tone={o.outcome === "failed" ? "bad" : o.outcome === "added" ? "good" : undefined}>{o.outcome}</Tag></li>)}</ul>
          </details>
        </Card>
      ) : null}

      {!preview && ctx?.pending ? <p className="academy-notice" role="status">{ctx.pending}</p> : null}
      {!preview && ctx ? (
        <div className="ap-grid">
          <Card title="Prepared packages">
            {ctx.packages.map((p) => (
              <div key={p.id} className="ap-stack-sm">
                <strong>{p.name}</strong>
                <p className="academy-hint">{p.matches ? "Prepared for this course. You can review everything before importing." : `Prepared for course ${p.courseCode}.`}</p>
                <div className="academy-actions">
                  <AcademyButton className="academy-primary-btn" loading={busy && opening === p.id} disabled={busy} onClick={() => open({ packageId: p.id })}>Open package</AcademyButton>
                  {p.matches ? <Link className="academy-outline-btn" href={page(courseId, "learn", "source=package")}>Preview whole course</Link> : null}
                </div>
              </div>
            ))}
          </Card>
          <Card title="Import a JSON file">
            <p className="academy-hint">One lesson, several lessons, a module or a whole course. Export a course to see the format.</p>
            <input type="file" disabled={busy} accept=".json,application/json" aria-label="JSON file" onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (file.size > 4_500_000) return setError("The file is too large. The limit is about 4.5 MB.");
              readJson(await file.text());
            }} />
            <textarea className="academy-input" rows={4} aria-label="Paste JSON" placeholder="Or paste JSON here" value={text} onChange={(e) => setText(e.target.value)} />
            <AcademyButton className="academy-outline-btn w-fit" loading={busy && opening === ""} disabled={!text.trim() || busy} onClick={() => readJson(text)}>Check JSON</AcademyButton>
          </Card>
          <Card title="Export content">
            <p className="academy-hint">Download editable content as JSON. The file includes exam answers, so keep it private.</p>
            <div className="academy-actions">
              <Select label="Content to export" value={exportModule} onChange={setExportModule} options={[["", "Whole course"], ...ctx.modules.map((m): [string, string] => [m.id, m.title])]} />
              <a className="academy-outline-btn" href={api(courseId, `/export${exportModule ? `?moduleId=${exportModule}` : ""}`)} download>Export JSON</a>
            </div>
            {ctx.packages.some((p) => p.matches) ? <a className="academy-link w-fit" href={api(courseId, "/export?source=package")} download>Download the prepared package as JSON</a> : null}
          </Card>
        </div>
      ) : null}
      {!ctx && !error ? <p className="academy-hint">Loading…</p> : null}

      {preview && !plan ? (
        <Card title="This content cannot be imported">
          <ul className="ap-list" role="alert">{preview.errors.map((e, i) => <li key={i}><strong>{e.where}</strong><span>{e.message}</span></li>)}</ul>
          <button type="button" className="academy-outline-btn w-fit" onClick={() => setPreview(null)}>Back</button>
        </Card>
      ) : null}

      {plan && ctx && source ? (
        <>
          <Card title={preview!.name} actions={<button type="button" className="academy-ghost-btn" onClick={() => setPreview(null)}>Choose other content</button>}>
            <div className="ap-stats">
              <Stat label="Modules" value={plan.modules.length} />
              <Stat label="New lessons" value={rows.filter((l) => l.status === "new").length} tone="good" />
              <Stat label="Already in course" value={rows.filter((l) => l.status === "identical").length} />
              <Stat label="With differences" value={rows.filter((l) => l.status === "changed" || l.status === "edited").length} />
              <Stat label="Need a permanent photo" value={rows.filter((l) => l.photo === "temporary" || l.photo === "missing").length} tone="warn" />
              <Stat label="Duration" value={formatMinutes(rows.reduce((s, l) => s + l.minutes, 0))} />
            </div>
            {plan.warnings.map((x, i) => <p key={i} className="academy-notice"><strong>{x.where}:</strong> {x.message}</p>)}
            {rows.some((l) => l.photo === "temporary" || l.photo === "missing") ? <p className="academy-hint">Lessons without a permanent photograph are imported with a clearly marked temporary image. You can replace it later without recreating the lesson.</p> : null}
            <div className="academy-actions">
              {"packageId" in source && ctx.packages.find((p) => p.id === source.packageId)?.matches ? <Link className="academy-outline-btn" href={page(courseId, "learn", "source=package")}>Preview whole course</Link> : null}
              <button type="button" className="academy-outline-btn" onClick={() => setSelected(new Set(rows.filter((l) => l.status === "new").map((l) => l.contentId)))}>Add missing only</button>
              {rows.some((l) => l.status === "changed") ? <button type="button" className="academy-outline-btn" onClick={() => toggle(rows.filter((l) => l.status === "changed").map((l) => l.contentId), true)}>Also update unedited lessons</button> : null}
              <button type="button" className="academy-ghost-btn" onClick={() => setSelected(new Set())}>Clear selection</button>
              {busy ? <AcademySpinner /> : null}
              {plan.modules.length === 1 && "content" in source ? (
                <Select label="Target module" value={target} onChange={(v) => void open(source, v)} options={[["", "Match module automatically"], ...ctx.modules.map((m): [string, string] => [m.id, `Import into ${m.title}`])]} />
              ) : null}
            </div>
          </Card>

          <div className={peeked ? "ap-split" : "ap-stack"}>
            <div className="ap-stack-sm">
              {plan.modules.map((m, i) => {
                const fresh = m.lessons.filter((l) => l.status === "new").map((l) => l.contentId);
                return (
                  <details key={m.key} className="academy-studio-card ap-module" open={i === 0 || plan.modules.length < 4 || undefined}>
                    <summary>
                      <strong>{m.targetTitle}</strong>
                      <span className="academy-hint">{MATCH[m.matchedBy]} · {m.lessons.filter((l) => selected.has(l.contentId)).length} of {m.lessons.length} selected</span>
                    </summary>
                    {fresh.length ? <Check label="Include all new lessons in this module" checked={fresh.every((id) => selected.has(id))} onChange={(on) => toggle(fresh, on)} /> : null}
                    <ul className="ap-list">
                      {m.lessons.map((l) => (
                        <li key={l.contentId} className="ap-import-row">
                          <label className="academy-check">
                            <input type="checkbox" disabled={l.status === "identical" || !plan.canImport} checked={selected.has(l.contentId)} onChange={(e) => toggle([l.contentId], e.target.checked)} />
                            <span><strong>{l.title}</strong><small>{TEMPLATE_GALLERY_TITLES[l.template]} · {l.minutes} min · {l.contentId}</small></span>
                          </label>
                          <span className="academy-actions">
                            {l.photo === "temporary" ? <Tag tone="warn">Temporary photo</Tag> : l.photo === "missing" ? <Tag tone="bad">Photo missing</Tag> : null}
                            <Tag tone={STATUS[l.status][1]}>{l.status === "new" && !selected.has(l.contentId) ? "Excluded" : replace.includes(l.contentId) ? "Will replace" : STATUS[l.status][0]}</Tag>
                            <button type="button" className="academy-link" aria-label={`Preview ${l.title}`} onClick={() => setPeek(l.contentId)}>Preview</button>
                          </span>
                          {l.differences.length ? (
                            <details className="ap-diff">
                              <summary>Review {l.differences.length} difference{l.differences.length > 1 ? "s" : ""}. Tick the lesson to replace your version.</summary>
                              {l.differences.map((d) => (
                                <div key={d.field}><strong>{d.field}</strong><div className="ap-grid"><p><em>Current</em>{d.current || "—"}</p><p><em>Incoming</em>{d.incoming || "—"}</p></div></div>
                              ))}
                            </details>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
            {peeked ? <LessonPeek w={preview!.workspace!} lesson={peeked} onClose={() => setPeek(null)} /> : null}
          </div>

          <div className="academy-studio-card ap-confirm">
            {confirming ? (
              <>
                <p role="status">
                  Add <strong>{add.length}</strong> and replace <strong>{replace.length}</strong> lessons in the draft of “{ctx.courseTitle}”? Nothing is published.
                   Everything is saved together, or nothing is.
                </p>
                <div className="academy-actions">
                  <button type="button" className="academy-outline-btn" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
                  <AcademyButton className="academy-primary-btn" disabled={busy} onClick={() => confirm()}>Confirm import</AcademyButton>
                </div>
              </>
            ) : (
              <>
                <p>{add.length} to add · {replace.length} to replace · {rows.length - add.length - replace.length} skipped{linkable ? ` · ${linkable} existing linked` : ""}</p>
                <button type="button" className="academy-primary-btn" disabled={!plan.canImport || !(add.length + replace.length + linkable)} onClick={() => setConfirming(true)}>Import selected</button>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
