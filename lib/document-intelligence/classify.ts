import { authorityFromDocumentText } from "./authority";

export const CLASSIFIED_DOCUMENT_TYPES = [
  "driving_licence",
  "pco_licence",
  "driver_badge",
  "phv_licence",
  "operator_licence",
  "mot_certificate",
  "v5c_logbook",
  "dealer_registration_screenshot",
  "insurance_certificate",
  "insurance_schedule",
  "electronic_counterpart",
  "grant_letter",
  "hire_agreement",
  "bank_statement",
  "hmrc_ni_letter",
  "profile_photo",
  "vehicle_photo",
  "unknown",
] as const;

export type ClassifiedDocumentType = (typeof CLASSIFIED_DOCUMENT_TYPES)[number];

export type DocumentClassification = {
  likelyType: string | null;
  documentType: ClassifiedDocumentType;
  authority: string | null;
  template: string | null;
  confidence: number;
  reasons: string[];
  evidence: string[];
  supportingDocuments: string[];
  exception: boolean;
};

const SLOT_TO_CLASS: Record<string, ClassifiedDocumentType> = {
  driving_licence: "driving_licence",
  pco_licence: "pco_licence",
  phv_licence: "phv_licence",
  operator_licence: "operator_licence",
  mot_certificate: "mot_certificate",
  v5c_logbook: "v5c_logbook",
  insurance_certificate: "insurance_certificate",
  electronic_counterpart: "electronic_counterpart",
  hire_agreement: "hire_agreement",
  bank_statement: "bank_statement",
  profile_photo: "profile_photo",
};

type Rule = {
  type: ClassifiedDocumentType;
  template: string;
  weight: number;
  patterns: RegExp[];
};

const RULES: Rule[] = [
  {
    type: "v5c_logbook",
    template: "v5c-registration-certificate",
    weight: 3,
    patterns: [
      /registration certificate/i,
      /\bv5c\b/i,
      /registered keeper/i,
      /document reference number/i,
      /united kingdom registration certificate/i,
    ],
  },
  {
    type: "mot_certificate",
    template: "mot-vt20",
    weight: 3,
    patterns: [/mot test certificate/i, /mot certificate/i, /\bvt20\b/i, /mot test number/i, /date of the test/i],
  },
  {
    type: "dealer_registration_screenshot",
    template: "dvla-vehicle-enquiry",
    weight: 3,
    patterns: [
      /vehicle tax/i,
      /check vehicle tax/i,
      /vehicle enquiry/i,
      /tax or sorn/i,
      /this vehicle is taxed/i,
    ],
  },
  {
    type: "insurance_schedule",
    template: "insurance-schedule",
    weight: 3,
    patterns: [/policy schedule/i, /schedule of insurance/i, /insurance schedule/i],
  },
  {
    type: "insurance_certificate",
    template: "insurance-certificate",
    weight: 3,
    patterns: [
      /certificate of motor insurance/i,
      /certificate number\/policy number/i,
      /limitations as to use/i,
      /hire and reward insurance/i,
    ],
  },
  {
    type: "electronic_counterpart",
    template: "dvla-electronic-counterpart",
    weight: 3,
    patterns: [/licence summary/i, /your check code/i, /view driving licence/i, /check code/i],
  },
  {
    type: "hmrc_ni_letter",
    template: "hmrc-national-insurance",
    weight: 4,
    patterns: [
      /hm revenue/i,
      /\bhmrc\b/i,
      /national insurance number/i,
      /your national insurance/i,
      /nino\b/i,
    ],
  },
  {
    type: "bank_statement",
    template: "bank-statement",
    weight: 3,
    patterns: [/bank statement/i, /statement of account/i, /sort code/i, /account number/i],
  },
  {
    type: "driving_licence",
    template: "dvla-photocard",
    weight: 3,
    patterns: [/driving licence/i, /\bdvla\b/i, /4a\./i, /4b\./i],
  },
  {
    type: "grant_letter",
    template: "hertsmere-grant-letter",
    weight: 3,
    patterns: [
      /grant of private hire/i,
      /pleased to confirm that a private hire/i,
      /enclosed with this letter is your licence/i,
    ],
  },
  {
    type: "operator_licence",
    template: "operator-licence",
    weight: 3,
    patterns: [/private hire operator(?:'?s)? licence/i, /operator(?:'?s)? licence/i],
  },
  {
    type: "driver_badge",
    template: "driver-badge",
    weight: 3,
    patterns: [
      /licensed london\s+private hire driver/i,
      /private hire driver badge/i,
      /driver badge/i,
      /badge to be worn when working/i,
    ],
  },
  {
    type: "phv_licence",
    template: "phv-licence",
    weight: 3,
    patterns: [
      /private hire vehicle licence/i,
      /to act as a private hire vehicle/i,
      /licence for private hire vehicle/i,
      /licence for private hire(?!\s+driver)/i,
      /\b\d{2}\/\d+\/PHV\b/i,
      /restricted private hire vehicle/i,
      /this licence authorises the vehicle/i,
    ],
  },
  {
    type: "pco_licence",
    template: "pco-licence",
    weight: 3,
    patterns: [
      /private hire driver licence/i,
      /licence for private hire driver/i,
      /to act as a private hire(?: vehicle)? driver/i,
      /licensed driver on the tfl/i,
      /private hire driver/i,
    ],
  },
  {
    type: "hire_agreement",
    template: "hire-agreement",
    weight: 2,
    patterns: [/hire agreement/i, /rental agreement/i, /vehicle hire agreement/i, /permission letter/i],
  },
];

