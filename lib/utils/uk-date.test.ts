import assert from "node:assert/strict";
import test from "node:test";
import { formatUkDate, formatUkDateTime, parseUkDateInput } from "./uk-date";

test("UK dates display as day/month/year", () => {
  assert.equal(formatUkDate("2030-05-04"), "04/05/2030");
  assert.equal(formatUkDate("2030-05-04T00:00:00.000Z"), "04/05/2030");
  assert.equal(formatUkDate(null), "—");
  assert.match(formatUkDateTime("2030-05-04T15:30:00.000Z"), /^04\/05\/2030/);
});

test("UK date input accepts day/month/year and keeps ISO storage", () => {
  assert.equal(parseUkDateInput("04/05/2030"), "2030-05-04");
  assert.equal(parseUkDateInput("2030-05-04"), "2030-05-04");
  assert.equal(parseUkDateInput("31/02/2030"), null);
});
