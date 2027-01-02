"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ButtonHTMLAttributes, type MouseEvent } from "react";

export type SpinnerTone = "gold" | "white";

/** Standalone spinner. Inside buttons, AcademyButton draws the same ring without moving the label. */
export function AcademySpinner({ tone = "gold" }: { tone?: SpinnerTone }) {
  return <span className="academy-spinner" data-tone={tone} aria-hidden="true" />;
}

const isPromise = (value: unknown): value is PromiseLike<unknown> => typeof (value as PromiseLike<unknown> | null)?.then === "function";

/** Runs one action at a time and reports whether it is still pending. */
export function usePendingAction() {
  const lock = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const run = useCallback((action: () => unknown, key = "") => {
    if (lock.current) return;
    const result = action();
    if (!isPromise(result)) return;
    lock.current = true;
    setPending(key);
    const done = () => {
      lock.current = false;
      setPending(null);
    };
    result.then(done, (error) => {
      done();
      throw error;
    });
  }, []);
  return { pending, run };
}

type AcademyButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  /** Existing busy state. When omitted, the button tracks the promise returned by onClick. */
  loading?: boolean;
  tone?: SpinnerTone;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
};

export function AcademyButton({ loading, tone, onClick, disabled, type = "button", ...rest }: AcademyButtonProps) {
  const { pending, run } = usePendingAction();
  const busy = loading ?? pending !== null;
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      data-loading={busy ? "" : undefined}
      data-tone={tone}
      onClick={(event) => {
        if (busy) return event.preventDefault();
        if (onClick) run(() => onClick(event));
      }}
    />
  );
}

/** Route navigation that stays pending until the next page is ready. */
export function usePendingNavigation(push: (href: string) => void) {
  const [navigating, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const lock = useRef(false);
  useEffect(() => {
    if (!navigating) lock.current = false;
  }, [navigating]);
  const go = (href: string, key = href) => {
    if (lock.current) return;
    lock.current = true;
    setTarget(key);
    start(() => push(href));
  };
  return { target: navigating ? target : null, go };
}
