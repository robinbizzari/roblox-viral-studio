// Fournisseur hors ligne : assemble des concepts à partir de gabarits. Gratuit, sans réseau, déterministe.
// Les notes sont une estimation heuristique : un vrai modèle (Gemini, Claude Code) fait mieux.
import { TERRITORIES } from "../../schemas/territories.ts";
import type { TextProvider } from "./types.ts";

type T = (typeof TERRITORIES)[number];
const SEEDS: Record<T, { universe: string; rule: string; conflict: string; reveal: string }[]> = {
  "Économie et systèmes sociaux": [
    { universe: "une ville où les souvenirs servent de monnaie", rule: "chaque achat efface un souvenir choisi par le vendeur", conflict: "un garçon doit payer le loyer de sa mère sans oublier son père", reveal: "le maire collectionne les souvenirs de toute la ville pour revivre une seule journée" },
    { universe: "un quartier où le temps de parole est rationné", rule: "chaque habitant n'a droit qu'à cent mots par jour", conflict: "une fille muette depuis des mois doit avouer un secret avant minuit", reveal: "les mots non dits sont revendus aux riches qui parlent sans limite" },
    { universe: "une ville où ton loyer dépend de tes likes", rule: "moins de cent likes par jour et ta maison rétrécit", conflict: "une famille vit dans une maison de la taille d'une boîte à chaussures", reveal: "les likes sont tous générés par une seule personne, cachée dans la tour" },
  ],
  "Mystères et histoires cachées": [
    { universe: "une ville où personne ne dort jamais", rule: "dormir est interdit depuis cinquante ans", conflict: "un enfant découvre qu'il rêve en plein jour", reveal: "la ville entière est le rêve d'un seul dormeur caché sous la mairie" },
    { universe: "un village où une porte apparaît chaque nuit", rule: "celui qui l'ouvre revient avec un an de moins", conflict: "un vieil homme veut redevenir jeune pour sauver sa femme", reveal: "la porte prend les années pour les donner à quelqu'un d'autre" },
    { universe: "une ville où les ombres se détachent à 22 h", rule: "il faut rentrer avant que ton ombre parte sans toi", conflict: "une lycéenne voit son ombre partir avec son téléphone", reveal: "les ombres préparent une ville identique pour remplacer les habitants" },
  ],
  "Choix moraux et dilemmes": [
    { universe: "une ville où chaque mensonge tue une plante", rule: "la forêt autour de la ville meurt à chaque mensonge", conflict: "une fille doit mentir pour protéger son petit frère", reveal: "les plantes repoussent seulement quand quelqu'un avoue un mensonge ancien" },
    { universe: "une ville où on peut échanger son corps une heure par jour", rule: "le premier qui refuse de rendre le corps garde la vie de l'autre", conflict: "un garçon malade échange avec un champion de foot", reveal: "le champion voulait depuis le début ne plus être lui-même" },
  ],
  "Personnages récurrents et univers partagé": [
    { universe: "le même quartier vu par le livreur qui connaît tous les secrets", rule: "le livreur ne peut jamais refuser une livraison", conflict: "on lui demande de livrer un colis à lui-même dans dix ans", reveal: "le colis contient la preuve qu'il a sauvé le quartier" },
    { universe: "la ville racontée par la boulangère qui voit tout", rule: "chaque pain cuit révèle une pensée de son acheteur", conflict: "le proviseur achète un pain qui révèle un plan", reveal: "la boulangère est la seule à se souvenir de la ville d'avant" },
  ],
  "Retournements intellectuels": [
    { universe: "une ville où les règles changent chaque fois que quelqu'un les lit", rule: "lire le règlement à voix haute le réécrit", conflict: "un élève doit lire le règlement sans le changer", reveal: "le narrateur a écrit le règlement depuis le début" },
    { universe: "une ville où on vit à l'envers, de la mort à la naissance", rule: "chaque jour tu rajeunis et tu oublies la veille", conflict: "deux amis se rencontrent pour la dernière fois sans le savoir", reveal: "la première scène était en fait la dernière" },
  ],
  "Science-fiction et phénomènes scientifiques": [
    { universe: "une ville où la gravité baisse chaque soir", rule: "à minuit, tout ce qui n'est pas attaché s'envole", conflict: "un enfant oublie d'attacher son chien", reveal: "la gravité est volée par une usine qui fabrique des étoiles" },
    { universe: "une ville sous une bulle de verre", rule: "personne n'a le droit de toucher la paroi", conflict: "une fille entend quelqu'un frapper de l'autre côté", reveal: "l'extérieur est normal : la bulle protège le monde de la ville" },
  ],
  "Humour absurde avec escalade narrative": [
    { universe: "une ville où les pigeons votent", rule: "un pigeon vaut trois humains aux élections", conflict: "un garçon nourrit les pigeons pour devenir maire", reveal: "le pigeon en chef est l'ancien maire transformé" },
    { universe: "une ville où ta taille dépend de ton ego", rule: "chaque compliment te fait grandir d'un centimètre", conflict: "le frimeur du lycée ne rentre plus dans les portes", reveal: "le plus grand de la ville ne s'est jamais fait de compliment lui-même" },
  ],
  "Politique, géopolitique et civilisations fictives": [
    { universe: "deux quartiers séparés par une rue où règnent deux lois opposées", rule: "le trottoir de gauche interdit de rire, celui de droite de pleurer", conflict: "deux amis de chaque côté doivent organiser un enterrement", reveal: "la frontière a été tracée par un enfant qui jouait" },
    { universe: "une ville qui élit son maire au jeu de cartes", rule: "le perdant de la partie annuelle perd sa citoyenneté", conflict: "une grand-mère championne doit affronter son petit-fils", reveal: "le jeu est truqué depuis cent ans par la même famille" },
  ],
};
const HEROES = ["un lycéen fauché", "une fille de 14 ans têtue", "un livreur", "un prof détesté", "une grand-mère rusée", "un nouveau dans la ville"];
const STRUCTURES = ["accroche par la fin puis retour au début", "escalade en trois étapes", "enquête avec indices", "point de vue d'un personnage secondaire", "narrateur pas fiable", "changement de genre en cours de route"];
const MECHANICS = ["injustice", "règle impossible", "secret révélé", "paradoxe", "anomalie inquiétante", "conséquence inattendue"];

