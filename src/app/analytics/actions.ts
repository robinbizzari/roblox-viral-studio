"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { addPublication, addSnapshot, importStatsCsv } from "@/modules/analytics";
import { parseCsv } from "@/modules/editorial";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function addPublicationAction(f: FormData) {
  try { addPublication(db(), { project_id: Number(str(f, "project_id")) || null, url: str(f, "url"), published_at: str(f, "published_at"), hook_type: str(f, "hook_type") }); }
  catch (e) { redirect(`/analytics?err=${encodeURIComponent(/UNIQUE/.test(String(e)) ? "Cette URL est déjà enregistrée" : (e as Error).message)}`); }
  revalidatePath("/", "layout"); redirect("/analytics");
}

export async function addSnapshotAction(f: FormData) {
  try { addSnapshot(db(), Number(str(f, "pub")), str(f, "checkpoint"), Object.fromEntries(f.entries())); }
  catch (e) { redirect(`/analytics?err=${encodeURIComponent((e as Error).message)}`); }
  revalidatePath("/", "layout"); redirect("/analytics");
}

export async function importStatsAction(f: FormData) {
  const file = f.get("csv");
  if (!(file instanceof File) || !file.size) redirect(`/analytics?err=${encodeURIComponent("Choisis un fichier CSV")}`);
  const r = importStatsCsv(db(), await (file as File).text(), parseCsv);
  revalidatePath("/", "layout");
  redirect(r.errors.length ? `/analytics?err=${encodeURIComponent(`${r.ok} relevés importés, ${r.errors.length} erreurs : ${r.errors.slice(0, 3).join(" ; ")}`)}` : "/analytics");
}
