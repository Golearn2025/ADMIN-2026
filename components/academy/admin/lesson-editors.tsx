"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ChecklistItem, ConversationTurn, InstructionBlock, PracticeDefinition } from "@/lib/academy/domain";

export function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  tag,
  multiline,
  error,
  onBlur,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  tag?: string;
  multiline?: boolean;
  error?: string | null;
  onBlur?: () => void;
  maxLength?: number;
}) {
  const shared = {
    id,
    className: "academy-input",
    value,
    placeholder,
    onBlur,
    maxLength,
    "aria-invalid": error ? true : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div className="academy-field">
      <div className="academy-label-row">
        <label className="academy-label" htmlFor={id}>{label}</label>
        {tag ? <span className="academy-tag">{tag}</span> : null}
      </div>
      {multiline ? <textarea rows={3} {...shared} /> : <input {...shared} />}
      {hint ? <p className="academy-hint">{hint}</p> : null}
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
    </div>
  );
}

function ItemList<T extends { id: string }>({
  title,
  noun,
  items,
  min,
  max,
  create,
  isEmpty,
  onChange,
  children,
}: {
  title: string;
  noun: string;
  items: T[];
  min: number;
  max: number;
  create: (index: number) => T;
  isEmpty: (item: T) => boolean;
  onChange: (items: T[]) => void;
  children: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  return (
    <div className="academy-items">
      <p className="academy-label">{title}</p>
      {items.map((item, index) => {
        const name = `${noun} ${index + 1}`;
        return (
          <div key={item.id} className="academy-item" role="group" aria-label={name}>
            <div className="academy-row">
              <span className="academy-item-name">{name}</span>
              <span className="academy-item-tools">
                <button type="button" aria-label={`Move ${name} up`} title="Move up" disabled={index === 0} onClick={() => onChange(moveItem(items, index, -1))}><ArrowUp size={15} /></button>
                <button type="button" aria-label={`Move ${name} down`} title="Move down" disabled={index === items.length - 1} onClick={() => onChange(moveItem(items, index, 1))}><ArrowDown size={15} /></button>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  title="Remove"
                  disabled={items.length <= min}
                  onClick={() => {
                    if (isEmpty(item) || window.confirm(`Remove ${name.toLowerCase()}?`)) onChange(items.filter((row) => row.id !== item.id));
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </div>
            {children(item, (patch) => onChange(items.map((row) => (row.id === item.id ? { ...row, ...patch } : row))))}
          </div>
        );
      })}
      {items.length < max ? (
        <button type="button" className="academy-outline-btn academy-add-btn" onClick={() => onChange([...items, create(items.length)])}>
          <Plus size={15} /> Add {noun.toLowerCase()}
        </button>
      ) : null}
    </div>
  );
}

type TextItem = { id: string; title: string; body: string };

export function TextItemEditor<T extends TextItem>({
  title,
  noun,
  items,
  min = 1,
  max = 8,
  bodyLabel = "Details",
  bodyOptional,
  tone,
  placeholders,
  extra,
  defaults,
  onChange,
}: {
  title: string;
  noun: string;
  items: T[];
  min?: number;
  max?: number;
  bodyLabel?: string;
  bodyOptional?: boolean;
  tone?: "good" | "review";
  placeholders: [string, string];
  extra?: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
  defaults?: Partial<T>;
  onChange: (items: T[]) => void;
}) {
  return (
    <div className={tone ? `academy-tone-${tone}` : undefined}>
    <ItemList
      title={title}
      noun={noun}
      items={items}
      min={min}
      max={max}
      create={() => ({ ...defaults, id: newId("item"), title: "", body: "" }) as T}
      isEmpty={(item) => !item.title && !item.body}
      onChange={onChange}
    >
      {(item, update) => (
        <>
          <Field id={`${item.id}-title`} label="Heading" value={item.title} placeholder={placeholders[0]} onChange={(value) => update({ title: value } as Partial<T>)} />
          <Field id={`${item.id}-body`} label={bodyLabel} tag={bodyOptional ? "Optional" : undefined} multiline value={item.body} placeholder={placeholders[1]} onChange={(value) => update({ body: value } as Partial<T>)} />
          {extra?.(item, update)}
        </>
      )}
    </ItemList>
    </div>
  );
}

export function InstructionEditor({ items, onChange }: { items: InstructionBlock[]; onChange: (items: InstructionBlock[]) => void }) {
  return (
    <TextItemEditor
      title="Key points"
      noun="Key point"
      items={items}
      min={0}
      max={12}
      placeholders={["e.g. Arrive early", "e.g. Be in position ten minutes before pick-up."]}
      defaults={{ tone: "positive" }}
      onChange={onChange}
      extra={(item, update) => (
        <div className="academy-field">
          <label className="academy-label" htmlFor={`${item.id}-tone`}>Show as</label>
          <select id={`${item.id}-tone`} className="academy-input" value={item.tone} onChange={(event) => update({ tone: event.target.value === "negative" ? "negative" : "positive" })}>
            <option value="positive">Something to do</option>
            <option value="negative">Something to avoid</option>
          </select>
        </div>
      )}
    />
  );
}

export function ChecklistEditor({ items, onChange }: { items: ChecklistItem[]; onChange: (items: ChecklistItem[]) => void }) {
  return (
    <TextItemEditor
      title="Checklist items"
      noun="Item"
      items={items}
      min={2}
      max={12}
      bodyOptional
      placeholders={["e.g. Check the cabin is clean", "e.g. Seats, windows and floor mats."]}
      defaults={{ required: true }}
      onChange={onChange}
      extra={(item, update) => (
        <label className="academy-check">
          <input type="checkbox" checked={item.required} onChange={(event) => update({ required: event.target.checked })} />
          Must be ticked before continuing
        </label>
      )}
    />
  );
}

export function ConversationEditor({
  setting,
  turns,
  onChange,
}: {
  setting: string;
  turns: ConversationTurn[];
  onChange: (value: { setting: string; turns: ConversationTurn[] }) => void;
}) {
  return (
    <>
      <Field id="conversation-setting" label="Where does this happen?" tag="Optional" value={setting} placeholder="e.g. Outside a hotel in Mayfair" onChange={(value) => onChange({ setting: value, turns })} />
      <ItemList
        title="Conversation"
        noun="Line"
        items={turns}
        min={2}
        max={12}
        create={(index) => ({ id: newId("turn"), speaker: index % 2 ? "Chauffeur" : "Passenger", text: "" })}
        isEmpty={(turn) => !turn.text}
        onChange={(next) => onChange({ setting, turns: next })}
      >
        {(turn, update) => (
          <>
            <Field id={`${turn.id}-speaker`} label="Who is speaking?" value={turn.speaker} onChange={(speaker) => update({ speaker })} />
            <Field id={`${turn.id}-text`} label="What do they say?" multiline value={turn.text} placeholder="e.g. Could we stop for a coffee on the way?" onChange={(text) => update({ text })} />
          </>
        )}
      </ItemList>
    </>
  );
}

export function QuestionEditor({
  practice,
  scenario,
  error,
  onChange,
  prefix = "",
}: {
  prefix?: string;
  practice: PracticeDefinition;
  scenario: boolean;
  error?: string | null;
  onChange: (practice: PracticeDefinition) => void;
}) {
  const noun = scenario ? "Response" : "Answer";
  return (
    <>
      {scenario ? (
        <Field id={`${prefix}practice-quote`} label="What does the passenger say?" tag="Optional" multiline value={practice.quote ?? ""} placeholder="e.g. Can I book you directly next time?" onChange={(value) => onChange({ ...practice, quote: value || null })} />
      ) : null}
      <Field id={`${prefix}practice-prompt`} label="Question" tag="Required" value={practice.prompt} error={error} placeholder={scenario ? "e.g. How do you respond?" : "e.g. When should you arrive for a pick-up?"} onChange={(prompt) => onChange({ ...practice, prompt })} />
      <ItemList
        title={`${noun}s`}
        noun={noun}
        items={practice.answers}
        min={2}
        max={6}
        create={(): PracticeDefinition["answers"][number] => ({ id: newId("answer"), label: "" })}
        isEmpty={(answer) => !answer.label}
        onChange={(answers) =>
          onChange({
            ...practice,
            answers,
            correctAnswerId: answers.some((answer) => answer.id === practice.correctAnswerId) ? practice.correctAnswerId : answers[0]?.id ?? "",
          })
        }
      >
        {(answer, update) => (
          <>
            <input className="academy-input" aria-label={`${noun} text`} data-answer={answer.id} value={answer.label} placeholder={`Write this ${noun.toLowerCase()}`} onChange={(event) => update({ label: event.target.value })} />
            <label className="academy-check">
              <input type="radio" name={`${prefix}correct-answer`} checked={practice.correctAnswerId === answer.id} onChange={() => onChange({ ...practice, correctAnswerId: answer.id, approvedReply: null })} />
              This is the correct {noun.toLowerCase()}
            </label>
            {practice.correctAnswerId !== answer.id && (answer.feedback !== undefined || practice.answers.some((a) => a.feedback)) ? (
              <textarea className="academy-input" rows={2} aria-label={`Why this ${noun.toLowerCase()} is wrong`} placeholder={`Why is this ${noun.toLowerCase()} wrong? (optional)`} value={answer.feedback ?? ""} onChange={(event) => update({ feedback: event.target.value })} />
            ) : null}
          </>
        )}
      </ItemList>
    </>
  );
}

export function FeedbackEditor({ practice, onChange, prefix = "" }: { practice: PracticeDefinition; onChange: (practice: PracticeDefinition) => void; prefix?: string }) {
  const set = (key: keyof PracticeDefinition) => (value: string) => onChange({ ...practice, [key]: value });
  return (
    <div className="academy-items">
      <div className="academy-item academy-item-good">
        <span className="academy-item-name">Feedback for the correct answer</span>
        <Field id={`${prefix}feedback-correct-title`} label="Heading" value={practice.feedbackCorrectTitle} onChange={set("feedbackCorrectTitle")} />
        <Field id={`${prefix}feedback-correct-body`} label="Explanation" multiline value={practice.feedbackCorrectBody} onChange={set("feedbackCorrectBody")} />
      </div>
      <div className="academy-item academy-item-review">
        <span className="academy-item-name">Feedback for an incorrect answer</span>
        <Field id={`${prefix}feedback-review-title`} label="Heading" value={practice.feedbackReviewTitle} onChange={set("feedbackReviewTitle")} />
        <Field id={`${prefix}feedback-review-body`} label="Explanation" multiline value={practice.feedbackReviewBody} onChange={set("feedbackReviewBody")} />
        {practice.answers.some((a) => a.feedback !== undefined) ? (
          <p className="academy-hint">Used when an answer has no explanation of its own.</p>
        ) : (
          <button type="button" className="academy-link w-fit" onClick={() => onChange({ ...practice, answers: practice.answers.map((a) => (a.id === practice.correctAnswerId ? a : { ...a, feedback: "" })) })}>
            Explain each incorrect answer separately
          </button>
        )}
      </div>
    </div>
  );
}
