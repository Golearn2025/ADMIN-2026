"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/academy", label: "Overview" },
  { href: "/academy/courses", label: "Courses" },
  { href: "/academy/lessons", label: "Lessons" },
  { href: "/academy/learners", label: "Learners" },
  { href: "/academy/settings", label: "Settings" },
];

const DEFERRED = [
  { label: "Question Bank" },
  { label: "Assessments" },
  { label: "Certificates" },
  { label: "Media Library" },
];

export function AcademySubnav() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-6 md:px-8">
      {ITEMS.map((item) => {
        const active = item.href === "/academy" ? pathname === "/academy" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium",
              active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted"
            )}
          >
            {item.label}
          </Link>
        );
      })}
      {DEFERRED.map((item) => (
        <span
          key={item.label}
          className="rounded-md px-3 py-1.5 text-sm text-muted-foreground/60"
          title="Deferred until a later Academy phase"
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}
