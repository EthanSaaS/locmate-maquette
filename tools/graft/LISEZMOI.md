# Greffe d'un zip de prototype dans la démo MVP

Le zip « LocMate · Nouveau bien + Parcours locatif » est un build compilé (pas de sources).
`src/proto/graft.jsx` en est extrait automatiquement : les écrans `iee` (Nouveau bien), `Uoe` (Parcours locatif),
`BanqueModeles` et tout ce dont ils dépendent. React, le routeur, le store, les brouillons, les parcours,
l'installation et AGENCY sont rebranchés sur ceux de la maquette (liste `STOP` dans gen.cjs).

Pour un nouveau zip (mêmes noms de composants racines à vérifier dans `assets/app.js`) :

    unzip "LocMate · ….zip" -d /tmp/zip
    node tools/graft/analyze.cjs "$PWD" /tmp/zip/assets/app.js /tmp/decls.json
    node tools/graft/gen.cjs "$PWD" /tmp/zip/assets/app.js /tmp/decls.json src/proto/graft.jsx
    cp /tmp/zip/assets/pdfjs/*.mjs public/pdfjs/
    npm run build:mvp

Les numéros de ligne de gen.cjs (instructions exclues, bloc d'alignement et de styles) correspondent au zip du 29/11/2026 :
à recaler si le zip change.
