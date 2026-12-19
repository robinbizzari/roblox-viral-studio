import Link from "next/link";
import { db } from "@/database/db";
import { listBatches, listIdeas, topIdeas, type IdeaRow } from "@/modules/editorial";
import { textProviders } from "@/providers/text";
import { learnings } from "@/modules/analytics";
import { CRITERIA, CRITERIA_LABEL, type Criterion } from "@/schemas/editorial";
import { generateAction, importIdeasAction, produceAction } from "./actions";
import { autoAction } from "../production/render-actions";

export const dynamic = "force-dynamic";

function IdeaCard({ r, providers, rank }: { r: IdeaRow; providers: string[]; rank?: number }) {
  const i = r.idea;
  return (
    <div className="card" style={{ opacity: r.status === "trop_proche" ? 0.5 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <b>{rank ? `#${rank} · ` : ""}{i.title}</b><b style={{ color: "var(--accent)" }}>{r.total}/100</b>
      </div>
      <p style={{ margin: "6px 0" }}>« {i.hook} »</p>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {i.territory} · {i.mechanic} · {i.structure}<br />Conflit : {i.conflict}<br />Révélation : {i.reveal}
      </p>
      <details style={{ marginTop: 6 }}><summary className="muted">Détail de la note</summary>
        <table><tbody>{(Object.keys(CRITERIA) as Criterion[]).map((k) => <tr key={k}><td>{CRITERIA_LABEL[k]}</td><td>{i.scores[k]} / {CRITERIA[k]}</td></tr>)}</tbody></table>
      </details>
      {r.status === "trop_proche" && <p className="error" style={{ fontSize: 13 }}>Écartée : trop proche de l'idée #{r.similar_to ?? "d'une histoire produite"}</p>}
      {r.status === "utilisee" && <p className="muted" style={{ fontSize: 13 }}>Déjà transformée en production</p>}
      {r.status === "nouvelle" && (
        <form action={produceAction.bind(null, r.id)} style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <select name="provider">{providers.map((p) => <option key={p}>{p}</option>)}</select>
          <button>Écrire le scénario</button>
          <button formAction={autoAction.bind(null, r.id)} title="scénario, voix, rendu et montage sans intervention">Tout produire</button>
        </form>
      )}
    </div>
  );
}

export default async function Ideas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = db();
  const batches = listBatches(d);
  const batchId = Number(q.batch) || batches[0]?.id;
  const rows = batchId ? listIdeas(d, batchId) : [];
  const top = batchId ? topIdeas(d, batchId) : [];
  const providers = textProviders().map((p) => p.name);
  const L = learnings(d);
  return (
    <>
      <h1>Laboratoire d'idées</h1>
      <p><Link href="/ideas/research">Veille concurrentielle →</Link></p>
      {q.err && <p className="error">{q.err}</p>}
      <div className="row">
        <form action={generateAction} className="stack card" style={{ flex: 1, minWidth: 300 }}>
          <b>Générer un lot</b>
          <label>Consigne (facultatif)<input name="brief" placeholder="ex. plus de mystère, un univers partagé…" /></label>
          <label>Nombre d'idées<input name="n" type="number" min={10} max={30} defaultValue={10} /></label>
          <label>Fournisseur<select name="provider">{providers.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name="learn" defaultChecked={L.ready} disabled={!L.ready} />
            {L.ready ? `S'adapter aux résultats de mes ${L.n} vidéos` : `Adaptation aux résultats : dès 3 vidéos avec des stats (${L.n} pour l'instant)`}</label>
          <button>Générer</button>
          {!providers.includes("gemini") && <small className="muted">Ajoute GEMINI_API_KEY dans .env pour des idées écrites par un vrai modèle. En attendant, le générateur hors ligne assemble des gabarits.</small>}
        </form>
        <form action={importIdeasAction} className="stack card" style={{ flex: 1, minWidth: 300 }}>
          <b>Importer un lot (Claude Code)</b>
          <label>Consigne<input name="brief" /></label>
          <label>JSON {"{ ideas: [...] }"}<textarea name="json" rows={6} required /></label>
          <button>Importer et noter</button>
        </form>
      </div>
      {batches.length > 0 && (
        <p className="muted">Lots : {batches.map((b) => <Link key={b.id} href={`/ideas?batch=${b.id}`} style={{ marginRight: 10, fontWeight: b.id === batchId ? 700 : 400 }}>#{b.id} {b.provider} ({b.n})</Link>)}</p>
      )}
      {top.length > 0 && <><h2>Les 3 meilleures</h2><div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>{top.map((r, k) => <IdeaCard key={r.id} r={r} providers={providers} rank={k + 1} />)}</div></>}
      {rows.length > 0 && <><h2>Tout le lot ({rows.length})</h2><div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>{rows.filter((r) => !top.some((t) => t.id === r.id)).map((r) => <IdeaCard key={r.id} r={r} providers={providers} />)}</div></>}
    </>
  );
}
