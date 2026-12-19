import { db } from "@/database/db";
import { getSettings, spending } from "@/modules/analytics";
import { textProviders } from "@/providers/text";
import { saveSettingsAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = db(), s = getSettings(d), sp = spending(d);
  const totals = d.prepare("SELECT provider, kind, count(*) n, sum(quantity) qty, coalesce(sum(coalesce(actual_eur, estimated_eur)), 0) eur FROM costs GROUP BY provider, kind ORDER BY provider").all() as { provider: string; kind: string; n: number; qty: number; eur: number }[];
  const text = textProviders().map((p) => p.name);
  return (
    <>
      <h1>Paramètres</h1>
      {q.err && <p className="error">{q.err}</p>}
      {q.ok && <p style={{ color: "var(--ok)" }}>Enregistré.</p>}
      <div className="row">
        <form action={saveSettingsAction} className="stack card" style={{ flex: 1, minWidth: 300 }}>
          <b>Budgets et limites</b>
          <label>Budget maximum par vidéo (€)<input name="budget_video_eur" defaultValue={s.budget_video_eur} /></label>
          <label>Budget quotidien (€)<input name="budget_day_eur" defaultValue={s.budget_day_eur} /></label>
          <label>Tentatives maximum par scène<input name="max_attempts" type="number" min={1} max={10} defaultValue={s.max_attempts} /></label>
          <label>Générations simultanées<input name="max_parallel" type="number" min={1} max={10} defaultValue={s.max_parallel} /></label>
          <small className="muted">À 0 €, aucun fournisseur payant ne peut être utilisé. Une génération qui ferait dépasser un budget est refusée avant d'être lancée.</small>
          <button>Enregistrer</button>
        </form>
        <div className="card" style={{ flex: 1, minWidth: 300 }}>
          <b>Fournisseurs</b>
          <table style={{ marginTop: 8 }}><tbody>
            <tr><td>Texte (idées, scénarios)</td><td>{text.join(", ")}{!text.includes("gemini") && <small className="muted"> — Gemini : ajoute GEMINI_API_KEY dans .env</small>}</td></tr>
            <tr><td>Voix</td><td>Kokoro, local, gratuit</td></tr>
            <tr><td>Animation des scènes</td><td>Moteur en blocs, local, gratuit</td></tr>
            <tr><td>Musique et bruitages</td><td>Générés, libres de droits</td></tr>
            <tr><td>Images / vidéo IA</td><td className="muted">non connecté (payant : demande d'accord avant tout branchement)</td></tr>
          </tbody></table>
          <p style={{ marginBottom: 0 }}>Dépensé sur 24 h : <b>{sp.day.toFixed(2)} €</b></p>
        </div>
      </div>
      <h2>Historique des générations</h2>
      <table>
        <thead><tr><th>Fournisseur</th><th>Type</th><th>Générations</th><th>Quantité</th><th>Coût</th></tr></thead>
        <tbody>{totals.map((t) => <tr key={t.provider + t.kind}><td>{t.provider}</td><td>{t.kind}</td><td>{t.n}</td><td>{Math.round(t.qty)}{t.kind === "scène" ? " s" : " répliques"}</td><td>{t.eur.toFixed(2)} €</td></tr>)}</tbody>
      </table>
    </>
  );
}
