"use strict";

// ---------------------------------------------------------------------------
// Question bank & constants
// ---------------------------------------------------------------------------

const BANK = window.QUESTION_BANK || [];

const DOMAINS = {
  1: "Setting up a cloud solution environment",
  2: "Planning and implementing a cloud solution",
  3: "Ensuring successful operation",
  4: "Configuring access and security",
};

// The current exam guide weights its four sections 20/30/30/20. This is that,
// applied to a 50-question mock. The site used to follow an older guide with five.
const MOCK_MIX = { 1: 10, 2: 15, 3: 15, 4: 10 };

const STORE_KEY = "gcp-ace-progress-v1";
const QUIZ_RESUME_KEY = "gcp-ace-quiz-inprogress-v1";

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === "object" && s.attempts && Array.isArray(s.sessions)) return s;
    }
  } catch (e) { /* corrupted store — start fresh */ }
  return { attempts: {}, sessions: [] };
}

let store = loadStore();

function saveStore() {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
  // Push to Firestore when a user is signed in (auth.js installs window.cloudSync).
  if (window.cloudSync) window.cloudSync.scheduleSave(store);
}

// ---------------------------------------------------------------------------
// Quiz-in-progress persistence — without this, `quiz` (below) is memory-only,
// so a refresh, crash, or accidental back-navigation mid-mock-exam loses the
// entire session with nothing recorded. Stores just enough to rehydrate:
// question IDs (not full question objects — those are looked up again from
// BANK by id, so a bank edit that removes a question fails safely rather
// than resurrecting stale data), position, running score, and the mock
// timer's absolute end time.
// ---------------------------------------------------------------------------

function saveQuizProgress() {
  if (!quiz) return;
  try {
    localStorage.setItem(QUIZ_RESUME_KEY, JSON.stringify({
      mode: quiz.mode,
      qIds: quiz.qs.map((q) => q.id),
      i: quiz.i,
      correct: quiz.correct,
      byDomain: quiz.byDomain,
      sections: Object.keys(DOMAINS).length,
      timerEndsAt: quiz.mode === "mock" ? timerEndsAt : null,
      savedAt: Date.now(),
    }));
  } catch (e) { /* localStorage unavailable (quota, private mode) — resume just won't be offered */ }
}

function clearQuizProgress() {
  try { localStorage.removeItem(QUIZ_RESUME_KEY); } catch (e) { /* ignore */ }
}