function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export const offline: TextProvider = {
  name: "hors ligne",
  async ideas(brief, n) {
    const r = rng([...brief].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
    const pick = <X,>(a: readonly X[]) => a[Math.floor(r() * a.length)];
    const all = TERRITORIES.flatMap((t) => SEEDS[t].map((s) => ({ t, s })));
    const order = all.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const out = [];
    for (let i = 0; i < n; i++) {
      const { t, s } = order[i % order.length];
      const hero = pick(HEROES), structure = pick(STRUCTURES), mechanic = pick(MECHANICS);
      const len = s.rule.length;
      out.push({
        title: `Dans ${s.universe}`,
        hook: `Dans cette ville, ${s.rule}.`,
        territory: t, universe: s.universe, rule: s.rule, characters: hero, conflict: s.conflict, structure, reveal: s.reveal, mechanic,
        scores: {
          accroche: Math.min(20, 12 + Math.round(r() * 6) + (len < 60 ? 2 : 0)), originalite: 10 + Math.round(r() * 8),
          potentiel_narratif: 9 + Math.round(r() * 5), emotion: 8 + Math.round(r() * 6), simplicite: len < 60 ? 9 : 7,
          potentiel_visuel: 6 + Math.round(r() * 4), potentiel_discussion: 5 + Math.round(r() * 5),
        },
      });
    }
    return { ideas: out };
  },
  async story(idea) {
    const scene = (id: string, d: number, loc: string, action: string, narration: string, extra: Partial<Record<string, unknown>> = {}) => ({
      scene_id: id, duration: d, location: loc, characters: ["héros"], action, camera: "plan moyen, léger zoom avant", dialogue: [],
      narration, emotion: "curiosité", sound_effects: [], transition: "coupe franche", visual_prompt: `${loc}, style blocs 3D, ${action}`, ...extra,
    });
    return {
      title: idea.title, hook: idea.hook,
      hooks: [idea.hook, `Personne ne sait pourquoi, mais ${idea.rule}.`, `Hier, j'ai découvert ce que cache cette règle : ${idea.rule}.`],
      rule: idea.rule, protagonist: idea.characters, problem: idea.conflict,
      progression: "Le héros découvre la règle, la subit, cherche à la contourner, puis trouve un indice qui change tout.",
      reveal: idea.reveal, conclusion: "Le héros utilise la révélation pour renverser la règle, et la ville change.",
      scenes: [
        scene("s1", 4, "rue principale", "le héros face à la règle", idea.hook, { emotion: "surprise", sound_effects: ["whoosh"] }),
        scene("s2", 8, "maison du héros", "le héros subit la règle", `Pour ${idea.characters}, c'est un problème : ${idea.conflict}.`),
        scene("s3", 10, "centre-ville", "le héros tente de contourner la règle", "Alors j'ai essayé de tricher.", { emotion: "tension" }),
        scene("s4", 10, "lieu secret", "le héros trouve un indice", "Et là, j'ai trouvé quelque chose.", { emotion: "suspense", sound_effects: ["boom"] }),
        scene("s5", 10, "mairie", "la révélation", `La vérité : ${idea.reveal}.`, { emotion: "choc", camera: "gros plan, secousse" }),
        scene("s6", 8, "rue principale", "conclusion", "Depuis ce jour, plus rien n'est pareil ici.", { emotion: "soulagement" }),
      ],
    };
  },
};
