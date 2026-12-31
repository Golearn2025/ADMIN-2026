export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.ENABLE_AUTO_REVIEW !== "1") return;
    if (process.env.DISABLE_AUTO_REVIEW === "1") return;
    const { startDocumentAutoReviewPoller } = await import(
      "./lib/document-intelligence/auto-review-runner"
    );
    startDocumentAutoReviewPoller();
  }
}
