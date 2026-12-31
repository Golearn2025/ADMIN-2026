"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  ChecklistItem,
  ConversationTurn,
  DoDontItem,
  InstructionBlock,
  PolicyRule,
  PracticeDefinition,
  TimelineStep,
} from "@/lib/academy/domain";

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function confirmDelete(label: string) {
  return window.confirm(`Remove this ${label}? This cannot be undone in the current draft.`);
}

type InstructionEditorProps = {
  items: InstructionBlock[];
  disabled?: boolean;
  onChange: (items: InstructionBlock[]) => void;
};

export function InstructionEditor({ items, disabled, onChange }: InstructionEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-medium">Instructions</h3>
          <p className="text-xs text-muted-foreground">Add approved actions and actions to avoid.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            onChange([...items, { id: newId("instruction"), tone: "positive", title: "", body: "" }])
          }
        >
          Add instruction
        </Button>
      </div>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No instructions yet.</p> : null}
      {items.map((item, index) => (
        <div key={item.id} className="space-y-2 rounded-md border border-border p-3">
          <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
            <div className="space-y-1">
              <Label htmlFor={`${item.id}-tone`}>Type</Label>
              <select
                id={`${item.id}-tone`}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={item.tone}
                disabled={disabled}
                onChange={(event) =>
                  onChange(items.map((row) => (row.id === item.id ? { ...row, tone: event.target.value === "negative" ? "negative" : "positive" } : row)))
                }
              >
                <option value="positive">Do</option>
                <option value="negative">Don&apos;t</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${item.id}-title`}>Title</Label>
              <Input
                id={`${item.id}-title`}
                value={item.title}
                disabled={disabled}
                onChange={(event) =>
                  onChange(items.map((row) => (row.id === item.id ? { ...row, title: event.target.value } : row)))
                }
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${item.id}-body`}>Supporting text</Label>
            <Textarea
              id={`${item.id}-body`}
              value={item.body}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, body: event.target.value } : row)))
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange(moveItem(items, index, -1))}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === items.length - 1} onClick={() => onChange(moveItem(items, index, 1))}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("instruction")) onChange(items.filter((row) => row.id !== item.id));
              }}
            >
              Delete instruction
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

type ExampleEditorProps = {
  title: string;
  addLabel: string;
  items: DoDontItem[];
  disabled?: boolean;
  onChange: (items: DoDontItem[]) => void;
};