function loadQuizProgress() {
  try {
    const raw = localStorage.getItem(QUIZ_RESUME_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

// Rehydrates saved question IDs against the live bank. Returns null (and
// clears the stale snapshot) if the shape is wrong or any question no longer
// exists — e.g. data/*.js was edited between the save and the resume.
function rehydrateQuizProgress(saved) {
  if (!saved || !Array.isArray(saved.qIds) || typeof saved.i !== "number") { clearQuizProgress(); return null; }
  const qs = saved.qIds.map((id) => BANK.find((q) => q.id === id)).filter(Boolean);
  if (qs.length !== saved.qIds.length || saved.i < 0 || saved.i >= qs.length) { clearQuizProgress(); return null; }
  return qs;
}

// ---------------------------------------------------------------------------
// Cloud sync bridge (used by auth.js; harmless when Firebase isn't configured)
// ---------------------------------------------------------------------------

// Merge two progress stores without losing data: for each question keep the
// attempt record with more answers (newest timestamp breaks ties); sessions
// are unioned and deduped by their start timestamp.
function mergeStores(a, b) {
  const out = { attempts: {}, sessions: [] };
  const ids = new Set([...Object.keys(a.attempts), ...Object.keys(b.attempts)]);
  for (const id of ids) {
    const x = a.attempts[id], y = b.attempts[id];
    if (x && y) {
      const nx = x.c + x.w, ny = y.c + y.w;
      out.attempts[id] = ny > nx || (ny === nx && (y.t || 0) > (x.t || 0)) ? y : x;
    } else {
      out.attempts[id] = x || y;
    }
  }
  const seen = new Set();
  out.sessions = [...a.sessions, ...b.sessions]
    .filter((s) => (seen.has(s.d) ? false : (seen.add(s.d), true)))
    .sort((x, y) => (x.d < y.d ? -1 : 1))
    .slice(-300);
  return out;
}

window.cloudBridge = {
  getStore: () => store,
  // Called on sign-in with the user's cloud copy: merge with whatever was done
  // locally (e.g., as a guest), persist, and re-render.
  applyRemote(remote) {
    store = mergeStores(store, remote || { attempts: {}, sessions: [] });
    saveStore();
    renderDashboard();
    return store;
  },
  // Called on sign-out: the cloud keeps the data; this device forgets it.
  clearLocal() {
    store = { attempts: {}, sessions: [] };
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    renderDashboard();
  },
};

// ---------------------------------------------------------------------------
// Question selection: unseen first, then previously-missed, then oldest-seen
// ---------------------------------------------------------------------------

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickQuestions(n, domain) {
  const pool = BANK.filter((q) => !domain || q.domain === domain);
  const unseen = [], missed = [], seen = [];
  for (const q of pool) {
    const at = store.attempts[q.id];
    if (!at) unseen.push(q);
    else if (at.last === 0) missed.push(q);
    else seen.push(q);
  }
  seen.sort((a, b) => (store.attempts[a.id].t || 0) - (store.attempts[b.id].t || 0));
  const ordered = shuffle(unseen).concat(shuffle(missed), seen);
  return shuffle(ordered.slice(0, n));
}

function buildQuizSet(mode) {
  if (mode === "quick") return pickQuestions(10);
  if (mode === "domain") {
    const d = Number(document.getElementById("domain-select").value);
    return pickQuestions(20, d);
  }
  if (mode === "missed") {
    const qs = BANK.filter((q) => store.attempts[q.id] && store.attempts[q.id].last === 0);
    return shuffle(qs).slice(0, 30);
  }
  if (mode === "mock") {
    let qs = [];
    for (const [d, count] of Object.entries(MOCK_MIX)) {
      qs = qs.concat(pickQuestions(count, Number(d)));
    }
    return shuffle(qs);
  }
  return [];
}

// ---------------------------------------------------------------------------
// Quiz state machine
// ---------------------------------------------------------------------------

// The score per section of a quiz being resumed. A snapshot from when the site
// had five sections is counted again under today's.
function scoresSoFar(saved, qs) {
  return saved.sections === Object.keys(DOMAINS).length ? saved.byDomain : tallyByDomain(qs.slice(0, saved.i));
}

let quiz = null;       // { qs, i, correct, byDomain, mode, checked, selection }
let lastMode = "quick";

// Right and total per domain for the questions already answered in a quiz that
// is being picked up again. Counted from the saved answers and not read from the
// snapshot, so a quiz started under older domain numbers still adds up.
function tallyByDomain(answered) {
  const byDomain = {};
  for (const q of answered) {
    const row = (byDomain[q.domain] ??= [0, 0]);
    row[0] += store.attempts[q.id]?.last === 1 ? 1 : 0;
    row[1] += 1;
  }
  return byDomain;
}
let timerHandle = null;
let timerEndsAt = null;

function startQuiz(mode) {
  const qs = buildQuizSet(mode);
  if (qs.length === 0) {
    showToast(mode === "missed"
      ? "No rain to stop. You have no questions whose last answer was wrong."
      : "No questions available.");
    return;
  }
  layoutAuthForHome();
  lastMode = mode;
  quiz = { qs, i: 0, correct: 0, byDomain: {}, mode, checked: false, selection: new Set() };
  window.trackEvent?.("quiz_start", { mode, question_count: qs.length });
  resetChat();
  show("view-quiz");
  const timerEl = document.getElementById("timer");
  if (mode === "mock") {
    timerEndsAt = Date.now() + 120 * 60 * 1000;
    timerEl.hidden = false;
    tickTimer();
    timerHandle = setInterval(tickTimer, 1000);
  } else {
    timerEl.hidden = true;
  }
  saveQuizProgress(); // after timerEndsAt is set above, so a mock's first snapshot has the real deadline
  renderQuestion();
}

function tickTimer() {
  const left = Math.max(0, timerEndsAt - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  const el = document.getElementById("timer");
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  el.classList.toggle("low", left < 10 * 60 * 1000);
  if (left <= 0) {
    stopTimer();
    finishQuiz();
  }
}

function stopTimer() {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
}

function currentQ() { return quiz.qs[quiz.i]; }
function isMulti(q) { return Array.isArray(q.a); }

function renderQuestion() {
  const q = currentQ();
  quiz.checked = false;
  quiz.selection = new Set();
  // Display options in random order (bank stores the correct answer first).
  quiz.order = shuffle(q.o.map((_, i) => i));

  document.getElementById("q-counter").textContent = `${quiz.i + 1} of ${quiz.qs.length}`;
  document.getElementById("q-domain").textContent = DOMAINS[q.domain];
  renderPuffs();
  document.getElementById("q-text").textContent = q.q;
  document.getElementById("q-multinote").hidden = !isMulti(q);
  document.getElementById("q-feedback").hidden = true;
  document.getElementById("q-check").hidden = false;
  document.getElementById("q-check").disabled = true;
  document.getElementById("q-next").hidden = true;
  // Footer ad slot: sits below the Check/Next buttons, outside the question
  // card, so it's visually separated from every clickable option — shown for
  // the whole question now, not just after checking. AdsBridge.reveal() only
  // ever inserts the <ins> once (fillSlot's dataset.filled guard), so this
  // doesn't request a fresh ad per question, just keeps the same one visible.
  const quizAdSlot = document.getElementById("quiz-ad-slot");
  if (quizAdSlot) {
    quizAdSlot.hidden = false;
    window.AdsBridge?.reveal(quizAdSlot);
  }

  const box = document.getElementById("q-options");
  box.innerHTML = "";
  quiz.order.forEach((origIdx, pos) => {
    const b = document.createElement("button");
    b.className = "opt";
    b.type = "button";
    b.dataset.idx = origIdx;
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = String.fromCharCode(65 + pos);
    const body = document.createElement("span");
    body.textContent = q.o[origIdx];
    b.append(key, body);
    b.onclick = () => toggleOption(origIdx);
    box.appendChild(b);
  });
}

// The strip of sky above the question: one puff per question in this quiz. The
// ones already answered show how it went, read from the saved attempts, so a
// resumed quiz looks the same as one played straight through.
function renderPuffs() {
  const host = document.getElementById("q-progress");
  const done = quiz.i + (quiz.checked ? 1 : 0);
  host.style.setProperty("--across", quiz.qs.length > 25 ? 25 : Math.max(10, quiz.qs.length));
  host.setAttribute("aria-label", `${done} of ${quiz.qs.length} answered, ${quiz.correct} right`);
  host.innerHTML = quiz.qs.map((q, i) => {
    const state = i < done ? window.Sky?.stateOf(store.attempts[q.id]) : "new";
    return window.Sky?.puff(state, i === quiz.i) ?? "";
  }).join("");
}

function toggleOption(idx) {
  if (quiz.checked) return;
  const q = currentQ();
  if (isMulti(q)) {
    if (quiz.selection.has(idx)) quiz.selection.delete(idx);
    else quiz.selection.add(idx);
  } else {
    quiz.selection = new Set([idx]);
  }
  document.querySelectorAll("#q-options .opt").forEach((el) => {
    el.classList.toggle("selected", quiz.selection.has(Number(el.dataset.idx)));
  });
  document.getElementById("q-check").disabled = quiz.selection.size === 0;
}

function checkAnswer() {
  if (quiz.checked || quiz.selection.size === 0) return;
  quiz.checked = true;
  const q = currentQ();
  const correctSet = new Set(isMulti(q) ? q.a : [q.a]);
  const picked = quiz.selection;
  const ok = picked.size === correctSet.size && [...picked].every((i) => correctSet.has(i));

  document.querySelectorAll("#q-options .opt").forEach((el) => {
    const idx = Number(el.dataset.idx);
    el.classList.add("locked");
    el.classList.remove("selected");
    if (correctSet.has(idx)) el.classList.add("correct");
    else if (picked.has(idx)) el.classList.add("wrong");
  });

  const fb = document.getElementById("q-feedback");
  fb.hidden = false;
  fb.className = "feedback " + (ok ? "ok" : "no");
  const letters = new Intl.ListFormat("en").format([...correctSet]
    .map((i) => quiz.order.indexOf(i))
    .sort((a, b) => a - b)
    .map((pos) => String.fromCharCode(65 + pos)));
  document.getElementById("q-weather").innerHTML = window.Sky?.glyph(ok ? "sun" : "rain") ?? "";
  document.getElementById("q-verdict").textContent = ok
    ? "Correct. That one's clear."
    : `Not this time. The answer is\u00a0${letters}.`;
  document.getElementById("q-explanation").textContent = q.x;
  const source = document.getElementById("q-source");
  source.hidden = !q.src;
  if (q.src) source.href = q.src;

  // Record the attempt
  const at = store.attempts[q.id] || { c: 0, w: 0, last: 1, t: 0 };
  if (ok) at.c += 1; else at.w += 1;
  at.last = ok ? 1 : 0;
  at.t = Date.now();
  store.attempts[q.id] = at;
  saveStore();

  if (ok) quiz.correct += 1;
  const bd = quiz.byDomain[q.domain] || [0, 0];
  bd[0] += ok ? 1 : 0;
  bd[1] += 1;
  quiz.byDomain[q.domain] = bd;

  renderPuffs();
  document.getElementById("q-check").hidden = true;
  const next = document.getElementById("q-next");
  next.hidden = false;
  next.textContent = quiz.i === quiz.qs.length - 1 ? "Finish" : "Next";
  next.focus();
}

function nextQuestion() {
  if (!quiz?.checked) return;
  if (quiz.i === quiz.qs.length - 1) { finishQuiz(); return; }
  quiz.i += 1;
  // Saved at question boundaries only (here and in startQuiz), never mid-
  // feedback — so a resumed quiz always lands on a clean, unanswered
  // question rather than reconstructing a half-answered, ambiguous one.
  saveQuizProgress();
  renderQuestion();
}

function quitQuiz() {
  stopTimer();
  const answered = Object.values(quiz.byDomain).reduce((s, [, t]) => s + t, 0);
  if (answered > 0) finishQuiz(true);
  else { clearQuizProgress(); quiz = null; goHome(); }
}

// What a score means. The weather gives the feel of it; this says it plainly.
function scoreMeaning(pct, mode) {
  if (mode !== "mock") return "";
  // Google doesn't publish the pass mark, so this never claims to know it.
  if (pct >= 90) return " That's well past 70%, a common target. Google doesn't publish the real pass mark.";
  if (pct >= 70) return " That's past 70%, a common target. Google doesn't publish the real pass mark.";
  return " Aim for 70% or more. Google doesn't publish the real pass mark.";
}

// Set alongside the breakdown so the "Practice weakest domain" button (in the
// results actions row) knows which domain to jump into.
let lastWeakestDomain = null;

function renderResultsBreakdown(byDomain, mode) {
  const rows = Object.entries(byDomain)
    .map(([d, [c, t]]) => ({ d: Number(d), c, t, pct: Math.round((c / t) * 100) }))
    .sort((a, b) => a.pct - b.pct || a.d - b.d);

  lastWeakestDomain = (mode === "domain" || rows.length === 0 || rows[0].pct === 100) ? null : rows[0];
  const cta = document.getElementById("r-weakest-cta");
  cta.hidden = !lastWeakestDomain;
  if (lastWeakestDomain) {
    cta.textContent = `Practice domain ${lastWeakestDomain.d}, your weakest here`;
  }

  window.Sky?.forecast(document.getElementById("r-breakdown"), rows
    .slice()
    .sort((x, y) => x.d - y.d)
    .map((row) => ({
      pct: row.pct,
      name: `${row.d}. ${DOMAINS[row.d]}`,
      note: `${row.c} of ${row.t} right`,
      flag: lastWeakestDomain?.d === row.d,
    })));
}

function practiceWeakestDomain() {
  if (lastWeakestDomain) practiceDomain(lastWeakestDomain.d);
}

function finishQuiz(partial) {
  stopTimer();
  clearQuizProgress(); // this session is concluding one way or another — no resume snapshot should outlive it
  const answered = Object.values(quiz.byDomain).reduce((s, [, t]) => s + t, 0);
  if (answered > 0) {
    store.sessions.push({
      d: new Date().toISOString(),
      mode: quiz.mode,
      total: answered,
      correct: quiz.correct,
      byDomain: quiz.byDomain,
    });
    saveStore();
  }
  const pct = answered ? Math.round((quiz.correct / answered) * 100) : 0;
  window.trackEvent?.("quiz_complete", { mode: quiz.mode, score_pct: pct, question_count: answered, partial: !!partial });

  const picture = window.Sky?.score(document.getElementById("r-picture"), pct);
  document.getElementById("r-score").textContent = answered ? `${picture?.name ?? "Done"}.` : "No reading.";
  document.getElementById("r-score-label").textContent = answered ? `${pct}%.` : "";
  document.getElementById("r-sub").textContent = answered
    ? `You got ${quiz.correct} of ${answered} right in ${MODE_IN_WORDS[quiz.mode]}${partial ? ", which ended early" : ""}.${scoreMeaning(pct, quiz.mode)}`
    : "You ended this one before answering anything.";

  renderResultsBreakdown(quiz.byDomain, quiz.mode);
  document.getElementById("r-again").hidden = quiz.mode === "domain";
  layoutAuthForResults();

  // Results is the highest-intent moment for the reserved promo slot — see
  // the placement note on #results-promo-slot in index.html. It's inside a
  // hidden view until now, so it was never eligible for activateVisibleSlots()
  // at page load; reveal it here instead. No-op whenever ads aren't
  // configured/consented.
  window.AdsBridge?.reveal(document.getElementById("results-promo-slot"));

  quiz = null;
  show("view-results");
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

function show(id) {
  for (const v of ["view-home", "view-quiz", "view-results"]) {
    document.getElementById(v).hidden = v !== id;
  }
  window.scrollTo(0, 0);
}

function goHome() {
  layoutAuthForHome();
  const resultsHiddenBefore = document.getElementById("view-results").hidden;
  renderDashboard();
  // renderDashboard() -> renderResumeBanner() can auto-finish and show an
  // overdue mock exam's results (timer expired while the tab was closed).
  // Only skip our own show("view-home") if THIS call is what caused that
  // switch (hidden -> visible) — not just because results already happened
  // to be on screen already, e.g. clicking "Back to dashboard" from a
  // normal, already-displayed results screen.
  const resultsHiddenAfter = document.getElementById("view-results").hidden;
  if (resultsHiddenBefore && !resultsHiddenAfter) return;
  show("view-home");
}

// ---------------------------------------------------------------------------
// Account form placement — one #auth-card DOM node is shuttled between a
// compact header affordance (default) and an expanded slot on the results
// screen, so a stranger sees the sign-in form only after they have a score
// worth saving. auth.js only ever manipulates element IDs, not their parent,
// so moving the node is safe regardless of which slot it currently lives in.
// ---------------------------------------------------------------------------

function toggleAccountForm(btn) {
  const form = document.getElementById("account-form");
  const open = form.classList.toggle("expanded");
  btn.setAttribute("aria-expanded", String(open));
}

function layoutAuthForHome() {
  const card = document.getElementById("auth-card");
  const target = document.getElementById("account-bar-header");
  if (card && target && card.parentElement !== target) target.appendChild(card);
  const saveCard = document.getElementById("r-save-card");
  if (saveCard) saveCard.hidden = true;
  const heading = document.getElementById("account-form-heading");
  if (heading) heading.textContent = "Save your progress";
}

function layoutAuthForResults() {
  const card = document.getElementById("auth-card");
  const saveCard = document.getElementById("r-save-card");
  if (!card || card.hidden) { if (saveCard) saveCard.hidden = true; return; } // Firebase not configured — guest mode only
  const signedIn = document.getElementById("auth-signedin");
  if (signedIn && !signedIn.hidden) { if (saveCard) saveCard.hidden = true; return; } // already signed in — nothing to prompt
  const target = document.getElementById("r-save-card-inner");
  if (target && card.parentElement !== target) target.appendChild(card);
  document.getElementById("account-form")?.classList.add("expanded");
  const heading = document.getElementById("account-form-heading");
  if (heading) heading.textContent = "Save this result";
  if (saveCard) saveCard.hidden = false;
}

function allTimeStats() {
  let c = 0, w = 0, seen = 0;
  for (const at of Object.values(store.attempts)) {
    c += at.c; w += at.w; seen += 1;
  }
  return { c, w, seen, answered: c + w };
}

const MODE_IN_WORDS = { quick: "a quick quiz", mock: "a mock exam", domain: "a one-domain quiz", missed: "a review of missed questions" };

// Shows/hides the "resume your quiz" card on the home screen. Called from
// renderDashboard(), so it runs on every fresh load and every return to
// view-home — the two moments a stale in-progress quiz needs to surface.
function renderResumeBanner() {
  const card = document.getElementById("resume-card");
  const saved = loadQuizProgress();
  const qs = saved && rehydrateQuizProgress(saved);
  if (!saved || !qs) { card.hidden = true; return; }

  // A mock exam whose timer already expired while the tab was closed gets
  // auto-finished (and recorded) rather than offered as "resumable" with a
  // dead clock. This runs quietly — no banner flash before it resolves.
  if (saved.mode === "mock" && saved.timerEndsAt && saved.timerEndsAt <= Date.now()) {
    quiz = { qs, i: saved.i, correct: saved.correct, byDomain: scoresSoFar(saved, qs), mode: saved.mode, checked: false, selection: new Set() };
    finishQuiz(true);
    return;
  }

  const answered = Object.values(saved.byDomain).reduce((s, [, t]) => s + t, 0);
  let sub = `You were on question ${saved.i + 1} of ${qs.length} in ${MODE_IN_WORDS[saved.mode] ?? "a quiz"}` +
    (answered ? `, with ${saved.correct} of ${answered} right so far.` : ".");
  if (saved.mode === "mock" && saved.timerEndsAt) {
    const minsLeft = Math.max(0, Math.floor((saved.timerEndsAt - Date.now()) / 60000));
    sub += ` There ${minsLeft === 1 ? "is 1 minute" : `are ${minsLeft} minutes`} left on the clock.`;
  }
  document.getElementById("resume-sub").textContent = sub;
  card.hidden = false;
}

function resumeQuiz() {
  const saved = loadQuizProgress();
  const qs = saved && rehydrateQuizProgress(saved);
  if (!saved || !qs) { document.getElementById("resume-card").hidden = true; return; }

  layoutAuthForHome();
  lastMode = saved.mode;
  quiz = { qs, i: saved.i, correct: saved.correct, byDomain: scoresSoFar(saved, qs), mode: saved.mode, checked: false, selection: new Set() };
  resetChat();
  show("view-quiz");
  const timerEl = document.getElementById("timer");
  if (saved.mode === "mock" && saved.timerEndsAt) {
    timerEndsAt = saved.timerEndsAt;
    timerEl.hidden = false;
    tickTimer();
    timerHandle = setInterval(tickTimer, 1000);
  } else {
    timerEl.hidden = true;
  }
  renderQuestion();
}

function discardQuizProgress() {
  clearQuizProgress();
  renderDashboard();
  showToast("Discarded. The answers you gave still count.");
}

// The headline: how much of the cloud is gone, and whether any of it is raining.
function outlook(counts) {
  const clear = counts.clear / BANK.length;
  const wet = counts.wrong / Math.max(1, counts.clear + counts.wrong);
  if (counts.clear === BANK.length) return "Not a cloud in the sky.";
  const sky = clear >= 0.9 ? "Nearly clear" : clear >= 0.65 ? "Mostly clear" : clear >= 0.35 ? "Bright spells"
    : clear >= 0.1 ? "Cloudy, with gaps" : "Mostly cloudy";
  return wet >= 0.35 ? `${sky} and wet.` : wet >= 0.12 ? `${sky}, some rain.` : `${sky}.`;
}

function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

function renderDashboard() {
  renderResumeBanner();
  const resuming = !document.getElementById("resume-card").hidden;
  const isFirstRun = store.sessions.length === 0;
  document.getElementById("hero-firstrun").hidden = resuming || !isFirstRun;
  document.getElementById("hero-back").hidden = resuming || isFirstRun;
  document.getElementById("charts-row").hidden = isFirstRun;

  const counts = window.Sky?.cloud(document.getElementById("cloud"), BANK, store.attempts) ?? { clear: 0, wrong: 0, new: 0 };
  // The sky itself brightens as the cloud goes.
  document.documentElement.style.setProperty("--sky",
    `color-mix(in oklab, var(--sky-clear) ${Math.round((counts.clear / Math.max(1, BANK.length)) * 100)}%, var(--sky-start))`);

  if (!isFirstRun) {
    const s = allTimeStats();
    document.getElementById("outlook").textContent = outlook(counts);
    document.getElementById("stat-tiles").textContent =
      `You've cleared ${counts.clear} of ${BANK.length} questions` +
      (counts.wrong ? `, and it's raining on ${counts.wrong}. ` : ". ") +
      `Over ${plural(store.sessions.length, "quiz", "quizzes")} you've got ${s.answered ? Math.round((s.c / s.answered) * 100) : 0}% of your answers right.`;
    renderLineChart();
  }
  document.getElementById("cloud-key").textContent = counts.clear + counts.wrong
    ? "Every puff is a question. Right answers clear theirs away. Dark ones are questions you last got wrong, and they rain until you get them right."
    : "";
  renderForecast();

  document.getElementById("missed-desc").textContent = counts.wrong
    ? `Try again at the ${plural(counts.wrong, "question", "questions")} you last got wrong, up to 30 at a time.`
    : "Try again at any question you last got wrong. There are none yet.";
  document.getElementById("missed-btn").disabled = counts.wrong === 0;
  document.getElementById("bank-note").textContent =
    `${BANK.length} questions across ${Object.keys(DOMAINS).length} domains. Your progress is kept in this browser.`;
}

// ---------------------------------------------------------------------------
// Charts (inline SVG, no libraries)
// ---------------------------------------------------------------------------

const MODE_NAMES = { quick: "Quick quiz", mock: "Mock exam", domain: "One domain", missed: "Missed" };

let sessionFilter = "all"; // which quiz mode the "Score by session" chart shows

const tooltip = () => document.getElementById("tooltip");

function showTip(evt, html) {
  const t = tooltip();
  t.innerHTML = html;
  t.style.display = "block";
  t.style.left = `${evt.clientX + 12}px`;
  t.style.top = `${evt.clientY - 10}px`;
}
function hideTip() { tooltip().style.display = "none"; }

function renderLineChart() {
  const host = document.getElementById("line-chart");
  const pool = sessionFilter === "all"
    ? store.sessions
    : store.sessions.filter((s) => s.mode === sessionFilter);
  const sessions = pool.slice(-20);
  const listEl = document.getElementById("sessions-list");
  listEl.innerHTML = pool.slice(-6).reverse().map((s) => {
    const name = MODE_NAMES[s.mode] || s.mode;
    return `<div><span>${name}, ${new Date(s.d).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span><b>${s.correct} of ${s.total}</b></div>`;
  }).join("");

  if (sessions.length < 2) {
    const what = sessionFilter === "all" ? "two quizzes" : "two of these";
    host.innerHTML = `<p class="chart-empty">Finish ${what} to see how your score moves.</p>`;
    return;
  }

  // Every quiz is a sun or a cloud, standing at its score. The line across is a
  // target to aim for, not Google's pass mark, which isn't published.
  const W = 640, H = 270, padL = 40, padR = 62, padT = 22, padB = 28;
  const iw = W - padL - padR, ih = H - padT - padB;
  const yOf = (pct) => padT + ih - (pct / 100) * ih;
  const pts = sessions.map((s, i) => {
    const pct = Math.round((s.correct / s.total) * 100);
    return { x: padL + (i / (sessions.length - 1)) * iw, y: yOf(pct), pct, s };
  });
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];

  host.innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your last ${sessions.length} scores, the latest ${last.pct}%">
      <rect x="${padL}" y="${padT}" width="${iw}" height="${ih}" rx="18" fill="var(--panel)"/>
      <line x1="${padL}" y1="${yOf(70)}" x2="${W - padR}" y2="${yOf(70)}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
      <text x="${padL + 12}" y="${yOf(70) - 8}">Aim for 70% or more</text>
      <text x="${padL - 9}" y="${yOf(100) + 10}" text-anchor="end">100</text>
      <text x="${padL - 9}" y="${yOf(0)}" text-anchor="end">0</text>
      <path d="${path}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="var(--${p.pct >= 70 ? "sun" : "storm"})" stroke="var(--ink)" stroke-width="3" data-i="${i}"/>`).join("")}
      <text class="now" x="${last.x + 17}" y="${last.y + 7}">${last.pct}%</text>
      <text x="${padL}" y="${H - 6}">Older</text>
      <text x="${W - padR}" y="${H - 6}" text-anchor="end">Latest</text>
    </svg>`;

  host.querySelectorAll("circle").forEach((c) => {
    const p = pts[Number(c.dataset.i)];
    const name = MODE_NAMES[p.s.mode] || p.s.mode;
    c.addEventListener("mousemove", (e) =>
      showTip(e, `${name}, ${new Date(p.s.d).toLocaleDateString()}<br>${p.s.correct} of ${p.s.total} right, ${p.pct}%`));
    c.addEventListener("mouseleave", hideTip);
  });
}

// The domains under the cloud: accuracy over every answer so far.
function renderForecast() {
  const rows = Object.keys(DOMAINS).map(Number).map((d) => {
    let c = 0, t = 0, seen = 0, total = 0;
    for (const q of BANK) {
      if (q.domain !== d) continue;
      total += 1;
      const at = store.attempts[q.id];
      if (at) { c += at.c; t += at.c + at.w; seen += 1; }
    }
    return {
      pct: t ? Math.round((c / t) * 100) : null,
      name: `${d}. ${DOMAINS[d]}`,
      note: seen ? `${seen} of ${total} questions seen` : `${total} questions`,
      action: `<button type="button" onclick="practiceDomain(${d})" aria-label="Practice domain ${d}">Practice</button>`,
    };
  });
  window.Sky?.forecast(document.getElementById("bar-chart"), rows);
}

function practiceDomain(d) {
  document.getElementById("domain-select").value = String(d);
  startQuiz("domain");
}

// ---------------------------------------------------------------------------
// Term-explainer chatbot (Gemini via the /api/chat Netlify function)
// ---------------------------------------------------------------------------

let chatHistory = []; // [{role: "user"|"model", text}] — cleared per quiz

function chatAppend(role, text) {
  const log = document.getElementById("chat-log");
  log.hidden = false;
  const div = document.createElement("div");
  div.className = `chat-msg ${role}`;
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

function resetChat() {
  chatHistory = [];
  const log = document.getElementById("chat-log");
  log.innerHTML = "";
  log.hidden = true;
}

async function sendChat(e) {
  e.preventDefault();
  const input = document.getElementById("chat-input");
  const send = document.getElementById("chat-send");
  const text = input.value.trim();
  if (!text || send.disabled) return;

  input.value = "";
  send.disabled = true;
  chatAppend("user", text);
  chatHistory.push({ role: "user", text });
  const pending = chatAppend("bot thinking", "Thinking…");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: chatHistory.slice(-10),
        question: quiz ? currentQ().q : "",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.reply) throw new Error(data.error || "The chatbot had a problem answering. Try again.");
    pending.className = "chat-msg bot";
    pending.textContent = data.reply;
    chatHistory.push({ role: "model", text: data.reply });
  } catch (err) {
    pending.className = "chat-msg bot error";
    pending.textContent = err.message === "Failed to fetch"
      ? "Couldn't reach the chatbot — check your connection."
      : err.message;
    chatHistory.pop(); // let the user retry the same question
  } finally {
    send.disabled = false;
    document.getElementById("chat-log").scrollTop = document.getElementById("chat-log").scrollHeight;
  }
}

// ---------------------------------------------------------------------------
// Progress export / import / reset
// ---------------------------------------------------------------------------

function exportProgress() {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `gcp-ace-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importProgress(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const s = JSON.parse(reader.result);
      if (!s || typeof s !== "object" || !s.attempts || !Array.isArray(s.sessions)) throw new Error("bad shape");
      store = s;
      saveStore();
      renderDashboard();
      showToast("Progress imported.");
    } catch (e) {
      showToast("That file doesn't look like an exported progress file.", { type: "error" });
    }
    input.value = "";
  };
  reader.readAsText(file);
}

// Reset uses an inline confirm row instead of the OS confirm() dialog — see
// #reset-confirm in index.html — so it doesn't feel like a jarring native
// popup on mobile.
function askResetProgress() {
  document.getElementById("reset-btn").hidden = true;
  document.getElementById("reset-confirm").hidden = false;
}

function cancelResetProgress() {
  document.getElementById("reset-btn").hidden = false;
  document.getElementById("reset-confirm").hidden = true;
}

function confirmResetProgress() {
  store = { attempts: {}, sessions: [] };
  saveStore();
  cancelResetProgress();
  renderDashboard();
  showToast("Progress reset.");
}

// ---------------------------------------------------------------------------
// Lightweight toast (replaces alert() for non-blocking notices) — aria-live
// region announced to screen readers, auto-dismisses, respects reduced motion
// via the global transition-duration override in index.html's <style>.
// ---------------------------------------------------------------------------

function showToast(message, opts) {
  const type = (opts && opts.type) || "info";
  let region = document.getElementById("toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "toast-region";
    region.setAttribute("aria-live", "polite");
    region.setAttribute("role", "status");
    document.body.appendChild(region);
  }
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  region.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 250);
  }, 4200);
}
window.showToast = showToast;

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

