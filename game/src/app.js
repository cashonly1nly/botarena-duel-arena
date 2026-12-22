// app.js — BotArena screens, all driven by the real duel engine:
// renderArena (live duel), renderReplay, renderLeaderboard,
// renderVersionCompare, renderDeveloper (bot interface + log export/import).
import { runDuel, flatRows, START_CAPACITY } from "./duel-engine.js";
import { BUILT_IN_BOTS, BOT_VERSIONS, botById } from "./bots.js";
import { computeLeaderboard, compareVersions, LEAGUE_SEEDS, COMPARE_SEEDS, COMPARE_OPPONENTS } from "./leaderboard-and-compare.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./duel-log-export-import.js";

const screen = document.getElementById("screen");
const tabsEl = document.getElementById("tabs");
const params = new URLSearchParams(location.search);

const state = {
  tab: "arena",
  arena: { x: "anchor", y: "marge", seed: params.get("seed") || "42", step: 0, timer: null, log: null },
  replay: { x: "taktik", y: "zufall-fix", seed: params.get("seed") || "42", step: 1, log: null, imported: null },
  compare: { x: "taktik-v1", y: "taktik-v2" },
  devMessage: "",
};
state.arena.log = runDuel(botById(state.arena.x), botById(state.arena.y), state.arena.seed);
state.replay.log = runDuel(botById(state.replay.x), botById(state.replay.y), state.replay.seed);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nameOf = (id) => (BUILT_IN_BOTS.find((b) => b.id === id)?.name) || id;

function rulesStrip() {
  return `<div class="rules"><b>Sealed-bid rules:</b> 30 delivery orders · size 1–5 units · price ceiling 8–28 ·
  cost <b>3 / unit</b> · each bot starts each playing with <b>24 capacity</b> · hidden integer bid or pass ·
  valid only if <b>cost &lt; bid ≤ ceiling</b> with capacity left · <b>lowest valid bid wins</b> ·
  equal bids → <b>Seat A</b> (fixed tie priority) · winner earns <b>bid − cost</b> ·
  no valid bid → nobody · same 30 orders played <b>twice, seats swapped</b> · higher total wins, equal = draw.</div>`;
}

function seedHashBanner(log) {
  return `<div class="seedhash"><small>Seed · duel-log hash (same seed + same bots = same log)</small>
    seed ${esc(log.seed)} · hash ${esc(log.hash)}</div>`;
}

function botOptions(selected) {
  return BUILT_IN_BOTS.map((b) => `<option value="${b.id}" ${b.id === selected ? "selected" : ""}>${esc(b.name)}</option>`).join("");
}

// Partial totals/capacity after `step` revealed rows (step 0..60).
function progressAt(log, step) {
  const rows = flatRows(log);
  const shown = rows.slice(0, step);
  const cur = rows[Math.min(step, 60) - 1] || null;
  let scoreX = 0, scoreY = 0, capX = START_CAPACITY, capY = START_CAPACITY;
  for (const r of shown) {
    if (r.winnerBot === log.botX) scoreX += r.profit;
    if (r.winnerBot === log.botY) scoreY += r.profit;
  }
  if (cur) {
    // Seat A is botX in playing 1 and botY in playing 2.
    capX = cur.playing === 1 ? cur.capacityAfterA : cur.capacityAfterB;
    capY = cur.playing === 1 ? cur.capacityAfterB : cur.capacityAfterA;
  }
  return { rows, shown, cur, scoreX, scoreY, capX, capY };
}

