import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, createProject } from "../src/database/db.ts";
import { ensureCharacter, getCharacter, updateCharacter, defaultCharacter, listCharacters, markUsage } from "../src/modules/characters.ts";
import { sceneLines, validateScene, chosenRender, missingScenes, isBusy, recoverStale, assemble } from "../src/modules/production.ts";
import { saveStory } from "../src/modules/editorial.ts";

const scene = (id: string, extra = {}) => ({ scene_id: id, duration: 5, location: "rue", characters: ["Sam"], action: "a", camera: "plan moyen", dialogue: [], narration: "Bonjour.", emotion: "joie", sound_effects: [], transition: "coupe franche", visual_prompt: "v", ...extra });
const story = (scenes: object[]) => ({ title: "T", hook: "h", hooks: ["a", "b", "c"], rule: "r", protagonist: "p", problem: "x", progression: "y", reveal: "z", conclusion: "c", scenes });

test("personnages : identité stable, créés une seule fois, modifiables", () => {
  const d = openDb(":memory:");
  assert.deepEqual(defaultCharacter("Jade"), defaultCharacter("Jade"), "même nom → même personnage");
  assert.equal((defaultCharacter("Maman").voice as { model: string }).model, "fr_FR-siwis-medium", "voix féminine pour Maman");
  assert.equal(defaultCharacter("la petite Jade").look.size, 0.75);
  const a = ensureCharacter(d, "Sam"), b = ensureCharacter(d, "sam");
  assert.equal(a.id, b.id, "insensible à la casse, pas de doublon");
  updateCharacter(d, a.id, { look: { ...a.look, shirt: "ff0000" } });
  assert.equal(getCharacter(d, "Sam")!.look.shirt, "ff0000");
  assert.throws(() => updateCharacter(d, a.id, { look: { ...a.look, skin: "rouge" } }), /Couleur invalide/);
  const pid = createProject(d, { title: "P" }); markUsage(d, a.id, pid); markUsage(d, a.id, pid);
  assert.equal(listCharacters(d)[0].uses, 1);
});

test("répliques : narration puis dialogues, le narrateur peut s'intercaler", () => {
  const l = sceneLines(scene("s1", { narration: "Intro.", dialogue: [{ character: "Prof", line: "Bla." }, { character: "Narrateur", line: "Menteur." }] }) as never);
  assert.deepEqual(l.map((x) => x.who), ["narrateur", "Prof", "narrateur"]);
});

test("versions de scènes : choix, validation, scènes manquantes, verrou", async () => {
  const d = openDb(":memory:");
  const pid = createProject(d, { title: "P" });
  saveStory(d, pid, story([scene("s1"), scene("s2")]));
  assert.deepEqual(missingScenes(d, pid), ["s1", "s2"]);
  const ins = d.prepare("INSERT INTO scene_renders (project_id, scene_id, version, status, clip_path) VALUES (?, ?, ?, ?, ?)");
  const v1 = Number(ins.run(pid, "s1", 1, "ok", "a.mp4").lastInsertRowid);
  ins.run(pid, "s1", 2, "ok", "b.mp4");
  const v3 = Number(ins.run(pid, "s1", 3, "echec", null).lastInsertRowid);
  assert.equal(chosenRender(d, pid, "s1")!.version, 2, "par défaut : la plus récente réussie");
  validateScene(d, v1);
  assert.equal(chosenRender(d, pid, "s1")!.version, 1, "la version validée l'emporte");
  assert.throws(() => validateScene(d, v3), /réussie/);
  assert.deepEqual(missingScenes(d, pid), ["s2"]);
  await assert.rejects(assemble(d, pid), /Scènes à rendre d'abord : s2/);
  ins.run(pid, "s2", 1, "en_cours", null);
  assert.equal(isBusy(d, pid), true);
  d.prepare("UPDATE scene_renders SET created_at = datetime('now', '-2 hours') WHERE status = 'en_cours'").run();
  recoverStale(d);
  assert.equal(isBusy(d, pid), false, "une tâche bloquée depuis longtemps est remise en échec");
});
