// Integrity checks for the 658-question bank in data/*.js. A typo here (an
// answer index past the end of the options, a duplicated id, a missing
// explanation) would otherwise only show up when a user hits that question.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadApp, ROOT } from "./helpers/load-app.mjs";

const { QUESTION_BANK: BANK } = loadApp();

// Official exam-guide weighting applied to the 50-question mock (MOCK_MIX in app.js).
const MOCK_MIX = { 1: 10, 2: 9, 3: 12, 4: 10, 5: 9 };
const DOMAIN_PRACTICE_SIZE = 20;

const answersOf = (q) => (Array.isArray(q.a) ? q.a : [q.a]);

test("the bank loads", () => {
  assert.ok(BANK.length > 0, "no questions were loaded from data/*.js");
});

test("every question has the fields the app reads", () => {
  for (const q of BANK) {
    assert.equal(typeof q.id, "string", `bad id: ${JSON.stringify(q.id)}`);
    assert.ok([1, 2, 3, 4, 5].includes(q.domain), `${q.id}: domain must be 1-5, got ${q.domain}`);
    assert.ok(typeof q.topic === "string" && q.topic.trim(), `${q.id}: missing topic`);
    assert.ok(typeof q.q === "string" && q.q.trim(), `${q.id}: missing question text`);
    assert.ok(typeof q.x === "string" && q.x.trim().length >= 40, `${q.id}: explanation missing or too short`);
  }
});

test("ids are unique and match their domain", () => {
  const seen = new Set();
  for (const q of BANK) {
    assert.ok(!seen.has(q.id), `duplicate id ${q.id}`);
    seen.add(q.id);
    assert.ok(q.id.startsWith(`d${q.domain}-`), `${q.id} is in domain ${q.domain}`);
  }
});

test("every question has four distinct, non-empty options", () => {
  for (const q of BANK) {
    assert.ok(Array.isArray(q.o) && q.o.length === 4, `${q.id}: expected 4 options`);
    assert.ok(q.o.every((o) => typeof o === "string" && o.trim()), `${q.id}: empty option`);
    assert.equal(new Set(q.o.map((o) => o.trim())).size, q.o.length, `${q.id}: duplicate options`);
  }
});

test("every answer points at a real option", () => {
  for (const q of BANK) {
    for (const i of answersOf(q)) {
      assert.ok(Number.isInteger(i) && i >= 0 && i < q.o.length, `${q.id}: answer index ${i} out of range`);
    }
  }
});

test("multiple-select questions have at least two distinct answers and at least one wrong option", () => {
  for (const q of BANK.filter((q) => Array.isArray(q.a))) {
    assert.equal(new Set(q.a).size, q.a.length, `${q.id}: repeated answer index`);
    assert.ok(q.a.length >= 2, `${q.id}: multi-select with fewer than 2 answers`);
    assert.ok(q.a.length < q.o.length, `${q.id}: every option is correct`);
  }
});

test("no question is in the bank twice", () => {
  const seen = new Map();
  for (const q of BANK) {
    const key = q.q.trim().toLowerCase();
    assert.ok(!seen.has(key), `${q.id} repeats ${seen.get(key)}`);
    seen.set(key, q.id);
  }
});

test("each domain can fill a mock exam and a domain-practice session", () => {
  for (const [domain, mockCount] of Object.entries(MOCK_MIX)) {
    const n = BANK.filter((q) => q.domain === Number(domain)).length;
    assert.ok(n >= Math.max(mockCount, DOMAIN_PRACTICE_SIZE), `domain ${domain} has only ${n} questions`);
  }
});

test("the question count in the page title matches the bank", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const match = html.match(/<title>[^<]*?(\d+) Questions<\/title>/);
  assert.ok(match, "could not find the question count in <title>");
  assert.equal(
    Number(match[1]),
    BANK.length,
    "the site advertises a different number of questions than the bank holds; update the copy in tools/build-pages.mjs and README.md, then re-run node tools/build-pages.mjs",
  );
});