function duelBoard(log, step, heading) {
  const p = progressAt(log, step);
  const cur = p.cur;
  const seatOfX = !cur || cur.playing === 1 ? "Seat A" : "Seat B";
  const seatOfY = seatOfX === "Seat A" ? "Seat B" : "Seat A";
  const bidOf = (botId) => {
    if (!cur) return "—";
    const bid = cur.seatABot === botId ? cur.bidA : cur.bidB;
    const valid = cur.seatABot === botId ? cur.validA : cur.validB;
    if (bid === null) return "pass";
    return valid ? String(bid) : `${bid} (invalid)`;
  };
  const finished = step >= 60;
  const winnerName = log.winner ? nameOf(log.winner) : "Draw";
  return `
  ${seedHashBanner(log)}
  <div class="versus">
    <div class="botcard x ${finished && log.winner === log.botX ? "winner" : ""}">
      <div class="seat">${seatOfX} · ${esc(botById(log.botX).blurb)}</div>
      <h2>${esc(nameOf(log.botX))}</h2>
      <div class="bigscore">${p.scoreX}</div>
      <div class="bidline">bid: <b>${bidOf(log.botX)}</b>${cur && cur.winnerBot === log.botX ? ` · <span class="win">won +${cur.profit}</span>` : ""}</div>
      <div>capacity left: <b>${p.capX} / 24</b></div>
      <div class="capbar"><div class="capfill" style="width:${(p.capX / 24) * 100}%"></div></div>
    </div>
    <div class="ordercard">
      <div class="ord">${heading}</div>
      ${cur ? `<div class="nums">Order ${cur.orderIndex} / 30</div>
      <div>playing ${cur.playing} of 2 ${cur.playing === 2 ? "(seats swapped, capacity reset)" : ""}</div>
      <div class="nums" style="font-size:24px">${cur.size} units · ceiling ${cur.ceiling}</div>
      <div>cost ${cur.cost} (3/unit)</div>
      <div class="why">${esc(cur.why)}</div>`
      : `<div class="nums">Ready</div><div class="why">Press Play or Step to reveal sealed bids order by order.</div>`}
      ${finished ? `<div class="why"><b>Final: ${esc(nameOf(log.botX))} ${log.totals[log.botX]} — ${log.totals[log.botY]} ${esc(nameOf(log.botY))} · ${esc(winnerName)}${log.winner ? " wins" : ""}</b></div>` : ""}
    </div>
    <div class="botcard y ${finished && log.winner === log.botY ? "winner" : ""}">
      <div class="seat">${seatOfY} · ${esc(botById(log.botY).blurb)}</div>
      <h2>${esc(nameOf(log.botY))}</h2>
      <div class="bigscore">${p.scoreY}</div>
      <div class="bidline">bid: <b>${bidOf(log.botY)}</b>${cur && cur.winnerBot === log.botY ? ` · <span class="winY">won +${cur.profit}</span>` : ""}</div>
      <div>capacity left: <b>${p.capY} / 24</b></div>
      <div class="capbar"><div class="capfill" style="width:${(p.capY / 24) * 100}%"></div></div>
    </div>
  </div>`;
}

