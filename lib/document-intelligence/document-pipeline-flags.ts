function envValue(name: string) {
  return String(process.env[name] || "")
    .trim()
    .toLowerCase();
}

function envDisabled(name: string) {
  const value = envValue(name);
  return value === "0" || value === "false" || value === "no" || value === "off";
}

function envEnabled(name: string) {
  const value = envValue(name);
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

/** OCR on upload/replacement stays on unless explicitly disabled. */
export function documentOcrEnabled() {
  if (envDisabled("ENABLE_DOCUMENT_OCR")) return false;
  if (process.env.DISABLE_DOCUMENT_OCR === "1") return false;
  return true;
}

export function documentExtractionEnabled() {
  if (envDisabled("ENABLE_DOCUMENT_EXTRACTION")) return false;
  return documentOcrEnabled();
}

export function exceptionDetectionEnabled() {
  if (envDisabled("ENABLE_EXCEPTION_DETECTION")) return false;
  return true;
}

/**
 * Automatic document approval is independent from OCR.
 * ENABLE_AUTO_REVIEW must never turn approval on by itself.
 */
export function documentAutoApprovalEnabled() {
  return envEnabled("ENABLE_DOCUMENT_AUTO_APPROVAL");
}

export function documentAutoRejectionEnabled() {
  return envEnabled("ENABLE_DOCUMENT_AUTO_REJECTION");
}

export function pipelineFlagSnapshot() {
  return {
    ENABLE_DOCUMENT_OCR: documentOcrEnabled(),
    ENABLE_DOCUMENT_EXTRACTION: documentExtractionEnabled(),
    ENABLE_EXCEPTION_DETECTION: exceptionDetectionEnabled(),
    ENABLE_DOCUMENT_AUTO_APPROVAL: documentAutoApprovalEnabled(),
    ENABLE_DOCUMENT_AUTO_REJECTION: documentAutoRejectionEnabled(),
    ELIGIBILITY_ENFORCEMENT: process.env.ELIGIBILITY_ENFORCEMENT !== "false",
    ENABLE_AUTO_REVIEW: process.env.ENABLE_AUTO_REVIEW === "1",
  };
}
