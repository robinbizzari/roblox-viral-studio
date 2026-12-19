// Phases 3-4 : voix, rendu scène par scène, assemblage, contrôle qualité. Le moteur de rendu est en Python (engine/).
import type { DatabaseSync } from "node:sqlite";
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { promisify } from "node:util";
import { getStory, saveStory } from "./editorial.ts";
import { ensureCharacter, markUsage, NARRATOR } from "./characters.ts";
import { getProject, updateProject } from "../database/db.ts";
import type { Scene } from "../schemas/editorial.ts";

const run = promisify(execFile);
const ROOT = process.cwd();
const STORAGE = resolve(ROOT, "storage");
const ENGINE = resolve(ROOT, "engine");
const VENV = [resolve(ROOT, ".venv/bin/python"), resolve(ROOT, ".venv/Scripts/python.exe")].find((p) => existsSync(p)); // Mac/Linux, Windows
const PY = process.env.RVS_PYTHON ?? VENV ?? (process.platform === "win32" ? "python" : "python3");
const rel = (p: string) => relative(STORAGE, p);

export type SceneRender = { id: number; project_id: number; scene_id: string; version: number; status: "en_cours" | "ok" | "echec"; clip_path: string | null; duration_s: number | null; error: string | null; validated: number; created_at: string };
export type FinalRender = { id: number; version: number; status: "en_cours" | "ok" | "echec"; path: string | null; srt_path: string | null; qc: string | null; error: string | null; created_at: string };
export type QC = { ok: boolean; checks: { name: string; ok: boolean; detail: string }[] };

