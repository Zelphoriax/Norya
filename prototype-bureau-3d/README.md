# Norya · bureau 3D (prototype)

> **Prototype.** Ce dossier n'est pas publié : le site en ligne (noryalead.com) est servi depuis `dist/`
> à la racine du dépôt, et rien ici n'y est relié. Ne pas copier ce dossier dans `dist/`.

Une visite du bureau Norya modélisé dans Blender : la porte s'ouvre, un flash blanc, puis le plan large
de la pièce. On fait défiler pour avancer jusqu'au bureau, puis on va d'un écran à l'autre :

| Écran | Contenu (repris de noryalead.com) |
|---|---|
| Écran mural | Le film : « Vous perdez des clients sans le savoir » et la méthode en quatre temps |
| Tableau blanc | Les réalisations : Breizh Bâtiment, Les 12 Travaux, STAC |
| Tablette | Audit offert : le formulaire de contact |

## Lancer

```
npm install
npm run dev
```

Puis ouvrir http://localhost:3000.

## Comment ça marche

- `scenes.json` : les écrans (zone cliquable, rectangle de l'écran dans l'image d'arrivée, thème).
  La marche à suivre pour ajouter un élément est notée en tête du fichier.
- `components/Bureau.tsx` : la machine à états. Porte → flash → plan large (scroll sur une séquence
  d'images) → bureau → trajet vers un écran → on entre dans l'écran (zoom + éclair blanc) → passage
  direct vers un autre écran ou retour au bureau.
- `components/Panels.tsx` : le contenu de chaque écran et le formulaire en quatre étapes.
- `app/api/lead/route.ts` : reçoit le formulaire et l'envoie par e-mail avec Resend
  (`.env.local`, voir `.env.example`). Sans clé, le contact s'affiche seulement dans le terminal.

## Les images et vidéos

Rendues dans Blender (fichier `bureau_NORYA.blend`, caméra `Cam_Film`, Cycles 1280×720), puis
interpolées à 60 images/s avec ffmpeg.

- `public/videos/porte.mp4` : l'ouverture de la porte.
- `public/frames/entree/001.jpg … 084.jpg` : du plan large à la vue bureau, parcourus au scroll.
- `public/videos/<écran>.mp4` et `<écran>-retour.mp4` : bureau ↔ écran.
- `public/videos/<a>-<b>.mp4` : passage direct d'un écran à un autre.
- `public/frames/<écran>.fin.jpg`, `bureau.jpg`, `porte.debut.jpg` : images fixes posées sous les vidéos.
- `public/film/` et `public/real/` : images reprises de `vitrine/`.
