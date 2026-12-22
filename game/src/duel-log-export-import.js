// duel-log-export-import.js — JSON export and import of a full duel log.
// exportDuelLogJson(log) -> string; importDuelLogJson(text) -> { log } or { error }.
// Import re-checks the log hash, so a tampered or truncated log is rejected
// instead of silently replaying wrong numbers.
import { hashDuelLog } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    return { error: "Not valid JSON." };
  }
  if (!log || log.format !== "botarena-duel-log/v1") {
    return { error: "Missing format \"botarena-duel-log/v1\"." };
  }
  if (!Array.isArray(log.orders) || log.orders.length !== 30) {
    return { error: "A duel log holds exactly 30 orders." };
  }
  if (!Array.isArray(log.playings) || log.playings.length !== 2 ||
      log.playings.some((p) => !Array.isArray(p) || p.length !== 30)) {
    return { error: "A duel log holds two playings of 30 orders each." };
  }
  const recomputed = hashDuelLog(log);
  if (log.hash !== recomputed) {
    return { error: `Hash mismatch: log says ${log.hash}, contents hash to ${recomputed}.` };
  }
  return { log };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-${log.botX}-vs-${log.botY}-seed-${log.seed}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
