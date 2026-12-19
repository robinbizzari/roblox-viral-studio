// Point d'entrée pour Claude Code (ou toute IA) : importer des idées et des scénarios écrits hors de l'appli.
//   npm run claude -- ideas  <lot.json> ["consigne"]        → lot noté, doublons écartés, affiche le top 3
//   npm run claude -- story  <idée_id> <scenario.json>      → crée la production avec son découpage
//   npm run claude -- attach <production_id> <scenario.json> → remplace le scénario d'une production
//   npm run claude -- list                                   → idées disponibles
import { readFileSync } from "node:fs";
import { openDb } from "../src/database/db.ts";
import { saveIdeaBatch, topIdeas, listIdeas, productionFromStory, saveStory } from "../src/modules/editorial.ts";

const [cmd, a, b] = process.argv.slice(2);
const d = openDb();
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
if (cmd === "ideas" && a) {
  const id = saveIdeaBatch(d, "claude-code", b ?? "", json(a));
  const rows = listIdeas(d, id);
  console.log(`Lot #${id} : ${rows.length} idées, ${rows.filter((r) => r.status === "trop_proche").length} écartées comme trop proches.`);
  for (const r of topIdeas(d, id)) console.log(`  #${r.id}  ${r.total}/100  ${r.idea.title}`);
} else if (cmd === "story" && a && b) {
  console.log(`Production #${productionFromStory(d, Number(a), json(b))} créée.`);
} else if (cmd === "attach" && a && b) {
  const s = saveStory(d, Number(a), json(b)); console.log(`Scénario enregistré : ${s.scenes.length} scènes.`);
} else if (cmd === "list") {
  for (const r of listIdeas(d).filter((r) => r.status === "nouvelle")) console.log(`#${r.id}  ${r.total}/100  ${r.idea.title}`);
} else { console.error("Usage : npm run claude -- ideas <lot.json> | story <idée_id> <scenario.json> | attach <production_id> <scenario.json> | list"); process.exit(1); }
