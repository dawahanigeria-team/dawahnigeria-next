import assert from "node:assert/strict";
import { test } from "node:test";
import { isPostHogProxyPath, posthogProxyRequest } from "../src/lib/posthogProxy.ts";

const ORIGIN = "https://dawahnigeria.com";

test("only paths under the proxy prefix are forwarded", () => {
  assert.equal(isPostHogProxyPath("/dn-t/e/"), true);
  assert.equal(isPostHogProxyPath("/dn-tafsir"), false);
  assert.equal(isPostHogProxyPath("/dawahcast"), false);
});

test("events go to the ingest host and scripts to the asset host", () => {
  const event = posthogProxyRequest(new Request(`${ORIGIN}/dn-t/e/?v=1`));
  const script = posthogProxyRequest(new Request(`${ORIGIN}/dn-t/static/recorder.js`));
  const config = posthogProxyRequest(new Request(`${ORIGIN}/dn-t/array/phc_x/config.js`));
  assert.equal(event.url, "https://us.i.posthog.com/e/?v=1");
  assert.equal(script.url, "https://us-assets.i.posthog.com/static/recorder.js");
  assert.equal(config.url, "https://us-assets.i.posthog.com/array/phc_x/config.js");
});

test("the target host cannot be changed from the path", () => {
  const url = new URL(posthogProxyRequest(new Request(`${ORIGIN}/dn-t//evil.example/x`)).url);
  assert.equal(url.hostname, "us.i.posthog.com");
});

test("session cookies never leave the site, and the body does", async () => {
  const forwarded = posthogProxyRequest(
    new Request(`${ORIGIN}/dn-t/e/`, {
      method: "POST",
      body: "payload",
      headers: { Cookie: "dn_access=secret", Authorization: "Bearer secret", "CF-Connecting-IP": "203.0.113.7" },
    }),
  );
  assert.equal(forwarded.headers.get("Cookie"), null);
  assert.equal(forwarded.headers.get("Authorization"), null);
  assert.equal(forwarded.headers.get("X-Forwarded-For"), "203.0.113.7");
  assert.equal(forwarded.method, "POST");
  assert.equal(await forwarded.text(), "payload");
});
