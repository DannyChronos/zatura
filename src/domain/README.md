# src/domain — cœur métier

Cette couche contient les règles métier pures : aucun accès I/O, aucune dépendance
vers l'extérieur.

Contraintes appliquées par ESLint (`no-restricted-imports`) :

- **interdit `node:*`** — pas de `fs`, `path`, `crypto`, `http`, etc. ;
- **interdit les couches externes** — pas d'import depuis `adapters/`, `infra/`
  ou `cli/`.

Les dépendances vont dans un seul sens : `cli` → `adapters` → `domain`.
