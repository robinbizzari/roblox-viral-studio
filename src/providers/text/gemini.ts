// Gemini (offre gratuite possible) : actif seulement si GEMINI_API_KEY est défini dans .env.
import { CRITERIA } from "../../schemas/editorial.ts";
import { TERRITORIES } from "../../schemas/territories.ts";
import type { TextProvider } from "./types.ts";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const DIRECTIVE = `Tu es le directeur éditorial d'un studio d'histoires « Dans cette ville » en style blocs 3D pour TikTok (55 à 90 s).
Invente des histoires originales qui réutilisent un mécanisme narratif efficace sans copier d'histoire existante.
L'accroche doit faire réagir dans les 3 premières secondes : règle impossible, anomalie, paradoxe, injustice, situation inquiétante.
Chaque règle doit être cohérente, chaque retournement préparé par des indices, la fin doit récompenser le spectateur.
Humour possible, insultes possibles, mais aucun stéréotype sur une origine, une religion, un handicap ou une orientation.
Réponds uniquement en JSON valide, en français.`;

export async function callGemini(prompt: string, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY absent du fichier .env");
  const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: DIRECTIVE }] }, contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 1 } }),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status} : ${(await r.text()).slice(0, 300)}`);
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try { return JSON.parse(text); } catch { throw new Error(`Réponse Gemini non JSON : ${text.slice(0, 200)}`); }
}

export const gemini: TextProvider = {
  name: "gemini",
  ideas(brief, n, avoid) {
    return callGemini(`Génère ${n} concepts répartis entre ces territoires : ${TERRITORIES.join(" ; ")}.
Consigne : ${brief || "aucune"}.
Évite tout ce qui ressemble à : ${avoid.slice(0, 80).join(" | ") || "rien pour l'instant"}.
Note chaque concept honnêtement selon ces maximums : ${JSON.stringify(CRITERIA)}.
Format : {"ideas":[{"title","hook","territory"(une valeur exacte de la liste),"universe","rule","characters","conflict","structure","reveal","mechanic","scores":{${Object.keys(CRITERIA).map((k) => `"${k}"`).join(",")}}}]}`);
  },
  story(idea) {
    return callGemini(`Écris le scénario complet de ce concept pour une vidéo de 60 à 90 secondes : ${JSON.stringify(idea)}.
Format : {"title","hook","hooks":[3 accroches différentes],"rule","protagonist","problem","progression","reveal","conclusion",
"scenes":[{"scene_id","duration"(secondes),"location","characters":[],"action","camera","dialogue":[{"character","line"}],"narration","emotion","sound_effects":[],"transition","visual_prompt"}]}
La somme des durées doit être entre 55 et 90 s. Chaque scène fait avancer l'histoire.`);
  },
};
