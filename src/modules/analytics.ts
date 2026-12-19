// Phase 5 : publications, relevés à 1 h / 24 h / 7 j, comparaisons. Les taux ne sont calculés que si leurs dénominateurs existent.
import type { DatabaseSync } from "node:sqlite";

export const CHECKPOINTS = ["1h", "24h", "7j", "autre"] as const;
export type Checkpoint = (typeof CHECKPOINTS)[number];
export type Snapshot = { checkpoint: Checkpoint; taken_at: string; views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; avg_watch_s: number | null; completion_rate: number | null; new_followers: number | null };
export type PubRow = {
  id: number; project_id: number | null; url: string; published_at: string; hook_type: string;
  title: string | null; territory: string | null; duration_s: number | null; mechanic: string | null; snaps: Snapshot[];
};

const num = (v: unknown, pct = false) => {
  const s = String(v ?? "").replace(/[\s\u202f%]/g, "").replace(",", ".").toLowerCase();
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)([km]?)$/.exec(s);
  if (!m) throw new Error(`Nombre invalide : ${v}`);
  const n = Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1);
  return pct ? n / 100 : n;
};

export function addPublication(d: DatabaseSync, p: { project_id?: number | null; url: string; published_at: string; hook_type?: string }) {
  if (!/^https?:\/\//.test(p.url.trim())) throw new Error("URL invalide");
  if (!/^\d{4}-\d{2}-\d{2}/.test(p.published_at)) throw new Error("Date de publication invalide");
  const r = d.prepare("INSERT INTO publications (project_id, url, published_at, hook_type, created_at) VALUES (?, ?, ?, ?, datetime('now'))")
    .run(p.project_id ?? null, p.url.trim(), p.published_at, p.hook_type?.trim() ?? "");
  if (p.project_id) d.prepare("UPDATE projects SET status = 'publiee', updated_at = datetime('now') WHERE id = ?").run(p.project_id);
  return Number(r.lastInsertRowid);
}

export function addSnapshot(d: DatabaseSync, pubId: number, checkpoint: string, v: Record<string, unknown>) {
  if (!(CHECKPOINTS as readonly string[]).includes(checkpoint)) throw new Error("Relevé inconnu");
  const vals = {
    views: num(v.views), likes: num(v.likes), comments: num(v.comments), shares: num(v.shares), saves: num(v.saves),
    avg_watch_s: num(v.avg_watch_s), completion_rate: num(v.completion_rate, true), new_followers: num(v.new_followers),
  };
  if (vals.completion_rate != null && vals.completion_rate > 1) throw new Error("Taux de complétion > 100 %");
  if (Object.values(vals).every((x) => x == null)) throw new Error("Relevé vide");
  d.prepare(`INSERT INTO snapshots (publication_id, checkpoint, views, likes, comments, shares, saves, avg_watch_s, completion_rate, new_followers) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(pubId, checkpoint, vals.views, vals.likes, vals.comments, vals.shares, vals.saves, vals.avg_watch_s, vals.completion_rate, vals.new_followers);
  // les moyennes du dashboard lisent le dernier relevé
  const last = latest(listPublications(d).find((p) => p.id === pubId)!.snaps);
  d.prepare("UPDATE publications SET views = ?, likes = ?, comments = ?, shares = ? WHERE id = ?").run(last?.views ?? null, last?.likes ?? null, last?.comments ?? null, last?.shares ?? null, pubId);
}

export function listPublications(d: DatabaseSync): PubRow[] {
  const pubs = d.prepare(`SELECT p.*, pr.title, pr.territory, pr.duration_s, i.data idea FROM publications p
      LEFT JOIN projects pr ON pr.id = p.project_id LEFT JOIN stories s ON s.project_id = p.project_id LEFT JOIN ideas i ON i.id = s.idea_id
      ORDER BY p.published_at DESC, p.id DESC`).all() as unknown as (PubRow & { idea: string | null })[];
  const snaps = d.prepare("SELECT * FROM snapshots ORDER BY taken_at, id").all() as unknown as (Snapshot & { publication_id: number })[];
  return pubs.map(({ idea, ...p }) => ({ ...p, mechanic: idea ? (JSON.parse(idea).mechanic as string) : null, snaps: snaps.filter((s) => s.publication_id === p.id) }));
}

const ORDER: Record<Checkpoint, number> = { "1h": 0, "24h": 1, "7j": 2, autre: 3 };
export const latest = (s: Snapshot[]) => [...s].sort((a, b) => ORDER[a.checkpoint] - ORDER[b.checkpoint] || a.taken_at.localeCompare(b.taken_at)).pop();
export const at = (s: Snapshot[], c: Checkpoint) => s.filter((x) => x.checkpoint === c).pop();

/** Taux d'engagement = (likes + commentaires + partages) / vues, seulement si tout est renseigné. */
export function rates(s: Snapshot | undefined) {
  if (!s) return { engagement: null, likeRate: null };
  const ok = s.views != null && s.views > 0;
  return {
    engagement: ok && s.likes != null && s.comments != null && s.shares != null ? (s.likes + s.comments + s.shares) / s.views! : null,
    likeRate: ok && s.likes != null ? s.likes / s.views! : null,
  };
}

const durBucket = (d: number | null) => (d == null ? null : d < 55 ? "< 55 s" : d <= 90 ? "55–90 s" : "> 90 s");

/** Moyenne des vues (dernier relevé) par dimension. n = nombre de publications avec des vues. */
export function compare(d: DatabaseSync) {
  const pubs = listPublications(d);
  const group = (key: (p: PubRow) => string | null) => {
    const m = new Map<string, number[]>();
    for (const p of pubs) { const k = key(p), v = latest(p.snaps)?.views; if (k && v != null) m.set(k, [...(m.get(k) ?? []), v]); }
    return [...m.entries()].map(([k, vs]) => ({ key: k, n: vs.length, avg: vs.reduce((a, b) => a + b, 0) / vs.length })).sort((a, b) => b.avg - a.avg);
  };
  return {
    territory: group((p) => p.territory), duration: group((p) => durBucket(p.duration_s)),
    hook: group((p) => p.hook_type || null), mechanic: group((p) => p.mechanic),
  };
}

// ---------- paramètres (phase 6) ----------
export const DEFAULT_SETTINGS = { budget_video_eur: "0", budget_day_eur: "0", max_attempts: "2", max_parallel: "1" };
export type Settings = typeof DEFAULT_SETTINGS;
export function getSettings(d: DatabaseSync): Settings {
  const rows = d.prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}
export function saveSettings(d: DatabaseSync, s: Partial<Settings>) {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(s)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    const n = Number(String(v).replace(",", "."));
    if (!Number.isFinite(n) || n < 0) throw new Error(`Valeur invalide pour ${k}`);
    if ((k === "max_attempts" || k === "max_parallel") && (!Number.isInteger(n) || n < 1 || n > 10)) throw new Error(`${k} : entier entre 1 et 10`);
    clean[k] = String(n);
  }
  const st = d.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  for (const [k, v] of Object.entries(clean)) st.run(k, v);
}

/** Dépenses : par production et sur les dernières 24 h. */
export function spending(d: DatabaseSync, pid?: number) {
  const q = (sql: string, ...a: (number | string)[]) => (d.prepare(sql).get(...a) as { eur: number }).eur;
  return {
    project: pid == null ? 0 : q("SELECT coalesce(sum(coalesce(actual_eur, estimated_eur)), 0) eur FROM costs WHERE project_id = ?", pid),
    day: q("SELECT coalesce(sum(coalesce(actual_eur, estimated_eur)), 0) eur FROM costs WHERE created_at >= datetime('now', '-1 day')"),
  };
}

/** Avant une génération coûteuse : refuse si l'estimation fait dépasser un budget (0 = aucune dépense autorisée). */
export function checkBudget(d: DatabaseSync, pid: number, estimateEur: number) {
  if (estimateEur <= 0) return;
  const s = getSettings(d), sp = spending(d, pid);
  if (sp.project + estimateEur > Number(s.budget_video_eur)) throw new Error(`Budget par vidéo dépassé (${(sp.project + estimateEur).toFixed(2)} € > ${s.budget_video_eur} €)`);
  if (sp.day + estimateEur > Number(s.budget_day_eur)) throw new Error(`Budget quotidien dépassé (${(sp.day + estimateEur).toFixed(2)} € > ${s.budget_day_eur} €)`);
}
