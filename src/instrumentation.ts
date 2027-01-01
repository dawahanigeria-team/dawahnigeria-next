import type { Instrumentation } from "next";

const INGEST_HOST = "https://us.i.posthog.com";

/**
 * Next only loads this file from `src/`, because the app directory lives there.
 *
 * Reports errors thrown while rendering or handling a request on the server.
 *
 * The edge build of posthog-node is used on every runtime: it has no Node-only
 * or WebAssembly code, which Cloudflare Workers refuse to run.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || process.env.NODE_ENV === "development") return;

  const { PostHog } = await import("posthog-node/edge");
  const posthog = new PostHog(key, { host: INGEST_HOST });
  await posthog.captureExceptionImmediate(error, {
    properties: {
      app: "next-web-server",
      // No query string: it can carry search text and one-time codes.
      path: request.path.split("?")[0],
      method: request.method,
      route: context.routePath,
      route_type: context.routeType,
    },
  });
};
