"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, createProject, updateProject, deleteProject, STATUSES, type Status } from "@/database/db";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function createAction(f: FormData) {
  const id = createProject(db(), { title: str(f, "title"), concept: str(f, "concept"), territory: str(f, "territory") });
  revalidatePath("/", "layout");
  redirect(`/production/${id}`);
}

export async function updateAction(id: number, f: FormData) {
  const status = str(f, "status") as Status;
  if (!STATUSES.includes(status)) throw new Error("Statut inconnu");
  updateProject(db(), id, { title: str(f, "title"), concept: str(f, "concept"), territory: str(f, "territory"), status });
  revalidatePath("/", "layout");
}

export async function deleteAction(id: number) {
  deleteProject(db(), id);
  revalidatePath("/", "layout");
  redirect("/production");
}
