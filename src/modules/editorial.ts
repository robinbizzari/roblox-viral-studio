// Phase 2 : veille, laboratoire d'idées, scénarisation. Pas de dépendance à Next : testable avec node --test.
import type { DatabaseSync } from "node:sqlite";
import { Idea, IdeaBatch, Story, totalScore, storyDuration, zodMessage } from "../schemas/editorial.ts";
import { tooSimilar } from "./ideation/similarity.ts";
import { createProject, updateProject } from "../database/db.ts";
import type { TextProvider } from "../providers/text/types.ts";

// ---------- Veille ----------
export type ResearchVideo = {
  id: number; url: string; creator: string; concept: string; mechanic: string; posted_at: string | null;
  views: number | null; likes: number | null; comments: number | null; shares: number | null; creator_followers: number | null; notes: string;
};
export type ResearchRow = ResearchVideo & { ratio: number | null; ratio_basis: "moyenne du créateur" | "abonnés" | null };

const intOrNull = (v: unknown) => {
  const s = String(v ?? "").replace(/[\s\u202f]/g, "").replace(",", ".").toLowerCase();
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)([km]?)$/.exec(s); // accepte 12k, 1.3m
  if (!m) throw new Error(`Nombre invalide : ${v}`);
  return Math.round(Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1));
};

export function addResearchVideo(d: DatabaseSync, v: Record<string, unknown>) {
  const url = String(v.url ?? "").trim();
  if (!/^https?:\/\//.test(url)) throw new Error("URL invalide (doit commencer par http)");
  d.prepare(`INSERT INTO research_videos (url, creator, concept, mechanic, posted_at, views, likes, comments, shares, creator_followers, notes)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)
             ON CONFLICT(url) DO UPDATE SET creator=excluded.creator, concept=excluded.concept, mechanic=excluded.mechanic, posted_at=excluded.posted_at,
               views=excluded.views, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares, creator_followers=excluded.creator_followers, notes=excluded.notes`)
    .run(url, String(v.creator ?? "").trim(), String(v.concept ?? "").trim(), String(v.mechanic ?? "").trim(), String(v.posted_at ?? "").trim() || null,
      intOrNull(v.views), intOrNull(v.likes), intOrNull(v.comments), intOrNull(v.shares), intOrNull(v.creator_followers), String(v.notes ?? "").trim());
}

/** Surperformance : vues / moyenne des autres vidéos du même créateur ; sinon vues / abonnés ; sinon indisponible. */
export function listResearch(d: DatabaseSync): ResearchRow[] {
  const rows = d.prepare("SELECT * FROM research_videos ORDER BY added_at DESC, id DESC").all() as ResearchVideo[];
  return rows.map((r) => {
    if (r.views == null) return { ...r, ratio: null, ratio_basis: null };
    const others = rows.filter((o) => o.creator && o.creator === r.creator && o.id !== r.id && o.views != null);
    if (others.length) return { ...r, ratio: r.views / (others.reduce((a, o) => a + o.views!, 0) / others.length), ratio_basis: "moyenne du créateur" as const };
    if (r.creator_followers) return { ...r, ratio: r.views / r.creator_followers, ratio_basis: "abonnés" as const };
    return { ...r, ratio: null, ratio_basis: null };
  });
}

/** CSV avec en-tête (séparateur , ou ;). Colonnes reconnues : url, creator/createur, concept, mechanic/mecanique, posted_at/date, views/vues, likes, comments/commentaires, shares/partages, followers/abonnes, notes. */
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const split = (l: string) => {
    const out: string[] = []; let cur = "", q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ""; } else cur += ch;
    }
    out.push(cur); return out.map((s) => s.trim());
  };
  const ALIAS: Record<string, string> = { createur: "creator", mecanique: "mechanic", date: "posted_at", vues: "views", commentaires: "comments", partages: "shares", followers: "creator_followers", abonnes: "creator_followers" };
  const head = split(lines[0]).map((h) => { const k = h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_"); return ALIAS[k] ?? k; });
  return lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [head[i], v])));
}

export function importResearchCsv(d: DatabaseSync, text: string) {
  const errors: string[] = []; let ok = 0;
  parseCsv(text).forEach((row, i) => { try { addResearchVideo(d, row); ok++; } catch (e) { errors.push(`ligne ${i + 2} : ${(e as Error).message}`); } });
  return { ok, errors };
}

export function researchReport(d: DatabaseSync) {
  const rows = listResearch(d);
  const mech = new Map<string, number>();
  for (const r of rows) if (r.mechanic) mech.set(r.mechanic, (mech.get(r.mechanic) ?? 0) + 1);
  return {
    count: rows.length,
    creators: new Set(rows.map((r) => r.creator).filter(Boolean)).size,
    withViews: rows.filter((r) => r.views != null).length,
    overperformers: rows.filter((r) => r.ratio != null).sort((a, b) => b.ratio! - a.ratio!).slice(0, 5),
    mechanics: [...mech.entries()].sort((a, b) => b[1] - a[1]),
  };
}

// ---------- Laboratoire d'idées ----------
export type IdeaRow = { id: number; batch_id: number; idea: Idea; total: number; status: "nouvelle" | "trop_proche" | "utilisee"; similar_to: number | null };
const toRow = (r: { id: number; batch_id: number; data: string; total: number; status: IdeaRow["status"]; similar_to: number | null }): IdeaRow =>
  ({ id: r.id, batch_id: r.batch_id, idea: JSON.parse(r.data), total: r.total, status: r.status, similar_to: r.similar_to });

