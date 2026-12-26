"use client";

import { useRef } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface DateTimeFieldProps {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  className?: string;
  min?: string;
}

/**
 * DateTime field for dark admin UI.
 * Uses the shared gold calendar affordance and UK day/month/year order.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  required,
  className,
  min,
}: DateTimeFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm font-medium">{label}</Label>
      <Input
        ref={inputRef}
        type="datetime-local"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={cn(
          "h-12 min-h-[48px] sm:h-11 sm:min-h-0",
          "pl-3 pr-12 text-base sm:text-sm font-medium tracking-wide",
          "bg-secondary/60 border-border/80 text-foreground",
          "hover:border-primary/40 hover:bg-secondary/80",
          "focus-visible:ring-primary/40 focus-visible:border-primary",
          "[&::-webkit-datetime-edit]:text-foreground",
          "[&::-webkit-datetime-edit-fields-wrapper]:p-0",
          "[&::-webkit-datetime-edit-text]:text-muted-foreground/80",
          "[&::-webkit-datetime-edit-month-field]:text-foreground",
          "[&::-webkit-datetime-edit-day-field]:text-foreground",
          "[&::-webkit-datetime-edit-year-field]:text-foreground",
          "[&::-webkit-datetime-edit-hour-field]:text-foreground",
          "[&::-webkit-datetime-edit-minute-field]:text-foreground",
          "[&::-webkit-datetime-edit-ampm-field]:text-foreground"
        )}
      />
      <p className="text-[11px] text-muted-foreground">UK time (Europe/London)</p>
    </div>
  );
}
