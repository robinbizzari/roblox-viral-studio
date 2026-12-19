import Link from "next/link";
import { db, listProjects } from "@/database/db";
import { listPublications, latest, at, rates, compare, learnings, CHECKPOINTS, MIN_FOR_LEARNING } from "@/modules/analytics";
import { addPublicationAction, addSnapshotAction, importStatsAction } from "./actions";

export const dynamic = "force-dynamic";
const NA = <span className="muted">indisponible</span>;
const n = (v: number | null | undefined) => (v == null ? NA : Math.round(v).toLocaleString("fr-FR"));
const pct = (v: number | null | undefined) => (v == null ? NA : `${(v * 100).toFixed(1)} %`);
const SERIES = "#338ced"; // 1er emplacement de la palette de référence (mode sombre)

/** Barres horizontales à une seule série : la valeur est écrite, la couleur n'identifie rien d'autre. */
function Bars({ title, rows }: { title: string; rows: { key: string; n: number; avg: number }[] }) {
  const max = Math.max(...rows.map((r) => r.avg), 1);
  return (
    <div className="card" style={{ flex: 1, minWidth: 300 }}>
      <b>{title}</b>
      {rows.length === 0 ? <p className="muted">Données indisponibles.</p> : (
        <table style={{ marginTop: 8 }}><tbody>{rows.map((r) => (
          <tr key={r.key}>
            <td style={{ width: "38%", fontSize: 13 }}>{r.key}</td>
            <td>
              <svg width="100%" height="14" role="img" aria-label={`${r.key} : ${Math.round(r.avg)} vues en moyenne sur ${r.n} vidéo(s)`}>
                <title>{`${r.key} : ${Math.round(r.avg).toLocaleString("fr-FR")} vues en moyenne (n = ${r.n})`}</title>
                <rect x="0" y="1" width={`${Math.max(1, (r.avg / max) * 100)}%`} height="12" rx="4" fill={SERIES} />
              </svg>
            </td>
            <td style={{ fontSize: 13, whiteSpace: "nowrap" }}>{Math.round(r.avg).toLocaleString("fr-FR")} <span className="muted">· n={r.n}</span></td>
          </tr>
        ))}</tbody></table>
      )}
    </div>
  );
}

export default async function Analytics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = db();
  const pubs = listPublications(d), cmp = compare(d), projects = listProjects(d), L = learnings(d);
  return (
    <>
      <h1>Analytics</h1>
      {q.err && <p className="error">{q.err}</p>}
      <div className="row">
        <form action={addPublicationAction} className="stack card" style={{ flex: 1, minWidth: 300 }}>
          <b>Enregistrer une publication</b>
          <label>Production<select name="project_id" defaultValue=""><option value="">— aucune —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
          <label>URL TikTok<input name="url" required placeholder="https://www.tiktok.com/@…/video/…" /></label>
          <label>Date de publication<input name="published_at" type="date" required /></label>
          <label>Type d'accroche<input name="hook_type" placeholder="règle impossible, anomalie, injustice…" /></label>
          <button>Enregistrer</button>
        </form>
        <form action={addSnapshotAction} className="stack card" style={{ flex: 1, minWidth: 300 }}>
          <b>Ajouter un relevé</b>
          <div className="row" style={{ gap: 10 }}>
            <label>Publication<select name="pub" required>{pubs.map((p) => <option key={p.id} value={p.id}>{p.title ?? p.url}</option>)}</select></label>
            <label>Relevé<select name="checkpoint">{CHECKPOINTS.map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <div className="row" style={{ gap: 10 }}>
            {[["views", "Vues"], ["likes", "Likes"], ["comments", "Comm."], ["shares", "Partages"], ["saves", "Favoris"], ["new_followers", "Nouveaux abonnés"], ["avg_watch_s", "Durée moy. (s)"], ["completion_rate", "Complétion (%)"]].map(([k, l]) => <label key={k}>{l}<input name={k} style={{ width: 95 }} /></label>)}
          </div>
          <small className="muted">Laisse vide ce que TikTok ne t'a pas donné : rien n'est inventé.</small>
          <button disabled={!pubs.length}>Ajouter</button>
        </form>
      </div>
      <form action={importStatsAction} className="card" style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b>Importer des stats (CSV)</b><input type="file" name="csv" accept=".csv,text/csv" required /><button>Importer</button>
        <small className="muted">colonnes : url ou lien, relevé (1h/24h/7j), vues, likes, commentaires, partages, favoris, durée moyenne, complétion, abonnés</small>
      </form>
      <h2>Ce qui marche, ce qui ne marche pas</h2>
      {!L.ready ? <p className="muted">L'analyse démarre à {MIN_FOR_LEARNING} vidéos avec des vues ({L.n} pour l'instant). Avant, ce serait du hasard.</p> : (
        <div className="row">
          <div className="card" style={{ flex: 1, minWidth: 280 }}><b style={{ color: "var(--ok)" }}>Au-dessus de la moyenne</b>
            <ul style={{ paddingLeft: 18, marginBottom: 0 }}>{L.winners.map((x) => <li key={x.id}>{x.title} — ×{x.score.toFixed(1)} <span className="muted">({[x.territory, x.mechanic, x.hook].filter(Boolean).join(" · ")})</span></li>)}</ul></div>
          <div className="card" style={{ flex: 1, minWidth: 280 }}><b style={{ color: "var(--bad)" }}>En dessous</b>
            <ul style={{ paddingLeft: 18, marginBottom: 0 }}>{L.losers.map((x) => <li key={x.id}>{x.title} — ×{x.score.toFixed(1)} <span className="muted">({[x.territory, x.mechanic, x.hook].filter(Boolean).join(" · ")})</span></li>)}</ul></div>
          <details className="card" style={{ flexBasis: "100%" }}><summary>Consigne envoyée à l'IA pour les prochaines idées</summary><pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{L.brief}</pre></details>
        </div>
      )}
      <h2>Publications ({pubs.length})</h2>
      <table>
        <thead><tr><th>Vidéo</th><th>Vues 1 h</th><th>Vues 24 h</th><th>Vues 7 j</th><th>Engagement</th><th>Complétion</th><th>Durée moy.</th><th>Abonnés</th></tr></thead>
        <tbody>{pubs.map((p) => {
          const l = latest(p.snaps), r = rates(l);
          return (
            <tr key={p.id}>
              <td>{p.project_id ? <Link href={`/production/${p.project_id}`}>{p.title}</Link> : "—"}<br /><a href={p.url} target="_blank" rel="noreferrer" className="muted" style={{ fontSize: 12 }}>{p.published_at}</a></td>
              <td>{n(at(p.snaps, "1h")?.views)}</td><td>{n(at(p.snaps, "24h")?.views)}</td><td>{n(at(p.snaps, "7j")?.views)}</td>
              <td>{pct(r.engagement)}</td><td>{pct(l?.completion_rate)}</td><td>{l?.avg_watch_s == null ? NA : `${l.avg_watch_s} s`}</td><td>{n(l?.new_followers)}</td>
            </tr>
          );
        })}</tbody>
      </table>
      <h2>Comparaisons (vues moyennes au dernier relevé)</h2>
      <div className="row">
        <Bars title="Par territoire créatif" rows={cmp.territory} /><Bars title="Par durée" rows={cmp.duration} />
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <Bars title="Par type d'accroche" rows={cmp.hook} /><Bars title="Par mécanique narrative" rows={cmp.mechanic} />
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Une seule vidéo ne prouve rien : attends plusieurs publications par catégorie (n) avant de conclure, et une corrélation n'est pas une cause.</p>
    </>
  );
}
