import { randomUUID } from "crypto";

export function createId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function createUuid(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
