import { notFound } from "next/navigation";

// Sections prévues dans les phases suivantes du cahier des charges.
const SOON: Record<string, [string, string]> = {
  ideas: ["Idées", "Phase 2 : veille, laboratoire d'idées (notation sur 100), scénarisation et découpage JSON."],
  library: ["Bibliothèque", "Phase 3 : personnages permanents, décors, voix et sons réutilisables."],
  analytics: ["Analytics", "Phase 5 : relevés à 1 h, 24 h et 7 jours, comparaisons et rapports."],
  settings: ["Paramètres", "Phase 6 : fournisseurs, budgets, tentatives maximales et générations simultanées."],
};

export default async function Section({ params }: { params: Promise<{ section: string }> }) {
  const s = SOON[(await params).section];
  if (!s) notFound();
  return <><h1>{s[0]}</h1><div className="card muted">{s[1]}</div></>;
}
