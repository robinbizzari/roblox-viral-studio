// Gemini (offre gratuite possible) : actif seulement si GEMINI_API_KEY est défini dans .env.
import { CRITERIA } from "../../schemas/editorial.ts";
import { TERRITORIES } from "../../schemas/territories.ts";
import type { TextProvider } from "./types.ts";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const DIRECTIVE = `Tu es le directeur éditorial d'un studio d'histoires « Dans cette ville » en style blocs 3D pour TikTok (60 à 100 s).
LIGNE ÉDITORIALE (obligatoire) :
- Une règle étrange qui crée une discrimination visible : un statut, un chiffre, une marque au-dessus de la tête, un prix différent selon qui tu es.
- Une critique sociale derrière l'absurde (argent, réputation, école, apparence, pouvoir), mais traitée avec humour.
- Ça doit être DRÔLE : situations absurdes, répliques qui claquent, gros mots et insultes autorisés pour le comique.
- Rétention : accroche choc dans les 3 premières secondes (souvent la fin racontée d'abord), une escalade à chaque scène,
  un secret ou un complot découvert, un retournement préparé par des indices, une dernière phrase qui donne envie de commenter ou de voir la partie 2.
- Il se passe toujours quelque chose : jamais une scène où l'on se contente d'expliquer.
- Aucun stéréotype sur une origine, une religion, un handicap ou une orientation ; pas d'insulte visant ces groupes.
Dans visual_prompt, écris [Nom: valeur] pour afficher un statut au-dessus de la tête d'un personnage (ex. [Sam: 7] [Le maire: ???]).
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
