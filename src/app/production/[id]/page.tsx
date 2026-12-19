import { notFound } from "next/navigation";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { db, getProject, STATUSES, STATUS_LABEL } from "@/database/db";
import { TERRITORIES } from "@/schemas/territories";
import { updateAction, deleteAction } from "../actions";
import { getStory } from "@/modules/editorial";
import { saveStoryAction } from "@/app/ideas/actions";
import RenderPanel from "./RenderPanel";

export const dynamic = "force-dynamic";

export default async function Production({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const id = Number((await params).id);
  const q = await searchParams;
  const p = Number.isInteger(id) ? getProject(db(), id) : undefined;
  if (!p) notFound();
  const st = getStory(db(), p.id);
  const hasVideo = !!p.export_path && existsSync(resolve(process.cwd(), "storage", p.export_path));
  return (
    <>
      <h1>{p.title}</h1>
      <div className="row">
        <form action={updateAction.bind(null, p.id)} className="stack card" style={{ flex: 1, minWidth: 320 }}>
          <label>Titre<input name="title" defaultValue={p.title} required /></label>
          <label>Concept<textarea name="concept" rows={3} defaultValue={p.concept} /></label>
          <label>Territoire créatif
            <select name="territory" defaultValue={p.territory}>
              <option value="">—</option>
              {TERRITORIES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Statut
            <select name="status" defaultValue={p.status}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
          </label>
          <button>Enregistrer</button>
        </form>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Prévisualisation</h2>
          {hasVideo
            ? <video src={`/api/media/${p.export_path}`} controls playsInline />
            : <p className="muted">{p.export_path ? <span className="error">Fichier introuvable : {p.export_path}</span> : "Pas encore d'export."}</p>}
          {p.duration_s ? <p className="muted">Durée : {p.duration_s.toFixed(1)} s</p> : null}
        </div>
      </div>
      {q.err && <p className="error">{q.err}</p>}
      {q.ok && <p style={{ color: "var(--ok)" }}>Scénario enregistré.</p>}
      <h2>Scénario</h2>
      {st ? (
        <div className="card">
          <p style={{ marginTop: 0 }}><b>Accroches :</b></p>
          <ol style={{ marginTop: 0 }}>{st.story.hooks.map((h, i) => <li key={i}>{h}</li>)}</ol>
          <table><tbody>
            {([["Règle", st.story.rule], ["Personnage principal", st.story.protagonist], ["Problème", st.story.problem], ["Progression", st.story.progression], ["Révélation", st.story.reveal], ["Conclusion", st.story.conclusion]] as const).map(([k, v]) => <tr key={k}><td className="muted" style={{ width: 170 }}>{k}</td><td>{v}</td></tr>)}
          </tbody></table>
          <h2>Découpage · {st.story.scenes.length} scènes · {st.duration_s.toFixed(1)} s</h2>
          <table>
            <thead><tr><th>#</th><th>Durée</th><th>Lieu / action</th><th>Narration et dialogues</th><th>Caméra</th><th>Son</th></tr></thead>
            <tbody>{st.story.scenes.map((sc) => (
              <tr key={sc.scene_id}>
                <td>{sc.scene_id}</td><td>{sc.duration}s</td>
                <td>{sc.location}<br /><small className="muted">{sc.action} · {sc.emotion}</small></td>
                <td>{sc.narration}{sc.dialogue.map((l, i) => <div key={i}><b>{l.character} :</b> {l.line}</div>)}</td>
                <td><small>{sc.camera}<br />→ {sc.transition}</small></td><td><small>{sc.sound_effects.join(", ") || "—"}</small></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="muted">Pas encore de scénario. Génère des idées dans le laboratoire, ou colle un scénario JSON ci-dessous.</p>}
      {st && <RenderPanel pid={p.id} story={st.story} />}
      <details style={{ margin: "16px 0" }}>
        <summary>Modifier le scénario (JSON validé)</summary>
        <form action={saveStoryAction.bind(null, p.id)} className="stack" style={{ maxWidth: "100%", marginTop: 10 }}>
          <textarea name="json" rows={18} style={{ fontFamily: "monospace", fontSize: 12 }} defaultValue={st ? JSON.stringify(st.story, null, 2) : ""} required />
          <button>Valider et enregistrer</button>
        </form>
      </details>
      <form action={deleteAction.bind(null, p.id)}><button className="danger">Supprimer la production</button></form>
    </>
  );
}
