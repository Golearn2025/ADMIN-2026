import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingTransitionError,
  canTransitionBookingStatus,
  isIdempotentBookingRetry,
  isTerminalBookingStatus,
} from "./booking-transitions";

test("Driver App mandatory sequence is allowed", () => {
  assert.equal(canTransitionBookingStatus("ASSIGNED", "EN_ROUTE"), true);
  assert.equal(canTransitionBookingStatus("ACCEPTED", "EN_ROUTE"), true);
  assert.equal(canTransitionBookingStatus("EN_ROUTE", "ARRIVED"), true);
  assert.equal(canTransitionBookingStatus("ARRIVED", "ONBOARD"), true);
  assert.equal(canTransitionBookingStatus("ONBOARD", "COMPLETED"), true);
  assert.equal(canTransitionBookingStatus("ONBOARD", "IN_PROGRESS"), true);
  assert.equal(canTransitionBookingStatus("IN_PROGRESS", "COMPLETED"), true);
});

test("mandatory stages cannot be skipped", () => {
  assert.equal(canTransitionBookingStatus("ASSIGNED", "ARRIVED"), false);
  assert.equal(canTransitionBookingStatus("EN_ROUTE", "ONBOARD"), false);
  assert.equal(canTransitionBookingStatus("ARRIVED", "IN_PROGRESS"), false);
  assert.equal(canTransitionBookingStatus("ARRIVED", "COMPLETED"), false);
  assert.equal(canTransitionBookingStatus("ASSIGNED", "COMPLETED"), false);
  assert.match(bookingTransitionError("ASSIGNED", "COMPLETED") || "", /not allowed/);
});

test("terminal statuses are protected", () => {
  assert.equal(isTerminalBookingStatus("COMPLETED"), true);
  assert.equal(canTransitionBookingStatus("COMPLETED", "EN_ROUTE"), false);
  assert.equal(canTransitionBookingStatus("CANCELLED", "ARRIVED"), false);
});

test("retry of the current status is idempotent", () => {
  assert.equal(isIdempotentBookingRetry("ARRIVED", "ARRIVED"), true);
  assert.equal(canTransitionBookingStatus("ARRIVED", "ARRIVED"), true);
  assert.equal(bookingTransitionError("ARRIVED", "ARRIVED"), null);
});
