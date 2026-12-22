// BotArena entrypoint (Node 22, standard library only).
// Copies game/ (the static BotArena app: index.html + ES modules, no build
// step, no network) and screenshots/ beside this file into /output, then
// writes /output/dossier.json with make.fun's vendored buildDossier,
// unchanged, under the gate's caps. Both grader runs write the same bytes:
// the copy is verbatim and buildDossier is deterministic.
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
// In the grader this is /output; MAKEFUN_OUTPUT_DIR stands in for local runs.
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`BotArena dossier written to ${join(out, "dossier.json")} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error("buildDossier refused this entry: " + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
