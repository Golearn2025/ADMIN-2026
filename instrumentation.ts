export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { documentAutoApprovalEnabled, documentOcrEnabled } = await import(
      "./lib/document-intelligence/document-pipeline-flags"
    );
    if (documentOcrEnabled()) {
      const { startDocumentOcrPoller } = await import("./lib/document-intelligence/ocr-worker");
      startDocumentOcrPoller();
    }
    if (!documentAutoApprovalEnabled()) return;
    if (process.env.DISABLE_AUTO_REVIEW === "1") return;
    const { startDocumentAutoReviewPoller } = await import(
      "./lib/document-intelligence/auto-review-runner"
    );
    startDocumentAutoReviewPoller();
  }
}
