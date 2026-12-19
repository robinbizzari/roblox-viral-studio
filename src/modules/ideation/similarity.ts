// Détection de similarité (guide de différenciation, section 2) : une idée doit différer
// d'une idée existante dans au moins deux des six dimensions. Mesure : Jaccard sur les mots porteurs.
export const DIMENSIONS = ["universe", "rule", "characters", "conflict", "structure", "reveal"] as const;
type Dims = Record<(typeof DIMENSIONS)[number], string>;

const STOP = new Set("le la les un une des de du d l et ou a à au aux en dans sur pour par avec sans qui que quoi dont ce cette ces son sa ses leur leurs il elle ils elles on se sa plus moins tout tous toute est sont être avoir ne pas y n s qu c".split(" "));

export function words(s: string): Set<string> {
  return new Set(
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => w.replace(/(s|x)$/, "")), // pluriels simples
  );
}

export function jaccard(a: string, b: string) {
  const A = words(a), B = words(b);
  if (!A.size && !B.size) return 1;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export const DIFFERENT = 0.3; // en dessous : la dimension compte comme différente

/** Nombre de dimensions où les deux idées diffèrent vraiment. */
export function differingDimensions(a: Dims, b: Dims) {
  return DIMENSIONS.filter((d) => jaccard(a[d], b[d]) < DIFFERENT).length;
}

/** Renvoie l'idée existante trop proche (moins de 2 dimensions différentes), ou null. */
export function tooSimilar<T extends Dims>(idea: Dims, existing: T[]): T | null {
  for (const e of existing) if (differingDimensions(idea, e) < 2) return e;
  return null;
}
