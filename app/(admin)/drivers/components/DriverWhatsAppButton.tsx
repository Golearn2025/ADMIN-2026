"use client";

import { MessageCircle } from "lucide-react";
import {
  getWhatsAppHref,
  normalizePhoneForLink,
} from "@/lib/utils/phone-links";

interface DriverWhatsAppButtonProps {
  phone: string | null | undefined;
}

export function DriverWhatsAppButton({ phone }: DriverWhatsAppButtonProps) {
  const href = getWhatsAppHref(phone);
  const normalized = normalizePhoneForLink(phone);
  if (!href || !normalized) return null;

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (mobile) return;

    // Desktop WhatsApp app: open this driver's chat directly.
    event.preventDefault();
    window.location.href = `whatsapp://send?phone=${normalized}`;
  };

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      title="Open WhatsApp chat"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/25 hover:text-emerald-700"
    >
      <MessageCircle className="h-3.5 w-3.5" />
      WhatsApp
    </a>
  );
}
