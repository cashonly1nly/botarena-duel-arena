// leaderboard-and-compare.js — round-robin leaderboard and version comparison,
// both computed live from runDuel() on fixed seed sets (deterministic).
import { runDuel, flatRows } from "./duel-engine.js";
import { BUILT_IN_BOTS, versionById, botById } from "./bots.js";

export const LEAGUE_SEEDS = ["11", "42", "97"];

export function computeLeaderboard() {
  const table = new Map(BUILT_IN_BOTS.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, ordersWon: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      // Each pair, both seat orders: A-vs-B and B-vs-A fixtures on the league seeds.
      // (Inside every duel the 30 orders are also played twice with seats swapped.)
      for (const [x, y] of [[BUILT_IN_BOTS[i], BUILT_IN_BOTS[j]], [BUILT_IN_BOTS[j], BUILT_IN_BOTS[i]]]) {
        for (const seed of LEAGUE_SEEDS) {
          const log = runDuel(x, y, seed);
          fixtures.push({ x: x.id, y: y.id, seed, totalX: log.totals[x.id], totalY: log.totals[y.id], winner: log.winner, hash: log.hash });
          const tx = table.get(x.id), ty = table.get(y.id);
          tx.played++; ty.played++;
          tx.scoreSum += log.totals[x.id]; ty.scoreSum += log.totals[y.id];
          for (const row of flatRows(log)) {
            if (row.winnerBot === x.id) tx.ordersWon++;
            if (row.winnerBot === y.id) ty.ordersWon++;
          }
          if (log.winner === x.id) { tx.wins++; ty.losses++; tx.points += 3; }
          else if (log.winner === y.id) { ty.wins++; tx.losses++; ty.points += 3; }
          else { tx.draws++; ty.draws++; tx.points += 1; ty.points += 1; }
        }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.scoreSum / r.played }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.bot.name.localeCompare(b.bot.name));
  return { rows, fixtures };
}

export const COMPARE_SEEDS = ["7", "42", "123"];
export const COMPARE_OPPONENTS = ["sprint", "marge", "sniper"];

export function compareVersions(versionXId, versionYId) {
  const vx = versionById(versionXId);
  const vy = versionById(versionYId);
  const perOpponent = [];
  const changedOrders = [];
  let sumX = 0, sumY = 0, duels = 0;
  for (const oppId of COMPARE_OPPONENTS) {
    const opp = botById(oppId);
    let ox = 0, oy = 0;
    for (const seed of COMPARE_SEEDS) {
      const logX = runDuel(vx, opp, seed);
      const logY = runDuel(vy, opp, seed);
      ox += logX.totals[vx.id]; oy += logY.totals[vy.id];
      sumX += logX.totals[vx.id]; sumY += logY.totals[vy.id]; duels++;
      const rowsX = flatRows(logX), rowsY = flatRows(logY);
      for (let k = 0; k < rowsX.length; k++) {
        const a = rowsX[k], b = rowsY[k];
        // The version bot sits in Seat A in playing 1 and Seat B in playing 2.
        const bidX = a.playing === 1 ? a.bidA : a.bidB;
        const bidY = b.playing === 1 ? b.bidA : b.bidB;
        const wonX = a.winnerBot === vx.id, wonY = b.winnerBot === vy.id;
        if (wonX !== wonY || (wonX && a.profit !== b.profit)) {
          changedOrders.push({
            opponent: opp.name, seed, playing: a.playing, orderIndex: a.orderIndex,
            size: a.size, ceiling: a.ceiling,
            bidX, bidY, resultX: wonX ? `won +${a.profit}` : "lost/none",
            resultY: wonY ? `won +${b.profit}` : "lost/none",
          });
        }
      }
    }
    perOpponent.push({ opponent: opp, avgX: ox / COMPARE_SEEDS.length, avgY: oy / COMPARE_SEEDS.length });
  }
  return {
    vx, vy, perOpponent, changedOrders,
    avgX: sumX / duels, avgY: sumY / duels, delta: sumY / duels - sumX / duels, duels,
  };
}
