// SQLite intégré à Node (node:sqlite) : aucune dépendance native à compiler.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export const STATUSES = ["idee", "ecriture", "production", "montage", "terminee", "publiee"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = {
  idee: "Idée", ecriture: "Écriture", production: "Production", montage: "Montage", terminee: "Terminée", publiee: "Publiée",
};

export type Project = {
  id: number; title: string; concept: string; territory: string; status: Status;
  export_path: string | null; duration_s: number | null; created_at: string; updated_at: string;
};
export type Publication = {
  id: number; project_id: number | null; url: string; published_at: string; views: number | null;
  likes: number | null; comments: number | null; shares: number | null;
};

// Chaque entrée s'applique une seule fois, dans l'ordre. Ne jamais modifier une entrée existante : en ajouter une.
const MIGRATIONS = [
  `CREATE TABLE projects (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL CHECK (length(trim(title)) > 0),
     concept TEXT NOT NULL DEFAULT '',
     territory TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'idee' CHECK (status IN ('idee','ecriture','production','montage','terminee','publiee')),
     export_path TEXT,
     duration_s REAL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE publications (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
     url TEXT NOT NULL,
     published_at TEXT NOT NULL,
     views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER);`,
  `CREATE TABLE research_videos (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     url TEXT NOT NULL UNIQUE,
     creator TEXT NOT NULL DEFAULT '',
     concept TEXT NOT NULL DEFAULT '',
     mechanic TEXT NOT NULL DEFAULT '',
     posted_at TEXT,
     views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, creator_followers INTEGER,
     notes TEXT NOT NULL DEFAULT '',
     added_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE idea_batches (
     id INTEGER PRIMARY KEY AUTOINCREMENT, provider TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE ideas (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     batch_id INTEGER NOT NULL REFERENCES idea_batches(id) ON DELETE CASCADE,
     data TEXT NOT NULL, total INTEGER NOT NULL,
     status TEXT NOT NULL DEFAULT 'nouvelle' CHECK (status IN ('nouvelle','trop_proche','utilisee')),
     similar_to INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE stories (
     project_id INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
     idea_id INTEGER REFERENCES ideas(id) ON DELETE SET NULL,
     data TEXT NOT NULL, duration_s REAL NOT NULL,
     updated_at TEXT NOT NULL DEFAULT (datetime('now')));`,
  `CREATE TABLE characters (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL UNIQUE COLLATE NOCASE,
     description TEXT NOT NULL DEFAULT '',
     look TEXT NOT NULL, voice TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE character_usage (
     character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
     project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     used_at TEXT NOT NULL DEFAULT (datetime('now')),
     PRIMARY KEY (character_id, project_id));
   CREATE TABLE scene_renders (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     scene_id TEXT NOT NULL, version INTEGER NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('en_cours','ok','echec')),
     clip_path TEXT, srt_path TEXT, duration_s REAL, meta TEXT, error TEXT,
     validated INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     UNIQUE (project_id, scene_id, version));
   CREATE TABLE final_renders (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     version INTEGER NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('en_cours','ok','echec')),
     path TEXT, srt_path TEXT, qc TEXT, error TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')));
   CREATE TABLE costs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
     provider TEXT NOT NULL, kind TEXT NOT NULL, quantity REAL NOT NULL,
     estimated_eur REAL NOT NULL DEFAULT 0, actual_eur REAL, request_id TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now')));`,
  `ALTER TABLE publications ADD COLUMN hook_type TEXT NOT NULL DEFAULT '';
   ALTER TABLE publications ADD COLUMN created_at TEXT NOT NULL DEFAULT '';
   CREATE UNIQUE INDEX publications_url ON publications(url);
   CREATE TABLE snapshots (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     publication_id INTEGER NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
     checkpoint TEXT NOT NULL CHECK (checkpoint IN ('1h','24h','7j','autre')),
     taken_at TEXT NOT NULL DEFAULT (datetime('now')),
     views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER,
     avg_watch_s REAL, completion_rate REAL, new_followers INTEGER);
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  // Voix par défaut passées de Kokoro à Piper (celles de la vidéo publiée)
  `UPDATE characters SET voice = CASE
     WHEN voice LIKE '%am_michael%' THEN '{"engine":"piper","model":"fr_FR-tom-medium","speed":0.82}'
     WHEN voice LIKE '%[["ff_siwis",1]],"speed":1.15%' THEN '{"engine":"piper","model":"fr_FR-siwis-medium","speed":0.75}'
     WHEN voice LIKE '%[["ff_siwis",1]]%' THEN '{"engine":"piper","model":"fr_FR-siwis-medium","speed":0.85}'
     WHEN voice LIKE '%0.65]]%' THEN '{"engine":"piper","model":"fr_FR-upmc-medium","speaker":1,"speed":1.2}'
     WHEN voice LIKE '%am_onyx%' THEN '{"engine":"piper","model":"fr_FR-upmc-medium","speaker":1,"speed":0.95}'
     WHEN voice LIKE '%am_fenrir%' THEN '{"engine":"piper","model":"fr_FR-upmc-medium","speaker":0,"speed":0.9}'
     WHEN voice LIKE '%bm_george%' THEN '{"engine":"piper","model":"fr_FR-tom-medium","speed":0.95}'
     ELSE voice END WHERE voice NOT LIKE '%"engine"%';`,
];

let cached: DatabaseSync | null = null;

export function openDb(path = process.env.STUDIO_DB ?? resolve(process.cwd(), "storage/studio.db")): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  const v = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec("BEGIN"); db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version = ${i + 1}`); db.exec("COMMIT");
  }
  return db;
}

