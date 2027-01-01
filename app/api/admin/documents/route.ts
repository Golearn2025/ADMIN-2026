import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentOrg } from "@/lib/auth/org";
import {
  requireDocumentStaff,
  requireDocumentsInOrganization,
  requireDriverDocumentScope,
} from "@/lib/auth/document-staff";
import { mergeDocumentIdentityFields } from "@/lib/document-intelligence/document-identity";
import {
  chunkDocumentIds,
  resolveListDocumentStatus,
} from "@/lib/document-intelligence/list-document-status";
import {
  documentMatchesSearch,
  listMissingDocumentRows,
} from "@/lib/document-intelligence/missing-documents";
import type { StructuredFields } from "@/lib/document-intelligence/types";
import { loadFleetDriverStatuses } from "@/lib/compliance/fleet-driver-status";
import { listReviewFromFleet } from "@/lib/compliance/review-payload";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { londonDatePlusDays, londonTodayIso } from "@/lib/utils/uk-date";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType"); // driver | vehicle | all
    const status = searchParams.get("status");
    const filter = (searchParams.get("filter") || "").trim();
    const documentType = (searchParams.get("documentType") || "").trim();
    const authority = (searchParams.get("authority") || "").trim();
    const driverId = searchParams.get("driverId");
    const q = (searchParams.get("q") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(
      Math.max(5, Number(searchParams.get("pageSize") || 20)),
      100
    );
    const from = (page - 1) * pageSize;

    const staffResult = await requireDocumentStaff();
    if (!staffResult.ok) return staffResult.response;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user || authError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (driverId) {
      const driverScope = await requireDriverDocumentScope(driverId);
      if (!driverScope.ok) return driverScope.response;
    }

    const currentOrgId = await getCurrentOrg(supabase, user.id);
    const { data: isSuperAdmin } = await supabase.rpc(
      "get_user_super_admin_status",
      { user_id: user.id }
    );

    let orgId: string | null = null;
    if (isSuperAdmin) {
      orgId = currentOrgId;
    } else {
      if (!currentOrgId) {
        return NextResponse.json(
          { error: "No organization context found" },
          { status: 400 }
        );
      }
      orgId = currentOrgId;
    }

    let driverIds: string[] = [];
    let vehicleIds: string[] = [];

    if (orgId) {
      const [{ data: orgDrivers }, { data: orgVehicles }] = await Promise.all([
        supabase.from("drivers").select("id").eq("organization_id", orgId),
        supabase.from("vehicles").select("id").eq("organization_id", orgId),
      ]);
      driverIds = orgDrivers?.map((d) => d.id) || [];
      vehicleIds = orgVehicles?.map((v) => v.id) || [];
    } else {
      const [{ data: allDrivers }, { data: allVehicles }] = await Promise.all([
        supabase.from("drivers").select("id"),
        supabase.from("vehicles").select("id"),
      ]);
      driverIds = allDrivers?.map((d) => d.id) || [];
      vehicleIds = allVehicles?.map((v) => v.id) || [];
    }

    const today = londonTodayIso();
    const soon = londonDatePlusDays(30);
    const effectiveFilter =
      filter ||
      (status === "approved"
        ? "verified"
        : status === "pending"
          ? "needs_review"
          : status === "rejected"
            ? "rejected"
            : status === "expired"
              ? "expired"
              : "all");

    if (effectiveFilter === "missing") {
      const adminForMissing = createAdminClient() ?? supabase;
      let missing = await listMissingDocumentRows(adminForMissing, driverIds, vehicleIds);
      if (driverId) missing = missing.filter((row) => row.driver_id === driverId);
      if (entityType === "driver") missing = missing.filter((row) => row.entity_type === "driver_document");
      if (entityType === "vehicle") missing = missing.filter((row) => row.entity_type === "vehicle_document");
      if (documentType) missing = missing.filter((row) => row.document_type === documentType);
      if (q) missing = missing.filter((row) => documentMatchesSearch(row, q));
      const missingDocuments = missing.slice(from, from + pageSize).map((row) => {
        const listStatus = resolveListDocumentStatus({
          documentType: row.document_type,
          status: "missing",
          fileUrl: null,
        });
        return {
          ...row,
          file_url: null,
          fields: listStatus.fields,
          status_dimensions: listStatus.dimensions,
        };
      });
      return NextResponse.json({
        documents: missingDocuments,
        total: missing.length,
        page,
        pageSize,
        counts: { missing: missing.length },
      });
    }

    const buildDocumentsQuery = () => {
      let query = supabase
        .from("admin_driver_documents_with_reviewer_v4_fix")
        .select("*");

      if (driverId) {
        query = query.eq("driver_id", driverId);
      } else if (driverIds.length > 0 && vehicleIds.length > 0) {
        query = query.or(
          `driver_id.in.(${driverIds.join(",")}),vehicle_id.in.(${vehicleIds.join(",")})`
        );
      } else if (driverIds.length > 0) {
        query = query.in("driver_id", driverIds);
      } else if (vehicleIds.length > 0) {
        query = query.in("vehicle_id", vehicleIds);
      } else {
        query = query.is("driver_id", null).is("vehicle_id", null);
      }

      if (entityType && entityType !== "all") {
        query = query.eq("entity_type", entityType);
      }

      if (documentType) query = query.eq("document_type", documentType);
      if (authority) query = query.eq("issuing_authority", authority);

      if (effectiveFilter === "verified") query = query.eq("status", "approved");
      else if (effectiveFilter === "needs_review") query = query.eq("status", "pending");
      else if (effectiveFilter === "rejected") query = query.eq("status", "rejected");
      else if (effectiveFilter === "expired") {
        query = query.not("expiry_date", "is", null).lt("expiry_date", today);
      } else if (effectiveFilter === "expiring") {
        query = query
          .not("expiry_date", "is", null)
          .gte("expiry_date", today)
          .lte("expiry_date", soon);
      } else if (status && status !== "all") {
        query = query.eq("status", status);
      }

      return query;
    };

    const documents: any[] = [];
    for (let offset = 0; offset < 5000; offset += 1000) {
      const { data, error } = await buildDocumentsQuery()
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      if (error) {
        console.error("Error fetching documents:", error);
        return NextResponse.json({ error: "Failed to fetch documents" }, { status: 500 });
      }
      documents.push(...(data || []));
      if (!data || data.length < 1000) break;
    }

    if (!documents?.length) {
      return NextResponse.json({
        documents: [],
        total: 0,
        page,
        pageSize,
      });
    }

    // Enrich with admin client — user RLS often hides other drivers' names
    const admin = createAdminClient() ?? supabase;

    const enrichDriverIds = [
      ...new Set(
        documents.filter((d) => d.driver_id).map((d) => d.driver_id as string)
      ),
    ];
    const enrichVehicleIds = [
      ...new Set(
        documents.filter((d) => d.vehicle_id).map((d) => d.vehicle_id as string)
      ),
    ];

    type DriverContact = {
      name: string;
      phone: string | null;
      email: string | null;
      driver_code: string | null;
    };
    type VehicleInfo = {
      plate: string;
      model: string | null;
      year: number | null;
      driver_id: string | null;
    };

    const prettyModelId = (id: string | null | undefined) => {
      if (!id) return null;
      return id
        .split(/[-_]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    };

    const driverMap: Record<string, DriverContact> = {};
    const vehicleById: Record<string, VehicleInfo> = {};
    const vehicleIdByDriver: Record<string, string> = {};

    const upsertDrivers = (
      rows: Array<{
        id: string;
        first_name?: string | null;
        last_name?: string | null;
        phone?: string | null;
        email?: string | null;
        driver_code?: string | null;
      }>
    ) => {
      for (const driver of rows) {
        driverMap[driver.id] = {
          name:
            `${driver.first_name || ""} ${driver.last_name || ""}`.trim() ||
            "Unknown Driver",
          phone: (driver.phone || "").trim() || null,
          email: (driver.email || "").trim() || null,
          driver_code: (driver.driver_code || "").trim() || null,
        };
      }
    };

    const upsertVehicles = async (
      rows: Array<{
        id: string;
        license_plate?: string | null;
        make?: string | null;
        model?: string | null;
        model_id?: string | null;
        year?: number | null;
        driver_id?: string | null;
      }>
    ) => {
      const modelIds = [
        ...new Set(
          rows.map((v) => v.model_id).filter((id): id is string => Boolean(id))
        ),
      ];
      const catalogLabels: Record<string, string> = {};
      if (modelIds.length > 0) {
        const { data: catalog } = await admin
          .from("vehicle_model_catalog")
          .select("id, label")
          .in("id", modelIds);
        for (const row of catalog || []) {
          catalogLabels[row.id] = row.label;
        }
      }

      for (const vehicle of rows) {
        const fromCols = [vehicle.make, vehicle.model]
          .filter(Boolean)
          .join(" ")
          .trim();
        const modelLabel =
          fromCols ||
          catalogLabels[vehicle.model_id || ""] ||
          prettyModelId(vehicle.model_id) ||
          null;
        vehicleById[vehicle.id] = {
          plate: (vehicle.license_plate || "").trim() || "No plate",
          model: modelLabel,
          year: vehicle.year ?? null,
          driver_id: (vehicle.driver_id as string | null) || null,
        };
        if (vehicle.driver_id && !vehicleIdByDriver[vehicle.driver_id]) {
          vehicleIdByDriver[vehicle.driver_id as string] = vehicle.id;
        }
      }
    };

    if (enrichDriverIds.length > 0) {
      const { data: drivers } = await admin
        .from("drivers")
        .select("id, first_name, last_name, phone, email, driver_code")
        .in("id", enrichDriverIds);
      upsertDrivers(drivers || []);
    }

    if (enrichVehicleIds.length > 0) {
      const { data: vehicles } = await admin
        .from("vehicles")
        .select("id, license_plate, make, model, model_id, year, driver_id")
        .in("id", enrichVehicleIds);
      await upsertVehicles(vehicles || []);
    }

    // Driver docs often lack vehicle_id — resolve assigned vehicle for Contact/Vehicle columns
    const driversNeedingVehicle = enrichDriverIds.filter(
      (id) => !vehicleIdByDriver[id]
    );
    if (driversNeedingVehicle.length > 0) {
      const { data: driverVehicles } = await admin
        .from("vehicles")
        .select("id, license_plate, make, model, model_id, year, driver_id")
        .in("driver_id", driversNeedingVehicle)
        .is("deleted_at", null);
      await upsertVehicles(driverVehicles || []);
    }

    // Vehicle rows may omit driver_id on the doc — fall back to vehicle.driver_id
    const missingDriverIds = [
      ...new Set(
        Object.values(vehicleById)
          .map((v) => v.driver_id)
          .filter((id): id is string => typeof id === "string" && !driverMap[id])
      ),
    ];
    if (missingDriverIds.length > 0) {
      const { data: moreDrivers } = await admin
        .from("drivers")
        .select("id, first_name, last_name, phone, email, driver_code")
        .in("id", missingDriverIds);
      upsertDrivers(moreDrivers || []);
    }

    let enriched = documents.map((doc) => {
      const vehicleIdFromDoc = (doc.vehicle_id as string | null) || null;
      const vehicleFromDoc = vehicleIdFromDoc
        ? vehicleById[vehicleIdFromDoc]
        : null;

      const resolvedDriverId =
        (doc.driver_id as string | null) ||
        vehicleFromDoc?.driver_id ||
        null;

      const resolvedVehicleId =
        vehicleIdFromDoc ||
        (resolvedDriverId ? vehicleIdByDriver[resolvedDriverId] || null : null);

      const vehicle = resolvedVehicleId
        ? vehicleById[resolvedVehicleId]
        : null;
      const contact = resolvedDriverId ? driverMap[resolvedDriverId] : null;

      const plate = vehicle?.plate || null;
      const modelLabel = vehicle?.model || null;
      const year = vehicle?.year ?? null;
      const vehicleLabel = plate
        ? [plate, modelLabel, year != null ? String(year) : null]
            .filter(Boolean)
            .join(" · ")
        : null;

      return {
        ...doc,
        driver_id: resolvedDriverId || doc.driver_id,
        vehicle_id: resolvedVehicleId || doc.vehicle_id,
        driver_name: contact?.name || null,
        driver_code: contact?.driver_code || null,
        driver_phone: contact?.phone || null,
        driver_email: contact?.email || null,
        vehicle_plate: plate,
        vehicle_model: modelLabel,
        vehicle_year: year,
        vehicle_info: vehicleLabel,
        vehicle_license: vehicleLabel,
      };
    });

    const identityByDocumentId: Record<string, StructuredFields> = {};
    const ocrByDocumentId: Record<string, StructuredFields> = {};
    const confirmedByDocumentId: Record<string, StructuredFields> = {};
    const declaredById: Record<string, StructuredFields> = {};
    const officialById: Record<string, StructuredFields> = {};
    const officialSourceById: Record<string, string | null> = {};
    const extractedAtById: Record<string, string | null> = {};
    const confirmedAtById: Record<string, string | null> = {};
    const documentIds = enriched
      .map((doc) => doc.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (documentIds.length > 0) {
      const fieldSets: Array<{
        document_id?: string | null;
        layer?: string | null;
        fields?: unknown;
        source_document_id?: string | null;
        extracted_at?: string | null;
        confirmed_at?: string | null;
        issuing_authority?: string | null;
        expiry_date?: string | null;
        licence_number?: string | null;
        vehicle_registration?: string | null;
        _classified_as?: string | null;
        _classification_mismatch?: string | null;
        _extraction_status?: string | null;
        surname?: string | null;
        date_of_birth?: string | null;
        document_number?: string | null;
      }> = [];
      for (const chunk of chunkDocumentIds(documentIds)) {
        const { data, error: fieldSetError } = await (admin as any)
          .from("document_field_sets")
          .select("document_id, layer, source_document_id, extracted_at, confirmed_at, issuing_authority:fields->>issuing_authority, expiry_date:fields->>expiry_date, licence_number:fields->>licence_number, vehicle_registration:fields->>vehicle_registration, _classified_as:fields->>_classified_as, _classification_mismatch:fields->>_classification_mismatch, _extraction_status:fields->>_extraction_status, surname:fields->>surname, date_of_birth:fields->>date_of_birth, document_number:fields->>document_number")
          .in("document_id", chunk)
          .in("layer", ["declared", "ocr_extracted", "admin_confirmed", "officially_verified"]);
        if (fieldSetError) {
          console.error("Error fetching document field sets:", fieldSetError);
          continue;
        }
        fieldSets.push(...(data ?? []));
      }
      const extractedById: Record<string, StructuredFields> = {};
      const confirmedById: Record<string, StructuredFields> = {};
      for (const row of fieldSets) {
        if (!row.document_id) continue;
        const fields: StructuredFields = {
          issuing_authority: row.issuing_authority ?? null,
          expiry_date: row.expiry_date ?? null,
          licence_number: row.licence_number ?? null,
          vehicle_registration: row.vehicle_registration ?? null,
          _classified_as: row._classified_as ?? null,
          _classification_mismatch: row._classification_mismatch ?? null,
          _extraction_status: row._extraction_status ?? null,
          surname: row.surname ?? null,
          date_of_birth: row.date_of_birth ?? null,
          document_number: row.document_number ?? null,
        };
        if (row.layer === "declared") declaredById[row.document_id] = fields;
        if (row.layer === "ocr_extracted") {
          extractedById[row.document_id] = fields;
          extractedAtById[row.document_id] = row.extracted_at ?? null;
        }
        if (row.layer === "admin_confirmed") {
          confirmedById[row.document_id] = fields;
          confirmedAtById[row.document_id] = row.confirmed_at ?? null;
        }
        if (row.layer === "officially_verified") {
          officialById[row.document_id] = fields;
          officialSourceById[row.document_id] = row.source_document_id ?? null;
        }
      }
      for (const documentId of documentIds) {
        const officialCurrent =
          !officialSourceById[documentId] || officialSourceById[documentId] === documentId;
        identityByDocumentId[documentId] = mergeDocumentIdentityFields(
          declaredById[documentId],
          confirmedById[documentId],
          extractedById[documentId],
          officialCurrent ? officialById[documentId] : {}
        );
        ocrByDocumentId[documentId] = extractedById[documentId] ?? {};
        confirmedByDocumentId[documentId] = confirmedById[documentId] ?? {};
      }
    }

    enriched = enriched.map((doc) => {
      const documentId = typeof doc.id === "string" ? doc.id : null;
      const listStatus = resolveListDocumentStatus({
        documentId,
        documentType: String(doc.document_type || ""),
        status: doc.status,
        fileUrl: doc.file_url,
        expiryDate: doc.expiry_date,
        licenceNumber: (doc as { licence_number?: string | null }).licence_number,
        issuingAuthority: (doc as { issuing_authority?: string | null }).issuing_authority,
        vehiclePlate: doc.vehicle_plate,
        declared: documentId ? declaredById[documentId] ?? null : null,
        extracted: documentId ? ocrByDocumentId[documentId] ?? null : null,
        confirmed: documentId ? confirmedByDocumentId[documentId] ?? null : null,
        official: documentId ? officialById[documentId] ?? null : null,
        extractedAt: documentId ? extractedAtById[documentId] ?? null : null,
        confirmedAt: documentId ? confirmedAtById[documentId] ?? null : null,
        officialSourceDocumentId: documentId ? officialSourceById[documentId] ?? null : null,
      });
      return {
        ...doc,
        identity_fields: documentId ? identityByDocumentId[documentId] ?? null : null,
        ocr_fields: documentId ? ocrByDocumentId[documentId] ?? null : null,
        confirmed_fields: documentId ? confirmedByDocumentId[documentId] ?? null : null,
        fields: listStatus.fields,
        extracted_at: listStatus.extractedAt,
        admin_confirmed: listStatus.adminConfirmed,
        classification_mismatch: listStatus.classificationMismatch,
        classified_as: listStatus.classifiedAs,
        status_dimensions: listStatus.dimensions,
      };
    });

    if (effectiveFilter === "ocr_issues") {
      const ocrIds = enriched
        .map((doc) => doc.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      const issueIds = new Set<string>();
      for (let offset = 0; offset < ocrIds.length; offset += 200) {
        const slice = ocrIds.slice(offset, offset + 200);
        const { data: jobs } = await admin
          .from("document_ocr_jobs")
          .select("document_id, status")
          .in("document_id", slice)
          .in("status", ["failed", "processing"]);
        for (const job of jobs || []) {
          if (job.document_id) issueIds.add(job.document_id);
        }
      }
      enriched = enriched.filter((doc) => typeof doc.id === "string" && issueIds.has(doc.id));
    }

    if (q) {
      enriched = enriched.filter((doc) => {
        const identity = ((doc as { identity_fields?: StructuredFields | null }).identity_fields || {}) as StructuredFields;
        return (
          documentMatchesSearch(
            {
              driver_name: doc.driver_name,
              driver_phone: doc.driver_phone,
              driver_email: doc.driver_email,
              vehicle_plate: doc.vehicle_plate,
              vehicle_model: doc.vehicle_model,
              vehicle_license: doc.vehicle_license,
              document_type: doc.document_type,
              licence_number: (doc as { licence_number?: string | null }).licence_number,
            },
            q
          ) ||
          (doc.vehicle_year != null && String(doc.vehicle_year).includes(q)) ||
          Object.values(identity).some((value) => String(value || "").toLowerCase().includes(q.toLowerCase()))
        );
      });
    }

    const fleet = await loadFleetDriverStatuses({ allowStale: true }).catch(() => []);
    const fleetById = new Map(fleet.map((row) => [row.driverId, row]));
    return NextResponse.json({
      documents: enriched.slice(from, from + pageSize).map((doc) => ({ ...doc, ...listReviewFromFleet(doc as never, fleetById.get(String((doc as { driver_id?: string | null }).driver_id || ""))) })),
      total: enriched.length,
      page,
      pageSize,
    });
  } catch (error) {
    console.error("Error in documents GET:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Soft-delete / remove document rows (driver or vehicle). */
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const staffResult = await requireDocumentStaff();
    if (!staffResult.ok) return staffResult.response;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user || authError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      document_ids?: string[];
      document_type?: "driver" | "vehicle";
    };

    if (
      !body.document_ids?.length ||
      (body.document_type !== "driver" && body.document_type !== "vehicle")
    ) {
      return NextResponse.json(
        { error: "document_ids and document_type are required" },
        { status: 400 }
      );
    }

    const tableName =
      body.document_type === "vehicle" ? "vehicle_documents" : "driver_documents";
    const orgCheck = await requireDocumentsInOrganization(
      staffResult.staff,
      body.document_type,
      body.document_ids
    );
    if (!orgCheck.ok) return orgCheck.response;

    const admin = createAdminClient() ?? supabase;

    const { data: rows } = await admin
      .from(tableName)
      .select("id, file_url")
      .in("id", body.document_ids);

    const { error } = await admin.from(tableName).delete().in("id", body.document_ids);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Best-effort storage cleanup
    for (const row of rows || []) {
      const url = row.file_url as string | null;
      if (!url) continue;
      try {
        const marker = "/storage/v1/object/public/";
        const idx = url.indexOf(marker);
        if (idx === -1) continue;
        const rest = url.slice(idx + marker.length);
        const slash = rest.indexOf("/");
        if (slash === -1) continue;
        const bucket = rest.slice(0, slash);
        const path = rest.slice(slash + 1);
        await admin.storage.from(bucket).remove([path]);
      } catch {
        // ignore storage cleanup errors
      }
    }

    return NextResponse.json({
      ok: true,
      deleted: body.document_ids.length,
    });
  } catch (error) {
    console.error("Error in documents DELETE:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  } finally {
    invalidateFleetDriverStatusCache();
  }
}
