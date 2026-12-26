"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { normalizePhoneForLink, openWhatsAppChat } from "@/lib/utils/phone-links";

export function DriverNotifyWhatsAppButton({
  phone,
  message,
  label = "WhatsApp",
}: {
  phone?: string | null;
  message?: string | null;
  label?: string;
}) {
  const canOpen = Boolean(normalizePhoneForLink(phone));

  return (
    <Button
      type="button"
      size="sm"
      disabled={!canOpen}
      title={canOpen ? "Open WhatsApp with the missing-document message" : "No WhatsApp number"}
      className="bg-emerald-500 text-white hover:bg-emerald-600 hover:text-white"
      onClick={(event) => {
        event.stopPropagation();
        if (!canOpen) return;
        openWhatsAppChat(phone, message || undefined);
      }}
    >
      <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
      {canOpen ? label : "No WhatsApp"}
    </Button>
  );
}
