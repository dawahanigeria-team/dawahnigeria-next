/**
 * Same-origin route to PostHog, so ad blockers that list PostHog's own hosts do
 * not drop the site's analytics and error reports.
 */
export const POSTHOG_PROXY_PATH = "/dn-t";

const INGEST_HOST = "us.i.posthog.com";
const ASSET_HOST = "us-assets.i.posthog.com";
const ASSET_PATH = /^\/(static|array)\//;

export function isPostHogProxyPath(pathname: string): boolean {
  return pathname.startsWith(`${POSTHOG_PROXY_PATH}/`);
}

export function posthogProxyRequest(request: Request): Request {
  const url = new URL(request.url);
  const path = url.pathname.slice(POSTHOG_PROXY_PATH.length);
  url.protocol = "https:";
  url.port = "";
  url.hostname = ASSET_PATH.test(path) ? ASSET_HOST : INGEST_HOST;
  url.pathname = path;

  const headers = new Headers(request.headers);
  // Same-origin requests carry the visitor's session cookies. They are this
  // site's credentials and must not reach a third party.
  headers.delete("Cookie");
  headers.delete("Authorization");
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) headers.set("X-Forwarded-For", clientIp);

  return new Request(url, {
    method: request.method,
    headers,
    body: request.body,
    redirect: "manual",
    ...(request.body ? { duplex: "half" } : {}),
  } as RequestInit);
}
