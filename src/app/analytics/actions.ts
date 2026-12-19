"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { addPublication, addSnapshot } from "@/modules/analytics";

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