function hitsFor(rule: Rule, text: string) {
  return rule.patterns.filter((pattern) => pattern.test(text));
}

function detectTemplate(type: ClassifiedDocumentType, text: string): string {
  if (type === "insurance_certificate") {
    if (/\bhaven\b/i.test(text)) return "haven-certificate";
    if (/\bnelson\b/i.test(text)) return "nelson-certificate";
    if (/\binshur\b|\bwakam\b/i.test(text)) return "inshur-wakam-certificate";
    return "insurance-generic";
  }
  if (type === "pco_licence") {
    if (/castle point/i.test(text) && /restricted/i.test(text)) return "castle-point-restricted-driver";
    if (/hertsmere/i.test(text) && /badge to be worn/i.test(text)) return "hertsmere-badge";
    if (/hertsmere/i.test(text) && /private hire driver licence\s*[-–]/i.test(text)) {
      return "hertsmere-driver-certificate";
    }
    if (/hertsmere/i.test(text) && /licence number/i.test(text)) return "hertsmere-driver-paper";
    if (/reigate/i.test(text) && /private hire driver/i.test(text)) return "reigate-banstead-driver";
    if (/surrey heath/i.test(text) && /private hire driver/i.test(text)) return "surrey-heath-driver";
    if (/transport for london|mayor of london/i.test(text)) return "tfl-driver-certificate";
    return "pco-generic";
  }
  if (type === "phv_licence") {
    if (/surrey heath/i.test(text)) return "surrey-heath-phv";
    if (/reigate/i.test(text)) return "reigate-banstead-phv";
    if (/castle point/i.test(text)) return "castle-point-restricted-phv";
    if (/hertsmere/i.test(text)) return "hertsmere-phv";
    if (/transport for london|mayor of london/i.test(text)) return "tfl-phv";
    return "phv-generic";
  }
  if (type === "v5c_logbook") {
    if (/registered keeper/i.test(text) && /vehicle details/i.test(text)) return "v5c-keeper-and-vehicle";
    if (/registered keeper/i.test(text)) return "v5c-keeper";
    return "v5c-vehicle-details";
  }
  if (type === "driver_badge") {
    if (/hertsmere/i.test(text)) return "hertsmere-badge";
    return /tfl|transport for london|licensed london/i.test(text) ? "tfl-driver-badge" : "driver-badge";
  }
  if (type === "grant_letter") return /hertsmere/i.test(text) ? "hertsmere-grant-letter" : "grant-letter";
  return RULES.find((rule) => rule.type === type)?.template || "unknown";
}

