import { db } from "@/database/db";
import { listCharacters, HAIRS, HATS, OUTFITS, VOICE_PRESETS, type Character } from "@/modules/characters";
import { saveCharacterAction, createCharacterAction } from "./actions";

export const dynamic = "force-dynamic";

const LOCATIONS = ["rue (jour / nuit / plein soleil)", "chambre (jour / nuit)", "cuisine", "salle de classe", "couloir", "cour du lycée", "bureau", "boulangerie", "piscine", "prison", "écran de fin"];
const SFX = ["siren", "boom", "whoosh", "clang", "bell", "click"];
const PROPS = ["horloge ou clocher + heure (ex. « clocher 3:33 »)", "réveil + heure", "casserole", "flacon", "mot sur le frigo (texte après « : » dans la narration)"];

const voiceName = (c: Character) => Object.entries(VOICE_PRESETS).find(([, v]) => JSON.stringify(v) === JSON.stringify(c.voice))?.[0] ?? "personnalisée";
const sw = (hex: string) => <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: 3, background: `#${hex}`, marginRight: 3, verticalAlign: "middle", border: "1px solid #0006" }} />;

export default async function Library({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const chars = listCharacters(db());
  return (
    <>
      <h1>Bibliothèque</h1>
      {q.err && <p className="error">{q.err}</p>}
      <h2>Personnages ({chars.length})</h2>
      <p className="muted">Un nom = un personnage. Il garde son apparence et sa voix dans toutes les productions. Les nouveaux noms d'un scénario sont créés automatiquement au premier rendu.</p>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
        {chars.map((c) => (
          <details key={c.id} className="card">
            <summary style={{ cursor: "pointer" }}>
              <b>{c.name}</b> {sw(c.look.skin)}{sw(c.look.shirt)}{sw(c.look.pants)}{sw(c.look.haircol)}
              <span className="muted" style={{ fontSize: 13 }}> · {voiceName(c)} · {c.uses ?? 0} production{(c.uses ?? 0) > 1 ? "s" : ""}</span>
            </summary>
            <form action={saveCharacterAction.bind(null, c.id)} className="stack" style={{ marginTop: 10 }}>
              <label>Nom<input name="name" defaultValue={c.name} required /></label>
              <label>Description<input name="description" defaultValue={c.description} /></label>
              <div className="row" style={{ gap: 10 }}>
                {(["skin", "shirt", "pants", "haircol"] as const).map((k) => <label key={k}>{{ skin: "Peau", shirt: "Haut", pants: "Bas", haircol: "Cheveux" }[k]}<input type="color" name={k} defaultValue={`#${c.look[k]}`} style={{ width: 60, padding: 2 }} /></label>)}
              </div>
              <div className="row" style={{ gap: 10 }}>
                <label>Coiffure<select name="hair" defaultValue={c.look.hair}>{HAIRS.map((h) => <option key={h}>{h}</option>)}</select></label>
                <label>Chapeau<select name="hat" defaultValue={c.look.hat ?? ""}>{HATS.map((h) => <option key={h} value={h}>{h || "aucun"}</option>)}</select></label>
                <label>Tenue<select name="outfit" defaultValue={c.look.outfit ?? ""}>{OUTFITS.map((h) => <option key={h} value={h}>{h || "simple"}</option>)}</select></label>
                <label>Taille<input name="size" type="number" step="0.05" min="0.5" max="1.4" defaultValue={c.look.size ?? 1} style={{ width: 70 }} /></label>
              </div>
              <div className="row" style={{ gap: 14 }}>
                {(["glasses", "mustache", "beard"] as const).map((k) => <label key={k} style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" name={k} defaultChecked={!!c.look[k]} />{{ glasses: "Lunettes", mustache: "Moustache", beard: "Barbe" }[k]}</label>)}
              </div>
              <label>Voix<select name="voice" defaultValue={voiceName(c)}>{Object.keys(VOICE_PRESETS).map((v) => <option key={v}>{v}</option>)}{voiceName(c) === "personnalisée" && <option>personnalisée</option>}</select></label>
              <button>Enregistrer</button>
            </form>
          </details>
        ))}
      </div>
      <form action={createCharacterAction} className="stack card" style={{ marginTop: 14 }}>
        <b>Nouveau personnage</b>
        <label>Nom (tel qu'il apparaîtra dans les scénarios)<input name="name" required /></label>
        <label>Description<input name="description" /></label>
        <button>Créer</button>
      </form>
      <h2>Décors disponibles</h2>
      <p className="muted">Choisis par mots-clés dans le champ « location » de chaque scène : {LOCATIONS.join(" · ")}.</p>
      <h2>Accessoires détectés</h2>
      <p className="muted">Dans l'action ou le visual_prompt : {PROPS.join(" · ")}.</p>
      <h2>Voix</h2>
      <p className="muted">{Object.keys(VOICE_PRESETS).join(" · ")} — voix Kokoro locales et gratuites. Fournisseur payant (ElevenLabs…) : à brancher en phase 6, après ton accord.</p>
      <h2>Bruitages</h2>
      <p className="muted">Dans sound_effects : {SFX.join(", ")}. Tous synthétisés, donc libres de droits. La musique de fond est générée aussi.</p>
    </>
  );
}
