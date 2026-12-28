"use client";

import { useCallback, useEffect, useState } from "react";
import type { DriverCompliancePayload, DocumentEntityType } from "../types";

export function useDocumentCompliance(driverId: string) {
  const [data, setData] = useState<DriverCompliancePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/drivers/${driverId}/document-compliance`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Failed to load document compliance");
      }
      setData(payload as DriverCompliancePayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document compliance");
    } finally {
      setIsLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    void load();
  }, [load]);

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
        setData(payload as DriverCompliancePayload);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to save document fields";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId]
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
        setData(payload as DriverCompliancePayload);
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
    [driverId]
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
        setData(payload as DriverCompliancePayload);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to confirm document fields";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId]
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
        await load();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to store check code";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId, load]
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
        await load();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to record verification";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [driverId, load]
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
