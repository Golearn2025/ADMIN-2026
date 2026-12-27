"use client";

type AlertSwitchProps = {
  on: boolean;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  onToggle: () => void;
};

/** A round on/off switch with a visible focus ring. Used by the Alerts card. */
export function AlertSwitch({
  on,
  label,
  disabled,
  busy,
  onToggle,
}: AlertSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={busy}
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 ${
        on ? "bg-primary" : "bg-muted-foreground/30"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-background shadow-md transition-transform duration-200 ${
          on ? "translate-x-5" : ""
        } ${busy ? "animate-pulse" : ""}`}
      />
    </button>
  );
}
