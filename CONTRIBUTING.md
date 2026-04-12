# Contribuer à Orchestrix

Merci de votre intérêt pour Orchestrix ! Ce guide explique comment contribuer au projet.

## Prérequis

- Node.js >= 20
- pnpm >= 9
- Git

## Mise en place

```bash
git clone https://github.com/votre-org/orchestrix.git
cd orchestrix
pnpm install
```

## Workflow de développement

1. Créer une branche depuis `main` :
   ```bash
   git checkout -b feature/ma-feature
   ```

2. Lancer l'environnement de dev :
   ```bash
   pnpm dev
   ```

3. Implémenter les changements en respectant les conventions ci-dessous.

4. Vérifier que le code compile et passe les tests :
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   ```

5. Ouvrir une Pull Request vers `main`.

## Conventions de code

### TypeScript

- Mode `strict` activé partout
- Pas de `any` — utiliser `unknown` et des type guards si nécessaire
- Schémas de validation avec **Zod** dans `@orchestrix/shared`
- Types partagés dans `@orchestrix/shared/types`

### Structure des packages

| Package | Responsabilité |
|---------|----------------|
| `@orchestrix/shared` | Types, schémas Zod, constantes, utilitaires purs |
| `@orchestrix/db` | Schéma Drizzle, migrations, seeds, client DB |
| `@orchestrix/api` | Routes Express, middleware, services, workers |
| `@orchestrix/web` | Application React, composants, features |
| `@orchestrix/ui` | Design system (Radix + Tailwind + Framer Motion) |

### Commits

Format conventionnel :
```
type(scope): description courte

Corps optionnel.
```

Types : `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`.

Scopes : `api`, `web`, `db`, `shared`, `ui`, `infra`, `docs`.

Exemples :
```
feat(web): ajouter le composant Kanban avec drag-and-drop
fix(api): corriger le checkout concurrent sur PostgreSQL
docs(adr): ajouter ADR-008 terminologie Orchestrix
```

### Branches

- `main` — branche stable
- `feature/*` — nouvelles fonctionnalités
- `fix/*` — corrections de bugs
- `docs/*` — documentation

### Style

- **Lint** : ESLint avec config partagée
- **Format** : Prettier
- **CSS** : Tailwind CSS utilitaire, pas de CSS custom sauf design tokens

## Architecture Decision Records (ADR)

Les décisions techniques significatives sont documentées dans [`docs/architecture/adrs/`](docs/architecture/adrs/).

Pour proposer un changement architectural :

1. Créer un nouvel ADR en suivant le [template](docs/architecture/adrs/README.md)
2. Le soumettre en PR avec le statut "Proposé"
3. Discussion en review
4. Mise à jour du statut après décision

## Signaler un bug

Ouvrir une issue GitHub avec :
- Description du comportement attendu vs observé
- Étapes pour reproduire
- Environnement (OS, Node.js, navigateur)

## Proposer une fonctionnalité

Ouvrir une issue avec le label `enhancement` décrivant :
- Le problème à résoudre
- La solution proposée
- Les alternatives envisagées
