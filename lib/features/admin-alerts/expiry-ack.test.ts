import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  documentExpiryBadgeCount,
  readDocumentExpiryAck,
  shouldRefreshDocumentExpiryAck,
  writeDocumentExpiryAck,
} from "./expiry-ack";

function memoryStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial) data.set("admin-document-alerts-ack", initial);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("document expiry alert acknowledgement", () => {
  it("clears the bell badge after the current expiry counts are marked read", () => {
    assert.equal(documentExpiryBadgeCount(60, 23, null), 83);
    assert.equal(documentExpiryBadgeCount(60, 23, { expired: 60, expiring: 23 }), 0);
  });

  it("shows the badge again when a new expired or expiring document appears", () => {
    assert.equal(documentExpiryBadgeCount(61, 23, { expired: 60, expiring: 23 }), 84);
    assert.equal(documentExpiryBadgeCount(60, 24, { expired: 60, expiring: 23 }), 84);
  });

  it("lowers the stored acknowledgement when documents are renewed", () => {
    assert.equal(shouldRefreshDocumentExpiryAck(58, 23, { expired: 60, expiring: 23 }), true);
    const storage = memoryStorage();
    writeDocumentExpiryAck({ expired: 60, expiring: 23 }, storage);
    assert.deepEqual(readDocumentExpiryAck(storage), { expired: 60, expiring: 23 });
  });
});
