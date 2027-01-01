import { captureError } from "@/features/analytics/posthog";
import { makeTranslationSafe } from "@/lib/translationSafeDom";

if (typeof window !== "undefined") {
  // Before hydration, so translated pages survive React's next DOM write.
  makeTranslationSafe(Node.prototype);

  // Installed before the SDK is fetched, because the errors most worth catching
  // are the early ones. captureError queues until posthog-js arrives.
  window.addEventListener("error", (event) => {
    // No error object means another origin's script threw and the browser hid
    // the details, which leaves nothing to act on.
    if (event.error) captureError(event.error);
  });
  window.addEventListener("unhandledrejection", (event) =>
    captureError(event.reason),
  );
}