function ordersTable(log, step, limit = 9) {
  const rows = flatRows(log);
  // Window ends at the current order, so the live rows are always visible.
  const start = Math.max(0, Math.min(step - limit, 60 - limit));
  const slice = rows.slice(start, start + limit);
  const body = slice.map((r, i) => {
    const idx = start + i + 1;
    const cls = idx === step ? "current" : idx > step ? "dim" : "";
    const winner = r.winnerBot ? `<span class="${r.winnerBot === log.botX ? "win" : "winY"}">${esc(nameOf(r.winnerBot))} +${r.profit}</span>` : `<span class="none">nobody</span>`;
    return `<tr class="${cls}"><td>P${r.playing} · #${r.orderIndex}</td><td>${r.size}u</td><td>${r.ceiling}</td><td>${r.cost}</td>
      <td>${r.bidA ?? "pass"}${r.validA ? "" : " ✗"}</td><td>${r.bidB ?? "pass"}${r.validB ? "" : " ✗"}</td>
      <td>${winner}</td><td>${r.capacityAfterA} / ${r.capacityAfterB}</td><td>${r.scoreAfterA} : ${r.scoreAfterB}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th>
    <th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Capacity A/B</th><th>Score A:B</th></tr></thead>
    <tbody>${body}</tbody></table>
    <p class="muted">✗ = invalid bid (pass, ≤ cost, &gt; ceiling, or not enough capacity). Showing orders ${start + 1}–${start + slice.length} of 60 (30 orders × 2 playings).</p>`;
}

export function renderArena() {
  const a = state.arena;
  screen.innerHTML = `${rulesStrip()}
  <div class="controls">
    <label>Bot X<select id="ax">${botOptions(a.x)}</select></label>
    <label>Bot Y<select id="ay">${botOptions(a.y)}</select></label>
    <label>Seed<input id="aseed" value="${esc(a.seed)}" size="10"></label>
    <button class="btn primary" id="anew">New duel</button>
    <button class="btn" id="aplay">${a.timer ? "Pause" : "▶ Play"}</button>
    <button class="btn" id="aback">◀ Step back</button>
    <button class="btn" id="afwd">Step forward ▶</button>
    <label>Progress ${a.step} / 60<input type="range" id="aslider" min="0" max="60" value="${a.step}"></label>
    <button class="btn" id="aexport">Export log JSON</button>
  </div>
  ${duelBoard(a.log, a.step, "Live duel")}
  ${ordersTable(a.log, a.step)}`;
  const rebuild = () => {
    a.x = document.getElementById("ax").value;
    a.y = document.getElementById("ay").value;
    a.seed = document.getElementById("aseed").value.trim() || "42";
    a.log = runDuel(botById(a.x), botById(a.y), a.seed);
    a.step = 0; stopArena();
    renderArena();
  };
  document.getElementById("anew").onclick = rebuild;
  document.getElementById("ax").onchange = rebuild;
  document.getElementById("ay").onchange = rebuild;
  document.getElementById("afwd").onclick = () => { a.step = Math.min(60, a.step + 1); renderArena(); };
  document.getElementById("aback").onclick = () => { a.step = Math.max(0, a.step - 1); renderArena(); };
  document.getElementById("aslider").oninput = (e) => { a.step = Number(e.target.value); renderArena(); };
  document.getElementById("aexport").onclick = () => downloadDuelLog(a.log);
  document.getElementById("aplay").onclick = () => {
    if (a.timer) { stopArena(); renderArena(); return; }
    if (a.step >= 60) a.step = 0;
    a.timer = setInterval(() => {
      a.step = Math.min(60, a.step + 1);
      if (a.step >= 60) stopArena();
      if (state.tab === "arena") renderArena();
    }, 650);
    renderArena();
  };
}
function stopArena() {
  if (state.arena.timer) clearInterval(state.arena.timer);
  state.arena.timer = null;
}

export function renderReplay() {
  const r = state.replay;
  const log = r.imported || r.log;
  const cur = flatRows(log)[Math.max(0, r.step - 1)];
  screen.innerHTML = `${rulesStrip()}
  <div class="controls">
    <label>Bot X<select id="rx">${botOptions(r.x)}</select></label>
    <label>Bot Y<select id="ry">${botOptions(r.y)}</select></label>
    <label>Seed<input id="rseed" value="${esc(r.seed)}" size="10"></label>
    <button class="btn primary" id="ropen">Open replay from seed</button>
    <button class="btn" id="rback">◀ Prev order</button>
    <button class="btn" id="rfwd">Next order ▶</button>
    <label>Order ${r.step} / 60<input type="range" id="rslider" min="1" max="60" value="${r.step}"></label>
  </div>
  ${r.imported ? `<p class="muted">Showing an <b>imported</b> duel log (hash verified on import). Open from seed to return to a generated duel.</p>` : ""}
  ${duelBoard(log, r.step, "Replay")}
  <div class="panel" style="margin-bottom:14px"><h3>Why this order was ${cur.winnerBot ? "won" : "lost by both"}</h3>
    <p style="font-size:17px;margin:0">Playing ${cur.playing}, order ${cur.orderIndex}: ${cur.size} units, ceiling ${cur.ceiling}, cost ${cur.cost}.
    Seat A (${esc(nameOf(cur.seatABot))}) bid <b>${cur.bidA ?? "pass"}</b> (${esc(cur.reasonA)});
    Seat B (${esc(nameOf(cur.seatBBot))}) bid <b>${cur.bidB ?? "pass"}</b> (${esc(cur.reasonB)}).
    → <b>${esc(cur.why)}</b>${cur.winnerBot ? `, profit +${cur.profit}, capacity spent ${cur.size}` : ""}.</p></div>
  ${ordersTable(log, r.step)}`;
  const rebuild = () => {
    r.x = document.getElementById("rx").value;
    r.y = document.getElementById("ry").value;
    r.seed = document.getElementById("rseed").value.trim() || "42";
    r.log = runDuel(botById(r.x), botById(r.y), r.seed);
    r.imported = null; r.step = 1;
    renderReplay();
  };
  document.getElementById("ropen").onclick = rebuild;
  document.getElementById("rfwd").onclick = () => { r.step = Math.min(60, r.step + 1); renderReplay(); };
  document.getElementById("rback").onclick = () => { r.step = Math.max(1, r.step - 1); renderReplay(); };
  document.getElementById("rslider").oninput = (e) => { r.step = Number(e.target.value); renderReplay(); };
}

export function renderLeaderboard() {
  const { rows, fixtures } = computeLeaderboard();
  const medals = ["🥇", "🥈", "🥉"];
  screen.innerHTML = `${rulesStrip()}
  <h2 style="margin:4px 0 6px">Leaderboard — round-robin of all built-in bots</h2>
  <p class="muted">Every pair, both seat orders (A-vs-B and B-vs-A), on league seeds ${LEAGUE_SEEDS.join(", ")} —
  ${fixtures.length} duels, each duel itself playing its 30 orders twice with seats swapped.
  League points: <b>3 per win, 1 per draw</b>. Computed live by the duel engine; same seeds, same table, every load.</p>
  <table><thead><tr><th># Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th><th>Orders won</th><th>Style</th></tr></thead>
  <tbody>${rows.map((r, i) => `<tr><td><span class="medal">${medals[i] || ""}</span> <b>${esc(r.bot.name)}</b></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td>
    <td>${r.avgScore.toFixed(1)}</td><td>${r.ordersWon}</td><td style="text-align:left" class="muted">${esc(r.bot.blurb)}</td></tr>`).join("")}
  </tbody></table>
  <h3 style="margin:18px 0 8px">Recent fixtures (both seat orders)</h3>
  <table><thead><tr><th>Fixture</th><th>Seed</th><th>Total</th><th>Winner</th><th>Log hash</th></tr></thead>
  <tbody>${fixtures.slice(0, 10).map((f) => `<tr><td>${esc(nameOf(f.x))} vs ${esc(nameOf(f.y))}</td><td>${f.seed}</td>
    <td>${f.totalX} : ${f.totalY}</td><td>${f.winner ? esc(nameOf(f.winner)) : "draw"}</td>
    <td style="font-family:ui-monospace,monospace">${f.hash.slice(0, 12)}…</td></tr>`).join("")}</tbody></table>`;
}

export function renderVersionCompare() {
  const c = state.compare;
  const result = compareVersions(c.x, c.y);
  const versionOptions = (sel) => BOT_VERSIONS.map((v) =>
    `<option value="${v.id}" ${v.id === sel ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const deltaCls = result.delta >= 0 ? "delta-pos" : "delta-neg";
  screen.innerHTML = `${rulesStrip()}
  <h2 style="margin:4px 0 6px">Version comparison — same opponents, same seeds</h2>
  <div class="controls">
    <label>Version X<select id="cx">${versionOptions(c.x)}</select></label>
    <label>Version Y<select id="cy">${versionOptions(c.y)}</select></label>
    <button class="btn primary" id="crun">Run comparison</button>
    <span class="muted">Opponents: ${COMPARE_OPPONENTS.map(nameOf).join(", ")} · seeds ${COMPARE_SEEDS.join(", ")} · ${result.duels} duels per version</span>
  </div>
  <div class="seedhash" style="font-size:30px"><small>Average duel score</small>
    ${esc(result.vx.name)} ${result.avgX.toFixed(1)} → ${esc(result.vy.name)} ${result.avgY.toFixed(1)}
    · <span class="${deltaCls}">Δ ${result.delta >= 0 ? "+" : ""}${result.delta.toFixed(1)}</span></div>
  <table><thead><tr><th>Opponent</th><th>${esc(result.vx.name)} avg</th><th>${esc(result.vy.name)} avg</th><th>Δ (Y − X)</th></tr></thead>
  <tbody>${result.perOpponent.map((p) => `<tr><td>${esc(p.opponent.name)}</td><td>${p.avgX.toFixed(1)}</td>
    <td>${p.avgY.toFixed(1)}</td><td class="${p.avgY - p.avgX >= 0 ? "delta-pos" : "delta-neg"}">${p.avgY - p.avgX >= 0 ? "+" : ""}${(p.avgY - p.avgX).toFixed(1)}</td></tr>`).join("")}
  </tbody></table>
  <h3 style="margin:18px 0 8px">Orders where the result changed (${result.changedOrders.length})</h3>
  <table><thead><tr><th>Opponent · seed · order</th><th>Size / ceiling</th><th>${esc(result.vx.name)} bid → result</th><th>${esc(result.vy.name)} bid → result</th></tr></thead>
  <tbody>${result.changedOrders.slice(0, 16).map((o) => `<tr>
    <td>${esc(o.opponent)} · seed ${o.seed} · P${o.playing} #${o.orderIndex}</td><td>${o.size}u / ${o.ceiling}</td>
    <td>${o.bidX ?? "pass"} → ${esc(o.resultX)}</td><td>${o.bidY ?? "pass"} → ${esc(o.resultY)}</td></tr>`).join("")}
  </tbody></table>
  ${result.changedOrders.length > 16 ? `<p class="muted">…and ${result.changedOrders.length - 16} more changed orders.</p>` : ""}`;
  document.getElementById("crun").onclick = () => {
    c.x = document.getElementById("cx").value;
    c.y = document.getElementById("cy").value;
    renderVersionCompare();
  };
}

export function renderDeveloper() {
  const log = state.arena.log;
  screen.innerHTML = `${rulesStrip()}
  <h2 style="margin:4px 0 10px">Developer page — bot interface, log export &amp; import</h2>
  <div class="grid2">
    <div class="panel"><h3>Bot interface</h3>
      <p class="muted">A bot is a JavaScript object with a <b>bid(visibleState, rng)</b> function.
      It sees the order size, the ceiling and <b>its own</b> remaining capacity — never the opponent's bid or capacity.
      Return a whole-number bid or <b>null</b> to pass. Use the seeded <b>rng()</b>, not Math.random(), to stay replayable.</p>
      <pre>// game/src/bots.js — add your bot to BUILT_IN_BOTS
export const myBot = {
  id: "my-bot",
  name: "MyBot",
  blurb: "What it does, in one line.",
  bid(state, rng) {
    // state: { orderIndex, ordersTotal, ordersLeft,
    //   size, ceiling, costPerUnit, cost,
    //   capacityLeft, seat }
    if (state.capacityLeft &lt; state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom &lt; 2) return null;      // pass
    return state.cost + Math.ceil(headroom / 2);
  },
};</pre>
      <p class="muted">Validity is enforced by the engine (<b>bidValidity</b> in duel-engine.js):
      cost &lt; bid ≤ ceiling and enough capacity, else the bid is invalid and the order can go to nobody.
      Equal valid bids go to Seat A. Built-ins: ${BUILT_IN_BOTS.map((b) => esc(b.name)).join(", ")}.</p>
    </div>
    <div class="panel"><h3>Export / import a duel log (JSON)</h3>
      <p class="muted">Current arena duel: <b>${esc(nameOf(log.botX))} vs ${esc(nameOf(log.botY))}</b>,
      seed <b>${esc(log.seed)}</b>, hash <b style="font-family:ui-monospace,monospace">${esc(log.hash)}</b>.
      Export is the full log (orders, both playings, totals, hash); import verifies the hash before replaying.</p>
      <div class="controls">
        <button class="btn primary" id="dexport">Download log JSON</button>
        <button class="btn" id="dcopy">Copy to box below</button>
      </div>
      <textarea id="djson" placeholder="Paste a botarena-duel-log/v1 JSON here, then Import…"></textarea>
      <div class="controls" style="margin-top:10px">
        <button class="btn" id="dimport">Import &amp; open in Replay</button>
        <span id="dmsg" class="muted">${esc(state.devMessage)}</span>
      </div>
    </div>
  </div>`;
  document.getElementById("dexport").onclick = () => downloadDuelLog(log);
  document.getElementById("dcopy").onclick = () => {
    document.getElementById("djson").value = exportDuelLogJson(log);
  };
  document.getElementById("dimport").onclick = () => {
    const text = document.getElementById("djson").value;
    const { log: imported, error } = importDuelLogJson(text);
    if (error) {
      state.devMessage = "Import failed: " + error;
      renderDeveloper();
      return;
    }
    state.replay.imported = imported;
    state.replay.step = 1;
    state.devMessage = "";
    switchTab("replay");
  };
}

const TABS = [
  ["arena", "⚔ Arena", renderArena],
  ["replay", "⏪ Replay", renderReplay],
  ["leaderboard", "🏆 Leaderboard", renderLeaderboard],
  ["compare", "⇄ Version compare", renderVersionCompare],
  ["developer", "</> Developer", renderDeveloper],
];

function switchTab(id) {
  state.tab = id;
  if (id !== "arena") stopArena();
  tabsEl.innerHTML = TABS.map(([tid, label]) =>
    `<button data-tab="${tid}" class="${tid === id ? "active" : ""}">${label}</button>`).join("");
  for (const btn of tabsEl.querySelectorAll("button")) {
    btn.onclick = () => switchTab(btn.dataset.tab);
  }
  TABS.find(([tid]) => tid === id)[2]();
}

// Screenshot / deep-link presets: ?shot=arena|replay|leaderboard|compare&seed=42
const shot = params.get("shot");
if (shot === "replay") { state.replay.step = 38; switchTab("replay"); }
else if (shot === "leaderboard") switchTab("leaderboard");
else if (shot === "compare") switchTab("compare");
else if (shot === "developer") switchTab("developer");
else { if (shot === "arena") state.arena.step = 36; switchTab("arena"); }
