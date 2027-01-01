"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { authorityOptionsFor, canonicalAuthority, searchAuthorities } from "@/lib/document-intelligence/authority-catalogue";

export function AuthoritySelect({
  documentType,
  value,
  onChange,
  id,
}: {
  documentType: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const canonical = canonicalAuthority(value, documentType);
  const selected = authorityOptionsFor(documentType).find((option) => option.value === canonical);
  const options = searchAuthorities(documentType, query).slice(0, 50);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Issuing authority"
        autoComplete="off"
        placeholder={selected ? selected.label : "Search issuing authority"}
        value={open ? query : selected?.label || ""}
        onFocus={() => { setOpen(true); setActive(0); }}
        onClick={() => setOpen(true)}
        onBlur={() => { setOpen(false); setQuery(""); }}
        onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((index) => Math.min(index + 1, options.length - 1)); }
          if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
          if (event.key === "Enter" && open && options[active]) { event.preventDefault(); choose(options[active].value); }
          if (event.key === "Escape") setOpen(false);
        }}
      />
      {open ? (
        <ul id={listId} role="listbox" className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-popover bg-card py-1 text-sm shadow-lg">
          {options.length === 0 ? <li className="px-3 py-2 text-muted-foreground">No matching authority</li> : null}
          {options.map((option, index) => (
            <li
              key={option.value}
              role="option"
              aria-selected={option.value === canonical}
              className={`cursor-pointer px-3 py-2 ${index === active ? "bg-muted" : ""} ${option.group === "common" ? "font-medium" : ""}`}
              onMouseDown={(event) => { event.preventDefault(); choose(option.value); }}
              onMouseEnter={() => setActive(index)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