export function ExampleEditor({ title, addLabel, items, disabled, onChange }: ExampleEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...items, { id: newId("example"), title: "", body: "" }])}
        >
          {addLabel}
        </Button>
      </div>
      {items.map((item, index) => (
        <div key={item.id} className="space-y-2 rounded-md border border-border p-3">
          <div className="space-y-1">
            <Label htmlFor={`${item.id}-title`}>Example title</Label>
            <Input
              id={`${item.id}-title`}
              value={item.title}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, title: event.target.value } : row)))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${item.id}-body`}>Supporting text</Label>
            <Textarea
              id={`${item.id}-body`}
              value={item.body}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, body: event.target.value } : row)))
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange(moveItem(items, index, -1))}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === items.length - 1} onClick={() => onChange(moveItem(items, index, 1))}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("example")) onChange(items.filter((row) => row.id !== item.id));
              }}
            >
              Remove example
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

type QuestionEditorProps = {
  practice: PracticeDefinition;
  disabled?: boolean;
  onChange: (practice: PracticeDefinition) => void;
};

export function QuestionEditor({ practice, disabled, onChange }: QuestionEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h3 className="font-medium">Question</h3>
      <div className="space-y-1">
        <Label htmlFor="practice-heading">Question heading</Label>
        <Input
          id="practice-heading"
          value={practice.heading}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, heading: event.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="practice-quote">Optional scenario quote</Label>
        <Textarea
          id="practice-quote"
          value={practice.quote ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, quote: event.target.value || null })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="practice-prompt">Prompt</Label>
        <Input
          id="practice-prompt"
          value={practice.prompt}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, prompt: event.target.value })}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Answers</Label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() =>
              onChange({
                ...practice,
                answers: [...practice.answers, { id: newId("answer"), label: "" }],
              })
            }
          >
            Add answer
          </Button>
        </div>
        {practice.answers.map((answer, index) => (
          <div key={answer.id} className="space-y-2 rounded-md border border-border p-3">
            <div className="space-y-1">
              <Label htmlFor={`${answer.id}-label`}>Answer {index + 1}</Label>
              <Input
                id={`${answer.id}-label`}
                value={answer.label}
                disabled={disabled}
                onChange={(event) =>
                  onChange({
                    ...practice,
                    answers: practice.answers.map((row) => (row.id === answer.id ? { ...row, label: event.target.value } : row)),
                  })
                }
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="correct-answer"
                checked={practice.correctAnswerId === answer.id}
                disabled={disabled}
                onChange={() => onChange({ ...practice, correctAnswerId: answer.id, approvedReply: answer.label })}
              />
              Correct answer
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || practice.answers.length <= 2}
              onClick={() => {
                if (!confirmDelete("answer")) return;
                const answers = practice.answers.filter((row) => row.id !== answer.id);
                onChange({
                  ...practice,
                  answers,
                  correctAnswerId: practice.correctAnswerId === answer.id ? answers[0]?.id ?? "" : practice.correctAnswerId,
                });
              }}
            >
              Remove answer
            </Button>
          </div>
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor="feedback-correct-title">Correct feedback title</Label>
        <Input
          id="feedback-correct-title"
          value={practice.feedbackCorrectTitle}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, feedbackCorrectTitle: event.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="feedback-correct-body">Correct explanation</Label>
        <Textarea
          id="feedback-correct-body"
          value={practice.feedbackCorrectBody}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, feedbackCorrectBody: event.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="feedback-review-title">Review feedback title</Label>
        <Input
          id="feedback-review-title"
          value={practice.feedbackReviewTitle}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, feedbackReviewTitle: event.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="feedback-review-body">Review explanation</Label>
        <Textarea
          id="feedback-review-body"
          value={practice.feedbackReviewBody}
          disabled={disabled}
          onChange={(event) => onChange({ ...practice, feedbackReviewBody: event.target.value })}
        />
      </div>
    </section>
  );
}

type ConversationEditorProps = {
  setting: string;
  turns: ConversationTurn[];
  disabled?: boolean;
  onChange: (value: { setting: string; turns: ConversationTurn[] }) => void;
};

export function ConversationEditor({ setting, turns, disabled, onChange }: ConversationEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h3 className="font-medium">Conversation</h3>
      <div className="space-y-1">
        <Label htmlFor="conversation-setting">Setting</Label>
        <Textarea
          id="conversation-setting"
          value={setting}
          disabled={disabled}
          onChange={(event) => onChange({ setting: event.target.value, turns })}
        />
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange({ setting, turns: [...turns, { id: newId("turn"), speaker: "Chauffeur", text: "" }] })}
        >
          Add turn
        </Button>
      </div>
      {turns.map((turn, index) => (
        <div key={turn.id} className="space-y-2 rounded-md border border-border p-3">
          <div className="space-y-1">
            <Label htmlFor={`${turn.id}-speaker`}>Speaker</Label>
            <Input
              id={`${turn.id}-speaker`}
              value={turn.speaker}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  setting,
                  turns: turns.map((row) => (row.id === turn.id ? { ...row, speaker: event.target.value } : row)),
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${turn.id}-text`}>Spoken text</Label>
            <Textarea
              id={`${turn.id}-text`}
              value={turn.text}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  setting,
                  turns: turns.map((row) => (row.id === turn.id ? { ...row, text: event.target.value } : row)),
                })
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange({ setting, turns: moveItem(turns, index, -1) })}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === turns.length - 1} onClick={() => onChange({ setting, turns: moveItem(turns, index, 1) })}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("conversation turn")) onChange({ setting, turns: turns.filter((row) => row.id !== turn.id) });
              }}
            >
              Remove turn
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

