import { londonToday, resolveMotOperatorDue } from "./mot-due";
import { authorityMatchStatus, normalizeLicenceAuthority } from "@/lib/document-intelligence/authority";
import { classificationContradictsDocument } from "@/lib/compliance/evidence-resolution";
import { photoSlotSatisfiedByTypes, REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import { isAcceptedVehicleYear } from "@/lib/vehicles/year-policy";

export type OperationalReason = {
  code: string;
  scope: "driver" | "vehicle" | "activation" | "audit";
  message: string;
  legal: boolean;
  remediableInternal: boolean;
};

export type OperationalDocument = {
  documentType: string;
  status: string | null;
  expiryDate: string | null;
  fileUrl: string | null;
  issuingAuthority?: string | null;
  authorityConflict?: boolean;
  testDate?: string | null;
  testResult?: string | null;
  firstRegistrationDate?: string | null;
  licenceGrantDate?: string | null;
  hireAndReward?: string | null;
  classifiedAs?: string | null;
  classificationMismatch?: boolean;
  extractionStatus?: string | null;
};

export type OperationalDriverInput = {
  driverId: string;
  accountStatus: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  address: string | null;
  postcode: string | null;
  profilePhotoApproved: boolean;
  assessmentAccepted: boolean;
  documents: OperationalDocument[];
  vehicles: Array<{
    vehicleId: string;
    year: number | null;
    plate: string | null;
    firstRegistrationDate?: string | null;
    documents: OperationalDocument[];
  }>;
  today?: string;
};

export type OperationalVehicleResult = {
  vehicleId: string;
  compliant: boolean;
  reasons: OperationalReason[];
};

export type OperationalDriverResult = {
  driverId: string;
  currentlyCompliant: boolean;
  eligibleForActivation: boolean;
  jobEligibleIfEnforced: boolean;
  reasons: OperationalReason[];
  vehicles: OperationalVehicleResult[];
  currentlyCompliantDriverDocs: number;
  requiredDriverDocs: number;
  legalCurrentlyCompliant: boolean;
  internalRemediationOpen: boolean;
  internalGraceDays: 30;
  graceAppliesOnlyToInternal: true;
  legalFailuresHaveNoGrace: boolean;
};

const DRIVER_MANDATORY = ["driving_licence", "pco_licence"] as const;
const DRIVER_ONBOARDING = ["proof_of_address", "bank_statement"] as const;
const VEHICLE_MANDATORY = ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"] as const;

function iso(value: string | null | undefined) {
  const day = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function currentDoc(docs: OperationalDocument[], type: string) {
  return docs.find((doc) => doc.documentType === type && doc.fileUrl);
}

function approvedAndCurrent(doc: OperationalDocument | undefined, today: string, expiryOverride?: string | null) {
  if (!doc?.fileUrl) return false;
  if ((doc.status || "").toLowerCase() !== "approved") return false;
  const expiry = iso(expiryOverride || doc.expiryDate);
  if (expiry && expiry < today) return false;
  return true;
}

function push(reasons: OperationalReason[], reason: OperationalReason) {
  reasons.push(reason);
}

export function evaluateOperationalCompliance(input: OperationalDriverInput): OperationalDriverResult {
  const today = iso(input.today) || londonToday();
  const reasons: OperationalReason[] = [];
  const dl = currentDoc(input.documents, "driving_licence");
  const identity = currentDoc(input.documents, "proof_of_identity");
  const identitySatisfied = approvedAndCurrent(dl, today) || approvedAndCurrent(identity, today);

  let currentlyCompliantDriverDocs = 0;
  const requiredDriverDocs = DRIVER_MANDATORY.length + 1;

  for (const type of DRIVER_ONBOARDING) {
    const doc = currentDoc(input.documents, type);
    if (!approvedAndCurrent(doc, today)) {
      push(reasons, {
        code: doc ? `${type}_not_currently_compliant` : `${type}_missing`,
        scope: "activation",
        message: doc
          ? `${type.replace(/_/g, " ")} is not currently approved.`
          : `${type.replace(/_/g, " ")} is missing.`,
        legal: false,
        remediableInternal: true,
      });
    }
  }

  for (const type of DRIVER_MANDATORY) {
    const doc = currentDoc(input.documents, type);
    if (!doc) {
      push(reasons, {
        code: `${type}_missing`,
        scope: "driver",
        message: `${type.replace(/_/g, " ")} is missing.`,
        legal: true,
        remediableInternal: false,
      });
      continue;
    }
    if ((doc.status || "").toLowerCase() === "pending") {
      push(reasons, {
        code: `${type}_pending`,
        scope: "driver",
        message: `${type.replace(/_/g, " ")} is pending review.`,
        legal: false,
        remediableInternal: false,
      });
    }
    if (iso(doc.expiryDate) && iso(doc.expiryDate)! < today) {
      push(reasons, {
        code: `${type}_expired`,
        scope: "driver",
        message: `${type.replace(/_/g, " ")} expired on ${iso(doc.expiryDate)!.split("-").reverse().join("/")}.`,
        legal: type === "driving_licence" || type === "pco_licence",
        remediableInternal: false,
      });
    }
    if (approvedAndCurrent(doc, today)) currentlyCompliantDriverDocs += 1;
    else if ((doc.status || "").toLowerCase() !== "pending" && !(iso(doc.expiryDate) && iso(doc.expiryDate)! < today)) {
      push(reasons, {
        code: `${type}_not_currently_compliant`,
        scope: "driver",
        message: `${type.replace(/_/g, " ")} is not currently compliant.`,
        legal: type === "driving_licence" || type === "pco_licence",
        remediableInternal: false,
      });
    }
    if (
      classificationContradictsDocument({
        documentType: type,
        classifiedAs: doc.classifiedAs,
        classificationMismatch: doc.classificationMismatch,
        extractionStatus: doc.extractionStatus,
      })
    ) {
      push(reasons, {
        code: `${type}_wrong_document`,
        scope: "driver",
        message: `${type.replace(/_/g, " ")} classification does not match the uploaded document.`,
        legal: true,
        remediableInternal: false,
      });
    }
  }

  if (!identitySatisfied) {
    push(reasons, {
      code: "identity_unsatisfied",
      scope: "driver",
      message: "Proof of identity is not satisfied by a UK photocard driving licence or a separate identity document.",
      legal: true,
      remediableInternal: false,
    });
  } else {
    currentlyCompliantDriverDocs += 1;
  }

  if (!input.firstName || !input.lastName || !input.email || !input.phone || !input.dateOfBirth || !input.address || !input.postcode) {
    push(reasons, {
      code: "profile_incomplete",
      scope: "activation",
      message: "The driver profile is incomplete.",
      legal: false,
      remediableInternal: true,
    });
  }
  if (!input.profilePhotoApproved) {
    push(reasons, {
      code: "profile_photo_unapproved",
      scope: "activation",
      message: "The profile photograph is not approved.",
      legal: false,
      remediableInternal: false,
    });
  }
  if (!input.assessmentAccepted) {
    push(reasons, {
      code: "assessment_incomplete",
      scope: "activation",
      message: "The chauffeur assessment is not completed and accepted.",
      legal: false,
      remediableInternal: true,
    });
  }

  const pco = currentDoc(input.documents, "pco_licence");
  const vehicles = input.vehicles.map((vehicle) => {
    const vehicleReasons: OperationalReason[] = [];
    const v5c = currentDoc(vehicle.documents, "v5c_logbook");
    const phvForMot = currentDoc(vehicle.documents, "phv_licence");
    const firstRegistrationDate =
      v5c?.firstRegistrationDate || vehicle.firstRegistrationDate || null;
    for (const type of VEHICLE_MANDATORY) {
      const doc = currentDoc(vehicle.documents, type);
      if (type === "mot_certificate") {
        const motWrong = Boolean(
          doc &&
            classificationContradictsDocument({
              documentType: type,
              classifiedAs: doc.classifiedAs,
              classificationMismatch: doc.classificationMismatch,
              extractionStatus: doc.extractionStatus,
            })
        );
        const mot = resolveMotOperatorDue({
          driverAuthority: pco?.issuingAuthority,
          vehicleAuthority: phvForMot?.issuingAuthority,
          testDate: motWrong ? null : doc?.testDate,
          certificateExpiry: motWrong ? null : doc?.expiryDate,
          firstRegistrationDate,
          licenceGrantDate: phvForMot?.licenceGrantDate,
          today,
        });
        if (mot.exempt) {
          if (motWrong) {
            push(vehicleReasons, {
              code: "mot_slot_irrelevant",
              scope: "audit",
              message: "MOT is currently not required. The file in the MOT slot is not an MOT certificate and remains in the audit trail.",
              legal: false,
              remediableInternal: false,
            });
          }
          continue;
        }
        if (!doc) {
          if (mot.authority === "TfL" && !mot.firstRegistrationDate) {
            push(vehicleReasons, {
              code: "mot_needs_date_check",
              scope: "vehicle",
              message: "The MOT operator due date cannot be calculated.",
              legal: true,
              remediableInternal: false,
            });
            continue;
          }
          push(vehicleReasons, {
            code: "mot_certificate_missing",
            scope: "vehicle",
            message: "mot certificate is missing.",
            legal: true,
            remediableInternal: false,
          });
          continue;
        }
        if (motWrong) {
          push(vehicleReasons, {
            code: "mot_certificate_wrong_document",
            scope: "vehicle",
            message: "mot certificate classification does not match the uploaded document.",
            legal: true,
            remediableInternal: false,
          });
        } else if (mot.needsRuleReview) {
          push(vehicleReasons, {
            code: "mot_needs_rule_review",
            scope: "vehicle",
            message: mot.exemptionReason || "The MOT rule cannot be applied until the missing grant or registration evidence is confirmed.",
            legal: true,
            remediableInternal: false,
          });
        } else if (mot.needsDateCheck) {
          push(vehicleReasons, {
            code: "mot_needs_date_check",
            scope: "vehicle",
            message: "The MOT operator due date cannot be calculated.",
            legal: true,
            remediableInternal: false,
          });
        } else if (mot.complianceDue && mot.complianceDue < today) {
          push(vehicleReasons, {
            code: "mot_overdue",
            scope: "vehicle",
            message: `MOT is overdue under the operator rule since ${mot.complianceDue.split("-").reverse().join("/")}.`,
            legal: true,
            remediableInternal: false,
          });
        }
        if ((doc.status || "").toLowerCase() !== "approved") {
          push(vehicleReasons, {
            code: "mot_certificate_not_approved",
            scope: "vehicle",
            message: "mot certificate is not approved.",
            legal: false,
            remediableInternal: false,
          });
        }
        const motResult = String(doc.testResult || "").trim().toUpperCase();
        if (motResult === "FAIL" || motResult === "FAILED") {
          push(vehicleReasons, {
            code: "mot_failed",
            scope: "vehicle",
            message: "The MOT result is a fail.",
            legal: true,
            remediableInternal: false,
          });
        } else if (!motResult) {
          push(vehicleReasons, {
            code: "mot_result_unknown",
            scope: "vehicle",
            message: "The MOT result is not confirmed.",
            legal: true,
            remediableInternal: false,
          });
        } else if (motResult !== "PASS" && motResult !== "PASSED") {
          push(vehicleReasons, {
            code: "mot_result_unknown",
            scope: "vehicle",
            message: "The MOT result is not a confirmed pass.",
            legal: true,
            remediableInternal: false,
          });
        }
        continue;
      }
      if (!doc) {
        push(vehicleReasons, {
          code: `${type}_missing`,
          scope: "vehicle",
          message: `${type.replace(/_/g, " ")} is missing.`,
          legal: true,
          remediableInternal: false,
        });
        continue;
      }
      if (iso(doc.expiryDate) && iso(doc.expiryDate)! < today) {
        push(vehicleReasons, {
          code: `${type}_expired`,
          scope: "vehicle",
          message: `${type.replace(/_/g, " ")} expired on ${iso(doc.expiryDate)!.split("-").reverse().join("/")}.`,
          legal: true,
          remediableInternal: false,
        });
      }
      if ((doc.status || "").toLowerCase() !== "approved") {
        push(vehicleReasons, {
          code: `${type}_not_approved`,
          scope: "vehicle",
          message: `${type.replace(/_/g, " ")} is not approved.`,
          legal: false,
          remediableInternal: false,
        });
      }
      if (type === "insurance_certificate") {
        const hire = String(doc.hireAndReward || "").trim().toLowerCase();
        const established = ["yes", "true", "covered", "hire and reward", "hire & reward", "hire_and_reward"].includes(hire);
        if (!established) {
          push(vehicleReasons, {
            code: "insurance_hire_and_reward_unconfirmed",
            scope: "vehicle",
            message: "Hire and Reward cover is not confirmed on the insurance evidence.",
            legal: true,
            remediableInternal: false,
          });
        }
      }
      if (
        classificationContradictsDocument({
          documentType: type,
          classifiedAs: doc.classifiedAs,
          classificationMismatch: doc.classificationMismatch,
          extractionStatus: doc.extractionStatus,
        })
      ) {
        push(vehicleReasons, {
          code: `${type}_wrong_document`,
          scope: "vehicle",
          message: `${type.replace(/_/g, " ")} classification does not match the uploaded document.`,
          legal: true,
          remediableInternal: false,
        });
      }
    }

    const photoTypes = vehicle.documents.filter((doc) => doc.fileUrl).map((doc) => doc.documentType);
    for (const slot of REQUIRED_VEHICLE_PHOTO_SLOTS) {
      if (!photoSlotSatisfiedByTypes(photoTypes, slot)) {
        push(vehicleReasons, {
          code: `${slot}_missing`,
          scope: "activation",
          message: `${slot.replace(/_/g, " ")} is missing.`,
          legal: false,
          remediableInternal: false,
        });
        continue;
      }
      const approved = vehicle.documents.some(
        (doc) =>
          photoSlotSatisfiedByTypes([doc.documentType], slot) &&
          doc.fileUrl &&
          (doc.status || "").toLowerCase() === "approved"
      );
      if (!approved) {
        push(vehicleReasons, {
          code: `${slot}_unapproved`,
          scope: "activation",
          message: `${slot.replace(/_/g, " ")} is not approved.`,
          legal: false,
          remediableInternal: false,
        });
      }
    }

    if (vehicle.year == null || !isAcceptedVehicleYear(vehicle.year, new Date(`${today}T12:00:00Z`))) {
      push(vehicleReasons, {
        code: "vehicle_year_policy",
        scope: "vehicle",
        message:
          vehicle.year == null
            ? "Vehicle year is missing and cannot satisfy the accepted age policy."
            : `Vehicle year ${vehicle.year} is outside the accepted age policy.`,
        legal: false,
        remediableInternal: false,
      });
    }

    const phv = currentDoc(vehicle.documents, "phv_licence");
    if (pco?.authorityConflict || phv?.authorityConflict) {
      push(vehicleReasons, {
        code: "authority_needs_check",
        scope: "vehicle",
        message: "Driver or vehicle licensing authority evidence conflicts and must be verified.",
        legal: true,
        remediableInternal: false,
      });
    }
    if (pco?.issuingAuthority || phv?.issuingAuthority || pco || phv) {
      const match = authorityMatchStatus(pco?.issuingAuthority, phv?.issuingAuthority);
      const left = normalizeLicenceAuthority(pco?.issuingAuthority);
      const right = normalizeLicenceAuthority(phv?.issuingAuthority);
      const named = (bucket: string) => bucket !== "unclear" && bucket !== "missing";
      if (named(left) && named(right) && (match === "mismatch" || left !== right)) {
        push(vehicleReasons, {
          code: "authority_mismatch",
          scope: "vehicle",
          message: "Driver and vehicle licensing authorities do not match after normalisation.",
          legal: true,
          remediableInternal: false,
        });
      } else if ((pco || phv) && (!named(left) || !named(right))) {
        push(vehicleReasons, {
          code: "authority_needs_check",
          scope: "vehicle",
          message: "Driver or vehicle licensing authority could not be normalised and must be verified.",
          legal: true,
          remediableInternal: false,
        });
      }
    }

    return {
      vehicleId: vehicle.vehicleId,
      compliant:
        vehicleReasons.filter(
          (reason) =>
            reason.scope !== "activation" &&
            reason.scope !== "audit" &&
            reason.code !== "vehicle_year_policy"
        ).length === 0,
      reasons: vehicleReasons,
    };
  });

  if (!input.vehicles.length) {
    push(reasons, {
      code: "no_vehicle",
      scope: "vehicle",
      message: "No vehicle is assigned.",
      legal: true,
      remediableInternal: false,
    });
  }

  const allReasons = [...reasons, ...vehicles.flatMap((vehicle) => vehicle.reasons)];
  const driverLegalOk = reasons.filter((reason) => reason.scope === "driver").length === 0;
  const hasCompliantVehicle = vehicles.some((vehicle) => vehicle.compliant);
  const activationOk = allReasons.filter((reason) => reason.scope === "activation").length === 0;
  const currentlyCompliant = driverLegalOk && hasCompliantVehicle;
  const accountStatus = (input.accountStatus || "").toLowerCase();
  const accountBlocked = accountStatus !== "approved";
  const legalReasons = allReasons.filter((reason) => reason.legal);
  const internalReasons = allReasons.filter((reason) => reason.remediableInternal);
  const commercialYearOk = vehicles.some(
    (vehicle) =>
      vehicle.compliant &&
      !vehicle.reasons.some((reason) => reason.code === "vehicle_year_policy")
  );

  return {
    driverId: input.driverId,
    currentlyCompliant,
    eligibleForActivation:
      currentlyCompliant &&
      commercialYearOk &&
      activationOk &&
      vehicles.some((vehicle) => vehicle.reasons.every((reason) => reason.scope !== "activation")),
    jobEligibleIfEnforced: currentlyCompliant && commercialYearOk && !accountBlocked,
    reasons: allReasons,
    vehicles,
    currentlyCompliantDriverDocs,
    requiredDriverDocs,
    legalCurrentlyCompliant: legalReasons.length === 0 && currentlyCompliant,
    internalRemediationOpen: internalReasons.length > 0,
    internalGraceDays: 30,
    graceAppliesOnlyToInternal: true,
    legalFailuresHaveNoGrace: legalReasons.length > 0,
  };
}
