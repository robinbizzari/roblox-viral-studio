"use server";
import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { isBusy, validateScene } from "@/modules/production";

const CMDS = new Set(["scene", "missing", "all", "final", "full"]);

/** Lance le rendu en arrière-plan (processus détaché) : la page reste utilisable et se rafraîchit seule. */
export async function startWorker(pid: number, cmd: string, sceneId?: string) {
  if (!CMDS.has(cmd)) throw new Error("Commande inconnue");
  if (sceneId !== undefined && !/^[\w-]{1,40}$/.test(sceneId)) throw new Error("scene_id invalide");
  if (isBusy(db(), pid)) redirect(`/production/${pid}?err=${encodeURIComponent("Un rendu est déjà en cours pour cette production.")}`);
  const dir = resolve(process.cwd(), "storage", "projects", String(pid)); mkdirSync(dir, { recursive: true });
  const log = openSync(resolve(dir, "worker.log"), "a");
  const args = ["--experimental-strip-types", "--no-warnings", resolve(process.cwd(), "scripts/worker.ts"), cmd, String(pid), ...(sceneId ? [sceneId] : [])];
  spawn(process.execPath, args, { cwd: process.cwd(), detached: true, stdio: ["ignore", log, log], env: process.env }).unref();
  await new Promise((r) => setTimeout(r, 600)); // laisse le temps au worker d'inscrire sa tâche « en cours »
  revalidatePath(`/production/${pid}`);
  redirect(`/production/${pid}#rendu`);
}

export async function validateAction(pid: number, renderId: number) {
  try { validateScene(db(), renderId); } catch (e) { redirect(`/production/${pid}?err=${encodeURIComponent((e as Error).message)}`); }
  revalidatePath(`/production/${pid}`);
  redirect(`/production/${pid}#rendu`);
}
