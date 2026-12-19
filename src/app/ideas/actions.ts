"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/database/db";
import { generateIdeas, saveIdeaBatch, produceFromIdea, addResearchVideo, importResearchCsv, saveStory } from "@/modules/editorial";
import { textProvider } from "@/providers/text";
import { learnings } from "@/modules/analytics";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const back = (path: string, err?: unknown, extra = ""): never => {
  revalidatePath("/", "layout");
  const q = err ? `?err=${encodeURIComponent(err instanceof Error ? err.message : String(err))}` : extra;
  redirect(path + q);
};

export async function generateAction(f: FormData) {
  let id: number;
  try { id = await generateIdeas(db(), textProvider(str(f, "provider")), [str(f, "brief"), f.has("learn") ? learnings(db()).brief : ""].filter(Boolean).join("\n"), Math.max(10, Math.min(30, Number(str(f, "n")) || 10))); }
  catch (e) { return back("/ideas", e); }
  back(`/ideas`, undefined, `?batch=${id}`);
}

export async function importIdeasAction(f: FormData) {
  let id: number;
  try { id = saveIdeaBatch(db(), "import", str(f, "brief"), JSON.parse(str(f, "json"))); }
  catch (e) { return back("/ideas", e instanceof SyntaxError ? new Error(`JSON illisible : ${e.message}`) : e); }
  back(`/ideas`, undefined, `?batch=${id}`);
}

export async function produceAction(ideaId: number, f: FormData) {
  let pid: number;
  try { pid = await produceFromIdea(db(), textProvider(str(f, "provider")), ideaId); }
  catch (e) { return back("/ideas", e); }
  back(`/production/${pid}`);
}

export async function addVideoAction(f: FormData) {
  try { addResearchVideo(db(), Object.fromEntries(f.entries())); } catch (e) { return back("/ideas/research", e); }
  back("/ideas/research");
}

export async function importCsvAction(f: FormData) {
  const file = f.get("csv");
  if (!(file instanceof File) || !file.size) return back("/ideas/research", "Choisis un fichier CSV");
  const r = importResearchCsv(db(), await file.text());
  back("/ideas/research", r.errors.length ? `${r.ok} importées, ${r.errors.length} erreurs : ${r.errors.slice(0, 3).join(" ; ")}` : undefined, `?ok=${r.ok}`);
}

export async function saveStoryAction(projectId: number, f: FormData) {
  try { saveStory(db(), projectId, JSON.parse(str(f, "json"))); }
  catch (e) { return back(`/production/${projectId}`, e instanceof SyntaxError ? new Error(`JSON illisible : ${e.message}`) : e); }
  back(`/production/${projectId}`, undefined, "?ok=1");
}