export const db = () => (cached ??= openDb());

export function createProject(d: DatabaseSync, p: { title: string; concept?: string; territory?: string }): number {
  const title = p.title.trim();
  if (!title) throw new Error("Le titre est obligatoire.");
  const r = d.prepare("INSERT INTO projects (title, concept, territory) VALUES (?, ?, ?)").run(title, p.concept?.trim() ?? "", p.territory?.trim() ?? "");
  return Number(r.lastInsertRowid);
}

export function updateProject(d: DatabaseSync, id: number, p: Partial<Pick<Project, "title" | "concept" | "territory" | "status" | "export_path" | "duration_s">>) {
  if (p.status && !STATUSES.includes(p.status)) throw new Error(`Statut inconnu : ${p.status}`);
  if (p.title !== undefined && !p.title.trim()) throw new Error("Le titre est obligatoire.");
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) return;
  // ponytail: noms de colonnes tirés du type ci-dessus, jamais de l'utilisateur
  d.prepare(`UPDATE projects SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`)
    .run(...keys.map((k) => (p[k] ?? null) as string | number | null), id);
}

export const getProject = (d: DatabaseSync, id: number) => d.prepare("SELECT * FROM projects WHERE id = ?").get(id) as Project | undefined;
export const listProjects = (d: DatabaseSync) => d.prepare("SELECT * FROM projects ORDER BY updated_at DESC, id DESC").all() as Project[];
export const deleteProject = (d: DatabaseSync, id: number) => d.prepare("DELETE FROM projects WHERE id = ?").run(id);

export function dashboardStats(d: DatabaseSync) {
  const count = (sql: string) => (d.prepare(sql).get() as { n: number }).n;
  const avg = d.prepare("SELECT avg(views) v, avg(likes) l, count(views) n FROM publications").get() as { v: number | null; l: number | null; n: number };
  return {
    total: count("SELECT count(*) n FROM projects"),
    inProduction: count("SELECT count(*) n FROM projects WHERE status IN ('ecriture','production','montage')"),
    done: count("SELECT count(*) n FROM projects WHERE status IN ('terminee','publiee')"),
    publications: count("SELECT count(*) n FROM publications"),
    // null = données indisponibles (aucune publication avec des vues) : on n'invente rien
    avgViews: avg.n ? Math.round(avg.v!) : null,
    avgLikes: avg.n ? Math.round(avg.l ?? 0) : null,
    latest: d.prepare("SELECT * FROM projects ORDER BY updated_at DESC, id DESC LIMIT 5").all() as Project[],
  };
}
