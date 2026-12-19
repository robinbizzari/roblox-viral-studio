import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, createProject, updateProject, getProject, dashboardStats } from "../src/database/db.ts";
import { addPublication, addSnapshot, listPublications, rates, compare, latest, at, getSettings, saveSettings, checkBudget } from "../src/modules/analytics.ts";

test("publications : relevés, taux seulement si les dénominateurs existent", () => {
  const d = openDb(":memory:");
  const pid = createProject(d, { title: "Sirène", territory: "Mystères et histoires cachées" });
  updateProject(d, pid, { duration_s: 75 });
  const pub = addPublication(d, { project_id: pid, url: "https://www.tiktok.com/@x/video/1", published_at: "2026-12-19", hook_type: "anomalie" });
  assert.equal(getProject(d, pid)!.status, "publiee");
  assert.throws(() => addPublication(d, { url: "x", published_at: "2026-12-19" }), /URL/);
  assert.throws(() => addSnapshot(d, pub, "24h", {}), /vide/);
  addSnapshot(d, pub, "1h", { views: "1,2k", likes: "100" });
  let s = latest(listPublications(d)[0].snaps)!;
  assert.equal(s.views, 1200);
  assert.equal(rates(s).engagement, null, "sans commentaires ni partages : pas de taux d'engagement");
  assert.ok(Math.abs(rates(s).likeRate! - 100 / 1200) < 1e-9);
  addSnapshot(d, pub, "24h", { views: "10k", likes: "800", comments: "50", shares: "150", completion_rate: "35%" });
  s = latest(listPublications(d)[0].snaps)!;
  assert.equal(s.checkpoint, "24h"); assert.equal(rates(s).engagement, 0.1); assert.equal(s.completion_rate, 0.35);
  assert.equal(at(listPublications(d)[0].snaps, "7j"), undefined, "rétention à 7 j inconnue tant qu'elle n'est pas saisie");
  assert.throws(() => addSnapshot(d, pub, "7j", { completion_rate: "150" }), /complétion/);
  assert.equal(dashboardStats(d).avgViews, 10000, "le dashboard suit le dernier relevé");
  const c = compare(d);
  assert.deepEqual(c.territory[0], { key: "Mystères et histoires cachées", n: 1, avg: 10000 });
  assert.equal(c.duration[0].key, "55–90 s");
});

test("paramètres et budgets", () => {
  const d = openDb(":memory:");
  const pid = createProject(d, { title: "P" });
  assert.equal(getSettings(d).max_attempts, "2");
  assert.throws(() => saveSettings(d, { max_attempts: "0" }), /entier/);
  checkBudget(d, pid, 0); // le local est gratuit : toujours autorisé
  assert.throws(() => checkBudget(d, pid, 0.5), /Budget par vidéo/, "budget 0 € par défaut : aucune dépense sans accord");
  saveSettings(d, { budget_video_eur: "2", budget_day_eur: "1" });
  assert.throws(() => checkBudget(d, pid, 1.5), /quotidien/);
  checkBudget(d, pid, 0.5);
});

test("apprentissage : rien avant 3 vidéos, puis gagnants/perdants et consigne pour l'IA", async () => {
  const { learnings, adjustedTotal, importStatsCsv } = await import("../src/modules/analytics.ts");
  const { parseCsv } = await import("../src/modules/editorial.ts");
  const d = openDb(":memory:");
  const mk = (title: string, territory: string, views: string, hook: string) => {
    const pid = createProject(d, { title, territory });
    const pub = addPublication(d, { project_id: pid, url: `https://t.tk/${title}`, published_at: "2026-12-19", hook_type: hook });
    addSnapshot(d, pub, "24h", { views });
  };
  mk("A", "Économie et systèmes sociaux", "10000", "injustice"); mk("B", "Économie et systèmes sociaux", "8000", "injustice");
  assert.equal(learnings(d).ready, false, "2 vidéos : trop tôt pour conclure");
  assert.equal(learnings(d).brief, "");
  mk("C", "Mystères et histoires cachées", "1000", "anomalie"); mk("D", "Mystères et histoires cachées", "1500", "anomalie");
  const L = learnings(d);
  assert.equal(L.ready, true); assert.equal(L.winners[0].title, "A"); assert.equal(L.losers[0].title, "C");
  assert.match(L.brief, /Économie et systèmes sociaux ×/); assert.match(L.brief, /7 idées sur 10/);
  assert.ok(adjustedTotal(80, { territory: "Économie et systèmes sociaux", mechanic: "x" }, L) > 80);
  assert.ok(adjustedTotal(80, { territory: "Mystères et histoires cachées", mechanic: "x" }, L) < 80);
  assert.ok(adjustedTotal(80, { territory: "Mystères et histoires cachées", mechanic: "x" }, L) >= 75, "correction plafonnée");
  const r = importStatsCsv(d, "Lien;Vues;J'aime;Relevé\nhttps://t.tk/A;20000;900;7j\nhttps://t.tk/E;500;10;24h", parseCsv);
  assert.equal(r.ok, 2); assert.equal(learnings(d).n, 5);
});