export const listIdeas = (d: DatabaseSync, batchId?: number) =>
  (batchId == null ? d.prepare("SELECT * FROM ideas ORDER BY id DESC").all() : d.prepare("SELECT * FROM ideas WHERE batch_id = ? ORDER BY total DESC, id").all(batchId)).map((r) => toRow(r as never));
export const getIdea = (d: DatabaseSync, id: number) => { const r = d.prepare("SELECT * FROM ideas WHERE id = ?").get(id); return r ? toRow(r as never) : undefined; };
export const listBatches = (d: DatabaseSync) => d.prepare("SELECT b.*, count(i.id) n FROM idea_batches b LEFT JOIN ideas i ON i.batch_id = b.id GROUP BY b.id ORDER BY b.id DESC").all() as { id: number; provider: string; brief: string; created_at: string; n: number }[];

/** Ce qui existe déjà : idées gardées + histoires produites (pour éviter les répétitions). */
function history(d: DatabaseSync) {
  const ideas = listIdeas(d).filter((r) => r.status !== "trop_proche").map((r) => ({ id: r.id, ...r.idea }));
  const stories = (d.prepare("SELECT s.data FROM stories s").all() as { data: string }[]).map((r) => JSON.parse(r.data) as Story);
  const storyDims = stories.map((s) => ({ id: null as number | null, universe: s.title, rule: s.rule, characters: s.protagonist, conflict: s.problem, structure: s.progression, reveal: s.reveal }));
  return { dims: [...ideas, ...storyDims], avoid: [...ideas.map((i) => `${i.title} (${i.rule})`), ...stories.map((s) => `${s.title} (${s.rule})`)] };
}

/** Enregistre un lot déjà produit (par un fournisseur ou importé depuis Claude Code). Valide, note, filtre les doublons. */
export function saveIdeaBatch(d: DatabaseSync, provider: string, brief: string, raw: unknown) {
  const parsed = IdeaBatch.safeParse(raw);
  if (!parsed.success) throw new Error(`Lot d'idées invalide : ${zodMessage(parsed.error)}`);
  const h = history(d);
  d.exec("BEGIN");
  try {
    const batchId = Number(d.prepare("INSERT INTO idea_batches (provider, brief) VALUES (?, ?)").run(provider, brief).lastInsertRowid);
    const ins = d.prepare("INSERT INTO ideas (batch_id, data, total, status, similar_to) VALUES (?, ?, ?, ?, ?)");
    for (const idea of parsed.data.ideas) {
      const near = tooSimilar(idea, h.dims);
      const id = Number(ins.run(batchId, JSON.stringify(idea), totalScore(idea.scores), near ? "trop_proche" : "nouvelle", near?.id ?? null).lastInsertRowid);
      if (!near) h.dims.push({ id, ...idea });
    }
    d.exec("COMMIT");
    return batchId;
  } catch (e) { d.exec("ROLLBACK"); throw e; }
}

export async function generateIdeas(d: DatabaseSync, p: TextProvider, brief: string, n = 10) {
  if (n < 10) throw new Error("Le laboratoire génère au moins 10 idées par demande.");
  return saveIdeaBatch(d, p.name, brief, await p.ideas(brief, n, history(d).avoid));
}

export const topIdeas = (d: DatabaseSync, batchId: number, k = 3) => listIdeas(d, batchId).filter((r) => r.status === "nouvelle").slice(0, k);

// ---------- Scénarisation ----------
export function saveStory(d: DatabaseSync, projectId: number, raw: unknown, ideaId: number | null = null) {
  const parsed = Story.safeParse(raw);
  if (!parsed.success) throw new Error(`Scénario invalide : ${zodMessage(parsed.error)}`);
  const dur = storyDuration(parsed.data);
  d.prepare(`INSERT INTO stories (project_id, idea_id, data, duration_s) VALUES (?, ?, ?, ?)
             ON CONFLICT(project_id) DO UPDATE SET data = excluded.data, duration_s = excluded.duration_s, updated_at = datetime('now')`)
    .run(projectId, ideaId, JSON.stringify(parsed.data), dur);
  return parsed.data;
}

export function getStory(d: DatabaseSync, projectId: number) {
  const r = d.prepare("SELECT * FROM stories WHERE project_id = ?").get(projectId) as { data: string; duration_s: number; idea_id: number | null } | undefined;
  return r ? { story: JSON.parse(r.data) as Story, duration_s: r.duration_s, idea_id: r.idea_id } : undefined;
}

/** Idée retenue + scénario déjà écrit (fournisseur ou Claude Code) → production. */
export function productionFromStory(d: DatabaseSync, ideaId: number, raw: unknown) {
  const row = getIdea(d, ideaId);
  if (!row) throw new Error("Idée introuvable");
  if (row.status === "trop_proche") throw new Error("Cette idée a été écartée comme trop proche d'une autre");
  const pid = createProject(d, { title: row.idea.title, concept: row.idea.rule, territory: row.idea.territory });
  try { saveStory(d, pid, raw, ideaId); } catch (e) { d.prepare("DELETE FROM projects WHERE id = ?").run(pid); throw e; }
  updateProject(d, pid, { status: "ecriture" });
  d.prepare("UPDATE ideas SET status = 'utilisee' WHERE id = ?").run(ideaId);
  return pid;
}

/** Idée retenue → le fournisseur écrit le scénario → production. */
export async function produceFromIdea(d: DatabaseSync, p: TextProvider, ideaId: number) {
  const row = getIdea(d, ideaId);
  if (!row) throw new Error("Idée introuvable");
  return productionFromStory(d, ideaId, await p.story(row.idea));
}
