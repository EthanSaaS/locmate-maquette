# LocMate — maquette interactive

Maquette cliquable du logiciel de gestion locative LocMate pour les agences monégasques.
Front-end uniquement : pas de serveur, pas de base de données, données 100 % fictives (agence « Maison Albane »).

## Lancer la maquette

```bash
npm install      # une seule fois
npm run dev      # puis ouvrir l'adresse affichée (http://localhost:5173)
```

Recharger la page remet toutes les données dans leur état initial (ou Paramètres → Agence → Réinitialiser la démo).

## Parcours de démonstration conseillé

1. **Connexion**, puis la **Carte de Monaco** : les immeubles en verre et le panneau « Aujourd’hui » (trésorerie en direct, alertes). Des virements arrivent pendant la démo (au bout de 9 s, 26 s et 48 s).
2. Cliquer une alerte, par exemple « 2 loyers impayés » : la carte vole jusqu’au Palais Mirabel et ouvre le lot 3B. « Relancer » ouvre la relance déjà rédigée.
3. Changer de **calque** (Occupation, Loyers, Interventions, Relocation, Échéances) : les immeubles et les étages changent de couleur.
4. Mode **Argent** : solde du compte mandant, flux par jour (dépliez une transaction), impayés, reversements, honoraires, comptabilité.
5. Mode **Activité** : messages, interventions (devis et accord du propriétaire sur mobile), relocation (solvabilité, puis « Créer le bail »).
6. **Nouveau → Bail** : parcours guidé, avec le contrat rédigé en direct.

Raccourcis : `⌘K` pour la recherche, `1` `2` `3` pour changer de mode.

## Structure

- `src/data/seed.ts` : données fictives déterministes (96 lots, 6 immeubles, 22 propriétaires)
- `src/lib/finance.ts` : moteur de calcul des commissions et reversements (règles d'exemple)
- `src/screens/` : un fichier par écran
- `src/ui/` : design system (kit, cadre de navigation, document de bail)
- `src/lib/tasks.ts` : génération de la liste « À traiter »

Les modèles de bail, règles juridiques et schémas comptables sont des exemples à faire valider par des professionnels avant toute mise en production.
