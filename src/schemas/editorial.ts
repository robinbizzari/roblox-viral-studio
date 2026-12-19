import { z } from "zod";
import { TERRITORIES } from "./territories.ts";

// Notation du cahier des charges (section 5) : total sur 100.
export const CRITERIA = {
  accroche: 20, originalite: 20, potentiel_narratif: 15, emotion: 15, simplicite: 10, potentiel_visuel: 10, potentiel_discussion: 10,
} as const;
export type Criterion = keyof typeof CRITERIA;
export const CRITERIA_LABEL: Record<Criterion, string> = {
  accroche: "Accroche", originalite: "Originalité", potentiel_narratif: "Potentiel narratif", emotion: "Émotion",
  simplicite: "Simplicité", potentiel_visuel: "Potentiel visuel", potentiel_discussion: "Potentiel de discussion",
};

const scoreShape = Object.fromEntries(
  Object.entries(CRITERIA).map(([k, max]) => [k, z.number().min(0).max(max)]),
) as { [K in Criterion]: z.ZodNumber };
export const Scores = z.object(scoreShape);
export type Scores = z.infer<typeof Scores>;

const txt = z.string().trim().min(1);

// Les six dimensions servent aussi à la détection de similarité (guide de différenciation, section 2).
export const Idea = z.object({
  title: txt,
  hook: txt, // les 3 premières secondes
  territory: z.enum(TERRITORIES),
  universe: txt,
  rule: txt,
  characters: txt,
  conflict: txt,
  structure: txt,
  reveal: txt,
  mechanic: txt, // mécanique narrative / psychologique utilisée
  scores: Scores,
});
export type Idea = z.infer<typeof Idea>;
export const IdeaBatch = z.object({ ideas: z.array(Idea).min(1) });

export const Scene = z.object({
  scene_id: txt,
  duration: z.number().positive().max(30),
  location: txt,
  characters: z.array(txt),
  action: txt,
  camera: txt,
  dialogue: z.array(z.object({ character: txt, line: txt })),
  narration: z.string(),
  emotion: txt,
  sound_effects: z.array(z.string()),
  transition: txt,
  visual_prompt: txt,
});
export type Scene = z.infer<typeof Scene>;

export const Story = z.object({
  title: txt,
  hook: txt,
  hooks: z.array(txt).length(3), // trois accroches différentes pour le meilleur concept
  rule: txt,
  protagonist: txt,
  problem: txt,
  progression: txt,
  reveal: txt,
  conclusion: txt,
  scenes: z.array(Scene).min(1),
}).superRefine((s, ctx) => {
  const ids = new Set<string>();
  s.scenes.forEach((sc, i) => {
    if (ids.has(sc.scene_id)) ctx.addIssue({ code: "custom", path: ["scenes", i, "scene_id"], message: `scene_id en double : ${sc.scene_id}` });
    ids.add(sc.scene_id);
  });
});
export type Story = z.infer<typeof Story>;

export const totalScore = (s: Scores) => Math.round(Object.values(s).reduce((a, b) => a + b, 0));
export const storyDuration = (s: Pick<Story, "scenes">) => s.scenes.reduce((a, sc) => a + sc.duration, 0);

/** Message lisible pour une erreur Zod (affiché dans l'interface). */
export const zodMessage = (e: z.ZodError) => e.issues.map((i) => `${i.path.join(".") || "racine"} : ${i.message}`).join(" · ");
