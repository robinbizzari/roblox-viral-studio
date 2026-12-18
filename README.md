# Roblox Viral Studio

Application locale pour produire des vidéos TikTok « Dans cette ville » en style blocs 3D, du concept au MP4.

## Lancer

Node 22.13 ou plus récent (SQLite est intégré à Node, rien à compiler).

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
| 2. Création éditoriale : veille, laboratoire d'idées, scénarisation, découpage JSON | à faire |
| 3. Production : personnages, décors, connecteurs images, vidéos, voix | à faire |
| 4. Montage : Remotion, FFmpeg, synchronisation, sous-titres, export | à faire |
| 5. Analytics | à faire |
| 6. Automatisation, coûts, multi-vidéos | à faire |

## `prototype/`

Le moteur Python qui a produit la première vidéo (`Dans cette ville — Partie 1`) : rendu cairo des personnages en blocs, voix Kokoro (locale, gratuite), sous-titres mot par mot, mixage. Il sera repris dans les modules des phases 3 et 4. Dépendances : `pip install cairocffi kokoro-onnx opencv-python numpy` et les modèles Kokoro v1.0.
