export type DocumentClassification = {
  likelyType: string | null;
  confidence: number;
  reasons: string[];
};

const TYPE_HINTS: Array<{ type: string; patterns: RegExp[] }> = [
  {
    type: "v5c_logbook",
    patterns: [/registration certificate/i, /v5c/i, /registered keeper/i, /document reference number/i],
  },
  {
    type: "mot_certificate",
    patterns: [/mot test certificate/i, /date of the test/i, /vt20/i, /this certificate is evidence/i],
  },
  {
    type: "insurance_certificate",
    patterns: [/certificate of motor insurance/i, /hire and reward/i, /policy number/i, /insured/i],
  },
  {
    type: "driving_licence",
    patterns: [/driving licence/i, /dvla/i, /4a\./i, /4b\./i],
  },
  {
    type: "pco_licence",
    patterns: [/private hire driver/i, /driver licence/i, /licensed driver/i],
  },
  {
    type: "phv_licence",
    patterns: [/private hire vehicle/i, /vehicle licence/i, /phv licence/i],
  },
];

export function classifyDocumentText(text: string): DocumentClassification {
  const source = String(text || "");
  if (!source.trim()) {
    return { likelyType: null, confidence: 0, reasons: ["empty_text"] };
  }

  const scores = TYPE_HINTS.map((hint) => {
    const hits = hint.patterns.filter((pattern) => pattern.test(source)).length;
    return { type: hint.type, hits };
  }).sort((a, b) => b.hits - a.hits);

  const best = scores[0];
  if (!best || best.hits === 0) {
    return { likelyType: null, confidence: 0.2, reasons: ["no_type_hints"] };
  }

  const runnerUp = scores[1]?.hits ?? 0;
  const confidence = Math.min(0.95, 0.45 + best.hits * 0.15 - runnerUp * 0.05);
  return {
    likelyType: best.type,
    confidence,
    reasons: [`hints:${best.hits}`],
  };
}

export function documentTypeMismatch(
  slotType: string,
  text: string
): { mismatch: boolean; likelyType: string | null; message: string | null } {
  const classified = classifyDocumentText(text);
  if (!classified.likelyType || classified.confidence < 0.6) {
    return { mismatch: false, likelyType: classified.likelyType, message: null };
  }
  if (classified.likelyType === slotType) {
    return { mismatch: false, likelyType: classified.likelyType, message: null };
  }
  return {
    mismatch: true,
    likelyType: classified.likelyType,
    message: `This file looks like ${classified.likelyType.replace(/_/g, " ")}, not ${slotType.replace(/_/g, " ")}.`,
  };
}
