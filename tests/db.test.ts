import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, createProject, updateProject, getProject, listProjects, deleteProject, dashboardStats } from "../src/database/db.ts";

test("projets : création, mise à jour, statistiques, suppression", () => {
  const d = openDb(":memory:");
  assert.deepEqual(dashboardStats(d).avgViews, null, "sans publication, la moyenne est indisponible");

  const a = createProject(d, { title: "  Dans cette ville — Partie 1 ", territory: "Économie et systèmes sociaux" });
  const b = createProject(d, { title: "Idée 2" });
  assert.equal(getProject(d, a)!.title, "Dans cette ville — Partie 1");
  assert.equal(getProject(d, a)!.status, "idee");

  updateProject(d, a, { status: "terminee", export_path: "exports/a.mp4", duration_s: 101 });
  updateProject(d, b, { status: "montage" });
  const s = dashboardStats(d);
  assert.equal(s.total, 2); assert.equal(s.done, 1); assert.equal(s.inProduction, 1);

  assert.throws(() => createProject(d, { title: "   " }), /obligatoire/);
  assert.throws(() => updateProject(d, a, { status: "nimporte" as never }), /Statut inconnu/);

  d.prepare("INSERT INTO publications (project_id, url, published_at, views, likes) VALUES (?, 'u', '2026-12-18', 1000, 50)").run(a);
  assert.equal(dashboardStats(d).avgViews, 1000);

  deleteProject(d, a);
  assert.equal(listProjects(d).length, 1);
  assert.equal((d.prepare("SELECT project_id FROM publications").get() as { project_id: null }).project_id, null, "la publication reste, détachée");
});

test("les migrations ne se rejouent pas", () => {
  const d = openDb(":memory:");
  assert.equal((d.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 2);
});
