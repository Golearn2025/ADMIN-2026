"use client";

import { useEffect, useMemo, useState } from "react";
import { useDriverActions } from "@/lib/features/drivers/hooks/useDriverActions";
import { AlertCircle } from "lucide-react";
import { downloadFile } from "@/lib/utils/downloadFile";
import type { DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";
import {
  DRIVER_DOC_LABELS,
  OPTIONAL_DRIVER_DOCUMENT_TYPES,
  REQUIRED_DRIVER_DOC_TYPES,
  REQUIRED_VEHICLE_PAPER_TYPES,
  REQUIRED_VEHICLE_PHOTO_TYPES,
  VEHICLE_DOC_LABELS,
  VEHICLE_PHOTO_LABELS,
} from "@/lib/features/drivers/compliance.utils";
import { EditExpiryDialog } from "../EditExpiryDialog";
import { formatUkDate, parseUkDateInput } from "@/lib/utils/uk-date";
import { EditLicenceDialog, type LicenceDetailsValue } from "../EditLicenceDialog";
import { OperatorLicenceCard } from "../OperatorLicenceCard";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";
import { useToast } from "@/hooks/use-toast";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";
import { DocumentDossier } from "@/components/documents/DocumentDossier";
import type { SharedDocumentRow } from "@/components/documents/SharedDocumentTable";
import {
  DRIVER_DOCUMENT_ORDER,
  VEHICLE_DOCUMENT_ORDER,
  VEHICLE_PHOTO_ORDER,
} from "@/lib/features/documents/document-display";
import { buildDriverReviewQueue, recordForDocument } from "@/lib/features/documents/review-queue";
import {
  findDocumentForPhotoSlot,
  unmatchedOptionalVehiclePhotos,
} from "@/lib/document-intelligence/photo-slots";

function isVehiclePhotoDoc(doc: VehicleDocument): boolean {
  return Boolean(VEHICLE_PHOTO_LABELS[doc.document_type]);
}

function withMissingSlots<T extends { document_type: string }>(
  existing: T[],
  types: readonly string[],
  makeMissing: (type: string) => T
): T[] {
  const byType = new Map(existing.map((d) => [d.document_type, d]));
  return types.map((type) => byType.get(type) || makeMissing(type));
}

type DocumentsVehicle = {
  id?: string;
  vehicle_id?: string;
  license_plate?: string;
  plate?: string;
  status?: string;
  model_name?: string;
  model_id?: string;
};

function vehicleRowId(v: DocumentsVehicle): string | null {
  return v.vehicle_id || v.id || null;
}

function vehicleLabel(v: DocumentsVehicle): string {
  const plate = v.license_plate || v.plate || "No plate";
  const model = v.model_name || v.model_id || "";
  return model ? `${plate} · ${model}` : plate;
}

interface DriverDocumentsTabProps {
  driverId: string;
  driverName?: string | null;
  driverCode?: string | null;
  phone?: string | null;
  profilePhotoUrl: string | null;
  profilePhotoStatus: "pending" | "approved" | "rejected";
  profilePhotoReviewedBy?: string | null;
  profilePhotoReviewedAt?: string | null;
  profilePhotoRejectionReason?: string | null;
  driverDocuments: DriverDocument[];
  vehicleDocuments: VehicleDocument[];
  vehicles?: DocumentsVehicle[];
  operatorLicenceAuthority?: string | null;
  operatorLicenceNumber?: string | null;
  operatorLicenceExpiry?: string | null;
  operatorLicenceHolderName?: string | null;
  operatorLicenceOperatingAddress?: string | null;
  operatorLicenceIssueDate?: string | null;
  focusDocumentId?: string | null;
  onRefresh: () => void;
}

export function DriverDocumentsTab({ 
  driverId,
  driverName = null,
  driverCode = null,
  phone = null,
  profilePhotoUrl,
  profilePhotoStatus,
  profilePhotoReviewedBy,
  profilePhotoReviewedAt,
  profilePhotoRejectionReason,
  driverDocuments, 
  vehicleDocuments,
  vehicles = [],
  operatorLicenceAuthority = null,
  operatorLicenceNumber = null,
  operatorLicenceExpiry = null,
  operatorLicenceHolderName = null,
  operatorLicenceOperatingAddress = null,
  operatorLicenceIssueDate = null,
  focusDocumentId = null,
  onRefresh 
}: DriverDocumentsTabProps) {
  const [userId, setUserId] = useState<string>("");
  const [isPhotoProcessing, setIsPhotoProcessing] = useState(false);
  const [isDownloading, setIsDownloading] = useState<string | null>(null);
  const [expiryEdit, setExpiryEdit] = useState<{
    docId: string;
    label: string;
    currentExpiry: string | null;
    entityType: "driver" | "vehicle";
  } | null>(null);
  const [licenceEdit, setLicenceEdit] = useState<{
    docId: string;
    label: string;
    currentAuthority: string | null;
    currentNumber: string | null;
    entityType: "driver" | "vehicle";
  } | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [reviewRecord, setReviewRecord] = useState<DocumentComplianceRecord | null>(null);
  
  const { toast } = useToast();
  const actions = useDriverActions({ onSuccess: onRefresh });
  const compliance = useDocumentCompliance(driverId);
  const vehiclePlates = useMemo(() => {
    const map: Record<string, string | null | undefined> = {};
    for (const vehicle of vehicles) {
      const id = vehicleRowId(vehicle);
      if (id) map[id] = vehicle.license_plate || vehicle.plate || null;
    }
    return map;
  }, [vehicles]);

  const sortedVehicles = useMemo(() => {
    const list = [...vehicles].filter((v) => vehicleRowId(v));
    list.sort((a, b) => {
      const aActive = a.status === "active" ? 0 : 1;
      const bActive = b.status === "active" ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return vehicleLabel(a).localeCompare(vehicleLabel(b));
    });
    return list;
  }, [vehicles]);

  // Prefer active vehicle; keep selection if still present
  useEffect(() => {
    if (!sortedVehicles.length) {
      setSelectedVehicleId(null);
      return;
    }
    const stillValid = sortedVehicles.some(
      (v) => vehicleRowId(v) === selectedVehicleId
    );
    if (stillValid) return;
    const active = sortedVehicles.find((v) => v.status === "active");
    setSelectedVehicleId(vehicleRowId(active || sortedVehicles[0]));
  }, [sortedVehicles, selectedVehicleId]);

  const selectedVehicleDocs = useMemo(() => {
    if (!selectedVehicleId) return [];
    return vehicleDocuments.filter((doc) => doc.vehicle_id === selectedVehicleId);
  }, [vehicleDocuments, selectedVehicleId]);

  const driverDocumentRows = useMemo(() => {
    const missingDriver = (type: string): DriverDocument => ({
      id: `missing-${driverId}-${type}`,
      driver_id: driverId,
      document_type: type,
      document_category: "driver",
      status: "pending",
      expiry_date: null,
      created_at: "",
      reviewed_at: null,
      reviewed_by: null,
      rejection_reason: null,
      file_url: null,
      file_name: null,
    });
    return withMissingSlots(
      driverDocuments,
      DRIVER_DOCUMENT_ORDER.filter((type) => type !== "profile_photo"),
      missingDriver
    ).map((doc) =>
      driverDocuments.some((item) => item.document_type === doc.document_type)
        ? doc
        : { ...doc, status: "missing" as DriverDocument["status"] }
    );
  }, [driverDocuments, driverId]);

  const vehiclePaperDocuments = useMemo(() => {
    if (!selectedVehicleId) return [];
    const existing = selectedVehicleDocs.filter((doc) => !isVehiclePhotoDoc(doc));
    const missingVehicle = (type: string): VehicleDocument => ({
      id: `missing-${selectedVehicleId}-${type}`,
      vehicle_id: selectedVehicleId,
      document_type: type,
      status: "missing",
      expiry_date: null,
      created_at: "",
      reviewed_at: null,
      reviewed_by: null,
      rejection_reason: null,
      file_url: null,
      file_name: null,
    });
    const required = withMissingSlots(existing, REQUIRED_VEHICLE_PAPER_TYPES, missingVehicle);
    const hire = existing.find((d) => d.document_type === "hire_agreement");
    const ordered = VEHICLE_DOCUMENT_ORDER.flatMap((type) => {
      if (type === "hire_agreement") return hire ? [hire] : [];
      return required.filter((doc) => doc.document_type === type);
    });
    return ordered;
  }, [selectedVehicleDocs, selectedVehicleId]);

  const vehiclePhotoDocuments = useMemo(() => {
    if (!selectedVehicleId) return [];
    const existing = selectedVehicleDocs.filter(isVehiclePhotoDoc);
    const used = new Set<string>();
    const slots = VEHICLE_PHOTO_ORDER.map((type) => {
      const match = findDocumentForPhotoSlot(existing, type);
      if (match) {
        used.add(match.document_type);
        return match;
      }
      return {
        id: `missing-${selectedVehicleId}-${type}`,
        vehicle_id: selectedVehicleId,
        document_type: type,
        status: "missing" as VehicleDocument["status"],
        expiry_date: null,
        created_at: "",
        reviewed_at: null,
        reviewed_by: null,
        rejection_reason: null,
        file_url: null,
        file_name: null,
      };
    });
    return [...slots, ...unmatchedOptionalVehiclePhotos(existing, used)];
  }, [selectedVehicleDocs, selectedVehicleId]);

  const selectedVehicle = sortedVehicles.find(
    (v) => vehicleRowId(v) === selectedVehicleId
  );

  // Debug: Check if reviewed_by_name is present
  useEffect(() => {
    if (driverDocuments.length > 0) {
      console.log("📄 DRIVER DOCUMENT SAMPLE:", driverDocuments[0]);
      console.log("   reviewed_by:", driverDocuments[0].reviewed_by);
      console.log("   reviewed_by_name:", driverDocuments[0].reviewed_by_name);
    }
    if (vehicleDocuments.length > 0) {
      console.log("🚗 VEHICLE DOCUMENT SAMPLE:", vehicleDocuments[0]);
      console.log("   reviewed_by:", vehicleDocuments[0].reviewed_by);
      console.log("   reviewed_by_name:", vehicleDocuments[0].reviewed_by_name);
    }
  }, [driverDocuments, vehicleDocuments]);

  useEffect(() => {
    setUserId("current-user-id");
  }, []);

  // ✅ NO MORE FAKE PROFILE PHOTO - use real DB data only

  const handleApprove = async (docId: string) => {
  const isDriverDoc = driverDocuments.some(d => d.id === docId);

  if (isDriverDoc) {
    await actions.approveDriverDocument(docId, userId);
  } else {
    await actions.approveVehicleDocument(docId, userId);
  }

  // ✅ NO MANUAL REFRESH - let realtime handle UI update
};

  const handleReject = async (docId: string) => {
  const reason = prompt("Rejection reason:");
  if (!reason) return;
  
  const isDriverDoc = driverDocuments.some(d => d.id === docId);

  if (isDriverDoc) {
    await actions.rejectDriverDocument(docId, userId, reason);
  } else {
    await actions.rejectVehicleDocument(docId, userId, reason);
  }

  // ✅ NO MANUAL REFRESH - let realtime handle UI update
};

  // Document action handlers
  const handleDocumentAction = (action: string, docId: string) => {
    console.log(`Document action: ${action}`, docId);
    
    switch (action) {
      case 'view':
        handleViewDocument(docId);
        break;
      case 'download':
        handleDownloadDocument(docId);
        break;
      case 'replace':
      case 'upload':
        handleReplaceDocument(docId);
        break;
      case 'history':
        handleViewHistory(docId);
        break;
      case 'edit-expiry':
        handleEditExpiry(docId);
        break;
      case 'edit-licence':
        handleEditLicence(docId);
        break;
      case 'delete':
        handleDeleteDocument(docId);
        break;
      default:
        console.warn('Unknown action:', action);
    }
  };

  const complianceRecords = compliance.data?.documents ?? [];

  const reviewQueue = useMemo(
    () =>
      buildDriverReviewQueue({
        driverId,
        compliance: complianceRecords,
        driverDocuments,
        vehicleDocuments,
        selectedVehicleId,
        profilePhotoUrl,
        profilePhotoStatus,
      }),
    [
      driverId,
      complianceRecords,
      driverDocuments,
      vehicleDocuments,
      selectedVehicleId,
      profilePhotoUrl,
      profilePhotoStatus,
    ]
  );

  const openReviewForRow = (row: SharedDocumentRow) => {
    if (row.documentType === "profile_photo") {
      setReviewRecord(
        recordForDocument({
          driverId,
          compliance: complianceRecords,
          documentType: "profile_photo",
          entityType: "driver_document",
          fileUrl: profilePhotoUrl,
          status: profilePhotoStatus,
        })
      );
      return;
    }
    const doc = [...driverDocuments, ...vehicleDocuments, ...driverDocumentRows, ...vehiclePaperDocuments, ...vehiclePhotoDocuments].find(
      (item) => item.id === row.id
    );
    const entityType = row.entityType === "vehicle_document" ? "vehicle_document" : "driver_document";
    setReviewRecord(
      recordForDocument({
        driverId,
        compliance: complianceRecords,
        document: doc || null,
        documentType: row.documentType,
        entityType,
        vehicleId: entityType === "vehicle_document" ? selectedVehicleId : null,
        fileUrl: row.fileUrl,
        status: row.status,
        expiryDate: row.expiryDate,
      })
    );
  };

  const handleViewDocument = (docId: string) => {
    const doc = [...driverDocuments, ...vehicleDocuments].find((d) => d.id === docId);
    if (!doc) return;
    openReviewForRow({
      id: doc.id,
      documentType: doc.document_type,
      status: doc.status,
      fileUrl: doc.file_url,
      entityType: "vehicle_id" in doc ? "vehicle_document" : "driver_document",
    });
  };

  useEffect(() => {
    if (!focusDocumentId) return;
    handleViewDocument(focusDocumentId);
    // Open the exact document requested by Work Queue once files are loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusDocumentId, driverDocuments, vehicleDocuments]);

  const handleDownloadDocument = async (docId: string) => {
    console.log('⬇️ Download document:', docId);
    
    // Find document in real documents only (no fake profile photo)
    const doc = [...driverDocuments, ...vehicleDocuments].find(d => d.id === docId);
    
    if (!doc) {
      console.error('Document not found:', docId);
      alert('Document not found');
      return;
    }
    
    if (!doc.file_url) {
      console.error('Document has no file URL:', docId);
      alert('Document file is not available');
      return;
    }
    
    // Set loading state
    setIsDownloading(docId);
    
    try {
      // Create meaningful filename
      const fileExtension = doc.file_url.split('.').pop()?.split('?')[0] || 'pdf';
      const fileName = doc.file_name || `${doc.document_type.replace(/_/g, '-')}.${fileExtension}`;
      
      console.log('📥 Downloading:', fileName);
      
      // Use downloadFile utility to fetch + blob + download
      await downloadFile(doc.file_url, fileName);
      
      console.log('✅ Download completed');
    } catch (error) {
      console.error('❌ Download failed:', error);
      alert('Failed to download document. Please try again.');
    } finally {
      setIsDownloading(null);
    }
  };

  const handleReplaceDocument = async (docId: string) => {
    console.log('📤 Replace document:', docId);
    
    // Find document in real documents only (no fake profile photo)
    const doc = [
      ...driverDocuments,
      ...vehicleDocuments,
      ...vehiclePaperDocuments,
      ...vehiclePhotoDocuments,
    ].find(d => d.id === docId);
    
    if (!doc) {
      alert('Document not found');
      return;
    }

    // Create file input
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,application/pdf';
    
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      // Validate file size (10MB max)
      if (file.size > 10 * 1024 * 1024) {
        alert('File must be smaller than 10MB');
        return;
      }

      setIsDownloading(docId); // Reuse loading state

      try {
        const isMissing = doc.id.startsWith('missing-');
        const entityType = 'driver_id' in doc && doc.driver_id ? 'driver' : 'vehicle';
        const needsExpiry = [
          'driving_licence',
          'pco_licence',
          'phv_licence',
          'mot_certificate',
          'insurance_certificate',
        ].includes(doc.document_type);
        let expiryDate = '';
        if (needsExpiry) {
          const expiryInput = window.prompt(
            'Expiry date (DD/MM/YYYY)',
            doc.expiry_date ? formatUkDate(doc.expiry_date, '') : ''
          ) || '';
          expiryDate = parseUkDateInput(expiryInput) || '';
          if (!expiryDate) {
            alert('Expiry must be DD/MM/YYYY');
            return;
          }
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('documentType', doc.document_type);
        formData.append('entityType', entityType);
        if (expiryDate) formData.append('expiryDate', expiryDate);

        let response: Response;
        if (isMissing) {
          if (entityType === 'driver') formData.append('driverId', driverId);
          else if ('vehicle_id' in doc && doc.vehicle_id) {
            formData.append('vehicleId', doc.vehicle_id);
          }
          response = await fetch('/api/admin/documents/upload', {
            method: 'POST',
            body: formData,
          });
        } else {
          formData.append('documentId', docId);
          response = await fetch('/api/admin/documents/upload', {
            method: 'POST',
            body: formData,
          });
        }

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || 'Failed to replace document');
        }

        onRefresh();
      } catch (error) {
        console.error('❌ Replace failed:', error);
        alert('Failed to replace document. Please try again.');
      } finally {
        setIsDownloading(null);
      }
    };

    input.click();
  };

  const handleViewHistory = (docId: string) => {
    console.log('📜 View history:', docId);
    // TODO: Fetch and display document status change history
    // Example: 
    // const history = await fetchDocumentHistory(docId);
    // setHistoryModalOpen({ docId, history });
  };

  const handleEditExpiry = (docId: string) => {
    const doc = [...driverDocuments, ...vehicleDocuments].find((d) => d.id === docId);
    if (!doc) {
      toast({
        title: "Document not found",
        variant: "destructive",
      });
      return;
    }

    const isDriverDoc = driverDocuments.some((d) => d.id === docId);
    const label =
      (isDriverDoc ? DRIVER_DOC_LABELS[doc.document_type] : VEHICLE_DOC_LABELS[doc.document_type]) ||
      doc.document_type.replace(/_/g, " ");

    setExpiryEdit({
      docId,
      label,
      currentExpiry: doc.expiry_date,
      entityType: isDriverDoc ? "driver" : "vehicle",
    });
  };

  const handleEditLicence = (docId: string) => {
    const doc = [...driverDocuments, ...vehicleDocuments].find((d) => d.id === docId);
    if (!doc) {
      toast({
        title: "Document not found",
        variant: "destructive",
      });
      return;
    }

    const isDriverDoc = driverDocuments.some((d) => d.id === docId);
    const label =
      (isDriverDoc ? DRIVER_DOC_LABELS[doc.document_type] : VEHICLE_DOC_LABELS[doc.document_type]) ||
      doc.document_type.replace(/_/g, " ");

    setLicenceEdit({
      docId,
      label,
      currentAuthority: doc.issuing_authority ?? null,
      currentNumber: doc.licence_number ?? null,
      entityType: isDriverDoc ? "driver" : "vehicle",
    });
  };

  const handleSaveLicence = async (details: LicenceDetailsValue) => {
    if (!licenceEdit) return;

    try {
      await actions.updateDocumentLicence(
        licenceEdit.docId,
        licenceEdit.entityType,
        details
      );
      toast({
        title: "Licence details updated",
        description: [details.issuing_authority, details.licence_number]
          .filter(Boolean)
          .join(" · ") || "Authority and number cleared",
      });
      onRefresh();
    } catch (error) {
      toast({
        title: "Failed to update licence details",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
      throw error;
    }
  };

  const handleSaveExpiry = async (expiryDate: string | null) => {
    if (!expiryEdit) return;

    try {
      await actions.updateDocumentExpiry(
        expiryEdit.docId,
        expiryEdit.entityType,
        expiryDate
      );
      toast({
        title: "Expiry date updated",
        description: expiryDate
          ? `New expiry: ${formatUkDate(expiryDate)}`
          : "Expiry date cleared",
      });
      onRefresh();
    } catch (error) {
      toast({
        title: "Failed to update expiry date",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (docId.startsWith("missing-")) return;
    if (!confirm("Delete this document?")) return;
    const isDriverDoc = driverDocuments.some((d) => d.id === docId);
    try {
      const res = await fetch("/api/admin/documents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_ids: [docId],
          document_type: isDriverDoc ? "driver" : "vehicle",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast({
          title: "Delete failed",
          description: data.error || "Could not delete document",
          variant: "destructive",
        });
        return;
      }
      onRefresh();
    } catch {
      toast({
        title: "Delete failed",
        description: "Network error",
        variant: "destructive",
      });
    }
  };

  const handleApproveProfilePhoto = async () => {
    setIsPhotoProcessing(true);
    try {
      const res = await fetch(
        `/api/admin/drivers/${driverId}/profile-photo/approve`,
        { method: "POST" }
      );
      if (!res.ok) throw new Error("approve failed");
      onRefresh();
    } finally {
      setIsPhotoProcessing(false);
    }
  };

  const handleRejectProfilePhoto = async (reason: string) => {
    setIsPhotoProcessing(true);
    try {
      const res = await fetch(
        `/api/admin/drivers/${driverId}/profile-photo/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      if (!res.ok) throw new Error("reject failed");
      onRefresh();
    } finally {
      setIsPhotoProcessing(false);
    }
  };

  const toRow = (
    doc: DriverDocument | VehicleDocument,
    entityType: SharedDocumentRow["entityType"]
  ): SharedDocumentRow => {
    const record = complianceRecords.find((item) => item.documentId === doc.id);
    return {
      id: doc.id,
      documentType: doc.document_type,
      status: doc.id.startsWith("missing-") ? "missing" : doc.status,
      expiryDate: doc.expiry_date,
      fileUrl: doc.file_url,
      entityType,
      licenceNumber: doc.licence_number,
      issuingAuthority: doc.issuing_authority,
      vehiclePlate: "vehicle_id" in doc ? vehiclePlates[doc.vehicle_id] : null,
      fields: record?.fields,
      identityFields: record?.fields,
      motTestDate: record?.motDue?.testDate,
      motCertificateExpiry: record?.motDue?.certificateExpiry,
      motOperatorDue: record?.motDue?.complianceDue || record?.motDue?.operatorDue,
      extractedAt: record?.extractedAt,
      classificationMismatch: record?.classificationMismatch,
      classifiedAs: record?.classifiedAs,
      adminConfirmed: record?.adminConfirmed,
      officialStatus: record?.officialStatus,
    };
  };

  const driverRows: SharedDocumentRow[] = [
    {
      id: `profile-photo-${driverId}`,
      documentType: "profile_photo",
      status: profilePhotoUrl ? profilePhotoStatus : "missing",
      fileUrl: profilePhotoUrl,
      entityType: "profile_photo",
    },
    ...driverDocumentRows.map((doc) => toRow(doc, "driver_document")),
  ];
  const vehicleRows = vehiclePaperDocuments.map((doc) => toRow(doc, "vehicle_document"));
  const photoRows = vehiclePhotoDocuments.map((doc) => toRow(doc, "vehicle_document"));
  const mandatory =
    REQUIRED_DRIVER_DOC_TYPES.length +
    REQUIRED_VEHICLE_PAPER_TYPES.length * Math.max(sortedVehicles.length, 1);
  const optional =
    OPTIONAL_DRIVER_DOCUMENT_TYPES.size +
    (vehicleDocuments.some((doc) => doc.document_type === "hire_agreement") ? 1 : 0);
  const requiredPhotographs =
    1 + REQUIRED_VEHICLE_PHOTO_TYPES.length * Math.max(sortedVehicles.length, 0);

  return (
    <div className="space-y-5">
      <DocumentDossier
        counts={{
          total: driverRows.length + vehicleRows.length + photoRows.length,
          mandatory,
          optional,
          requiredPhotographs,
          profilePhoto: profilePhotoUrl ? profilePhotoStatus : "missing",
        }}
        driverRows={driverRows}
        vehicleRows={vehicleRows}
        photoRows={photoRows}
        vehicles={sortedVehicles.flatMap((vehicle) => {
          const id = vehicleRowId(vehicle);
          if (!id) return [];
          return [{
            id,
            label: vehicleLabel(vehicle),
            status: vehicle.status,
            count: vehicleDocuments.filter((doc) => doc.vehicle_id === id).length,
          }];
        })}
        selectedVehicleId={selectedVehicleId}
        onSelectVehicle={setSelectedVehicleId}
        onReview={openReviewForRow}
        onDownload={(row) => {
          if (row.documentType === "profile_photo" && row.fileUrl) {
            void downloadFile(row.fileUrl, "profile-photo");
            return;
          }
          void handleDownloadDocument(row.id);
        }}
        onReplace={(row) => {
          if (row.documentType === "profile_photo") {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            input.onchange = async () => {
              const file = input.files?.[0];
              if (!file) return;
              const formData = new FormData();
              formData.append("photo", file);
              await fetch(`/api/admin/drivers/${driverId}/profile-photo/upload`, {
                method: "POST",
                body: formData,
              });
              onRefresh();
            };
            input.click();
            return;
          }
          void handleReplaceDocument(row.id);
        }}
        onHistory={(row) => handleViewHistory(row.id)}
      />

      <OperatorLicenceCard
        driverId={driverId}
        authority={operatorLicenceAuthority}
        number={operatorLicenceNumber}
        expiry={operatorLicenceExpiry}
        holderName={operatorLicenceHolderName}
        operatingAddress={operatorLicenceOperatingAddress}
        issueDate={operatorLicenceIssueDate}
        onSaved={onRefresh}
      />

      {actions.error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          {actions.error}
        </div>
      )}

      <EditExpiryDialog
        open={expiryEdit !== null}
        onOpenChange={(open) => {
          if (!open) setExpiryEdit(null);
        }}
        documentLabel={expiryEdit?.label ?? "Document"}
        currentExpiry={expiryEdit?.currentExpiry ?? null}
        onSave={handleSaveExpiry}
        isProcessing={actions.isProcessing}
      />

      <EditLicenceDialog
        open={licenceEdit !== null}
        onOpenChange={(open) => {
          if (!open) setLicenceEdit(null);
        }}
        documentLabel={licenceEdit?.label ?? "Licence"}
        currentAuthority={licenceEdit?.currentAuthority ?? null}
        currentNumber={licenceEdit?.currentNumber ?? null}
        onSave={handleSaveLicence}
        isProcessing={actions.isProcessing}
      />
      {reviewRecord && (
        <UnifiedDocumentReview
          driverId={driverId}
          driverName={driverName}
          driverCode={driverCode}
          vehicleRegistration={selectedVehicle ? vehicleLabel(selectedVehicle).split(" · ")[0] : null}
          phone={phone}
          record={reviewRecord}
          queue={reviewQueue}
          onClose={() => setReviewRecord(null)}
          onNavigate={setReviewRecord}
          onDownload={() => {
            if (reviewRecord.documentType === "profile_photo" && reviewRecord.fileUrl) {
              void downloadFile(reviewRecord.fileUrl, "profile-photo");
              return;
            }
            if (reviewRecord.documentId) void handleDownloadDocument(reviewRecord.documentId);
          }}
          onReplace={() => {
            if (reviewRecord.documentType === "profile_photo") {
              const input = document.createElement("input");
              input.type = "file";
              input.accept = "image/*";
              input.onchange = async () => {
                const file = input.files?.[0];
                if (!file) return;
                const formData = new FormData();
                formData.append("photo", file);
                await fetch(`/api/admin/drivers/${driverId}/profile-photo/upload`, {
                  method: "POST",
                  body: formData,
                });
                onRefresh();
              };
              input.click();
              return;
            }
            if (reviewRecord.documentId) void handleReplaceDocument(reviewRecord.documentId);
          }}
          onHistory={() => {
            if (reviewRecord.documentId) handleViewHistory(reviewRecord.documentId);
          }}
          onSaved={() => {
            onRefresh();
            void compliance.reload();
          }}
          onApprovedNext={(next) => {
            setReviewRecord(next);
            onRefresh();
            void compliance.reload();
          }}
        />
      )}
    </div>
  );
}

