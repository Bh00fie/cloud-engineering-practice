// Loads the real data/*.js files and app.js into a Node sandbox, the same way
// index.html loads them in a browser (classic scripts sharing one global), so
// the tests exercise the shipped code rather than a copy of it.
//
// app.js touches the DOM at load time (its init() wires up buttons and renders
// the dashboard). The tests only call its pure logic, so the DOM is a stub
// that accepts any property read, write or call and does nothing.

import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const STORE_KEY = "gcp-ace-progress-v1";

function domStub() {
  const fn = function () {};
  return new Proxy(fn, {
    get(_target, key) {
      if (key === Symbol.toPrimitive) return () => "";
      if (key === Symbol.iterator) return function* () {};
      if (key === "then") return undefined; // not a thenable
      if (key === "length") return 0;
      return domStub();
    },
    set: () => true,
    apply: () => domStub(),
  });
}

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

export function dataFiles() {
  return fs
    .readdirSync(path.join(ROOT, "data"))
    .filter((f) => f.endsWith(".js"))
    .sort();
}

// Returns the sandbox's global: QUESTION_BANK plus every top-level function
// app.js declares (mergeStores, pickQuestions, buildQuizSet, ...).
// `store` seeds the saved progress that app.js reads on load.
export function loadApp({ store } = {}) {
  const ctx = {
    console,
    localStorage: memoryStorage(store ? { [STORE_KEY]: JSON.stringify(store) } : {}),
    document: domStub(),
    location: { search: "" },
    URLSearchParams,
    getComputedStyle: () => domStub(),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const file of dataFiles()) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "data", file), "utf8"), ctx, { filename: file });
  }
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app.js"), "utf8"), ctx, { filename: "app.js" });
  return ctx;
}

// Values created inside the sandbox have the sandbox's Object/Array
// prototypes, which deepStrictEqual treats as different. Compare plain copies.
export const plain = (value) => JSON.parse(JSON.stringify(value));
