"use strict";

/*
 * The weather. The question bank is drawn as one big cloud with a puff for every
 * question: unseen puffs are white, a right answer clears its puff away, and a
 * wrong one turns it dark and makes it rain until it is put right. The cloud is
 * cut into slices, one per exam domain, that sit above the domain forecast.
 *
 * Nothing here decides anything about the quiz. app.js passes in the questions
 * and the saved attempts, and this file only draws them. Colours are CSS custom
 * properties from styles/base.css, so day and night both work.
 */
window.Sky = (() => {
  // ------------------------------------------------------------------ weather

  // Same cut-offs everywhere: the cloud, the domain forecast and the results.
  const WEATHER = [
    { min: 90, kind: "sun", name: "Clear skies" },
    { min: 80, kind: "sun", name: "Sunny" },
    { min: 65, kind: "part", name: "Bright spells" },
    { min: 50, kind: "cloud", name: "Cloudy" },
    { min: 30, kind: "rain", name: "Rain" },
    { min: 0, kind: "storm", name: "Storms" },
  ];
  const NO_READING = { kind: "none", name: "No reading yet" };

  function weather(pct) {
    return pct === null ? NO_READING : WEATHER.find((w) => pct >= w.min);
  }

  // ------------------------------------------------------------------- glyphs

  const PUFFS = '<circle cx="22" cy="42" r="12"/><circle cx="36" cy="33" r="16"/><circle cx="51" cy="43" r="11"/><rect x="22" y="38" width="29" height="16"/>';
  const RAYS = Array.from({ length: 8 }, (_, i) =>
    `<path d="M0-24V-29" transform="rotate(${i * 45})"/>`).join("");
  const sunAt = (x, y, s) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><circle r="18" fill="var(--sun)"/><g stroke="var(--sun)" stroke-width="5" stroke-linecap="round">${RAYS}</g></g>`;
  const drops = (xs) => xs.map((x) => `<path d="M${x} 59l-3 8"/>`).join("");
  const GLYPHS = {
    sun: sunAt(36, 38, 1.02),
    part: sunAt(47, 27, 0.72) + `<g fill="var(--puff)">${PUFFS}</g>`,
    cloud: `<g fill="var(--puff)">${PUFFS}</g>`,
    rain: `<g fill="var(--puff)">${PUFFS}</g><g stroke="var(--rain)" stroke-width="5" stroke-linecap="round">${drops([26, 38, 50])}</g>`,
    storm: `<g fill="var(--storm)">${PUFFS}</g><path d="M39 44l-9 14h8l-3 12 13-17h-8l4-9z" fill="var(--sun)"/>`,
    none: `<g fill="none" stroke="var(--ink)" stroke-width="3" stroke-dasharray="5 6" stroke-linecap="round" opacity=".55"><path d="M20 54a12 12 0 0 1-1-24 17 17 0 0 1 32-1 12.5 12.5 0 0 1 1 25z"/></g>`,
  };

  function glyph(kind) {
    return `<svg class="glyph" viewBox="4 4 66 68" aria-hidden="true">${GLYPHS[kind]}</svg>`;
  }

  // ---------------------------------------------------------------- the cloud

  const BASE = 400;         // the flat underside of the cloud
  const STEP = 17.4;        // distance between neighbouring puffs
  const ROW = STEP * 0.866; // rows of a hexagonal grid
  // One slice per domain, wider for domains with more questions so that the
  // cloud stays low at the ends and tall in the middle. The columns of the
  // forecast underneath use the same widths (--slices), so they line up.
  const SLICES = [
    { x: 0, w: 235, lean: 0.68, tall: 170 },
    { x: 235, w: 315, lean: 0.52, tall: 250 },
    { x: 550, w: 255, lean: 0.42, tall: 215 },
    { x: 805, w: 195, lean: 0.34, tall: 165 },
  ];

  // The same question always gets the same wobble, so the cloud never reshuffles.
  function wobble(n) {
    const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  }

  let placed = null;

  /** Where every question's puff sits. Each slice holds exactly its domain's questions. */
  function place(bank) {
    if (placed) return placed;
    placed = new Map();
    SLICES.forEach((slice, i) => {
      const questions = bank.filter((q) => q.domain === i + 1);
      const cx = slice.x + slice.w * slice.lean;
      const spots = [];
      for (let row = 0; row < 24; row++) {
        const y = BASE - row * ROW;
        for (let x = (row % 2) * (STEP / 2) + STEP / 2; x < 1000; x += STEP) {
          if (x < slice.x || x >= slice.x + slice.w) continue;
          // Rounder than a circle, so each slice fills out into a billow.
          const dx = Math.abs(x - cx) / (slice.w * 0.62);
          const dy = (BASE - y) / slice.tall;
          spots.push({ x, y, far: dx ** 2.7 + dy ** 2.7 });
        }
      }
      spots.sort((a, b) => a.far - b.far);
      questions.forEach((q, n) => {
        const s = spots[n];
        const seed = i * 1000 + n;
        placed.set(q.id, {
          x: s.x + (wobble(seed) - 0.5) * 5,
          y: s.y + (wobble(seed + 0.3) - 0.5) * 5,
          r: 10.6 + wobble(seed + 0.6) * 3.4,
          slice: i,
          seed,
        });
      });
    });
    return placed;
  }

  function stateOf(attempt) {
    if (!attempt) return "new";
    return attempt.last === 0 ? "wrong" : "clear";
  }

  const drawn = new Map(); // what each puff looked like last time, so changes can be seen happening

  function cloud(host, bank, attempts) {
    const spots = place(bank);
    const puffs = [], rain = [], later = [];
    for (const q of bank) {
      const p = spots.get(q.id);
      if (!p) continue;
      const now = stateOf(attempts[q.id]);
      const before = drawn.get(q.id) ?? now;
      if (before !== now) later.push([q.id, now]);
      drawn.set(q.id, now);
      puffs.push({ y: p.y, svg: `<circle class="puff is-${before}" data-q="${q.id}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}"/>` });
      if (now === "wrong") {
        const slice = SLICES[p.slice];
        const x = slice.x + 16 + wobble(p.seed + 0.1) * (slice.w - 26);
        const y = BASE + 24 + wobble(p.seed + 0.2) * 74;
        rain.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)}l-6 17"/>`);
      }
    }
    puffs.sort((a, b) => a.y - b.y);

    const counts = { clear: 0, wrong: 0, new: 0 };
    for (const q of bank) counts[stateOf(attempts[q.id])] += 1;
    host.innerHTML =
      `<svg viewBox="-8 52 1016 ${rain.length ? 466 : 384}" role="img" aria-label="A cloud made of ${bank.length} puffs, one per question. ${counts.clear} cleared, ${counts.wrong} raining, ${counts.new} not seen yet.">
        <g class="sun"><circle cx="612" cy="196" r="140"/></g>
        <g class="rain">${rain.join("")}</g>
        <g class="puffs">${puffs.map((p) => p.svg).join("")}</g>
      </svg>`;

    // Puffs that changed since the last look go one after another.
    if (later.length) {
      const pause = Math.min(140, 1400 / later.length);
      later.forEach(([id, now], i) => setTimeout(() => {
        const el = host.querySelector(`[data-q="${id}"]`);
        if (el) el.setAttribute("class", `puff is-${now}`);
      }, 500 + i * pause));
    }
    return counts;
  }

  // ------------------------------------------------------------- the forecast

  /**
   * One column per domain: its weather, its score and a line underneath.
   * rows: [{ d, name, pct (or null), note, action (HTML, optional), flag }]
   */
  function forecast(host, rows) {
    host.innerHTML = `<ol class="forecast"${rows.length === SLICES.length ? ` style="--slices:${SLICES.map((s) => `${s.w}fr`).join(" ")}"` : ""}>${rows.map((r) => {
      const w = weather(r.pct);
      return `<li${r.flag ? ' class="is-weakest"' : ""}>
        ${glyph(w.kind)}
        <p class="fc-score">${r.pct === null ? "" : `${r.pct}%`}<span>${w.name}</span></p>
        <h3>${r.name}</h3>
        <p class="fc-note">${r.note}</p>
        ${r.action || ""}
      </li>`;
    }).join("")}</ol>`;
  }

  /** The results picture: the cloud slides off the sun as far as the score allows. */
  function score(host, pct) {
    const w = weather(pct);
    const dark = pct < 30;
    const wet = pct < 50 ? `<g stroke="var(--rain)" stroke-width="7" stroke-linecap="round">${[70, 100, 130, 160].map((x, i) => `<path d="M${x} ${168 + (i % 2) * 10}l-7 20"/>`).join("")}</g>` : "";
    host.innerHTML =
      `<svg viewBox="0 0 260 210" role="img" aria-label="${w.name}">
        <circle cx="130" cy="96" r="74" fill="var(--sun)"/>
        ${pct >= 90 ? "" : `<g class="score-cloud" style="--off:${Math.round(pct * 1.15)}px">
          <g fill="var(--${dark ? "storm" : "puff"})"><circle cx="62" cy="122" r="32"/><circle cx="104" cy="94" r="46"/><circle cx="156" cy="104" r="40"/><circle cx="194" cy="128" r="26"/><rect x="62" y="112" width="132" height="42"/></g>
          ${wet}
        </g>`}
      </svg>`;
    return w;
  }

  /** One question in the strip above a quiz. */
  function puff(state, here) {
    const body = '<circle cx="20" cy="38" r="13"/><circle cx="36" cy="29" r="17"/><circle cx="51" cy="39" r="12"/><rect x="20" y="34" width="31" height="17"/>';
    if (state === "clear" && !here) return `<svg viewBox="4 8 62 58"><circle cx="35" cy="34" r="19" fill="var(--sun)"/></svg>`;
    if (state === "clear") return `<svg viewBox="4 8 62 58"><circle class="here" cx="35" cy="34" r="19" fill="var(--sun)"/></svg>`;
    const wet = state === "wrong";
    return `<svg viewBox="4 8 62 58">${here ? `<g class="here">${body}</g>` : ""}<g fill="var(--${wet ? "storm" : "puff"})"${wet || here ? "" : ' opacity=".62"'}>${body}</g>${wet ? `<g stroke="var(--rain)" stroke-width="5" stroke-linecap="round"><path d="M27 57l-2 7M43 57l-2 7"/></g>` : ""}</svg>`;
  }

  return { weather, glyph, puff, cloud, forecast, score, stateOf };
})();
