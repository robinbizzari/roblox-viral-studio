import Link from "next/link";
import { db, listProjects, STATUS_LABEL } from "@/database/db";
import { createAction } from "./actions";
import { TERRITORIES } from "@/schemas/territories";

export const dynamic = "force-dynamic";

export default function Productions() {
  const list = listProjects(db());
  return (
    <>
      <h1>Productions</h1>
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
      <table>
        <thead><tr><th>Titre</th><th>Territoire</th><th>Statut</th><th>Mise à jour</th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td><Link href={`/production/${p.id}`}>{p.title}</Link></td><td className="muted">{p.territory || "—"}</td>
              <td><span className={`badge ${p.status}`}>{STATUS_LABEL[p.status]}</span></td><td className="muted">{p.updated_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
