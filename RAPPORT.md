# Rapport de fin de développement — v1 (19/12/2026)

## Vidéo test (section 17)

« La sirène de 3 h 33 » : idée n°3 du premier lot, scénario original en 13 scènes, produit de bout en bout par l'application.

- 5 personnages de la bibliothèque (Sam, Jade, Maman, M. Ferreira, Le prof) et un narrateur, chacun avec sa voix.
- 6 décors : rue la nuit, rue en plein soleil, chambre la nuit, cuisine, salle de classe, rue de jour.
- Séquences animées (marche, lèvres synchronisées sur la voix, expressions, caméra), accessoires (clocher, réveil, casserole, mot sur le frigo), bruitages, musique générée, sous-titres mot par mot et SRT.
- Export : `storage/exports/production-3-v3.mp4`, 74,7 s, 1080×1920, 30 i/s, H.264 + AAC. Contrôle qualité : 9 contrôles sur 9 réussis. Lisible dans la page de la production.

Orchestration testée aussi sans intervention : idée n°30 (générateur hors ligne) → scénario → 6 scènes → montage. Le contrôle qualité l'a refusée (22 s, sous la durée recommandée), ce qui est le comportement voulu : les gabarits hors ligne écrivent des histoires trop courtes.

## Fonctionnalités opérationnelles

| Phase | Contenu | Tests |
|---|---|---|
| 1 | Next.js + SQLite (migrations), dashboard, gestion des productions, prévisualisation vidéo | unitaires + pages + formulaires |
| 2 | Veille (manuelle, CSV, surperformance), laboratoire d'idées (≥ 10, note /100, similarité sur 6 dimensions, top 3), scénarios + découpage validés par Zod | unitaires + formulaires |
| 3 | Bibliothèque de personnages permanents (look + voix), voix Kokoro locales, décors et accessoires par mots-clés | unitaires + rendu réel |
| 4 | Rendu scène par scène avec historique des versions, validation, régénération ciblée, synchronisation des durées, assemblage, SRT, contrôle qualité | unitaires + vidéo test |
| 5 | Publications, relevés 1 h / 24 h / 7 j, taux calculés seulement si les dénominateurs existent, comparaisons par territoire, durée, accroche et mécanique | unitaires + formulaires |
| 6 | Worker en arrière-plan, file de plusieurs productions, production automatique depuis une idée, budgets (vidéo, jour), tentatives max, générations simultanées, journal des coûts | unitaires + production automatique réelle |

## Fonctionnalités incomplètes

- **Remotion** n'est pas utilisé (remplacé par le moteur Python + FFmpeg, voir README).
- **Génération d'images et de vidéo par IA** : aucun connecteur branché, car tous les fournisseurs sérieux sont payants. Le budget est à 0 € par défaut, donc rien ne peut être dépensé sans ton accord.
- **Gemini** : le connecteur est écrit et testé sans réseau, mais pas avec une vraie clé.
- **Veille automatique** : volontairement absente (pas de téléchargement ni de scraping TikTok). Saisie manuelle ou CSV.
- **Rapports périodiques** (veille, innovation mensuelle) : le rapport de veille est calculé à la demande, il n'y a pas d'envoi programmé.
- **Décors** : 11 lieux. Un lieu inconnu retombe sur la rue.
- **Animation** : personnages de face uniquement, pas de course ni de personnage couché.

## Fournisseurs connectés

| Rôle | Fournisseur | Coût |
|---|---|---|
| Texte | hors ligne (gabarits), import depuis Claude Code, Gemini (si clé) | 0 € |
| Voix | Kokoro v1.0 (local, Apache 2.0) | 0 € |
| Animation | moteur en blocs (local) | 0 € |
| Musique, bruitages | synthétisés | 0 € |

## Coûts

0,00 € : 27 générations de voix et 27 rendus de scènes enregistrés, tous locaux.

## Erreurs rencontrées et corrigées

- TypeScript 7 incompatible avec Next 15 → TypeScript 5.
- `ffprobe` ne renvoyait pas le codec audio → champ ajouté.
- Les voix Piper étaient trop robotiques → Kokoro, avec des mélanges de voix choisis parce qu'une transcription automatique les comprend bien.
- Une tâche restée « en cours » après un arrêt brutal bloquait la production → remise en échec automatique au bout de 30 min.

## Prochaines améliorations

1. Plus de décors et d'animations (course, assis, couché, vue de profil).
2. Corrections de prononciation par mot (dictionnaire « dit / écrit »).
3. Brancher Gemini avec ta clé pour des scénarios générés, et comparer avec ceux écrits par Claude Code.
4. Connecteur vidéo IA facultatif (après ton accord et un budget).
5. Relevés analytics importés depuis l'export CSV de TikTok Studio.
