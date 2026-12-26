// The privacy page promises that nobody gets personalised ads, so this checks
// that ads.js asks Google for that before its script can load.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function runAds(consent) {
  const seen = { atLoad: undefined, atPush: [], loads: 0 };
  const store = new Map();
  if (consent !== undefined) store.set("gcp-ace-consent-v1", JSON.stringify({ ads: consent, ts: 1 }));
  const node = () => ({ dataset: {}, style: {}, setAttribute() {}, append() {}, remove() {} });
  const slot = { ...node(), dataset: { adName: "home" }, offsetParent: {} };
  const window = {
    ADS_CONFIG: { ADSENSE_CLIENT: "ca-pub-1", SLOTS: { home: "1" } },
    matchMedia: () => ({ matches: false }),
  };
  const document = {
    readyState: "complete",
    getElementById: (id) => (id.startsWith("consent-") ? {} : null),
    createElement: node,
    querySelectorAll: () => [slot],
    body: { appendChild() {} },
    head: {
      appendChild() {
        seen.loads++;
        seen.atLoad = window.adsbygoogle?.requestNonPersonalizedAds;
        window.adsbygoogle.push = () => seen.atPush.push(window.adsbygoogle.requestNonPersonalizedAds);
      },
    },
  };
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  new Function("window", "document", "localStorage", readFileSync(new URL("../ads.js", import.meta.url), "utf8"))(
    window, document, localStorage,
  );
  return seen;
}

test("ads are requested as non-personalised, before the script loads and before the first ad", () => {
  const seen = runAds(true);
  assert.equal(seen.loads, 1);
  assert.equal(seen.atLoad, 1);
  assert.deepEqual(seen.atPush, [1]);
});

test("nothing is requested before the visitor accepts, or after they decline", () => {
  assert.equal(runAds(undefined).loads, 0);
  assert.equal(runAds(false).loads, 0);
});
