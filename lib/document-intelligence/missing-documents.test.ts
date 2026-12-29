import assert from "node:assert/strict";
import test from "node:test";
import { documentMatchesSearch, listMissingDocumentRows } from "./missing-documents";
import { resolveDocumentStatusDimensions } from "./document-status-dimensions";
import { londonDatePlusDays, londonTodayIso } from "../utils/uk-date";

test("document search matches phone, plate and type before pagination", () => {
  const row = {
    driver_name: "Driver Alpha",
    driver_phone: "07000000001",
    vehicle_plate: "AB12 CDE",
    document_type: "mot_certificate",
  };
  assert.equal(documentMatchesSearch(row, "alpha"), true);
  assert.equal(documentMatchesSearch(row, "07000000001"), true);
  assert.equal(documentMatchesSearch(row, "ab12"), true);
  assert.equal(documentMatchesSearch(row, "mot_certificate"), true);
  assert.equal(documentMatchesSearch(row, "missing-name"), false);
});

test("missing required photographs are listed as required missing evidence", async () => {
  const client = {
    from(table: string) {
      const result =
        table === "drivers"
          ? {
              data: [{ id: "drv-1", first_name: "Case", last_name: "Driver", phone: null, profile_photo_url: null }],
            }
          : table === "vehicles"
            ? { data: [{ id: "veh-1", driver_id: "drv-1", license_plate: "TEST" }] }
            : { data: [] };
      const query: {
        select: () => typeof query;
        in: () => typeof query;
        is: () => typeof query;
        then: Promise<{ data: unknown[] }>["then"];
      } = {
        select: () => query,
        in: () => query,
        is: () => query,
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      };
      return query;
    },
  };
  const rows = await listMissingDocumentRows(client, ["drv-1"], ["veh-1"]);
  const photo = rows.find((row) => row.document_type === "vehicle_photo_exterior_front");
  const profile = rows.find((row) => row.document_type === "profile_photo");
  assert.ok(photo);
  assert.ok(profile);
  assert.equal(
    resolveDocumentStatusDimensions({
      documentType: photo!.document_type,
      status: photo!.status,
      fileUrl: null,
    }).listDataCheck,
    "Required photograph not provided"
  );
});

test("London date helpers stay on calendar dates", () => {
  const today = londonTodayIso(new Date("2026-12-26T12:00:00Z"));
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(londonDatePlusDays(30, new Date("2026-12-26T12:00:00Z")).length, 10);
});
