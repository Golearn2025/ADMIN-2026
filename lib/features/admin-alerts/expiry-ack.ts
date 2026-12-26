export type DocumentExpiryAck = {
  expired: number;
  expiring: number;
};

const ACK_KEY = "admin-document-alerts-ack";

export function readDocumentExpiryAck(
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage
): DocumentExpiryAck | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DocumentExpiryAck>;
    const expired = Number(parsed.expired);
    const expiring = Number(parsed.expiring);
    if (!Number.isFinite(expired) || !Number.isFinite(expiring)) return null;
    return { expired: Math.max(0, expired), expiring: Math.max(0, expiring) };
  } catch {
    return null;
  }
}

export function writeDocumentExpiryAck(
  ack: DocumentExpiryAck,
  storage: Pick<Storage, "setItem"> | null = typeof window === "undefined" ? null : window.localStorage
) {
  if (!storage) return;
  storage.setItem(
    ACK_KEY,
    JSON.stringify({
      expired: Math.max(0, Number(ack.expired) || 0),
      expiring: Math.max(0, Number(ack.expiring) || 0),
    })
  );
}

export function documentExpiryBadgeCount(
  expired: number,
  expiring: number,
  ack: DocumentExpiryAck | null
) {
  if (ack && expired <= ack.expired && expiring <= ack.expiring) return 0;
  return Math.max(0, expired) + Math.max(0, expiring);
}

export function shouldRefreshDocumentExpiryAck(
  expired: number,
  expiring: number,
  ack: DocumentExpiryAck | null
) {
  if (!ack) return false;
  return expired < ack.expired || expiring < ack.expiring;
}

export function acknowledgeDocumentExpiryAlerts(expired: number, expiring: number) {
  writeDocumentExpiryAck({ expired, expiring });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("admin-document-alerts-ack"));
  }
}
