"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { ensureCharacter, getCharacter, updateCharacter, VOICE_PRESETS, HAIRS, HATS, OUTFITS, type Look } from "@/modules/characters";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const oneOf = <T extends string>(v: string, list: readonly T[], k: string): T => { if (!(list as readonly string[]).includes(v)) throw new Error(`Valeur invalide (${k})`); return v as T; };

export async function saveCharacterAction(id: number, f: FormData) {
  try {
    const cur = db().prepare("SELECT look, voice FROM characters WHERE id = ?").get(id) as { look: string; voice: string } | undefined;
    if (!cur) throw new Error("Personnage introuvable");
    const old = JSON.parse(cur.look) as Look;
    const look: Look = {
      ...old, skin: str(f, "skin").slice(1), shirt: str(f, "shirt").slice(1), pants: str(f, "pants").slice(1), haircol: str(f, "haircol").slice(1),
      hair: oneOf(str(f, "hair"), HAIRS, "coiffure"), hat: oneOf(str(f, "hat"), HATS, "chapeau"), outfit: oneOf(str(f, "outfit"), OUTFITS, "tenue"),
      glasses: f.has("glasses"), mustache: f.has("mustache"), beard: f.has("beard"), size: Math.min(1.4, Math.max(0.5, Number(str(f, "size")) || 1)),
    };
    const v = str(f, "voice");
    updateCharacter(db(), id, { name: str(f, "name"), description: str(f, "description"), look, voice: VOICE_PRESETS[v] ?? JSON.parse(cur.voice) });
  } catch (e) { redirect(`/library?err=${encodeURIComponent((e as Error).message)}`); }
  revalidatePath("/library"); redirect("/library");
}

export async function createCharacterAction(f: FormData) {
  const name = str(f, "name").trim();
  if (!name) redirect(`/library?err=${encodeURIComponent("Le nom est obligatoire")}`);
  if (getCharacter(db(), name)) redirect(`/library?err=${encodeURIComponent(`« ${name} » existe déjà`)}`);
  ensureCharacter(db(), name, str(f, "description"));
  revalidatePath("/library"); redirect("/library");
}
