import Link from "next/link";
import { db } from "@/database/db";
import { listResearch, researchReport } from "@/modules/editorial";
import { addVideoAction, importCsvAction } from "../actions";

export const dynamic = "force-dynamic";
const NA = <span className="muted">indisponible</span>;
const n = (v: number | null) => (v == null ? NA : v.toLocaleString("fr-FR"));

export default async function Research({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = db();
  const rows = listResearch(d), rep = researchReport(d);
  return (
    <>
      <h1>Veille concurrentielle</h1>
      <p><Link href="/ideas">← Laboratoire d'idées</Link></p>
      {q.err && <p className="error">{q.err}</p>}
      {q.ok && <p style={{ color: "var(--ok)" }}>{q.ok} vidéos importées.</p>}
      <p className="muted">Saisie manuelle ou CSV uniquement : aucun téléchargement automatique, aucune protection contournée.</p>
      <div className="row">
        <form action={addVideoAction} className="stack card" style={{ flex: 2, minWidth: 320 }}>
          <b>Ajouter une vidéo</b>
          <label>URL<input name="url" required placeholder="https://www.tiktok.com/@…/video/…" /></label>
          <div className="row" style={{ gap: 10 }}>
            <label>Créateur<input name="creator" /></label><label>Date<input name="posted_at" type="date" /></label>
          </div>
          <label>Concept<input name="concept" /></label>
          <label>Mécanique narrative<input name="mechanic" placeholder="règle sociale, mystère, injustice…" /></label>
          <div className="row" style={{ gap: 10 }}>
            {[["views", "Vues"], ["likes", "Likes"], ["comments", "Commentaires"], ["shares", "Partages"], ["creator_followers", "Abonnés du compte"]].map(([k, l]) => <label key={k}>{l}<input name={k} placeholder="ex. 12k" style={{ width: 110 }} /></label>)}
          </div>
          <label>Notes<input name="notes" /></label>
          <button>Enregistrer</button>
        </form>
        <div style={{ flex: 1, minWidth: 260, display: "grid", gap: 12 }}>
          <form action={importCsvAction} className="stack card">
            <b>Importer un CSV</b>
            <small className="muted">Colonnes : url, créateur, concept, mécanique, date, vues, likes, commentaires, partages, abonnés</small>
            <input type="file" name="csv" accept=".csv,text/csv" required /><button>Importer</button>
          </form>
          <div className="card">
            <b>Rapport</b>
            <p className="muted" style={{ margin: "6px 0" }}>{rep.count} vidéos · {rep.creators} créateurs · {rep.withViews} avec vues</p>
            {rep.mechanics.length ? <p style={{ margin: 0 }}>Mécaniques : {rep.mechanics.map(([m, c]) => `${m} (${c})`).join(", ")}</p> : <p className="muted">Mécaniques : données indisponibles</p>}
          </div>
        </div>
      </div>
      <h2>Vidéos ({rows.length})</h2>
      <table>
        <thead><tr><th>Vidéo</th><th>Concept</th><th>Vues</th><th>Likes</th><th>Comm.</th><th>Partages</th><th>Surperformance</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td><a href={r.url} target="_blank" rel="noreferrer">{r.creator || "lien"}</a></td><td>{r.concept || "—"}<br /><small className="muted">{r.mechanic}</small></td>
            <td>{n(r.views)}</td><td>{n(r.likes)}</td><td>{n(r.comments)}</td><td>{n(r.shares)}</td>
            <td>{r.ratio == null ? NA : <><b style={{ color: r.ratio >= 2 ? "var(--ok)" : undefined }}>×{r.ratio.toFixed(1)}</b><br /><small className="muted">vs {r.ratio_basis}</small></>}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}
