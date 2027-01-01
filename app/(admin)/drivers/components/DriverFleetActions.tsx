"use client";

import type { ReactNode } from "react";
import { Eye, FileText, Mail, MoreHorizontal, Phone } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import { getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import { getTelHref, getWhatsAppHref, normalizePhoneForLink } from "@/lib/utils/phone-links";
import { buildDriverWhatsAppMessage } from "@/lib/document-intelligence/notify-driver";
import { WhatsAppGlyph } from "./WhatsAppGlyph";

const actionClass =
  "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40";

function ActionButton({
  label,
  disabledReason,
  onClick,
  href,
  children,
  className,
}: {
  label: string;
  disabledReason?: string | null;
  onClick?: () => void;
  href?: string | null;
  children: ReactNode;
  className?: string;
}) {
  const disabled = Boolean(disabledReason) || (href === null && !onClick);
  const title = disabledReason || label;
  const content = (
    <span className="group relative inline-flex">
      {href && !disabled ? (
        <a
          href={href}
          target={href.startsWith("http") ? "_blank" : undefined}
          rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
          aria-label={label}
          title={title}
          className={`${actionClass} ${className || ""}`}
          onClick={(event) => event.stopPropagation()}
        >
          {children}
        </a>
      ) : (
        <button
          type="button"
          aria-label={label}
          title={title}
          disabled={disabled}
          className={`${actionClass} ${className || ""}`}
          onClick={(event) => {
            event.stopPropagation();
            if (!disabled) onClick?.();
          }}
        >
          {children}
        </button>
      )}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-card px-2 py-1 text-[11px] text-foreground shadow-md group-hover:block group-focus-within:block"
      >
        {title}
      </span>
    </span>
  );
  return content;
}

function openWhatsApp(phone: string | null | undefined, message?: string) {
  const href = getWhatsAppHref(phone, message);
  const normalized = normalizePhoneForLink(phone);
  if (!href || !normalized) return;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (!mobile && !message) {
    window.location.href = `whatsapp://send?phone=${normalized}`;
    return;
  }
  window.open(href, "_blank", "noopener,noreferrer");
}

export function DriverFleetActions({
  driver,
  onOpenProfile,
  onChangeLevel,
  onApprove,
  onSuspend,
  onReactivate,
  onDeactivate,
  onForceSignOut,
  onCopy,
}: {
  driver: Driver;
  onOpenProfile: (id: string, tab?: string) => void;
  onChangeLevel: (driver: Driver) => void;
  onApprove: (driver: Driver) => void;
  onSuspend: (driver: Driver) => void;
  onReactivate: (driver: Driver) => void;
  onDeactivate: (driver: Driver) => void;
  onForceSignOut: (driver: Driver) => void;
  onCopy: (label: string, value: string) => void;
}) {
  const account = getDriverAccountStatus(driver);
  const tel = getTelHref(driver.phone);
  const whatsapp = getWhatsAppHref(driver.phone);
  const email = driver.email?.trim() || "";
  const missing = driver.documents_missing_labels || [];
  const expired = driver.documents_expired_labels || [];
  const driverName = driver.full_name || `${driver.first_name} ${driver.last_name}`;

  const missingMessage =
    missing.length > 0
      ? buildDriverWhatsAppMessage({
          driverName,
          items: missing.map((label) => ({ key: label, message: `${label} is missing` })),
        })
      : null;
  const renewalMessage =
    expired.length > 0
      ? buildDriverWhatsAppMessage({
          driverName,
          items: expired.map((label) => ({ key: label, message: `${label} needs renewal` })),
        })
      : null;

  const canApprove = account === "pending" || account === "incomplete";
  const canSuspend = account === "approved";
  const canReactivate = account === "suspended" || account === "inactive";
  const canDeactivate = account !== "inactive";
  const complianceBlocks = driver.fleet_compliance_status ? driver.fleet_compliance_status === "Non-Compliant" : driver.compliance_status !== "ok";
  const complianceLabel = driver.fleet_compliance_status || driver.compliance_status;
  const approveBlocked =
    canApprove && complianceBlocks
      ? `Legal Compliance is ${complianceLabel}. Approval requires current legal documents.`
      : null;
  const reactivateBlocked =
    canReactivate && complianceBlocks
      ? `Legal Compliance is ${complianceLabel}. Reactivation requires current legal documents.`
      : null;

  return (
    <div className="flex flex-nowrap items-center justify-end gap-0.5" onClick={(event) => event.stopPropagation()}>
      <ActionButton label="View Profile" onClick={() => onOpenProfile(driver.id)}>
        <Eye className="h-[18px] w-[18px]" />
      </ActionButton>
      <ActionButton label="View Documents" onClick={() => onOpenProfile(driver.id, "documents")}>
        <FileText className="h-[18px] w-[18px]" />
      </ActionButton>
      <span className="hidden md:contents">
        <ActionButton label="Call Driver" href={tel} disabledReason={tel ? null : "No usable phone number"}>
          <Phone className="h-[18px] w-[18px]" />
        </ActionButton>
      </span>
      <ActionButton
        label="WhatsApp"
        disabledReason={whatsapp ? null : "No usable phone number"}
        onClick={() => openWhatsApp(driver.phone)}
        className="text-emerald-500 hover:text-emerald-400"
      >
        <WhatsAppGlyph className="h-[18px] w-[18px]" />
      </ActionButton>
      <span className="hidden md:contents">
        <ActionButton
          label="Email"
          href={email ? `mailto:${email}` : null}
          disabledReason={email ? null : "No email address"}
        >
          <Mail className="h-[18px] w-[18px]" />
        </ActionButton>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="More Actions" title="More Actions" className={actionClass}>
            <MoreHorizontal className="h-[18px] w-[18px]" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[70] w-64">
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Driver management
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onOpenProfile(driver.id)}>View Profile</DropdownMenuItem>
          <DropdownMenuItem disabled title="Driver editing is not available in Admin yet.">
            Edit Driver
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChangeLevel(driver)}>Change Driver Level</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onOpenProfile(driver.id, "vehicles")}>View Vehicles</DropdownMenuItem>
          <DropdownMenuItem disabled title="A driver booking history view is not available yet.">
            View Booking History
          </DropdownMenuItem>
          <DropdownMenuItem disabled title="A driver payments view is not available yet.">
            View Payments
          </DropdownMenuItem>
          <DropdownMenuItem disabled title="Internal notes cannot be saved yet.">
            Add Internal Note
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Communication
          </DropdownMenuLabel>
          <DropdownMenuItem
            disabled={!tel}
            title={tel ? undefined : "No usable phone number"}
            onClick={() => {
              if (tel) window.location.href = tel;
            }}
          >
            Call Driver
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!email}
            title={email ? undefined : "No email address"}
            onClick={() => {
              if (email) window.location.href = `mailto:${email}`;
            }}
          >
            Email Driver
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!whatsapp || !missingMessage}
            title={!whatsapp ? "No usable phone number" : !missingMessage ? "No missing documents on this row" : undefined}
            onClick={() => openWhatsApp(driver.phone, missingMessage || undefined)}
          >
            Request Missing Documents
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!whatsapp || !renewalMessage}
            title={!whatsapp ? "No usable phone number" : !renewalMessage ? "No expired documents on this row" : undefined}
            onClick={() => openWhatsApp(driver.phone, renewalMessage || undefined)}
          >
            Request Document Renewal
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!driver.phone}
            onClick={() => driver.phone && onCopy("Phone number", driver.phone)}
          >
            Copy Phone Number
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!email} onClick={() => email && onCopy("Email", email)}>
            Copy Email
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onCopy("Driver ID", driver.driver_code || driver.id)}>
            Copy Driver ID
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Account management
          </DropdownMenuLabel>
          {canApprove ? (
            <DropdownMenuItem disabled={Boolean(approveBlocked)} title={approveBlocked || undefined} onClick={() => onApprove(driver)}>
              Approve Driver
            </DropdownMenuItem>
          ) : null}
          {canSuspend ? <DropdownMenuItem onClick={() => onSuspend(driver)}>Suspend Driver</DropdownMenuItem> : null}
          {canReactivate ? (
            <DropdownMenuItem
              disabled={Boolean(reactivateBlocked)}
              title={reactivateBlocked || undefined}
              onClick={() => onReactivate(driver)}
            >
              Reactivate Driver
            </DropdownMenuItem>
          ) : null}
          {canDeactivate ? (
            <DropdownMenuItem onClick={() => onDeactivate(driver)}>Deactivate Driver</DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={() => onForceSignOut(driver)}>Force Sign Out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
