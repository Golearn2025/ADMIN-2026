"use client";

import Link from "next/link";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] || ""}${parts[1]?.[0] || ""}`.toUpperCase() || "??";
}

export function DriverOpsIdentity({
  driverId,
  fullName,
  driverCode,
  profilePhotoUrl,
  vehicleMakeModel,
  vehicleYear,
  vehicleRegistration,
  driverAuthority,
  vehicleAuthority,
  phone,
  email,
  showContact = false,
}: {
  driverId: string;
  fullName?: string | null;
  driverCode?: string | null;
  profilePhotoUrl?: string | null;
  vehicleMakeModel?: string | null;
  vehicleYear?: number | null;
  vehicleRegistration?: string | null;
  driverAuthority?: string | null;
  vehicleAuthority?: string | null;
  phone?: string | null;
  email?: string | null;
  showContact?: boolean;
}) {
  const name = fullName || driverCode || "Driver";
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-11 w-11 shrink-0">
        {profilePhotoUrl ? (
          <img src={profilePhotoUrl} alt="" loading="lazy" className="h-11 w-11 rounded-full object-cover" />
        ) : (
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-xs font-semibold">
            {initials(name)}
          </div>
        )}
      </div>
      <div className="min-w-0">
        <Link href={`/drivers?driver=${encodeURIComponent(driverId)}`} className="line-clamp-2 text-left text-[15px] font-semibold leading-5 hover:text-primary">
          {name}
        </Link>
        {driverCode ? <p className="text-[12px] text-muted-foreground">{driverCode}</p> : null}
        <p className="text-[12px] text-muted-foreground">
          {[vehicleMakeModel, vehicleYear, vehicleRegistration].filter(Boolean).join(" · ") || "No vehicle"}
        </p>
        <p className="text-[12px] text-muted-foreground">
          {[driverAuthority ? `Driver: ${driverAuthority}` : null, vehicleAuthority ? `Vehicle: ${vehicleAuthority}` : null]
            .filter(Boolean)
            .join(" · ") || "Authority not recorded"}
        </p>
        {showContact ? (
          <p className="text-[12px] text-muted-foreground">
            {phone || email ? (
              <>
                {phone ? (
                  <a href={`tel:${phone}`} className="underline">
                    {phone}
                  </a>
                ) : null}
                {phone ? (
                  <>
                    {" · "}
                    <a
                      href={`https://wa.me/${phone.replace(/\D/g, "")}`}
                      className="underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                  </>
                ) : null}
                {email ? (
                  <>
                    {phone ? " · " : null}
                    <a href={`mailto:${email}`} className="underline">
                      {email}
                    </a>
                  </>
                ) : null}
              </>
            ) : (
              "Contact not recorded"
            )}
          </p>
        ) : null}
      </div>
    </div>
  );
}
