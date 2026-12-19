// Bibliothèque permanente de personnages (section 7) : un nom = une identité visuelle et une voix, réutilisées partout.
import type { DatabaseSync } from "node:sqlite";

export type Look = {
  skin: string; shirt: string; pants: string; hair: "short" | "side" | "long" | "bun" | "curly" | "bald"; haircol: string;
  hat?: "" | "top" | "cap" | "beret" | "police" | "chef"; outfit?: "" | "hoodie" | "suit" | "tie" | "track" | "apron" | "police";
  glasses?: boolean; mustache?: boolean; beard?: boolean; size?: number; seed?: number;
};
/** Piper (par défaut : les voix de la vidéo publiée) ou Kokoro. speed : Piper = étirement (plus grand = plus lent), Kokoro = vitesse. */
export type Voice = { engine?: "piper"; model: string; speaker?: number | null; speed: number } | { engine?: "kokoro"; blend: [string, number][]; speed: number };
export type Character = { id: number; name: string; description: string; look: Look; voice: Voice; created_at: string; uses?: number };

export const NARRATOR = "narrateur";
export const EXPRESSIONS = ["normal", "happy", "sad", "angry", "shock", "smug", "laugh", "evil"] as const;
export const HAIRS = ["short", "side", "long", "bun", "curly", "bald"] as const;
export const HATS = ["", "top", "cap", "beret", "police", "chef"] as const;
export const OUTFITS = ["", "hoodie", "suit", "tie", "track", "apron", "police"] as const;

// Voix Kokoro (locales, gratuites) : mélanges testés pour rester intelligibles en français.
// Voix par défaut : Piper, celles de la Partie 1 publiée (choix de Robin). Kokoro reste disponible.
export const VOICE_PRESETS: Record<string, Voice> = {
  "Garçon (narrateur)": { engine: "piper", model: "fr_FR-tom-medium", speed: 0.82 },
  "Homme grave": { engine: "piper", model: "fr_FR-upmc-medium", speaker: 1, speed: 0.95 },
  "Homme âgé": { engine: "piper", model: "fr_FR-upmc-medium", speaker: 1, speed: 1.2 },
  "Homme vif": { engine: "piper", model: "fr_FR-upmc-medium", speaker: 0, speed: 0.9 },
  "Homme posé": { engine: "piper", model: "fr_FR-tom-medium", speed: 0.95 },
  "Femme": { engine: "piper", model: "fr_FR-siwis-medium", speed: 0.85 },
  "Enfant": { engine: "piper", model: "fr_FR-siwis-medium", speed: 0.75 },
  "Homme (Kokoro)": { engine: "kokoro", blend: [["ff_siwis", 0.4], ["am_onyx", 0.6]], speed: 0.95 },
  "Femme (Kokoro)": { engine: "kokoro", blend: [["ff_siwis", 1]], speed: 1.05 },
};

