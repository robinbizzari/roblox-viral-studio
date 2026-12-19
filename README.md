# Roblox Viral Studio

Application locale pour produire des vidéos TikTok « Dans cette ville » en style blocs 3D, du concept au MP4.

## Lancer

Node 22.13 ou plus récent (SQLite est intégré à Node, rien à compiler), Python 3.10 à 3.12, FFmpeg.
Sous Windows : `winget install OpenJS.NodeJS.LTS Python.Python.3.12 Gyan.FFmpeg Git.Git`, puis `powershell -ExecutionPolicy Bypass -File scripts\setup-engine.ps1` au lieu de `setup-engine.sh`.

```bash
npm install
npm run build && npm start   # http://localhost:3000
npm test                     # tests de la base
npm run import -- video.mp4 "Titre" "Territoire"   # enregistrer une vidéo déjà rendue
```

La base est créée dans `storage/studio.db` au premier lancement. Les médias vont dans `storage/` (non versionné).

## Avancement (cahier des charges, section 16)

| Phase | État |
|---|---|
| 1. Fondations : projet, SQLite, interface, dashboard, gestion des productions | ✅ testée |
| 2. Création éditoriale : veille, laboratoire d'idées, scénarisation, découpage JSON | ✅ testée |
| 3. Production : personnages, décors, voix | ✅ testée (connecteurs images/vidéo IA payants : non branchés) |
| 4. Montage : rendu par scène, synchronisation, sous-titres, SRT, export, contrôle qualité | ✅ testée |
| 5. Analytics : publications, relevés 1 h / 24 h / 7 j, comparaisons | ✅ testée |
| 6. Automatisation : file de productions, production automatique, budgets, tentatives, coûts | ✅ testée |

Rapport complet : [RAPPORT.md](RAPPORT.md).

## Phase 2 : laboratoire d'idées et scénarios

- **Veille** (`/ideas/research`) : saisie manuelle ou import CSV, surperformance calculée contre la moyenne du créateur ou ses abonnés, « indisponible » quand la donnée manque. Aucun téléchargement automatique.
- **Laboratoire** (`/ideas`) : lots de 10 idées minimum, notées sur 100 (grille du cahier des charges), idées trop proches de l'historique écartées (au moins 2 dimensions sur 6 doivent différer), top 3.
- **Scénarios** : 3 accroches, règle, personnage, problème, progression, révélation, conclusion, et un découpage scène par scène validé par Zod. Modifiable en JSON dans la page de la production.
- **Fournisseurs de texte** : hors ligne (gabarits, gratuit), Gemini si `GEMINI_API_KEY` est dans `.env`, et import depuis Claude Code :

```bash
npm run claude -- ideas storage/inbox/lot-1-ideas.json "consigne"   # importe et note un lot
npm run claude -- story 3 storage/inbox/sirene-333-story.json      # idée n°3 → production avec scénario
npm run claude -- list
```

`storage/inbox/` contient le premier lot de 20 idées et le scénario complet de « La sirène de 3 h 33 ».

## Phases 3 et 4 : de la scène JSON à la vidéo

```bash
./scripts/setup-engine.sh            # une fois : Python, voix Kokoro, police
npm run worker -- full 3             # scènes manquantes + montage de la production 3
```

Ou depuis la page d'une production : **Tout produire**, **Régénérer** une scène, **Valider** une version, **Assembler**.

- `engine/render_scene.py` rend une scène à partir de son JSON : décor choisi par mots-clés (rue jour/nuit/soleil, chambre, cuisine, classe…), personnages de la bibliothèque, caméra (gros plan, zoom lent, secousse…), accessoires (horloge, réveil, casserole, mot sur le frigo), voix, bruitages, sous-titres mot par mot dans la zone sûre TikTok.
- `engine/tts.py` : voix Kokoro locales, une par personnage, avec cache.
- `engine/assemble.py` : concaténation, musique générée, normalisation du volume, SRT global, contrôle qualité (résolution, 30 i/s, durée, audio, écrans noirs, volume, sous-titres). Une production n'est marquée « terminée » que si tous les contrôles passent.
- Chaque scène garde l'historique de ses versions ; on régénère une scène sans toucher aux autres. Les durées du découpage suivent l'audio réel.
- Les rendus longs tournent dans un processus séparé (`scripts/worker.ts`), avec 2 tentatives maximum par scène.
- Coûts : chaque génération est enregistrée (0 € : tout est local).

**Écart assumé avec le cahier des charges** : le montage n'utilise pas Remotion mais le moteur Python + FFmpeg. Remotion aurait demandé de réécrire tout le rendu en React et de piloter Chrome image par image, ce qui est plus lent sur un processeur seul. Le moteur actuel rend une vidéo de 75 s en 4 à 5 minutes.

## Production automatique, même sans Claude

1. Mets ta clé Gemini dans un fichier `.env` à la racine : `GEMINI_API_KEY=ta_clé` (Gemini écrit alors les idées et les scénarios selon la ligne éditoriale : règle étrange qui crée une discrimination, critique sociale, humour, accroche et retournement).
2. Programme la production quotidienne (Windows) :
   `powershell -ExecutionPolicy Bypass -File scripts\schedule-daily.ps1 -Heure 07:00 -Nombre 2`
3. Chaque matin, les vidéos terminées attendent dans **Productions** (contrôle qualité inclus). Tu les regardes, puis tu les publies ou les programmes dans TikTok Studio.

À la main : `npm run worker -- daily 2 gemini`. Sans clé Gemini, le générateur hors ligne prend le relais, mais ses histoires sont courtes (≈ 20 s) et le contrôle qualité les refuse.

**Boucle d'apprentissage** : saisis ou importe (CSV) les stats de tes vidéos dans Analytics. Dès 3 vidéos avec des vues, l'appli calcule ce qui marche (vues par rapport à la vidéo typique du compte, corrigées par l'engagement et la complétion si tu les donnes). Elle l'envoie à l'IA pour les idées suivantes (7 sur 10 reprennent ce qui marche, 3 sur 10 explorent), et favorise ces idées au classement (± 10 points maximum).

Voix par défaut : Piper (celles de la Partie 1 publiée). Dans un scénario, `[Nom: valeur]` dans `visual_prompt` affiche un statut au-dessus de la tête d'un personnage.

## `prototype/`

Le moteur Python qui a produit la première vidéo (`Dans cette ville — Partie 1`) : rendu cairo des personnages en blocs, voix Kokoro (locale, gratuite), sous-titres mot par mot, mixage. Il sera repris dans les modules des phases 3 et 4. Dépendances : `pip install cairocffi kokoro-onnx opencv-python numpy` et les modèles Kokoro v1.0.
