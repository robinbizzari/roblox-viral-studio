// Exécute les rendus longs hors de la requête web (lancé en arrière-plan par l'interface, ou à la main).
//   npm run worker -- scene <production_id> <scene_id>
//   npm run worker -- missing <production_id>     → rend les scènes sans version réussie
//   npm run worker -- all <production_id>         → régénère toutes les scènes
//   npm run worker -- final <production_id>       → assemble + contrôle qualité
//   npm run worker -- full <production_id>        → scènes manquantes puis assemblage
//   npm run worker -- queue <id,id,...>            → enchaîne « full » sur plusieurs productions
//   npm run worker -- auto <idée_id> [fournisseur] → scénario + rendu + montage, sans intervention
import { openDb } from "../src/database/db.ts";
import { renderScene, missingScenes, assemble } from "../src/modules/production.ts";
import { getStory, produceFromIdea } from "../src/modules/editorial.ts";
import { getSettings } from "../src/modules/analytics.ts";
import { textProvider } from "../src/providers/text/index.ts";

const [cmd, p, s] = process.argv.slice(2);
let pid = Number(p);
const d = openDb();
const MAX_ATTEMPTS = Number(process.env.RVS_MAX_ATTEMPTS ?? getSettings(d).max_attempts); // jamais de relance infinie

async function scene(id: string) {
  for (let a = 1; a <= MAX_ATTEMPTS; a++) {
    try { await renderScene(d, pid, id); console.log(`scène ${id} : ok`); return; }
    catch (e) { console.error(`scène ${id} : échec (tentative ${a}/${MAX_ATTEMPTS}) — ${(e as Error).message.slice(0, 300)}`); }
  }
  throw new Error(`scène ${id} : abandon après ${MAX_ATTEMPTS} tentatives`);
}

async function full() {
  for (const id of missingScenes(d, pid)) await scene(id);
  const { qc } = await assemble(d, pid);
  console.log(`production ${pid} — rendu final : ${qc.ok ? "contrôle qualité OK" : "contrôle qualité en échec"}`);
  for (const c of qc.checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.name} — ${c.detail}`);
}

try {
  if (cmd === "queue") {
    for (const id of (p ?? "").split(",").map(Number).filter(Boolean)) {
      pid = id;
      try { await full(); } catch (e) { console.error(`production ${id} : ${(e as Error).message}`); } // une erreur n'arrête pas la file
    }
    process.exit(0);
  }
  if (cmd === "auto") {
    pid = await produceFromIdea(d, textProvider(s), Number(p));
    console.log(`idée ${p} → production ${pid}`);
    await full(); process.exit(0);
  }
  if (cmd === "scene" && s) await scene(s);
  else if (cmd === "missing" || cmd === "full") { for (const id of missingScenes(d, pid)) await scene(id); }
  else if (cmd === "all") { for (const sc of getStory(d, pid)?.story.scenes ?? []) await scene(sc.scene_id); }
  if (cmd === "final" || cmd === "full") { const { qc } = await assemble(d, pid); console.log(`rendu final : ${qc.ok ? "contrôle qualité OK" : "contrôle qualité en échec"}`); for (const c of qc.checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.name} — ${c.detail}`); }
  if (!["scene", "missing", "all", "final", "full", "queue", "auto"].includes(cmd ?? "")) { console.error("Usage : npm run worker -- scene <id> <scene_id> | missing <id> | all <id> | final <id> | full <id>"); process.exit(1); }
} catch (e) { console.error((e as Error).message); process.exit(1); }
