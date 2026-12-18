// Usage : npm run import -- <fichier.mp4> "<titre>" [territoire]
// Enregistre une vidéo déjà rendue comme production terminée.
import { copyFileSync, mkdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { openDb, createProject, updateProject } from "../src/database/db.ts";

const [file, title, territory = ""] = process.argv.slice(2);
if (!file || !title) { console.error('Usage : npm run import -- <fichier.mp4> "<titre>" [territoire]'); process.exit(1); }
const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
if (!(dur > 0)) throw new Error("Vidéo illisible : durée introuvable");
const name = basename(file);
mkdirSync(resolve("storage/exports"), { recursive: true });
if (resolve(file) !== resolve("storage/exports", name)) copyFileSync(file, resolve("storage/exports", name));
const d = openDb();
const id = createProject(d, { title, territory });
updateProject(d, id, { status: "terminee", export_path: `exports/${name}`, duration_s: dur });
console.log(`Production #${id} importée (${dur.toFixed(1)} s)`);