const FEMALE = /\b(maman|m[eè]re|madame|mme|fille|s(oe|œ)ur|grand-m[eè]re|mamie|prof d'anglais|boulang[eè]re|reine|jade|lina|l[eé]a|emma|chlo[eé]|sarah|in[eè]s|mila|camille|manon|zo[eé]|julie|lucie|nina|clara|alice|ma[iï]a|lou)\b/i;
const CHILD = /\b(petit|petite|jade|enfant|b[eé]b[eé]|gamin|gamine)\b/i;
const OLD = /\b(m\.|monsieur|vieux|papi|grand-p[eè]re|proviseur|directeur|maire|juge)\b/i;

function hash(s: string) { let h = 2166136261; for (const ch of s.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

/** Look et voix déterministes à partir du nom : le même nom donne toujours le même personnage. */
export function defaultCharacter(name: string): { look: Look; voice: Voice } {
  const h = hash(name), pick = <T,>(a: readonly T[], k: number) => a[(h >>> k) % a.length];
  const female = FEMALE.test(name), child = CHILD.test(name), old = OLD.test(name);
  const look: Look = {
    skin: pick(["f2c9a0", "d9a273", "a8703f", "ffd9b8", "7a4a2a"], 1),
    shirt: pick(["ef6c00", "26a69a", "5c6bc0", "ec407a", "8d6e63", "fdd835", "7cb342", "29b6f6", "ab47bc", "3b7bf2"], 4),
    pants: pick(["2b2f45", "3e4a61", "263238", "4e342e", "5c6bc0"], 8),
    hair: female ? pick(["long", "bun", "curly"] as const, 11) : old ? pick(["bald", "short", "side"] as const, 11) : pick(["short", "side", "curly"] as const, 11),
    haircol: old ? pick(["9a9a9a", "cfcfcf", "5d4037"], 13) : pick(["1b1b1b", "3a2618", "6b3e1f", "e0b64a", "c0392b"], 13),
    outfit: old ? "suit" : pick(["", "hoodie", "", "tie"] as const, 15),
    mustache: old && !female && h % 3 === 0, glasses: h % 7 === 0, size: child ? 0.75 : 1, seed: h % 100,
  };
  const voice = VOICE_PRESETS[child ? "Enfant" : female ? "Femme" : old ? "Homme âgé" : pick(["Homme vif", "Homme posé", "Homme grave"], 17)];
  return { look, voice };
}

const row = (r: Record<string, unknown>): Character => ({ ...(r as Omit<Character, "look" | "voice">), look: JSON.parse(r.look as string), voice: JSON.parse(r.voice as string) });

export const listCharacters = (d: DatabaseSync) =>
  (d.prepare("SELECT c.*, count(u.project_id) uses FROM characters c LEFT JOIN character_usage u ON u.character_id = c.id GROUP BY c.id ORDER BY c.name").all() as Record<string, unknown>[]).map(row);
export const getCharacter = (d: DatabaseSync, name: string) => { const r = d.prepare("SELECT * FROM characters WHERE name = ?").get(name.trim()); return r ? row(r as never) : undefined; };

/** Renvoie le personnage, en le créant une fois pour toutes s'il n'existe pas encore. */
export function ensureCharacter(d: DatabaseSync, name: string, description = ""): Character {
  const existing = getCharacter(d, name);
  if (existing) return existing;
  const def = name.toLowerCase() === NARRATOR ? { look: defaultCharacter(name).look, voice: VOICE_PRESETS["Garçon (narrateur)"] } : defaultCharacter(name);
  d.prepare("INSERT INTO characters (name, description, look, voice) VALUES (?, ?, ?, ?)").run(name.trim(), description, JSON.stringify(def.look), JSON.stringify(def.voice));
  return getCharacter(d, name)!;
}

export function updateCharacter(d: DatabaseSync, id: number, p: { name?: string; description?: string; look?: Look; voice?: Voice }) {
  const cur = d.prepare("SELECT * FROM characters WHERE id = ?").get(id) as Record<string, string> | undefined;
  if (!cur) throw new Error("Personnage introuvable");
  if (p.name !== undefined && !p.name.trim()) throw new Error("Le nom est obligatoire");
  for (const k of ["skin", "shirt", "pants", "haircol"] as const) if (p.look && !/^[0-9a-f]{6}$/i.test(p.look[k])) throw new Error(`Couleur invalide (${k}) : 6 caractères hexadécimaux`);
  d.prepare("UPDATE characters SET name = ?, description = ?, look = ?, voice = ? WHERE id = ?")
    .run(p.name?.trim() ?? cur.name, p.description ?? cur.description, p.look ? JSON.stringify(p.look) : cur.look, p.voice ? JSON.stringify(p.voice) : cur.voice, id);
}

export function markUsage(d: DatabaseSync, characterId: number, projectId: number) {
  d.prepare("INSERT INTO character_usage (character_id, project_id) VALUES (?, ?) ON CONFLICT DO UPDATE SET used_at = datetime('now')").run(characterId, projectId);
}
