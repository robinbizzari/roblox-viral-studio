import Link from "next/link";
import { db, dashboardStats, STATUS_LABEL } from "@/database/db";

export const dynamic = "force-dynamic";

export default function Dashboard() {
  const s = dashboardStats(db());
  const na = "données indisponibles";
  const stats: [string, string | number][] = [
    ["Vidéos", s.total], ["En production", s.inProduction], ["Terminées", s.done], ["Publications", s.publications],
    ["Vues moyennes", s.avgViews ?? na], ["Likes moyens", s.avgLikes ?? na],
  ];
  return (
    <>
      <h1>Dashboard</h1>
      <div className="grid">
        {stats.map(([k, v]) => <div key={k} className="card stat"><small>{k}</small><b style={typeof v === "string" ? { fontSize: 14 } : undefined}>{v}</b></div>)}
      </div>
      <h2>Dernières productions</h2>
      {s.latest.length ? (
        <table><tbody>
          {s.latest.map((p) => (
            <tr key={p.id}><td><Link href={`/production/${p.id}`}>{p.title}</Link></td><td><span className={`badge ${p.status}`}>{STATUS_LABEL[p.status]}</span></td><td className="muted">{p.updated_at}</td></tr>
          ))}
        </tbody></table>
      ) : <p className="muted">Aucune production. <Link href="/production">Créer la première</Link>.</p>}
    </>
  );
}
