// duel-engine.js — the real sealed-bid engine. Every screen is driven by runDuel().
// Rules (exact): 30 orders, size 1-5 units, ceiling 8-28, cost 3/unit, 24 capacity
// per bot per playing, lowest valid bid wins, tie goes to Seat A (fixed priority,
// shown in the UI), winner earns bid - cost. The same 30 orders are played twice
// with seats swapped and capacity reset to 24; higher total wins, equal is a draw.
// An order with no valid bid goes to nobody.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = "A";

export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seedText) {
  let state = hashSeedText(seedText) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

export function bidValidity(bid, order, capacityLeft) {
  const cost = order.size * COST_PER_UNIT;
  if (bid === null || bid === undefined) return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not a whole number" };
  if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity" };
  if (bid <= cost) return { valid: false, reason: "not above cost " + cost };
  if (bid > order.ceiling) return { valid: false, reason: "above ceiling " + order.ceiling };
  return { valid: true, reason: "valid" };
}

function visibleState(order, capacityLeft, seat) {
  // Exactly what a bot may see: the order, the ceiling and its OWN capacity.
  return Object.freeze({
    orderIndex: order.index,
    ordersTotal: ORDERS_PER_DUEL,
    ordersLeft: ORDERS_PER_DUEL - order.index + 1,
    size: order.size,
    ceiling: order.ceiling,
    costPerUnit: COST_PER_UNIT,
    cost: order.size * COST_PER_UNIT,
    capacityLeft,
    seat,
  });
}

function playOnce(orders, seatABot, seatBBot, seed, playing) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rngA = seededRandom(`bot:${seed}:${playing}:A:${seatABot.id}`);
  const rngB = seededRandom(`bot:${seed}:${playing}:B:${seatBBot.id}`);
  const rows = [];
  for (const order of orders) {
    const bidA = seatABot.bid(visibleState(order, cap.A, "A"), rngA);
    const bidB = seatBBot.bid(visibleState(order, cap.B, "B"), rngB);
    const va = bidValidity(bidA, order, cap.A);
    const vb = bidValidity(bidB, order, cap.B);
    let winnerSeat = null;
    let why;
    if (va.valid && vb.valid) {
      if (bidA < bidB) { winnerSeat = "A"; why = `lowest valid bid (${bidA} < ${bidB})`; }
      else if (bidB < bidA) { winnerSeat = "B"; why = `lowest valid bid (${bidB} < ${bidA})`; }
      else { winnerSeat = TIE_PRIORITY_SEAT; why = `equal bids ${bidA} — Seat A has fixed tie priority`; }
    } else if (va.valid) {
      winnerSeat = "A"; why = `only valid bid (Seat B ${vb.reason})`;
    } else if (vb.valid) {
      winnerSeat = "B"; why = `only valid bid (Seat A ${va.reason})`;
    } else {
      why = `no valid bid — order goes to nobody (A ${va.reason}, B ${vb.reason})`;
    }
    const cost = order.size * COST_PER_UNIT;
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === "A" ? bidA : bidB;
      profit = winBid - cost;
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    rows.push({
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost,
      seatABot: seatABot.id, seatBBot: seatBBot.id,
      bidA: bidA ?? null, bidB: bidB ?? null,
      validA: va.valid, validB: vb.valid, reasonA: va.reason, reasonB: vb.reason,
      winnerSeat, winnerBot: winnerSeat === "A" ? seatABot.id : winnerSeat === "B" ? seatBBot.id : null,
      profit, why,
      capacityAfterA: cap.A, capacityAfterB: cap.B,
      scoreAfterA: score.A, scoreAfterB: score.B,
    });
  }
  return { rows, score, capacityLeft: cap };
}

export function runDuel(botX, botY, seed) {
  const orders = generateOrders(seed);
  const first = playOnce(orders, botX, botY, seed, 1);   // X in Seat A
  const second = playOnce(orders, botY, botX, seed, 2);  // seats swapped, capacity reset
  const totalX = first.score.A + second.score.B;
  const totalY = first.score.B + second.score.A;
  const log = {
    format: "botarena-duel-log/v1",
    seed: String(seed),
    botX: botX.id, botY: botY.id,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tiePrioritySeat: TIE_PRIORITY_SEAT },
    orders,
    playings: [first.rows, second.rows],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function flatRows(log) {
  return [...log.playings[0], ...log.playings[1]];
}
