/**
 * Same-origin download route for lecture audio.
 *
 * Browsers ignore `<a download>` on cross-origin links, and media.dawahnigeria.com
 * serves MP3s without `Content-Disposition`, so a direct link opens the file in
 * the browser's player instead of saving it. Streaming it through this origin
 * with `attachment` makes every browser save it.
 */

export const DOWNLOAD_PATH = "/download";

const MEDIA_ORIGIN = "https://media.dawahnigeria.com";

const PASSTHROUGH_HEADERS = [
  "Content-Type",
  "Content-Length",
  "Content-Range",
  "Accept-Ranges",
  "ETag",
  "Last-Modified",
];

export function downloadHref(src: string, filename: string): string {
  return `${DOWNLOAD_PATH}?${new URLSearchParams({ src, name: filename })}`;
}

function mediaUrl(raw: string | null): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.origin !== MEDIA_ORIGIN || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function contentDisposition(name: string): string {
  const clean = name.replace(/[\u0000-\u001f\u007f"\\]+/g, "").trim() || "lecture.mp3";
  const ascii = clean.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

export async function serveMediaDownload(
  request: Request,
  fetchMedia: typeof fetch = fetch,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const src = mediaUrl(params.get("src"));
  if (!src) return new Response("Unsupported download URL", { status: 400 });

  const forward = new Headers();
  for (const name of ["Range", "If-Range"]) {
    const value = request.headers.get(name);
    if (value) forward.set(name, value);
  }

  const upstream = await fetchMedia(src.toString(), {
    method: request.method === "HEAD" ? "HEAD" : "GET",
    headers: forward,
  });
  if (upstream.status !== 200 && upstream.status !== 206) {
    return new Response("This lecture's file is unavailable", { status: upstream.status });
  }

  const headers = new Headers();
  for (const name of PASSTHROUGH_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  const lastSegment = src.pathname.split("/").pop() ?? "";
  let fallbackName = lastSegment;
  try {
    fallbackName = decodeURIComponent(lastSegment);
  } catch {}
  headers.set("Content-Disposition", contentDisposition(params.get("name") || fallbackName));
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(upstream.body, { status: upstream.status, headers });
}
