import { offline } from "./offline.ts";
import { gemini } from "./gemini.ts";
import type { TextProvider } from "./types.ts";

/** Gemini si une clé est configurée, sinon le générateur hors ligne. */
export function textProviders(): TextProvider[] {
  return process.env.GEMINI_API_KEY ? [gemini, offline] : [offline];
}
export function textProvider(name?: string): TextProvider {
  const all = textProviders();
  return all.find((p) => p.name === name) ?? all[0];
}