async function py(script: string, job: object, dir: string) {
  const jp = join(dir, `${script.replace(".py", "")}-job.json`); writeFileSync(jp, JSON.stringify(job));
  // ponytail: 20 min max par appel ; un rendu ne tourne jamais indéfiniment
  let stdout: string;
  try {
    ({ stdout } = await run(PY, [join(ENGINE, script), jp], { cwd: ENGINE, timeout: 20 * 60_000, maxBuffer: 16 << 20, env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" } }));
  } catch (e) {
    // on remonte la vraie erreur Python (dernières lignes), pas seulement « Command failed »
    const err = e as Error & { stderr?: string };
    throw new Error(`${script} : ${(err.stderr || err.message).trim().split("\n").slice(-6).join(" | ")}`);
  }
  return JSON.parse(stdout.trim().split("\n").pop()!);
}

/** Les répliques d'une scène dans l'ordre : narration d'abord, puis dialogues (le personnage « narrateur » s'y intercale). */
export function sceneLines(sc: Scene) {
  const out: { who: string; text: string }[] = [];
  if (sc.narration.trim()) out.push({ who: NARRATOR, text: sc.narration.trim() });
  for (const l of sc.dialogue) out.push({ who: l.character.toLowerCase() === NARRATOR ? NARRATOR : l.character, text: l.line });
  return out;
}

export const listSceneRenders = (d: DatabaseSync, pid: number) => d.prepare("SELECT * FROM scene_renders WHERE project_id = ? ORDER BY scene_id, version DESC").all(pid) as SceneRender[];
export const listFinalRenders = (d: DatabaseSync, pid: number) => d.prepare("SELECT * FROM final_renders WHERE project_id = ? ORDER BY version DESC").all(pid) as FinalRender[];

/** Version retenue pour l'assemblage : la version validée, sinon la plus récente réussie. */
export function chosenRender(d: DatabaseSync, pid: number, sceneId: string) {
  const ok = listSceneRenders(d, pid).filter((r) => r.scene_id === sceneId && r.status === "ok");
  return ok.find((r) => r.validated) ?? ok[0];
}

export function isBusy(d: DatabaseSync, pid: number) {
  const n = (sql: string) => (d.prepare(sql).get(pid) as { n: number }).n;
  return n("SELECT count(*) n FROM scene_renders WHERE project_id = ? AND status = 'en_cours'") + n("SELECT count(*) n FROM final_renders WHERE project_id = ? AND status = 'en_cours'") > 0;
}

/** Remet en échec les tâches restées « en cours » après un arrêt brutal (sinon elles bloqueraient la production). */
export function recoverStale(d: DatabaseSync, minutes = 30) {
  d.prepare(`UPDATE scene_renders SET status = 'echec', error = 'interrompu' WHERE status = 'en_cours' AND created_at < datetime('now', ?)`).run(`-${minutes} minutes`);
  d.prepare(`UPDATE final_renders SET status = 'echec', error = 'interrompu' WHERE status = 'en_cours' AND created_at < datetime('now', ?)`).run(`-${minutes} minutes`);
}

/** Génère voix + clip d'une scène. Nouvelle version à chaque appel, l'historique est conservé. */
export async function renderScene(d: DatabaseSync, pid: number, sceneId: string) {
  const st = getStory(d, pid);
  if (!st) throw new Error("Cette production n'a pas de scénario");
  const sc = st.story.scenes.find((s) => s.scene_id === sceneId);
  if (!sc) throw new Error(`Scène inconnue : ${sceneId}`);
  const version = ((d.prepare("SELECT max(version) v FROM scene_renders WHERE project_id = ? AND scene_id = ?").get(pid, sceneId) as { v: number | null }).v ?? 0) + 1;
  const rid = Number(d.prepare("INSERT INTO scene_renders (project_id, scene_id, version, status) VALUES (?, ?, ?, 'en_cours')").run(pid, sceneId, version).lastInsertRowid);
  const dir = resolve(STORAGE, "projects", String(pid), "scenes", sceneId); mkdirSync(dir, { recursive: true });
  try {
    const lines = sceneLines(sc);
    const names = [...new Set([...sc.characters, ...lines.map((l) => l.who)])];
    const cast = Object.fromEntries(names.map((n) => { const c = ensureCharacter(d, n); if (n.toLowerCase() !== NARRATOR) markUsage(d, c.id, pid); return [n, c]; }));
    const t0 = Date.now();
    const tts = await py("tts.py", { outdir: join(dir, "voix"), lines: lines.map((l, i) => ({ id: `l${i}`, text: l.text, voice: cast[l.who].voice })) }, dir);
    const clip = join(dir, `v${version}.mp4`);
    const out = await py("render_scene.py", {
      scene: sc, cast: Object.fromEntries(Object.entries(cast).filter(([n]) => n.toLowerCase() !== NARRATOR).map(([n, c]) => [n, c.look])),
      audio: lines.map((l, i) => ({ who: l.who, text: l.text, wav: join(dir, "voix", `l${i}.wav`), dur: tts.durations[`l${i}`] })),
      out: clip, srt: join(dir, `v${version}.srt`), meta: join(dir, `v${version}.json`),
    }, dir);
    d.prepare("UPDATE scene_renders SET status = 'ok', clip_path = ?, srt_path = ?, duration_s = ?, meta = ? WHERE id = ?")
      .run(rel(clip), rel(join(dir, `v${version}.srt`)), out.duration, JSON.stringify(out), rid);
    // coûts (section 14) : tout est local, donc 0 €, mais on garde la trace de chaque génération
    d.prepare("INSERT INTO costs (project_id, provider, kind, quantity, estimated_eur, actual_eur, request_id) VALUES (?, 'voix locales (Piper/Kokoro)', 'voix', ?, 0, 0, ?), (?, 'moteur blocs (local)', 'scène', ?, 0, 0, ?)")
      .run(pid, lines.length, `r${rid}`, pid, out.duration, `r${rid}-${Date.now() - t0}ms`);
    // synchronisation : la durée de la scène suit l'audio réel
    const fresh = getStory(d, pid)!;
    saveStory(d, pid, { ...fresh.story, scenes: fresh.story.scenes.map((s) => (s.scene_id === sceneId ? { ...s, duration: Math.round(out.duration * 10) / 10 } : s)) }, fresh.idea_id);
    if (getProject(d, pid)!.status === "ecriture") updateProject(d, pid, { status: "production" });
    return rid;
  } catch (e) {
    const err = e as Error & { stderr?: string };
    d.prepare("UPDATE scene_renders SET status = 'echec', error = ? WHERE id = ?").run((err.stderr || err.message).slice(-2000), rid);
    throw e;
  }
}

export function validateScene(d: DatabaseSync, renderId: number) {
  const r = d.prepare("SELECT * FROM scene_renders WHERE id = ?").get(renderId) as SceneRender | undefined;
  if (!r || r.status !== "ok") throw new Error("Seule une version réussie peut être validée");
  d.prepare("UPDATE scene_renders SET validated = (id = ?) WHERE project_id = ? AND scene_id = ?").run(renderId, r.project_id, r.scene_id);
}

/** Scènes sans version réussie. */
export function missingScenes(d: DatabaseSync, pid: number) {
  const st = getStory(d, pid);
  return st ? st.story.scenes.filter((s) => !chosenRender(d, pid, s.scene_id)).map((s) => s.scene_id) : [];
}

/** Assemble les versions retenues. La production n'est marquée terminée que si le contrôle qualité passe. */
export async function assemble(d: DatabaseSync, pid: number) {
  const st = getStory(d, pid);
  if (!st) throw new Error("Pas de scénario");
  const miss = missingScenes(d, pid);
  if (miss.length) throw new Error(`Scènes à rendre d'abord : ${miss.join(", ")}`);
  const version = ((d.prepare("SELECT max(version) v FROM final_renders WHERE project_id = ?").get(pid) as { v: number | null }).v ?? 0) + 1;
  const fid = Number(d.prepare("INSERT INTO final_renders (project_id, version, status) VALUES (?, ?, 'en_cours')").run(pid, version).lastInsertRowid);
  const dir = resolve(STORAGE, "exports"); mkdirSync(dir, { recursive: true });
  const out = join(dir, `production-${pid}-v${version}.mp4`), srt = out.replace(/\.mp4$/, ".srt");
  try {
    const clips = st.story.scenes.map((s) => { const r = chosenRender(d, pid, s.scene_id)!; return { mp4: resolve(STORAGE, r.clip_path!), srt: resolve(STORAGE, r.clip_path!.replace(/\.mp4$/, ".srt")) }; });
    const fades = st.story.scenes.filter((s) => /fondu/i.test(s.transition)).length;
    const qc = (await py("assemble.py", { clips, out, srt, qc: true, music: true, expect_black: 0.6 + fades * 0.9 }, resolve(STORAGE, "projects", String(pid)))) as QC;
    if (!existsSync(out)) throw new Error("L'export n'a pas produit de fichier");
    d.prepare("UPDATE final_renders SET status = ?, path = ?, srt_path = ?, qc = ? WHERE id = ?").run(qc.ok ? "ok" : "echec", rel(out), rel(srt), JSON.stringify(qc), fid);
    const dur = Number(/\(attendu ([\d.]+) s\)/.exec(qc.checks.find((c) => c.name === "Durée correcte")?.detail ?? "")?.[1] ?? 0) || null;
    updateProject(d, pid, qc.ok ? { status: "terminee", export_path: rel(out), duration_s: dur } : { status: "montage" });
    return { fid, qc };
  } catch (e) {
    const err = e as Error & { stderr?: string };
    d.prepare("UPDATE final_renders SET status = 'echec', error = ? WHERE id = ?").run((err.stderr || err.message).slice(-2000), fid);
    throw e;
  }
}
