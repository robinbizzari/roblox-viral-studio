import { notFound } from "next/navigation";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { db, getProject, STATUSES, STATUS_LABEL } from "@/database/db";
import { TERRITORIES } from "@/schemas/territories";
import { updateAction, deleteAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function Production({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const p = Number.isInteger(id) ? getProject(db(), id) : undefined;
  if (!p) notFound();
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
      <h2>Étapes</h2>
      <p className="muted">Scénario, personnages, scènes, médias et rendu arrivent avec les phases 2 à 4.</p>
      <form action={deleteAction.bind(null, p.id)}><button className="danger">Supprimer la production</button></form>
    </>
  );
}
