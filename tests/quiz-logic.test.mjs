// Tests for the logic in app.js that decides which questions a user sees and
// how progress from two devices is merged. These are the parts of the app
// where a bug loses someone's progress or keeps showing them the same
// questions, and neither is visible from a quick click-through.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { loadApp, plain } from "./helpers/load-app.mjs";

const MOCK_MIX = { 1: 10, 2: 15, 3: 15, 4: 10 };

const BANK = loadApp().QUESTION_BANK;
const idsIn = (domain) => BANK.filter((q) => q.domain === domain).map((q) => q.id);
const ids = (qs) => qs.map((q) => q.id);
const sorted = (arr) => [...arr].sort();

// attempt record shape written by checkAnswer(): c = correct, w = wrong,
// last = 1 if the latest answer was right, t = timestamp of the latest answer
const attempt = (overrides = {}) => ({ c: 1, w: 0, last: 1, t: 1, ...overrides });
const storeWith = (attempts) => ({ attempts, sessions: [] });

describe("pickQuestions: unseen first, then missed, then least recently seen", () => {
  const domain1 = idsIn(1);

  test("returns the requested number of distinct questions", () => {
    const app = loadApp();
    const picked = ids(app.pickQuestions(10));
    assert.equal(picked.length, 10);
    assert.equal(new Set(picked).size, 10);
  });

  test("stays inside the requested domain", () => {
    const app = loadApp();
    const picked = app.pickQuestions(20, 3);
    assert.equal(picked.length, 20);
    assert.ok(picked.every((q) => q.domain === 3));
  });

  test("serves questions the user has never seen before anything else", () => {
    const unseen = domain1.slice(0, 5);
    const attempts = Object.fromEntries(domain1.slice(5).map((id) => [id, attempt({ last: 0 })]));
    const app = loadApp({ store: storeWith(attempts) });
    assert.deepEqual(sorted(ids(app.pickQuestions(5, 1))), sorted(unseen));
  });

  test("once everything is seen, serves missed questions before ones answered correctly", () => {
    const missed = domain1.slice(0, 3);
    const attempts = Object.fromEntries(
      domain1.map((id) => [id, missed.includes(id) ? attempt({ c: 0, w: 1, last: 0, t: 999 }) : attempt({ t: 1 })]),
    );
    const app = loadApp({ store: storeWith(attempts) });
    assert.deepEqual(sorted(ids(app.pickQuestions(3, 1))), sorted(missed));
  });

  test("among questions answered correctly, serves the least recently seen first", () => {
    const oldest = domain1.slice(10, 14);
    const attempts = Object.fromEntries(
      domain1.map((id) => [id, attempt({ t: oldest.includes(id) ? 100 + oldest.indexOf(id) : 5000 })]),
    );
    const app = loadApp({ store: storeWith(attempts) });
    assert.deepEqual(sorted(ids(app.pickQuestions(4, 1))), sorted(oldest));
  });
});

describe("buildQuizSet", () => {
  test("a quick quiz is 10 questions", () => {
    assert.equal(loadApp().buildQuizSet("quick").length, 10);
  });

  test("a mock exam is 50 distinct questions weighted like the real exam", () => {
    const qs = loadApp().buildQuizSet("mock");
    assert.equal(qs.length, 50);
    assert.equal(new Set(ids(qs)).size, 50);
    for (const [domain, count] of Object.entries(MOCK_MIX)) {
      assert.equal(qs.filter((q) => q.domain === Number(domain)).length, count, `domain ${domain}`);
    }
  });

  test("review-missed only serves questions whose latest answer was wrong", () => {
    const missed = BANK.slice(0, 5).map((q) => q.id);
    const attempts = Object.fromEntries([
      ...missed.map((id) => [id, attempt({ c: 1, w: 1, last: 0 })]),
      ...BANK.slice(5, 50).map((q) => [q.id, attempt()]),
    ]);
    const qs = loadApp({ store: storeWith(attempts) }).buildQuizSet("missed");
    assert.deepEqual(sorted(ids(qs)), sorted(missed));
  });

  test("review-missed is capped at 30 questions", () => {
    const attempts = Object.fromEntries(BANK.slice(0, 40).map((q) => [q.id, attempt({ last: 0 })]));
    const qs = loadApp({ store: storeWith(attempts) }).buildQuizSet("missed");
    assert.equal(qs.length, 30);
    assert.ok(qs.every((q) => attempts[q.id].last === 0));
  });
});

