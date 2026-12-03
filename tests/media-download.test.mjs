import assert from "node:assert/strict";
import { test } from "node:test";
import { downloadHref, serveMediaDownload } from "../src/lib/mediaDownload.ts";

const SRC =
  "https://media.dawahnigeria.com/dnlectures/Shaykh%20Qamarudeen%20Yunus/Public%20Lecture/Danger_DN.mp3";

function fakeMedia(status = 200, headers = {}) {
  const calls = [];
  const fetchMedia = async (input, init) => {
    calls.push({ url: String(input), range: new Headers(init?.headers).get("Range") });
    return new Response(status === 404 ? "missing" : "ID3audio", {
      status,
      headers: { "Content-Type": "audio/mpeg", "Content-Length": "8", ...headers },
    });
  };
  return { calls, fetchMedia };
}

test("builds a same-origin link carrying the media URL and the file name", () => {
  assert.equal(
    downloadHref(SRC, "Danger of Shi ah.mp3"),
    "/download?src=https%3A%2F%2Fmedia.dawahnigeria.com%2Fdnlectures%2FShaykh%2520Qamarudeen%2520Yunus%2FPublic%2520Lecture%2FDanger_DN.mp3&name=Danger+of+Shi+ah.mp3",
  );
});

test("serves the media file as an attachment so the browser saves it", async () => {
  const { calls, fetchMedia } = fakeMedia();
  const res = await serveMediaDownload(
    new Request(`https://dawahnigeria.com${downloadHref(SRC, "Danger of Shi ah.mp3")}`),
    fetchMedia,
  );

  assert.equal(res.status, 200);
  assert.equal(
    res.headers.get("Content-Disposition"),
    `attachment; filename="Danger of Shi ah.mp3"; filename*=UTF-8''Danger%20of%20Shi%20ah.mp3`,
  );
  assert.equal(res.headers.get("Content-Type"), "audio/mpeg");
  assert.equal(res.headers.get("Content-Length"), "8");
  assert.equal(await res.text(), "ID3audio");
  assert.deepEqual(calls, [{ url: SRC, range: null }]);
});

test("passes a resume Range through and keeps the partial response", async () => {
  const { calls, fetchMedia } = fakeMedia(206, { "Content-Range": "bytes 4-7/8" });
  const res = await serveMediaDownload(
    new Request(`https://dawahnigeria.com${downloadHref(SRC, "a.mp3")}`, {
      headers: { Range: "bytes=4-" },
    }),
    fetchMedia,
  );

  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 4-7/8");
  assert.equal(calls[0].range, "bytes=4-");
});

test("keeps non-ASCII titles readable and strips header-breaking characters", async () => {
  const { fetchMedia } = fakeMedia();
  const res = await serveMediaDownload(
    new Request(`https://dawahnigeria.com${downloadHref(SRC, 'Tafsīr "Al-Fātiḥah"\r\n.mp3')}`),
    fetchMedia,
  );

  assert.equal(
    res.headers.get("Content-Disposition"),
    `attachment; filename="Tafs_r Al-F_ti_ah.mp3"; filename*=UTF-8''Tafs%C4%ABr%20Al-F%C4%81ti%E1%B8%A5ah.mp3`,
  );
});

test("falls back to the file's own name when none is given", async () => {
  const { fetchMedia } = fakeMedia();
  const res = await serveMediaDownload(
    new Request(`https://dawahnigeria.com/download?src=${encodeURIComponent(SRC)}`),
    fetchMedia,
  );

  assert.equal(
    res.headers.get("Content-Disposition"),
    `attachment; filename="Danger_DN.mp3"; filename*=UTF-8''Danger_DN.mp3`,
  );
});

for (const [name, src] of [
  ["another host", "https://evil.example/x.mp3"],
  ["a look-alike host", "https://media.dawahnigeria.com.evil.example/x.mp3"],
  ["plain http", "http://media.dawahnigeria.com/x.mp3"],
  ["credentials in the URL", "https://user@media.dawahnigeria.com/x.mp3"],
  ["no URL at all", ""],
]) {
  test(`refuses ${name} without fetching anything`, async () => {
    const { calls, fetchMedia } = fakeMedia();
    const res = await serveMediaDownload(
      new Request(`https://dawahnigeria.com/download?src=${encodeURIComponent(src)}`),
      fetchMedia,
    );

    assert.equal(res.status, 400);
    assert.deepEqual(calls, []);
  });
}

test("reports a missing file instead of saving an error page as an mp3", async () => {
  const { fetchMedia } = fakeMedia(404);
  const res = await serveMediaDownload(
    new Request(`https://dawahnigeria.com${downloadHref(SRC, "a.mp3")}`),
    fetchMedia,
  );

  assert.equal(res.status, 404);
  assert.equal(res.headers.get("Content-Disposition"), null);
});
