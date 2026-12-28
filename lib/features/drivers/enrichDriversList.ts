import { readProfilePhotoStatus, type Driver } from "./drivers.types";

type RawDriver = Record<string, unknown> & {
  id: string;
  first_name: string;
  last_name: string;
  expired_driver_docs?: number;
  expired_vehicle_docs?: number;
  total_approved_docs?: number;
  total_required_docs?: number;
  created_at?: string;
  profile_photo_status?: string | null;
};

export function enrichDriverRow(
  driver: RawDriver,
  expiringSoonByDriverId?: Set<string>,
  uploadedCountByDriverId?: Map<string, number>,
  lastActivityByDriverId?: Map<string, string>
): Driver {
  const expired =
    (driver.expired_driver_docs ?? 0) + (driver.expired_vehicle_docs ?? 0);
  const expiringSoon = expiringSoonByDriverId?.has(driver.id) ? 1 : 0;
  const uploaded = uploadedCountByDriverId?.get(driver.id) ?? 0;

  const { profile_photo_status: rawProfilePhotoStatus, ...rest } = driver;

  return {
    ...(rest as Omit<Driver, "profile_photo_status">),
    profile_photo_status: readProfilePhotoStatus(rawProfilePhotoStatus),
    full_name: `${driver.first_name} ${driver.last_name}`,
    documents_completed: driver.total_approved_docs ?? 0,
    documents_expired: expired,
    documents_expiring_soon: expiringSoon,
    documents_required: driver.total_required_docs ?? 0,
    documents_uploaded: uploaded,
    last_activity_at: [lastActivityByDriverId?.get(driver.id), driver.created_at]
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null,
    member_since: driver.created_at,
  };
}

export function enrichDriversList(
  drivers: RawDriver[],
  expiringSoonByDriverId?: Set<string>,
  uploadedCountByDriverId?: Map<string, number>,
  lastActivityByDriverId?: Map<string, string>
): Driver[] {
  return drivers.map((d) =>
    enrichDriverRow(d, expiringSoonByDriverId, uploadedCountByDriverId, lastActivityByDriverId)
  );
}
