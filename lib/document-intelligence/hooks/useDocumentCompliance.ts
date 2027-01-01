"use client";

import { useCallback, useEffect, useState } from "react";
import { notifyComplianceChanged, useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import type { DriverCompliancePayload, DocumentEntityType } from "../types";

// Several panels on one page share a single request and a single result.
const cache = new Map<string, { at: number; payload: DriverCompliancePayload }>();
const inflight = new Map<string, Promise<DriverCompliancePayload>>();

export function fetchCompliancePayload(driverId: string, force = false): Promise<DriverCompliancePayload> {
  const hit = cache.get(driverId);
  if (!force && hit && Date.now() - hit.at < 15_000) return Promise.resolve(hit.payload);
  const running = inflight.get(driverId);
  if (running) return running;
  const request = fetch(`/api/admin/drivers/${driverId}/document-compliance`, { cache: "no-store" })
    .then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Failed to load document compliance");
      cache.set(driverId, { at: Date.now(), payload });
      return payload as DriverCompliancePayload;
    })
    .finally(() => inflight.delete(driverId));
  inflight.set(driverId, request);
  return request;
}

export function useDocumentCompliance(driverId: string | null | undefined) {
  const [data, setData] = useState<DriverCompliancePayload | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(driverId));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchInto = useCallback(
    async (force: boolean) => {
      if (!driverId) {
        setData(null);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        setData(await fetchCompliancePayload(driverId, force));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load document compliance");
      } finally {
        setIsLoading(false);
      }
    },
    [driverId]
  );
  const load = useCallback(() => fetchInto(true), [fetchInto]);

  useEffect(() => {
    void fetchInto(false);
  }, [fetchInto]);

  useComplianceRefresh((change) => {
    if (!driverId) return;
    if (change.payload && change.payload.driverId === driverId) {
      cache.set(driverId, { at: Date.now(), payload: change.payload });
      setData(change.payload);
      return;
    }
    cache.delete(driverId);
    void fetchInto(true);
  }, driverId);

  const publish = useCallback(
    (payload: DriverCompliancePayload) => {
      setData(payload);
      notifyComplianceChanged(driverId || null, payload);
    },
    [driverId]
  );

  const saveFields = useCallback(
    async (input: {
      entityType: DocumentEntityType;
      documentId: string | null;
      documentType: string;
      fields: Record<string, string | null>;
    }) => {
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/admin/drivers/${driverId}/document-compliance/fields`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...input, partial: true }),
          }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to save document fields");
        }
        publish(payload as DriverCompliancePayload);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to save document fields";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId, publish]
  );

  const scanDocuments = useCallback(
    async (input?: {
      entityType: DocumentEntityType;
      documentId: string | null;
      documentType: string;
    }) => {
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/admin/drivers/${driverId}/document-compliance/ocr`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input ?? { scanAll: true }),
          }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to scan document");
        }
        publish(payload as DriverCompliancePayload);
        if (Array.isArray(payload.scanFailures) && payload.scanFailures.length > 0) {
          setError(payload.scanFailures.join(" · "));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to scan document";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId, publish]
  );

  const confirmFields = useCallback(
    async (input: {
      entityType: DocumentEntityType;
      documentId: string | null;
      documentType: string;
    }) => {
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/admin/drivers/${driverId}/document-compliance/confirm`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to confirm document fields");
        }
        publish(payload as DriverCompliancePayload);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to confirm document fields";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId, publish]
  );

  const storeDvlaCode = useCallback(
    async (checkCode: string, documentId: string | null) => {
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`/api/admin/drivers/${driverId}/dvla-check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checkCode, documentId }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to store check code");
        }
        notifyComplianceChanged(driverId || null);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to store check code";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId]
  );

  const recordDvlaResult = useCallback(
    async (checkId: string, verificationResult: string) => {
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`/api/admin/drivers/${driverId}/dvla-check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "record_result",
            checkId,
            verificationResult,
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to record verification");
        }
        notifyComplianceChanged(driverId || null);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to record verification";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId]
  );

  return {
    data,
    isLoading,
    error,
    isSaving,
    reload: load,
    saveFields,
    confirmFields,
    scanDocuments,
    storeDvlaCode,
    recordDvlaResult,
  };
}