describe("mergeStores: combining this device's progress with the cloud copy", () => {
  const { mergeStores } = loadApp();

  test("keeps questions that only one side has answered", () => {
    const merged = plain(mergeStores(storeWith({ a: attempt() }), storeWith({ b: attempt({ t: 2 }) })));
    assert.deepEqual(Object.keys(merged.attempts).sort(), ["a", "b"]);
  });

  test("for a question both sides answered, keeps the record with more answers", () => {
    const local = storeWith({ q: attempt({ c: 1, w: 0, t: 50 }) });
    const cloud = storeWith({ q: attempt({ c: 3, w: 2, t: 10 }) });
    assert.deepEqual(plain(mergeStores(local, cloud).attempts.q), attempt({ c: 3, w: 2, t: 10 }));
    assert.deepEqual(plain(mergeStores(cloud, local).attempts.q), attempt({ c: 3, w: 2, t: 10 }));
  });

  test("breaks a tie in answer count with the newer record", () => {
    const older = storeWith({ q: attempt({ c: 1, w: 1, last: 1, t: 10 }) });
    const newer = storeWith({ q: attempt({ c: 1, w: 1, last: 0, t: 20 }) });
    assert.equal(mergeStores(older, newer).attempts.q.t, 20);
    assert.equal(mergeStores(newer, older).attempts.q.t, 20);
  });

  test("unions sessions, drops duplicates and keeps them in date order", () => {
    const s = (d) => ({ d, mode: "quick", score: 50 });
    const local = { attempts: {}, sessions: [s("2026-01-03"), s("2026-01-01")] };
    const cloud = { attempts: {}, sessions: [s("2026-01-01"), s("2026-01-02")] };
    const merged = plain(mergeStores(local, cloud));
    assert.deepEqual(merged.sessions.map((x) => x.d), ["2026-01-01", "2026-01-02", "2026-01-03"]);
  });

  test("keeps only the 300 most recent sessions", () => {
    const day = (i) => new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString();
    const sessions = Array.from({ length: 320 }, (_, i) => ({ d: day(i) }));
    const merged = plain(mergeStores({ attempts: {}, sessions }, { attempts: {}, sessions: [] }));
    assert.equal(merged.sessions.length, 300);
    assert.equal(merged.sessions[0].d, day(20));
    assert.equal(merged.sessions.at(-1).d, day(319));
  });
});

describe("rehydrateQuizProgress: resuming a quiz after a refresh", () => {
  const app = loadApp();
  const qIds = BANK.slice(0, 3).map((q) => q.id);

  test("restores the saved questions in their saved order", () => {
    assert.deepEqual(ids(app.rehydrateQuizProgress({ qIds, i: 1 })), qIds);
  });

  test("refuses a snapshot that names a question no longer in the bank", () => {
    assert.equal(app.rehydrateQuizProgress({ qIds: [...qIds, "d9-999"], i: 0 }), null);
  });

  test("refuses a snapshot whose position is out of range", () => {
    assert.equal(app.rehydrateQuizProgress({ qIds, i: 3 }), null);
    assert.equal(app.rehydrateQuizProgress({ qIds, i: -1 }), null);
  });

  test("counts the answers so far by today's domains, whatever the snapshot says", () => {
    const qs = [1, 1, 2, 4].map((d, i) => BANK.filter((q) => q.domain === d)[i]);
    const attempts = Object.fromEntries(qs.map((q, i) => [q.id, attempt({ last: i === 1 ? 0 : 1 })]));
    const tally = plain(loadApp({ store: storeWith(attempts) }).tallyByDomain(qs));
    assert.deepEqual(tally, { 1: [1, 2], 2: [1, 1], 4: [1, 1] });
  });

  test("refuses a malformed snapshot", () => {
    assert.equal(app.rehydrateQuizProgress(null), null);
    assert.equal(app.rehydrateQuizProgress({ qIds: "nope", i: 0 }), null);
  });
});