function supportingFromText(text: string, primary: ClassifiedDocumentType): string[] {
  const supporting: string[] = [];
  if (primary !== "grant_letter" && /grant of private hire|enclosed with this letter is your licence/i.test(text)) {
    supporting.push("grant_letter");
  }
  if (primary !== "driver_badge" && /badge issued by the council|private hire driver badge/i.test(text)) {
    supporting.push("driver_badge");
  }
  if (/conditions/i.test(text) && (primary === "pco_licence" || primary === "phv_licence")) {
    supporting.push("licence_conditions");
  }
  return supporting;
}

export function classifyDocumentText(text: string): DocumentClassification {
  const source = String(text || "");
  if (
    (/vantage lane/i.test(source) &&
      /confirm ride|select car|book a ride|premium chauffeur|airport transfer|book by hour/i.test(source) &&
      !/private hire|driving licence|mot test|v5c|certificate of motor insurance/i.test(source)) ||
    (/airport transfer/i.test(source) && /book now|book by hour|bespoke/i.test(source) && !/v5c|registration certificate/i.test(source)) ||
    (/facebook|sponsored ·|instagram/i.test(source) && !/v5c|registration certificate|driving licence/i.test(source))
  ) {
    return {
      likelyType: null,
      documentType: "unknown",
      authority: null,
      template: "unknown",
      confidence: 0.2,
      reasons: ["app_screenshot"],
      evidence: ["vantage lane app screenshot"],
      supportingDocuments: [],
      exception: true,
    };
  }
  if (
    /permission letter|rent-to-buy|rent to buy|hire agreement|rental agreement|this hire agreement is made/i.test(source) &&
    /private hire|rent-to-buy|rent to buy|hire agreement|rental agreement|owner\s*\/\s*registered keeper|permission letter/i.test(source)
  ) {
    return {
      likelyType: "hire_agreement",
      documentType: "hire_agreement",
      authority: null,
      template: /permission letter/i.test(source) ? "permission-letter" : "hire-agreement",
      confidence: 0.86,
      reasons: ["permission_letter"],
      evidence: ["permission letter"],
      supportingDocuments: [],
      exception: false,
    };
  }
  if (!source.trim()) {
    return {
      likelyType: null,
      documentType: "unknown",
      authority: null,
      template: null,
      confidence: 0,
      reasons: ["empty_text"],
      evidence: [],
      supportingDocuments: [],
      exception: true,
    };
  }

  const scored = RULES.map((rule) => {
    const hits = hitsFor(rule, source);
    return { rule, hits, score: hits.length * rule.weight };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  const runnerUp = scored[1];
  if (!best || best.score === 0) {
    return {
      likelyType: null,
      documentType: "unknown",
      authority: authorityFromDocumentText(source),
      template: "unknown",
      confidence: 0.2,
      reasons: ["no_type_hints"],
      evidence: [],
      supportingDocuments: [],
      exception: true,
    };
  }

  let chosen = best;
  const grant = scored.find((item) => item.rule.type === "grant_letter");
  const hasLicenceCertificate =
    /to act as a private hire|this licence shall remain in force|licence number[:\s]/i.test(source);
  if (grant && grant.hits.length >= 2 && !hasLicenceCertificate) {
    chosen = grant;
  } else if (
    best.rule.type === "grant_letter" &&
    scored.some((item) => (item.rule.type === "pco_licence" || item.rule.type === "phv_licence") && item.score > 0)
  ) {
    chosen =
      scored.find((item) => item.rule.type === "pco_licence" && item.score > 0) ||
      scored.find((item) => item.rule.type === "phv_licence" && item.score > 0) ||
      best;
  }

  const confidence = Math.min(
    0.98,
    0.42 + chosen.hits.length * 0.14 - Math.max(0, (runnerUp?.hits.length || 0) - chosen.hits.length) * 0.04
  );
  const documentType = chosen.rule.type;
  const slotType =
    documentType === "driver_badge"
      ? "pco_licence"
      : documentType === "dealer_registration_screenshot" || documentType === "grant_letter"
        ? null
        : documentType === "insurance_schedule"
          ? "insurance_certificate"
            : documentType === "electronic_counterpart"
            ? "electronic_counterpart"
            : documentType === "hmrc_ni_letter"
              ? "bank_statement"
              : documentType;

  return {
    likelyType: slotType,
    documentType,
    authority: authorityFromDocumentText(source),
    template: detectTemplate(documentType, source),
    confidence,
    reasons: [`hints:${chosen.hits.length}`, `type:${documentType}`],
    evidence: chosen.hits.map((pattern) => pattern.source),
    supportingDocuments: supportingFromText(source, documentType),
    exception: confidence < 0.55 || documentType === "unknown",
  };
}

function slotEvidencePresent(slotType: string, text: string) {
  const patterns: Record<string, RegExp[]> = {
    driving_licence: [/\b4a\b/i, /\b4b\b/i, /\b5\.\s*[A-Z0-9]{16}/i],
    pco_licence: [/private hire driver/i, /to act as a private hire(?: vehicle)? driver/i, /licensed london/i],
    phv_licence: [
      /private hire vehicle licence/i,
      /to act as a private hire vehicle/i,
      /licence for private hire(?!\s+driver)/i,
      /\b\d{2}\/\d+\/PHV\b/i,
    ],
    mot_certificate: [/mot test certificate/i, /\bvt20\b/i, /mot test number/i],
    v5c_logbook: [/registration certificate/i, /\bv5c\b/i, /registered keeper/i],
    insurance_certificate: [/certificate of motor insurance/i, /policy schedule/i, /hire and reward/i],
    electronic_counterpart: [/licence summary/i, /check code/i, /view driving licence/i],
    hire_agreement: [/hire agreement/i, /rental agreement/i, /permission letter/i, /rent-to-buy/i],
    bank_statement: [/bank statement/i, /statement of account/i, /sort code/i, /account number/i],
  };
  return (patterns[slotType] || []).some((pattern) => pattern.test(text));
}

export function documentTypeMismatch(
  slotType: string,
  text: string
): { mismatch: boolean; likelyType: string | null; message: string | null } {
  const classified = classifyDocumentText(text);
  const expected = SLOT_TO_CLASS[slotType] || slotType;
  if (classified.documentType === "unknown" || classified.confidence < 0.55) {
    const confirmedWrongUpload = classified.reasons.includes("app_screenshot");
    return {
      mismatch: confirmedWrongUpload,
      likelyType: classified.likelyType,
      message: confirmedWrongUpload
        ? "The uploaded file could not be identified as the selected document type."
        : null,
    };
  }

  const grantOnly = classified.documentType === "grant_letter";
  const badgeForVehicle = classified.documentType === "driver_badge" && slotType === "phv_licence";
  const dealerAsMot = classified.documentType === "dealer_registration_screenshot" && slotType === "mot_certificate";
  const hmrcAsBank = classified.documentType === "hmrc_ni_letter" && slotType === "bank_statement";
  const compatible =
    classified.documentType === expected ||
    (slotType === "pco_licence" && classified.documentType === "driver_badge") ||
    (slotType === "insurance_certificate" && classified.documentType === "insurance_schedule") ||
    (slotType === "proof_of_identity" && classified.documentType === "driving_licence");
  const slotEvidence = slotEvidencePresent(slotType, text);

  if ((compatible && !grantOnly && !hmrcAsBank) || (slotEvidence && !grantOnly && !badgeForVehicle && !dealerAsMot && !hmrcAsBank)) {
    return { mismatch: false, likelyType: classified.likelyType || expected, message: null };
  }

  return {
    mismatch: true,
    likelyType: classified.likelyType || classified.documentType,
    message: grantOnly
      ? "A grant letter can support the application, but it is not the licence certificate itself."
      : badgeForVehicle
        ? "This file looks like a driver badge, not a vehicle licence."
        : dealerAsMot
          ? "This file looks like a vehicle enquiry screenshot, not an MOT certificate."
          : hmrcAsBank
            ? "This file looks like an HMRC National Insurance letter, not a bank statement."
            : `This file looks like ${classified.documentType.replace(/_/g, " ")}, not ${slotType.replace(/_/g, " ")}.`,
  };
}
