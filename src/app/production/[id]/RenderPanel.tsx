import { db } from "@/database/db";
import { listSceneRenders, listFinalRenders, chosenRender, isBusy, recoverStale, type QC } from "@/modules/production";
import type { Story } from "@/schemas/editorial";
import { startWorker, validateAction } from "../render-actions";

const STATUS: Record<string, string> = { en_cours: "⏳ en cours", ok: "✓ réussie", echec: "✗ échec" };

export default function RenderPanel({ pid, story }: { pid: number; story: Story }) {
  const d = db();
  recoverStale(d);
  const renders = listSceneRenders(d, pid), finals = listFinalRenders(d, pid), busy = isBusy(d, pid);
  const cost = d.prepare("SELECT count(*) n, coalesce(sum(coalesce(actual_eur, estimated_eur)), 0) eur FROM costs WHERE project_id = ?").get(pid) as { n: number; eur: number };
  const btn = (cmd: string, label: string, scene?: string) => (
    <form action={startWorker.bind(null, pid, cmd, scene)} style={{ display: "inline" }}><button disabled={busy} style={{ opacity: busy ? 0.5 : 1 }}>{label}</button></form>
  );
  return (
    <section id="rendu">
      {busy && <meta httpEquiv="refresh" content="5" />}
      <h2>Production vidéo</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {btn("full", "Tout produire (scènes manquantes + montage)")}{btn("missing", "Rendre les scènes manquantes")}{btn("all", "Tout régénérer")}{btn("final", "Assembler la vidéo finale")}
      </div>
      {busy && <p style={{ color: "var(--accent)" }}>Rendu en cours… la page se rafraîchit toute seule.</p>}
      <p className="muted" style={{ fontSize: 13 }}>Voix Kokoro et moteur en blocs, tout en local : {cost.n} générations, coût {cost.eur.toFixed(2)} €.</p>
      <table>
        <thead><tr><th>Scène</th><th>Aperçu</th><th>Versions</th><th></th></tr></thead>
        <tbody>{story.scenes.map((sc) => {
          const mine = renders.filter((r) => r.scene_id === sc.scene_id), chosen = chosenRender(d, pid, sc.scene_id);
          return (
            <tr key={sc.scene_id}>
              <td><b>{sc.scene_id}</b> · {sc.duration}s<br /><small className="muted">{sc.location}</small></td>
              <td>{chosen ? <video src={`/api/media/${chosen.clip_path}`} controls preload="none" style={{ width: 120 }} /> : <span className="muted">—</span>}</td>
              <td style={{ fontSize: 13 }}>{mine.length ? mine.map((r) => (
                <div key={r.id}>
                  v{r.version} {STATUS[r.status]}{r.validated ? " · validée" : ""}{chosen?.id === r.id ? " · retenue" : ""}
                  {r.status === "ok" && !r.validated && <form action={validateAction.bind(null, pid, r.id)} style={{ display: "inline", marginLeft: 6 }}><button style={{ padding: "2px 8px", fontSize: 12 }}>Valider</button></form>}
                  {r.status === "echec" && <details><summary className="error">erreur</summary><pre style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>{r.error}</pre></details>}
                </div>
              )) : <span className="muted">pas encore rendue</span>}</td>
              <td>{btn("scene", mine.length ? "Régénérer" : "Rendre", sc.scene_id)}</td>
            </tr>
          );
        })}</tbody>
      </table>
      {finals.length > 0 && <>
        <h2>Rendus finaux</h2>
        {finals.map((f) => {
          const qc = f.qc ? (JSON.parse(f.qc) as QC) : null;
          return (
            <div key={f.id} className="card" style={{ marginBottom: 10 }}>
              <b>v{f.version}</b> · {STATUS[f.status]} · <span className="muted">{f.created_at}</span>
              {f.path && f.status !== "en_cours" && <> · <a href={`/api/media/${f.path}`} download>MP4</a>{f.srt_path && <> · <a href={`/api/media/${f.srt_path}`} download>SRT</a></>}</>}
              {qc && <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>{qc.checks.map((c) => <li key={c.name} style={{ color: c.ok ? undefined : "var(--bad)" }}>{c.ok ? "✓" : "✗"} {c.name} — <span className="muted">{c.detail}</span></li>)}</ul>}
              {f.error && <pre className="error" style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>{f.error}</pre>}
            </div>
          );
        })}
      </>}
    </section>
  );
}
