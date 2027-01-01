"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/academy", label: "Overview" },
  { href: "/academy/courses", label: "Courses" },
  { href: "/academy/lessons", label: "Lessons" },
  { href: "/academy/media", label: "Media Library" },
  { href: "/academy/learners", label: "Learners" },
  { href: "/academy/settings", label: "Settings" },
];

export function AcademySubnav({ pathname }: { pathname?: string }) {
  const detected = usePathname();
  const current = pathname ?? detected;
  return (
    <nav className="academy-studio-subnav" aria-label="Academy">
      {ITEMS.map((item) => {
        const active = item.href === "/academy" ? current === "/academy" : current === item.href || current.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} href={item.href} data-active={active ? "true" : "false"}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
