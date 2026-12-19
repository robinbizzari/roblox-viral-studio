import type { Idea } from "../../schemas/editorial.ts";

/** Fournisseur de texte interchangeable. Les sorties sont validées par Zod en aval : un fournisseur peut se tromper. */
export interface TextProvider {
  name: string;
  /** brief = consigne libre ; avoid = titres et règles déjà utilisés. */
  ideas(brief: string, n: number, avoid: string[]): Promise<unknown>;
  story(idea: Idea): Promise<unknown>;
}
