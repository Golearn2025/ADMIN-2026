"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useState } from "react";
import type { AcademyMediaCategoryRecord } from "@/lib/academy/media-library/categories";
import { saveMediaCategory } from "./academy-media-client";

export function AcademyCategoryManager({ categories, onChanged }: { categories: AcademyMediaCategoryRecord[]; onChanged: () => Promise<unknown> | void }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function save(id: string | null, body: { name?: string; archived?: boolean }) {
    if (busy) return;
    setBusy(true);
    setForm(body.name === undefined ? null : id ?? "new");
    setError("");
    try {
      await saveMediaCategory(id, body);
      if (id) setEditing(null);
      else setName("");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The category could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="academy-studio-card academy-items p-4" aria-label="Manage categories">
      <h2 className="text-xl">Manage categories</h2>
      <p className="academy-hint">Archiving a category hides it from new uploads. Photographs already in it stay where they are.</p>
      <form className="academy-actions" onSubmit={(event) => { event.preventDefault(); void save(null, { name }); }}>
        <input className="academy-input max-w-xs" aria-label="New category name" placeholder="New category name" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
        <AcademyButton type="submit" className="academy-primary-btn" loading={busy && form === "new"} disabled={busy || name.trim().length < 2}>Add category</AcademyButton>
      </form>
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
      <ul className="academy-items">
        {categories.map((category) => (
          <li key={category.id} className="academy-row">
            {editing?.id === category.id ? (
              <form className="academy-actions" onSubmit={(event) => { event.preventDefault(); void save(category.id, { name: editing.name }); }}>
                <input autoFocus className="academy-input max-w-xs" aria-label={`New name for ${category.name}`} maxLength={60} value={editing.name} onChange={(event) => setEditing({ id: category.id, name: event.target.value })} />
                <AcademyButton type="submit" className="academy-primary-btn" loading={busy && form === category.id} disabled={busy || editing.name.trim().length < 2}>Save</AcademyButton>
                <button type="button" className="academy-ghost-btn" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <span>
                  {category.name}
                  {category.isDefault ? <small className="academy-hint"> · Default</small> : null}
                  {category.archived ? <small className="academy-hint"> · Archived</small> : null}
                </span>
                <span className="academy-actions">
                  <button type="button" className="academy-ghost-btn" disabled={busy} aria-label={`Rename ${category.name}`} onClick={() => setEditing({ id: category.id, name: category.name })}>Rename</button>
                  {category.isDefault ? null : (
                    <AcademyButton className="academy-ghost-btn" disabled={busy} aria-label={`${category.archived ? "Restore" : "Archive"} ${category.name}`} onClick={() => save(category.id, { archived: !category.archived })}>
                      {category.archived ? "Restore" : "Archive"}
                    </AcademyButton>
                  )}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