(function init() {
  document.getElementById("session-filter").onchange = (e) => {
    sessionFilter = e.target.value;
    renderLineChart();
  };
  const sel = document.getElementById("domain-select");
  sel.innerHTML = Object.entries(DOMAINS)
    .map(([d, name]) => `<option value="${d}">${d}. ${name}</option>`)
    .join("");

  // Deep-link support: the static /domains/<slug>/ study-guide pages link
  // back here with ?domain=N so "Practice this domain" lands on the right
  // pre-selected mode instead of a generic homepage. Purely cosmetic —
  // falls through quietly if the param is absent or invalid.
  const domainParam = Number(new URLSearchParams(location.search).get("domain"));
  if (DOMAINS[domainParam]) {
    sel.value = String(domainParam);
  }

  document.getElementById("chat-form").addEventListener("submit", sendChat);
  document.addEventListener("keydown", (e) => {
    if (!quiz || document.getElementById("view-quiz").hidden) return;
    // Don't hijack keys while the user is typing in the chatbot.
    if (e.target.closest && e.target.closest("#chat-form")) return;
    if (e.key === "Enter") {
      // A key held down would check the answer and then press Next.
      if (e.repeat) { e.preventDefault(); return; }
      // Enter checks the answer, unless it is meant for whatever has the focus:
      // an option that isn't picked yet, or another button or link.
      const focused = e.target.closest?.("button, a, input, select, textarea");
      const mine = !focused?.getClientRects().length || focused.id === "q-check"
        || focused.classList.contains("selected");
      if (mine && !quiz.checked && !document.getElementById("q-check").disabled) {
        // Checking moves the focus to Next. Without this the same key press
        // would go on to press it, and the explanation would never be seen.
        e.preventDefault();
        checkAnswer();
      }
    } else if (!quiz.checked && e.key >= "1" && e.key <= "9") {
      const pos = Number(e.key) - 1;
      if (pos < quiz.order.length) toggleOption(quiz.order[pos]);
    }
  });

  // Header "Save progress" popover: close on outside click or Escape. Only
  // acts while the account card is in its header slot (not on the results
  // screen, where the form is meant to stay open inline).
  document.addEventListener("click", (e) => {
    const card = document.getElementById("auth-card");
    const bar = document.getElementById("account-bar-header");
    if (!card || card.parentElement !== bar) return;
    const form = document.getElementById("account-form");
    if (form && form.classList.contains("expanded") && !bar.contains(e.target)) {
      form.classList.remove("expanded");
      document.getElementById("account-toggle-btn")?.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const form = document.getElementById("account-form");
    if (form && form.classList.contains("expanded")) {
      form.classList.remove("expanded");
      document.getElementById("account-toggle-btn")?.setAttribute("aria-expanded", "false");
      document.getElementById("account-toggle-btn")?.focus();
    }
  });

  layoutAuthForHome();
  renderDashboard();
  // Once everything is in place, or the browser would jump back up to the
  // #view-home in those links.
  if (sel.value === String(domainParam)) {
    const goToPicker = () => requestAnimationFrame(() =>
      sel.closest(".mode-card").scrollIntoView({ block: "center" }));
    if (document.readyState === "complete") goToPicker();
    else window.addEventListener("load", goToPicker);
  }
})();