type ChecklistEditorProps = {
  items: ChecklistItem[];
  disabled?: boolean;
  onChange: (items: ChecklistItem[]) => void;
};

export function ChecklistEditor({ items, disabled, onChange }: ChecklistEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Checklist</h3>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...items, { id: newId("check"), title: "", body: "", required: true }])}
        >
          Add checklist item
        </Button>
      </div>
      {items.map((item, index) => (
        <div key={item.id} className="space-y-2 rounded-md border border-border p-3">
          <div className="space-y-1">
            <Label htmlFor={`${item.id}-title`}>Item title</Label>
            <Input
              id={`${item.id}-title`}
              value={item.title}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, title: event.target.value } : row)))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${item.id}-body`}>Supporting text</Label>
            <Textarea
              id={`${item.id}-body`}
              value={item.body}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, body: event.target.value } : row)))
              }
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={item.required}
              disabled={disabled}
              onChange={(event) =>
                onChange(items.map((row) => (row.id === item.id ? { ...row, required: event.target.checked } : row)))
              }
            />
            Required
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange(moveItem(items, index, -1))}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === items.length - 1} onClick={() => onChange(moveItem(items, index, 1))}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("checklist item")) onChange(items.filter((row) => row.id !== item.id));
              }}
            >
              Remove item
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

type TimelineEditorProps = {
  steps: TimelineStep[];
  disabled?: boolean;
  onChange: (steps: TimelineStep[]) => void;
};

export function TimelineEditor({ steps, disabled, onChange }: TimelineEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Process steps</h3>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...steps, { id: newId("step"), title: "", body: "" }])}
        >
          Add step
        </Button>
      </div>
      {steps.map((step, index) => (
        <div key={step.id} className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs text-muted-foreground">Step {index + 1}</p>
          <Input
            value={step.title}
            disabled={disabled}
            onChange={(event) => onChange(steps.map((row) => (row.id === step.id ? { ...row, title: event.target.value } : row)))}
          />
          <Textarea
            value={step.body}
            disabled={disabled}
            onChange={(event) => onChange(steps.map((row) => (row.id === step.id ? { ...row, body: event.target.value } : row)))}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange(moveItem(steps, index, -1))}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === steps.length - 1} onClick={() => onChange(moveItem(steps, index, 1))}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("step")) onChange(steps.filter((row) => row.id !== step.id));
              }}
            >
              Remove step
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

type PolicyEditorProps = {
  rules: PolicyRule[];
  closing: string;
  disabled?: boolean;
  onChange: (value: { rules: PolicyRule[]; closing: string | null }) => void;
};

export function PolicyEditor({ rules, closing, disabled, onChange }: PolicyEditorProps) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Rules</h3>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange({ rules: [...rules, { id: newId("rule"), title: "", body: "" }], closing })}
        >
          Add rule
        </Button>
      </div>
      {rules.map((rule, index) => (
        <div key={rule.id} className="space-y-2 rounded-md border border-border p-3">
          <Input
            value={rule.title}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                rules: rules.map((row) => (row.id === rule.id ? { ...row, title: event.target.value } : row)),
                closing,
              })
            }
          />
          <Textarea
            value={rule.body}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                rules: rules.map((row) => (row.id === rule.id ? { ...row, body: event.target.value } : row)),
                closing,
              })
            }
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => onChange({ rules: moveItem(rules, index, -1), closing })}>
              Move up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={disabled || index === rules.length - 1} onClick={() => onChange({ rules: moveItem(rules, index, 1), closing })}>
              Move down
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                if (confirmDelete("rule")) onChange({ rules: rules.filter((row) => row.id !== rule.id), closing });
              }}
            >
              Remove rule
            </Button>
          </div>
        </div>
      ))}
      <div className="space-y-1">
        <Label htmlFor="policy-closing">Optional closing note</Label>
        <Textarea
          id="policy-closing"
          value={closing}
          disabled={disabled}
          onChange={(event) => onChange({ rules, closing: event.target.value || null })}
        />
      </div>
    </section>
  );
}
