import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, getProject } from "../src/database/db.ts";
import { addResearchVideo, listResearch, importResearchCsv, researchReport, generateIdeas, saveIdeaBatch, topIdeas, listIdeas, produceFromIdea, getStory, saveStory } from "../src/modules/editorial.ts";
import { offline } from "../src/providers/text/offline.ts";
import { gemini, callGemini } from "../src/providers/text/gemini.ts";
import { differingDimensions } from "../src/modules/ideation/similarity.ts";
import { storyDuration } from "../src/schemas/editorial.ts";

test("veille : ajout, CSV, surperformance, données indisponibles", () => {
  const d = openDb(":memory:");
  addResearchVideo(d, { url: "https://www.tiktok.com/@a/video/1", creator: "a", views: "100k" });
  addResearchVideo(d, { url: "https://www.tiktok.com/@a/video/2", creator: "a", views: "20 000" });
  addResearchVideo(d, { url: "https://www.tiktok.com/@b/video/3", creator: "b", views: "50000", creator_followers: "10k" });
  addResearchVideo(d, { url: "https://www.tiktok.com/@c/video/4", creator: "c" });
  assert.throws(() => addResearchVideo(d, { url: "pas une url" }), /URL invalide/);
  const r = Object.fromEntries(listResearch(d).map((x) => [x.url.slice(-1), x]));
  assert.equal(r["1"].ratio, 5); assert.equal(r["1"].ratio_basis, "moyenne du créateur");
  assert.equal(r["3"].ratio, 5); assert.equal(r["3"].ratio_basis, "abonnés");
  assert.equal(r["4"].ratio, null, "sans vues : indisponible, rien d'inventé");

  const res = importResearchCsv(d, 'URL;Créateur;Vues;Mécanique\nhttps://x.y/5;"d; e";1,3m;règle sociale\nmauvaise;z;1;\nhttps://x.y/6;"d; e";12k;règle sociale');
  assert.equal(res.ok, 2); assert.equal(res.errors.length, 1); assert.match(res.errors[0], /ligne 3/);
  assert.equal(listResearch(d).find((x) => x.url === "https://x.y/5")!.views, 1_300_000);
  assert.deepEqual(researchReport(d).mechanics[0], ["règle sociale", 2]);
});

test("laboratoire : 10 idées minimum, notes /100, doublons écartés, top 3", async () => {
  const d = openDb(":memory:");
  await assert.rejects(generateIdeas(d, offline, "x", 5), /au moins 10/);
  const b1 = await generateIdeas(d, offline, "lot 1", 12);
  const rows = listIdeas(d, b1);
  assert.equal(rows.length, 12);
  for (const r of rows) assert.ok(r.total >= 0 && r.total <= 100);
  const top = topIdeas(d, b1);
  assert.equal(top.length, 3); assert.ok(top[0].total >= top[2].total);
  // le même lot rejoué : tout doit être écarté comme trop proche de l'historique
  const b2 = saveIdeaBatch(d, "test", "rejeu", { ideas: rows.map((r) => r.idea) });
  assert.ok(listIdeas(d, b2).every((r) => r.status === "trop_proche"));
  assert.deepEqual(topIdeas(d, b2), []);
  assert.throws(() => saveIdeaBatch(d, "test", "", { ideas: [{ title: "x" }] }), /invalide/);
});

test("similarité : changer seulement le nom ne suffit pas", () => {
  const a = { universe: "ville où le loyer dépend des likes", rule: "moins de cent likes et la maison rétrécit", characters: "une famille", conflict: "la famille vit dans une boîte", structure: "escalade", reveal: "un seul homme génère les likes" };
  assert.ok(differingDimensions(a, { ...a, universe: "cité où le loyer dépend des likes" }) < 2);
  assert.ok(differingDimensions(a, { ...a, rule: "les pigeons votent aux élections", reveal: "le maire est un pigeon" }) >= 2);
});

test("scénarisation : idée → production avec découpage validé", async () => {
  const d = openDb(":memory:");
  const b = await generateIdeas(d, offline, "", 10);
  const best = topIdeas(d, b, 1)[0];
  const pid = await produceFromIdea(d, offline, best.id);
  const s = getStory(d, pid)!;
  assert.equal(getProject(d, pid)!.status, "ecriture");
  assert.equal(s.story.hooks.length, 3);
  assert.equal(s.duration_s, storyDuration(s.story), "durée totale = somme des scènes");
  assert.equal(listIdeas(d).find((r) => r.id === best.id)!.status, "utilisee");
  const bad = { ...s.story, scenes: [s.story.scenes[0], s.story.scenes[0]] };
  assert.throws(() => saveStory(d, pid, bad), /en double/);
});

test("gemini : requête et lecture de la réponse (sans réseau)", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let sent: { url: string; init: RequestInit } | null = null;
  const fake = (async (url: string, init: RequestInit) => { sent = { url, init }; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] })); }) as unknown as typeof fetch;
  assert.deepEqual(await callGemini("p", fake), { ok: 1 });
  assert.equal((sent!.init.headers as Record<string, string>)["x-goog-api-key"], "test-key", "la clé passe en en-tête, jamais dans l'URL");
  assert.ok(!sent!.url.includes("test-key"));
  const bad = (async () => new Response("quota", { status: 429 })) as unknown as typeof fetch;
  await assert.rejects(callGemini("p", bad), /Gemini 429/);
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(gemini.ideas("", 10, []), /GEMINI_API_KEY/);
});
