"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { usePendingNavigation } from "./AcademySpinner";

/** A link that shows the spinner while its page loads. */
export function AcademyLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const router = useRouter();
  const { target, go } = usePendingNavigation(router.push);
  return (
    <Link
      {...rest}
      href={href}
      aria-busy={target ? true : undefined}
      data-loading={target ? "" : undefined}
      onClick={(event) => {
        if (target) return event.preventDefault();
        onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(href);
      }}
    />
  );
}
