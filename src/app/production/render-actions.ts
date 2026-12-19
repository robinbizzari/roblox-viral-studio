"use server";
import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { isBusy, validateScene } from "@/modules/production";
import { getSettings } from "@/modules/analytics";

const CMDS = new Set(["scene", "missing", "all", "final", "full", "queue", "auto"]);

function running() {
  const n = (t: string) => (db().prepare(`SELECT count(DISTINCT project_id) n FROM ${t} WHERE status = 'en_cours'`).get() as { n: number }).n;
  return n("scene_renders") + n("final_renders");
}

/** Lance le travail dans un processus détaché (la page reste utilisable). Respecte la limite de générations simultanées. */
function spawnWorker(args: string[], logDir: string) {
  if (running() >= Number(getSettings(db()).max_parallel)) throw new Error("Limite de générations simultanées atteinte (voir Paramètres).");
  mkdirSync(logDir, { recursive: true });
  const log = openSync(resolve(logDir, "worker.log"), "a");
  spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", resolve(process.cwd(), "scripts/worker.ts"), ...args], { cwd: process.cwd(), detached: true, windowsHide: true, stdio: ["ignore", log, log], env: process.env }).unref();
}

/** Lance le rendu en arrière-plan : la page se rafraîchit seule. */
export async function startWorker(pid: number, cmd: string, sceneId?: string) {
  if (!CMDS.has(cmd)) throw new Error("Commande inconnue");
  if (sceneId !== undefined && !/^[\w-]{1,40}$/.test(sceneId)) throw new Error("scene_id invalide");
  if (isBusy(db(), pid)) redirect(`/production/${pid}?err=${encodeURIComponent("Un rendu est déjà en cours pour cette production.")}`);
  const dir = resolve(process.cwd(), "storage", "projects", String(pid));
  try { spawnWorker([cmd, String(pid), ...(sceneId ? [sceneId] : [])], dir); }
  catch (e) { redirect(`/production/${pid}?err=${encodeURIComponent((e as Error).message)}`); }
  await new Promise((r) => setTimeout(r, 600)); // laisse le temps au worker d'inscrire sa tâche « en cours »
  revalidatePath(`/production/${pid}`);
  redirect(`/production/${pid}#rendu`);
}

export async function validateAction(pid: number, renderId: number) {
  try { validateScene(db(), renderId); } catch (e) { redirect(`/production/${pid}?err=${encodeURIComponent((e as Error).message)}`); }
  revalidatePath(`/production/${pid}`);
  redirect(`/production/${pid}#rendu`);
}

/** Plusieurs productions à la suite (ex. sélection dans la liste). */
export async function queueAction(f: FormData) {
  const ids = f.getAll("pid").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) redirect(`/production?err=${encodeURIComponent("Coche au moins une production")}`);
  try { spawnWorker(["queue", ids.join(",")], resolve(process.cwd(), "storage", "queue")); }
  catch (e) { redirect(`/production?err=${encodeURIComponent((e as Error).message)}`); }
  await new Promise((r) => setTimeout(r, 600));
  redirect(`/production?ok=${encodeURIComponent(`${ids.length} production(s) lancée(s) à la suite`)}`);
}

/** Idée → scénario → rendu → montage, sans intervention. */
export async function autoAction(ideaId: number, f: FormData) {
  try { spawnWorker(["auto", String(ideaId), String(f.get("provider") ?? "")], resolve(process.cwd(), "storage", "queue")); }
  catch (e) { redirect(`/ideas?err=${encodeURIComponent((e as Error).message)}`); }
  await new Promise((r) => setTimeout(r, 1500));
  redirect(`/production?ok=${encodeURIComponent("Production automatique lancée")}`);
}
