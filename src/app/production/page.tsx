import Link from "next/link";
import { db, listProjects, STATUS_LABEL } from "@/database/db";
import { createAction } from "./actions";
import { queueAction } from "./render-actions";
import { TERRITORIES } from "@/schemas/territories";

export const dynamic = "force-dynamic";

export default async function Productions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const list = listProjects(db());
  return (
    <>
      <h1>Productions</h1>
      {q.err && <p className="error">{q.err}</p>}
      {q.ok && <p style={{ color: "var(--ok)" }}>{q.ok}</p>}
      <form action={createAction} className="stack card">
        <label>Titre<input name="title" required placeholder="Dans cette ville, ta moyenne…" /></label>
        <label>Concept<textarea name="concept" rows={2} placeholder="La règle centrale en une phrase" /></label>
        <label>Territoire créatif
          <select name="territory" defaultValue="">
            <option value="">—</option>
            {TERRITORIES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <button>Créer la production</button>
      </form>
      <h2>{list.length} production{list.length > 1 ? "s" : ""}</h2>
      <form id="queue" action={queueAction}><button>Produire la sélection à la suite</button> <small className="muted">scènes manquantes + montage, une production après l'autre</small></form>
      <table>
        <thead><tr><th></th><th>Titre</th><th>Territoire</th><th>Statut</th><th>Mise à jour</th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td><input type="checkbox" name="pid" value={p.id} form="queue" /></td>
              <td><Link href={`/production/${p.id}`}>{p.title}</Link></td><td className="muted">{p.territory || "—"}</td>
              <td><span className={`badge ${p.status}`}>{STATUS_LABEL[p.status]}</span></td><td className="muted">{p.updated_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
