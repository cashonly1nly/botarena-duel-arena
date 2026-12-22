// bots.js — built-in deterministic bots and the bot interface.
// BOT INTERFACE: a bot is { id, name, blurb, bid(visibleState, rng) }.
// visibleState = { orderIndex, ordersTotal, ordersLeft, size, ceiling,
//   costPerUnit, cost, capacityLeft, seat } — only your own capacity is visible.
// bid() returns a whole-number bid, or null to pass. A bid counts only if
// cost < bid <= ceiling and capacityLeft >= size. rng() is a seeded
// deterministic random in [0,1): use it instead of Math.random() so the
// same seed always replays the same duel.

function clampBid(state, target) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(target)));
  return bid > state.cost && bid <= state.ceiling ? bid : null;
}

export const sprintBot = {
  id: "sprint", name: "Sprint", blurb: "Bids cost+1 to win volume, spends capacity fast.",
  bid(state) { return clampBid(state, state.cost + 1); },
};

export const margeBot = {
  id: "marge", name: "Marge", blurb: "Bids for margin: about 72% of the ceiling, passes on thin orders.",
  bid(state) {
    if (state.ceiling - state.cost < 4) return null;
    return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.72);
  },
};

export const taktikBot = {
  id: "taktik", name: "Taktik", blurb: "Adapts to capacity left vs orders left: cheap when rich, picky when scarce.",
  bid(state) { return taktikBid(state, 2); },
};

export function taktikBid(state, version) {
  if (state.capacityLeft < state.size) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom < 1) return null;
  // Expected future demand: ~3 units/order. Scarcity raises the price we demand.
  const demand = state.ordersLeft * 3;
  const scarcity = Math.min(1, demand / Math.max(1, state.capacityLeft * 2.2));
  const share = version === 2
    ? 0.25 + scarcity * 0.70          // v2: prices scarce capacity much harder late
    : 0.30 + scarcity * 0.42;         // v1
  const perUnit = headroom / state.size;
  if (version === 2 && state.capacityLeft <= 6 && perUnit < 1.6 && state.ordersLeft > 4) return null;
  if (version === 1 && state.capacityLeft <= 4 && perUnit < 1.2 && state.ordersLeft > 3) return null;
  return clampBid(state, state.cost + headroom * share);
}

export const zufallFixBot = {
  id: "zufall-fix", name: "Zufall-fix", blurb: "Seeded pseudo-random bid between cost+1 and ceiling. Same seed, same bids.",
  bid(state, rng) {
    if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
    if (rng() < 0.12) return null;
    return state.cost + 1 + Math.floor(rng() * (state.ceiling - state.cost));
  },
};

export const sniperBot = {
  id: "sniper", name: "Sniper", blurb: "Only fires when profit per unit is high; hoards capacity for fat orders.",
  bid(state) {
    const headroom = state.ceiling - state.cost;
    if (headroom / state.size < 2.2) return null;
    return clampBid(state, state.cost + headroom * 0.45);
  },
};

export const anchorBot = {
  id: "anchor", name: "Anchor", blurb: "Steady mid-price: cost + 2 per unit, capped by the ceiling.",
  bid(state) { return clampBid(state, state.cost + 2 * state.size); },
};

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, sniperBot, anchorBot];

export function botById(id) {
  return BUILT_IN_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0];
}

// Versioned variants for the version-comparison screen: same family, tuned constants.
export const BOT_VERSIONS = [
  { id: "taktik-v1", family: "Taktik", label: "Taktik v1", bid: (s, r) => taktikBid(s, 1) },
  { id: "taktik-v2", family: "Taktik", label: "Taktik v2", bid: (s, r) => taktikBid(s, 2) },
  { id: "marge-v1", family: "Marge", label: "Marge v1 (72%)", bid: (s) => (s.ceiling - s.cost < 4 ? null : clampBid(s, s.cost + (s.ceiling - s.cost) * 0.72)) },
  { id: "marge-v2", family: "Marge", label: "Marge v2 (55%)", bid: (s) => (s.ceiling - s.cost < 3 ? null : clampBid(s, s.cost + (s.ceiling - s.cost) * 0.55)) },
  { id: "sprint-v1", family: "Sprint", label: "Sprint v1 (cost+1)", bid: (s) => clampBid(s, s.cost + 1) },
  { id: "sprint-v2", family: "Sprint", label: "Sprint v2 (cost+2, saves 5u)", bid: (s) => (s.capacityLeft <= 5 && s.ordersLeft > 6 && s.ceiling - s.cost < 6 ? null : clampBid(s, s.cost + 2)) },
];

export function versionById(id) {
  const v = BOT_VERSIONS.find((b) => b.id === id) || BOT_VERSIONS[0];
  return { id: v.id, name: v.label, blurb: v.family + " version", bid: v.bid };
}
