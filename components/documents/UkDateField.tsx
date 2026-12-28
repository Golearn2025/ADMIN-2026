"use client";

import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatUkDate, parseUkDateInput } from "@/lib/utils/uk-date";

export function UkDateField({
  value,
  onChange,
  placeholder = "DD/MM/YYYY",
}: {
  value: string;
  onChange: (isoOrEmpty: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value ? formatUkDate(value, "") : "");
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(value ? formatUkDate(value, "") : "");
    setInvalid(false);
  }, [value]);

  const commit = (raw: string) => {
    if (!raw.trim()) {
      setInvalid(false);
      onChange("");
      return;
    }
    const iso = parseUkDateInput(raw);
    if (!iso) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setText(formatUkDate(iso, ""));
    onChange(iso);
  };

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          value={text}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => commit(text)}
          className={invalid ? "border-destructive pr-10" : "pr-10"}
        />
        <label className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground">
          <Calendar className="h-4 w-4" />
          <input
            type="date"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={parseUkDateInput(text) || ""}
            onChange={(event) => {
              const iso = event.target.value;
              setText(iso ? formatUkDate(iso, "") : "");
              setInvalid(false);
              onChange(iso);
            }}
          />
        </label>
      </div>
      {invalid ? <p className="text-xs text-destructive">Enter a valid date as DD/MM/YYYY.</p> : null}
    </div>
  );
}
