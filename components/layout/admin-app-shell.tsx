"use client";

import { ReactNode, useEffect } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "./app-shell";

export function AdminAppShell({
  children,
  topbar,
  sidebar,
}: {
  children: ReactNode;
  topbar?: ReactNode;
  sidebar?: ReactNode;
}) {
  const pathname = usePathname();
  const academy = pathname === "/academy" || pathname.startsWith("/academy/");

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (!academy) {
      root.classList.remove("academy-admin-route");
      return;
    }
    root.classList.add("academy-admin-route");
    const previous = {
      rootBg: root.style.background,
      bodyBg: body.style.background,
      bodyColor: body.style.color,
      scheme: root.style.colorScheme,
    };
    root.style.background = "#faf9f7";
    body.style.background = "#faf9f7";
    body.style.color = "#191816";
    root.style.colorScheme = "light";
    return () => {
      root.classList.remove("academy-admin-route");
      root.style.background = previous.rootBg;
      body.style.background = previous.bodyBg;
      body.style.color = previous.bodyColor;
      root.style.colorScheme = previous.scheme;
    };
  }, [academy]);

  if (academy) {
    return (
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#faf9f7]">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#faf9f7]">{children}</main>
      </div>
    );
  }

  return (
    <AppShell sidebar={sidebar} topbar={topbar}>
      {children}
    </AppShell>
  );
}
