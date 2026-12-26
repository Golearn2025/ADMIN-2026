export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDocumentAutoReviewPoller } = await import(
      "./lib/document-intelligence/auto-review-runner"
    );
    startDocumentAutoReviewPoller();
  }
}
