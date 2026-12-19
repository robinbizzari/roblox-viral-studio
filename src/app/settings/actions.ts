"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { saveSettings } from "@/modules/analytics";

export async function saveSettingsAction(f: FormData) {
  try { saveSettings(db(), Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]))); }
  catch (e) { redirect(`/settings?err=${encodeURIComponent((e as Error).message)}`); }
  revalidatePath("/settings"); redirect("/settings?ok=1");
}
