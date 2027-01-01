"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Zap } from "lucide-react";
import type { DataTableColumn } from "@/components/table";
import { Badge } from "@/components/common";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import { accountStatusLabel, getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import {
  driverLevelLabel,
  formatAuthorityDisplay,
  normalizeDriverLevel,
} from "@/lib/features/drivers/fleet-table";
import { formatUkPhoneDisplay, getTelHref } from "@/lib/utils/phone-links";
import { formatRelativeUkActivity, formatUkDate, formatUkDateTime } from "@/lib/utils/uk-date";
import { DriverFleetActions } from "./components/DriverFleetActions";

const ACCOUNT_VARIANT: Record<string, "success" | "info" | "warning" | "error" | "neutral"> = {
  approved: "success",
  pending: "info",
  incomplete: "warning",
  suspended: "error",
  inactive: "neutral",
};

const LEVEL_VARIANT: Record<string, "neutral" | "info" | "purple" | "primary"> = {
  STANDARD: "neutral",
  PREFERRED: "info",
  VIP: "purple",
  ELITE: "primary",
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] || ""}${parts[1]?.[0] || ""}`.toUpperCase() || "??";
}

function jobsLabel(count: number) {
  if (count === 1) return "1 job";
  return `${count} jobs`;
}

function stop(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function documentTone(driver: Driver): { className: string; label: string } {
  const valid = driver.documents_mandatory_valid ?? 0;
  const applicable = driver.documents_mandatory_applicable ?? 0;
  const photosValid = driver.documents_photo_valid ?? 0;
  const photosRequired = driver.documents_photo_required ?? 4;
  const missing = driver.documents_missing_count ?? 0;
  const expired = driver.documents_expired_count ?? 0;
  const rejected = driver.documents_rejected_count ?? 0;
  const pending = driver.documents_pending_count ?? 0;
  const paperLabel = `${valid}/${applicable} currently valid`;
  if (valid < applicable && (missing > 0 || expired > 0 || rejected > 0)) {
    return { className: "text-red-400", label: paperLabel };
  }
  if (pending > 0 || valid < applicable) {
    return { className: "text-amber-400", label: paperLabel };
  }
  if (photosValid < photosRequired) {
    return { className: "text-amber-400", label: paperLabel };
  }
  return { className: "text-emerald-400", label: paperLabel };
}

function eligibilityVariant(label: string | undefined): "success" | "warning" | "error" | "neutral" {
  if (label === "Ready") return "success";
  if (label === "Restricted" || label === "Needs Verification") return "warning";
  if (label === "No Vehicle") return "neutral";
  return "error";
}

function HoverPanel({
  anchor,
  children,
}: {
  anchor: { top: number; left: number } | null;
  children: ReactNode;
}) {
  if (!anchor) return null;
  return createPortal(
    <div
      className="pointer-events-none fixed z-50 w-72 rounded-md border border-border bg-card p-3 text-[12px] shadow-lg"
      style={{ top: anchor.top, left: Math.min(anchor.left, window.innerWidth - 300) }}
    >
      {children}
    </div>,
    document.body
  );
}

function useHoverAnchor() {
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const show = (event: { currentTarget: HTMLElement }) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setAnchor({ top: rect.bottom + 6, left: rect.left });
  };
  return { anchor, show, hide: () => setAnchor(null) };
}

function DocumentSummaryCell({
  driver,
  onOpenDocuments,
}: {
  driver: Driver;
  onOpenDocuments: () => void;
}) {
  const hover = useHoverAnchor();
  const tone = documentTone(driver);
  const motNote = driver.mot_exempt ? null : !driver.mot_operator_due && driver.mot_certificate_expiry
    ? `MOT operator deadline pending verification. Certificate expiry ${formatUkDate(driver.mot_certificate_expiry)}.`
    : driver.mot_operator_due &&
        driver.mot_certificate_expiry &&
        driver.mot_operator_due < driver.mot_certificate_expiry
      ? `MOT operator due ${formatUkDate(driver.mot_operator_due)}. Certificate expiry ${formatUkDate(driver.mot_certificate_expiry)}.`
      : null;

  return (
    <button
      type="button"
      className="relative text-left"
      onMouseEnter={hover.show}
      onMouseLeave={hover.hide}
      onFocus={hover.show}
      onBlur={hover.hide}
      onClick={(event) => {
        stop(event);
        onOpenDocuments();
      }}
    >
      <p className={`text-[13px] font-medium ${tone.className}`}>{tone.label}</p>
      <p className="text-[12px] text-muted-foreground">
        {`Uploaded ${driver.documents_uploaded_count ?? 0} · Approved ${driver.documents_approved_count ?? 0}`}
      </p>
      <p className="text-[12px] text-muted-foreground">
        {`Photos ${driver.documents_photo_valid ?? 0}/${driver.documents_photo_required ?? 4} · Profile ${driver.profile_photo_status || "Not reviewed"}`}
      </p>
      {driver.mot_exempt ? (
        <p className="text-[12px] text-muted-foreground">MOT Exempt</p>
      ) : null}
      <HoverPanel anchor={hover.anchor}>
        <p>{`Mandatory currently valid: ${driver.documents_mandatory_valid ?? 0}/${driver.documents_mandatory_applicable ?? 0}`}</p>
        <p>{`Uploaded documents: ${driver.documents_uploaded_count ?? 0}`}</p>
        <p>{`Approved documents: ${driver.documents_approved_count ?? 0}`}</p>
        <p>{`Driver documents: ${driver.documents_driver_uploaded ?? 0}/6`}</p>
        <p>{`Vehicle documents: ${driver.documents_vehicle_uploaded ?? 0}/4`}</p>
        <p>{`Vehicle photos: ${driver.documents_photo_valid ?? 0}/${driver.documents_photo_required ?? 4}`}</p>
        <p>Profile photo: {driver.profile_photo_status || "Not reviewed"}</p>
        <p className="text-red-400">Mandatory missing: {driver.documents_missing_count ?? 0}</p>
        <p className="text-muted-foreground">Optional missing: {driver.documents_optional_missing_count ?? 0}</p>
        <p className="text-amber-400">Pending review: {driver.documents_pending_count ?? 0}</p>
        <p className="text-red-400">Rejected: {driver.documents_rejected_count ?? 0}</p>
        <p className="text-red-400">Expired: {driver.documents_expired_count ?? 0}</p>
        <p>Exempt: {driver.documents_exempt_count ?? 0}</p>
        <p>Next expiry: {formatUkDate(driver.documents_next_expiry)}</p>
        {motNote ? <p className="mt-1 text-muted-foreground">{motNote}</p> : null}
        <p>OCR issues: {driver.documents_ocr_issue_count ?? 0}</p>
      </HoverPanel>
    </button>
  );
}

function EligibilityCell({ driver }: { driver: Driver }) {
  const hover = useHoverAnchor();
  const label = driver.eligibility_label || "Cannot Work";
  const motMismatch =
    driver.eligibility_label === "Ready" &&
    (driver.documents_expired_count || 0) > 0 &&
    driver.mot_operator_due &&
    driver.mot_certificate_expiry &&
    driver.mot_operator_due < driver.mot_certificate_expiry;

  return (
    <span
      className="inline-flex"
      tabIndex={0}
      onMouseEnter={hover.show}
      onMouseLeave={hover.hide}
      onFocus={hover.show}
      onBlur={hover.hide}
      onClick={stop}
    >
      <Badge variant={eligibilityVariant(label)}>{label}</Badge>
      <HoverPanel anchor={hover.anchor}>
        <p className="font-medium">{label}</p>
        {(driver.eligibility_reasons || []).map((reason) => (
          <p key={reason}>{reason}</p>
        ))}
        <p className="mt-2 text-muted-foreground">
          Calculated Job Eligibility comes from the central engine. Live jobs follow Job Eligibility.
          Legacy can_receive_jobs remains for installed applications: {driver.can_receive_jobs ? "Yes" : "No"}.
        </p>
        {motMismatch ? (
          <p className="mt-1 text-amber-400">
            Documents uses the MOT operator due date {formatUkDate(driver.mot_operator_due)}. Eligibility still uses the
            MOT certificate expiry {formatUkDate(driver.mot_certificate_expiry)}.
          </p>
        ) : null}
        {!driver.driver_authority ? (
          <p className="mt-1 text-muted-foreground">Driver licensing authority is not recorded on the licence document.</p>
        ) : null}
      </HoverPanel>
    </span>
  );
}

function lastActiveDisplay(driver: Driver) {
  if (driver.online_status === "online") {
    return { label: "Online", exact: driver.last_online_at || driver.last_device_login_at, online: true };
  }
  const onlineAt = driver.last_online_at ? Date.parse(driver.last_online_at) : 0;
  const loginAt = driver.last_device_login_at ? Date.parse(driver.last_device_login_at) : 0;
  if (!onlineAt && !loginAt) return { label: "No activity recorded", exact: null, online: false };
  if (loginAt > onlineAt) {
    return {
      label: `Last login · ${formatRelativeUkActivity(driver.last_device_login_at) || ""}`.trim(),
      exact: driver.last_device_login_at,
      online: false,
    };
  }
  return {
    label: formatRelativeUkActivity(driver.last_online_at) || "No activity recorded",
    exact: driver.last_online_at,
    online: false,
  };
}

export function getDriverColumns({
  page,
  pageSize,
  driverCodeEnabled,
  onOpenProfile,
  onSuspend,
  onDeactivate,
  onChangeLevel,
  onApprove,
  onReactivate,
  onForceSignOut,
  onCopy,
}: {
  page: number;
  pageSize: number;
  driverCodeEnabled: boolean;
  onOpenProfile: (id: string, tab?: string) => void;
  onSuspend: (driver: Driver) => void;
  onDeactivate: (driver: Driver) => void;
  onChangeLevel: (driver: Driver) => void;
  onApprove: (driver: Driver) => void;
  onReactivate: (driver: Driver) => void;
  onForceSignOut: (driver: Driver) => void;
  onCopy: (label: string, value: string) => void;
}): DataTableColumn<Driver>[] {
  return [
    {
      key: "row",
      header: "#",
      width: "48px",
      cell: (_row, index) => (
        <span className="text-[13px] text-muted-foreground">{(page - 1) * pageSize + index + 1}</span>
      ),
    },
    {
      key: "name",
      header: "Driver",
      sortable: true,
      cell: (driver) => {
        const name = driver.full_name || `${driver.first_name} ${driver.last_name}`;
        const tel = getTelHref(driver.phone);
        return (
          <div className="flex items-center gap-3">
            <div className="relative h-11 w-11 shrink-0">
              {driver.profile_photo_url ? (
                <img src={driver.profile_photo_url} alt="" loading="lazy" className="h-11 w-11 rounded-full object-cover" />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                  {initials(name)}
                </div>
              )}
              <span
                className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-card ${
                  driver.online_status === "online" ? "bg-emerald-500" : "bg-zinc-500"
                }`}
              />
            </div>
            <div className="min-w-0">
              <button
                type="button"
                className="line-clamp-2 text-left text-[15px] font-semibold leading-5 hover:text-primary"
                onClick={(event) => {
                  stop(event);
                  onOpenProfile(driver.id);
                }}
              >
                {name}
              </button>
              {driverCodeEnabled && driver.driver_code ? (
                <button
                  type="button"
                  className="text-[12px] text-muted-foreground hover:text-foreground"
                  title="Copy Driver ID"
                  onClick={(event) => {
                    stop(event);
                    onCopy("Driver ID", driver.driver_code || driver.id);
                  }}
                >
                  {driver.driver_code}
                </button>
              ) : null}
              {tel ? (
                <a
                  href={tel}
                  className="block text-[13px] text-muted-foreground hover:text-foreground"
                  title="Call Driver"
                  onClick={stop}
                >
                  {formatUkPhoneDisplay(driver.phone)}
                </a>
              ) : (
                <p className="text-[13px] text-muted-foreground">{formatUkPhoneDisplay(driver.phone)}</p>
              )}
              <div className="mt-1 space-y-0.5 md:hidden">
                <p className="text-[12px] text-muted-foreground">
                  {driver.vehicle_registration || "No vehicle"}
                  {driver.documents_mandatory_applicable
                    ? ` · ${driver.documents_mandatory_valid ?? 0}/${driver.documents_mandatory_applicable} currently valid`
                    : driver.fleet_compliance_status
                      ? ` · ${driver.fleet_compliance_status}`
                      : ""}
                </p>
                <p className="text-[12px] text-muted-foreground">{driver.eligibility_label || "Cannot Work"}</p>
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "level",
      header: "Level",
      className: "hidden xl:table-cell",
      cell: (driver) => {
        const level = normalizeDriverLevel(driver.chauffeur_level);
        return (
          <button
            type="button"
            title="Change Driver Level"
            onClick={(event) => {
              stop(event);
              onChangeLevel(driver);
            }}
          >
            <Badge
              variant={LEVEL_VARIANT[level]}
              className={level === "ELITE" ? "border-[#D6B25E]/50 bg-[#D6B25E]/15 text-[#D6B25E]" : undefined}
            >
              {driverLevelLabel(level)}
            </Badge>
          </button>
        );
      },
    },
    {
      key: "vehicle",
      header: "Vehicle",
      className: "hidden md:table-cell",
      cell: (driver) =>
        driver.has_vehicle ? (
          <>
            <p className="font-medium">{driver.vehicle_model_label || "Model not set"}</p>
            <p className="text-[13px] text-muted-foreground">
              {[driver.vehicle_year, driver.vehicle_color].filter(Boolean).join(" · ") || "Details not set"}
              {driver.extra_vehicle_count ? ` · +${driver.extra_vehicle_count}` : ""}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">No vehicle</p>
        ),
    },
    {
      key: "class",
      header: "Class",
      className: "hidden lg:table-cell",
      cell: (driver) => (
        <div className="flex items-center gap-1 text-[13px]">
          <span>{driver.vehicle_class || "—"}</span>
          {driver.vehicle_is_electric ? <Zap className="h-3.5 w-3.5 text-[#D6B25E]" aria-label="Electric" /> : null}
        </div>
      ),
    },
    {
      key: "registration",
      header: "Registration",
      sortable: true,
      className: "hidden md:table-cell",
      cell: (driver) =>
        driver.vehicle_registration ? (
          <button
            type="button"
            title="Copy registration"
            className="inline-flex rounded border border-[#D6B25E]/40 bg-[#D6B25E]/10 px-2 py-1 font-mono text-[13px] tracking-wide hover:bg-[#D6B25E]/20"
            onClick={(event) => {
              stop(event);
              onCopy("Registration", driver.vehicle_registration || "");
            }}
          >
            {driver.vehicle_registration}
          </button>
        ) : (
          <span className="text-[13px] text-muted-foreground">—</span>
        ),
    },
    {
      key: "authority",
      header: "Authority",
      sortable: true,
      className: "hidden xl:table-cell",
      cell: (driver) => (
        <div className="text-[13px]">
          {formatAuthorityDisplay(driver.driver_authority, driver.vehicle_authority).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ),
    },
    {
      key: "documents",
      header: "Documents",
      sortable: true,
      className: "hidden md:table-cell",
      cell: (driver) => (
        <DocumentSummaryCell driver={driver} onOpenDocuments={() => onOpenProfile(driver.id, "documents")} />
      ),
    },
    {
      key: "account",
      header: "Account Status",
      sortable: true,
      className: "hidden lg:table-cell",
      cell: (driver) => {
        const account = getDriverAccountStatus(driver);
        return (
          <div className="space-y-1">
            <Badge variant={ACCOUNT_VARIANT[account]}>{driver.fleet_account_status || accountStatusLabel(account)}</Badge>
            {driver.fleet_needs_attention ? <p className="text-[11px] text-amber-500">Needs attention</p> : null}
          </div>
        );
      },
    },
    {
      key: "compliance",
      header: "Compliance Status",
      sortable: true,
      className: "hidden md:table-cell",
      cell: (driver) => (
        <Badge
          variant={
            driver.fleet_compliance_status === "Compliant"
              ? "success"
              : driver.fleet_compliance_status === "Needs Review"
                ? "warning"
                : "error"
          }
        >
          {driver.fleet_compliance_status || "—"}
        </Badge>
      ),
    },
    {
      key: "eligibility",
      header: "Job Eligibility",
      sortable: true,
      className: "hidden md:table-cell",
      cell: (driver) => <EligibilityCell driver={driver} />,
    },
    {
      key: "activity",
      header: "Performance",
      sortable: true,
      className: "hidden xl:table-cell",
      cell: (driver) => {
        const reviews = driver.rating_count || 0;
        return (
          <div
            className="text-[13px]"
            title={reviews === 0 ? "Starting display rating. No customer reviews yet." : undefined}
          >
            <p>{reviews === 0 ? "★ 5.00 · New" : `★ ${Number(driver.rating_average || 0).toFixed(2)} (${reviews})`}</p>
            <p className="text-muted-foreground">{jobsLabel(driver.completed_jobs || 0)}</p>
          </div>
        );
      },
    },
    {
      key: "last_active",
      header: "Last Active",
      className: "hidden xl:table-cell",
      cell: (driver) => {
        const activity = lastActiveDisplay(driver);
        return (
          <span className="inline-flex items-center gap-1.5 text-[13px]" title={activity.exact ? formatUkDateTime(activity.exact) : undefined}>
            {activity.online ? <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> : null}
            {activity.label}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      width: "220px",
      className: "sticky right-0 z-[2] w-[132px] bg-card sm:w-[220px]",
      cell: (driver) => (
        <DriverFleetActions
          driver={driver}
          onOpenProfile={onOpenProfile}
          onChangeLevel={onChangeLevel}
          onApprove={onApprove}
          onSuspend={onSuspend}
          onReactivate={onReactivate}
          onDeactivate={onDeactivate}
          onForceSignOut={onForceSignOut}
          onCopy={onCopy}
        />
      ),
    },
  ];
}

export function driverRowNumber(page: number, pageSize: number, index: number) {
  return (page - 1) * pageSize + index + 1;
}
