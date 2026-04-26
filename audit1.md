# Audit1 Orchestrix — Vérification à chaud

> **Date:** 2026-04-19 · **Branche:** `master` · **Commit:** `fac80ac` · **Auditeur:** Claude (Opus 4.7 1M)
> **Méthode:** lecture croisée `AUDIT.md` + `fix.md` + source, **redémarrage propre de l'API** (PID 13288 lancé à 20:38:26, PGlite `apps/api/data/pglite/`, `NODE_ENV=development`, `ALLOW_DEV_AUTH=true`), **smoke tests curl** sur 25+ endpoints, web sur `:3000`, typecheck `tsc --noEmit` OK sur `apps/api` et `apps/web`.
>
> **But :** Pour chaque claim de `AUDIT.md` et chaque ticket de `fix.md`, **vérifier sur le code et en runtime** ce qui est vraiment résolu, ce qui reste, et ce qui est apparu depuis.

---

## 0 · TL;DR — État réel de l'application

L'équipe a **énormément avancé depuis `AUDIT.md`**. La plupart des P0 et P1 de `fix.md` sont implémentés dans le code. Mais le redémarrage de l'API révèle **une nouvelle vague de bugs runtime, majoritairement causés par un décalage entre le schéma TS et les migrations SQL effectivement appliquées au PGlite local**.

| Axe | État `AUDIT.md` (18/04) | État `audit1.md` (19/04 21h) |
|---|---|---|
| Typecheck monorepo | ❌ 4 codes d'erreur absents | ✅ `tsc --noEmit` vert sur api + web |
| Health probes | ❌ 404 | ✅ `/health` + `/ready` 200 |
| Dev auth bypass | 🔴 NODE_ENV=dev = admin public | ✅ Gated `ALLOW_DEV_AUTH` + header `X-Dev-Token: dev` + UUID v4 déterministe |
| 10 routes 404 listées | 🔴 10/10 cassées | ✅ 10/10 retournent 200 (6 avec vraies données, 4 stubs `{data:[]}`) |
| RBAC middleware | 🔴 jamais appliqué | ⚠️ Appliqué sur missions/agents/marketplace/rbac/vault — manquant sur `sso.ts` et `secrets.ts` |
| Secrets prod | 🔴 defaults hardcodés | ✅ `superRefine` zod rejette au boot en prod (env.ts:112-130) |
| Rate-limit login | 🔴 global 100/60s | ✅ dédié 5/60s + register 10/15m (auth.ts:23-33) |
| Page Pulses | ❌ absente | ✅ list + wizard + detail + `/api/v1/organisations/:orgId/pulses` |
| Bouton Créer mission | ❌ absent | ✅ `CreateMissionDialog` + `POST /missions` testé 201 |
| DnD Kanban persisté | ❌ local uniquement | ✅ `updateStatus.mutate` branché (board.tsx:131) |
| Agent Studio sur API | ❌ `MOCK_WORKFLOW_TEMPLATES` | ✅ Code branché sur API **mais bloqué runtime** (cf. §2) |
| Analytics widgets | ❌ synthétiques | ✅ `use-analytics-data.ts` hit real API |
| `/missions` → redirect | ❌ 404 mobile | ✅ `<Navigate to="/missions/board" replace />` main.tsx:122 |
| `orgId` côté client | ❌ fallback `"default"` | ✅ Zustand `useOrgStore` persist localStorage |
| Error boundaries / 403 / 500 | ❌ aucune | ✅ `ErrorBoundary` + pages `forbidden.tsx` / `not-found.tsx` / `server-error.tsx` |
| Dockerfile + K8s + compose | ❌ aucun | ✅ `Dockerfile.api`, `Dockerfile.web`, `k8s/*.yaml`, `docker-compose.yml` |
| `.env.example` | ❌ aucun | ⚠️ racine + `apps/api/` oui, **`apps/web/` manquant** |
| Tests e2e Playwright | ❌ 4 specs squelettes | ✅ 12 specs (golden-path, pulse-execution, missions, governance, workflow-activity…) |
| Observabilité | ❌ | ⚠️ OTel/Prom/Sentry intégrés, **désactivés par défaut** (`OTEL_ENABLED=false`) |
| BullMQ | ❌ `setInterval` | ⚠️ Code présent mais fallback `setInterval` actif tant que `REDIS_URL` vide (visible dans les logs boot) |

**Nouveau verdict global : ~78 / 100.** Le *walking skeleton* end-to-end demandé en conclusion de `AUDIT.md` est quasi là. Il reste surtout un **gros problème de migrations DB manquantes/non-appliquées** qui casse 5-6 endpoints en runtime.

---

## 1 · Ce qui est VRAIMENT réparé depuis `AUDIT.md`

Chaque ligne = preuve matérielle relevée dans le code ou testée en live.

### 1.1 Typecheck — FIX P0-2 ✅
```
D:/Projets/claude/Orchestrix/node_modules/.bin/tsc --noEmit
→ exit 0 (api) ; exit 0 (web)
```
Les 4 codes `AGENT_CAPACITE_EXISTS`, `AGENT_CAPACITE_NOT_FOUND`, `DOCUMENT_NOT_FOUND`, `KNOWLEDGE_SHARE_NOT_FOUND` sont déclarés `apps/api/src/errors/api-error.ts:94-97`.

### 1.2 Dev auth bypass retiré — FIX P0-1 ✅
`apps/api/src/middleware/auth.ts:22-33` :
- Constante `DEV_USER_ID = "00000000-0000-4000-8000-000000000001"` (UUID v4 valide).
- Bypass n'agit que si `NODE_ENV === "development"` **ET** `ALLOW_DEV_AUTH=true` **ET** header `X-Dev-Token: dev`.
- Sans header → 401.
- Preuve runtime :
  ```
  curl /api/v1/organisations  → HTTP 401
  curl -H "X-Dev-Token: dev" /api/v1/organisations → HTTP 200 (4 orgs)
  ```

### 1.3 Les 10 routes 404 de l'AUDIT retournent 200 — FIX P0-3 ✅
Test live (`ORG=b3f88699-…`) :

| Endpoint | Avant | Maintenant | Source |
|---|---|---|---|
| `/organisations/:orgId/pulses` | 404 | **200** real data | `pulses.ts:81-134` |
| `/organisations/:orgId/analytics/costs` | 404 | **200** (data array) | `analytics.ts:201-235` |
| `/organisations/:orgId/analytics/hourly-activity` | 404 | **200** | `analytics.ts:242-278` |
| `/organisations/:orgId/marketplace/listings` | 404 | **200** (1 capacité publique) | `marketplace.ts:142` |
| `/organisations/:orgId/budgets` | 404 | ❌ **500** (nouveau bug §2.1) | `budgets.ts:42` |
| `/organisations/:orgId/reports` | 404 | **200** stub `{data:[]}` | `reports.ts:33-39` |
| `/organisations/:orgId/alerts` | 404 | **200** stub | `alerts.ts:65-72` |
| `/organisations/:orgId/metrics` | 404 | **200** stub | `metrics.ts:64-71` |
| `/organisations/:orgId/integrations` | 404 | **200** stub | `integrations.ts:96-104` |
| `/organisations/:orgId/approvals` | 404 | **200** stub | `approvals.ts:102-109` |

### 1.4 `/health` + `/ready` — FIX P0-4 ✅
`apps/api/src/routes/v1/health.ts`. Runtime : `health: 200 {"status":"ok"}`, `ready: 200 {"status":"ready"}`. Monté **avant `authenticate`** → public (bonne pratique).

### 1.5 Fail-fast secrets prod — FIX P0-5 ✅
`apps/api/src/config/env.ts:112-130` : `superRefine` boucle sur `DEV_DEFAULTS` et (a) warn en dev, (b) `ctx.addIssue` en prod. Au boot, on voit bien :
```
[env] WARNING: JWT_SECRET is using an insecure default. Set a real secret before deploying to production.
```

### 1.6 Notifications + RBAC roles : plus de 500 UUID — CORROLAIRE de P0-1 ✅
Les deux routes qui explosaient à cause de `"dev-user"` stringifié (AUDIT §1.2) renvoient maintenant 200 :
```
/organisations/:orgId/notifications  → 200 {"data":[]…}
/organisations/:orgId/rbac/roles     → 200 [20+ rôles seed]
```

### 1.7 RBAC middleware partiellement appliqué — FIX P1-1 partiel ⚠️
`apps/api/src/middleware/permission.ts` expose `requirePermission(resource, action)` et `requireAnyPermission()`. Appliqué sur :
- `missions.ts` (create/read/write)
- `agents.ts` (read/write/delete)
- `marketplace.ts` (publish)
- `rbac.ts` (governance:manage sur 20+ handlers)
- `settings.ts` (vault:read/write)

**Manque** (voir §4 reco) :
- `sso.ts` : 0 `requirePermission` → un membre authentifié peut configurer SAML/OIDC pour toute l'org.
- `secrets.ts` : 0 `requirePermission` → idem pour les secrets applicatifs.

⚠️ À noter : le middleware **bypass silencieux en dev** (`isDevBypass()` à `permission.ts:9-12`). Un test e2e 403 doit donc forcer `ALLOW_DEV_AUTH=false` ou un user réel sans permission, sinon on valide une sécurité qui sera désactivée en prod par oubli.

### 1.8 Rate-limit login — FIX P2-12 ✅
`apps/api/src/routes/v1/auth.ts:22-33` : `loginRateLimit` 5 req/60s + `authRateLimit` 10 req/15min sur register. Testable via headers `ratelimit-limit: 5, w=60`.

### 1.9 Pages et frontend
- **Pulses** `/pulses`, `/pulses/new`, `/pulses/:id` (main.tsx:136-138) + `use-pulses.ts` → **P1-2 livré** ✅
- **Create Mission** : `components/create-mission-dialog.tsx` utilisé dans `board.tsx:151` → **P1-3 livré** ✅ (`POST /missions` → 201 testé)
- **DnD persistance** : `board.tsx:131` appelle `updateStatus.mutate({ id, status: targetStatus })` → **P1-4 livré** ✅
- **Agent Studio** : `use-workflow-templates.ts` hit `POST/PATCH/DELETE /organisations/:orgId/workflow-templates` → **code prêt, runtime cassé §2.2**
- **Analytics** : `use-analytics-data.ts` → vrais endpoints `/analytics/velocity|cost|throughput` → **P1-6 livré** ✅ (mais bug §2.5 sur throughput)
- **Nav mobile** : `main.tsx:122` `<Route path="/missions" element={<Navigate to="/missions/board" replace/>} />` → **P1-7 livré** ✅
- **Org context Zustand** : `lib/org-context.ts` persiste `currentOrgId` dans localStorage → **P1-8 livré** ✅ (fallback `"default"` gardé par compat)
- **Error boundaries & pages** : `components/error-boundary.tsx` + `pages/errors/{forbidden,not-found,server-error}.tsx` routés dans `main.tsx:142-145` → **P2-6 livré** ✅

### 1.10 Plateforme & ops
- `Dockerfile.api`, `Dockerfile.web`, `docker-compose.yml`, `k8s/{api,web}-deployment.yaml`, `configmap.yaml`, `secret.yaml`, `namespace.yaml`, `nginx.conf` tous présents → **P2-4 livré** ✅
- `.env.example` racine + `apps/api/.env.example` → **P2-8 partiel** ⚠️ (manque `apps/web/.env.example`)
- 12 specs Playwright sous `tests/e2e/` dont `golden-path.spec.ts`, `pulse-execution.spec.ts`, `missions.spec.ts`, `governance.spec.ts` → **P2-7 livré** ✅
- Stack observabilité (dépendances `@opentelemetry/*`, `@sentry/node`, `pino`, `pino-http`, `@opentelemetry/exporter-prometheus`) câblée côté code → **P2-1 partiel** ⚠️ (`OTEL_ENABLED=false` par défaut)
- BullMQ installé (`"bullmq": "^5.34.8"`, `"ioredis": "^5.6.1"`) + fallback `setInterval` visible au boot → **P2-3 partiel** ⚠️ (actif seulement si `REDIS_URL` set)

### 1.11 Game-changers déjà amorcés (§8 de AUDIT)
- **F-7 Search universelle ⌘K** : `apps/web/src/components/command-palette/` existe, backend `routes/v1/search.ts` + table `searchable_chunks` prévue.
- **F-3 Budget badge** : `apps/web/src/components/budget-badge.tsx` + socket `emitBudgetUpdate` dans `realtime/socket-server.ts`.
- **F-1 Agent-Mesh** : page `/mesh`, route `mesh.ts`, schéma `schema/mesh.ts`, service dédié — tout le câblage mais §2.4 ci-dessous.

---

## 2 · Nouveaux bugs RUNTIME détectés (non présents dans `AUDIT.md`)

**Origine commune :** le script `pnpm --filter @orchestrix/db db:init` n'est pas lancé automatiquement au boot du serveur. Le dossier PGlite persistant (`apps/api/data/pglite/` créé le 2026-04-18) contient un schéma **qui ne match plus** les tables référencées par les routes ajoutées après. Plusieurs migrations SQL existent mais ne sont **pas replay** sur une DB déjà initialisée. Et **2 tables n'ont tout simplement pas de migration SQL**.

### 2.1 🔴 `GET /organisations/:orgId/budgets` → 500
```
error: relation "organisation_budgets" does not exist  (42P01)
apps/api/src/services/budget.ts → getOrganisationCosts
```
**Cause :** migration `packages/db/src/migrations/0023_realtime_budget.sql` existe (CREATE TABLE organisation_budgets) mais n'a jamais été appliquée au dossier `data/pglite/` existant.
**Impact :** page Budgets dashboard + `budget-badge` topbar en erreur.

### 2.2 🔴 `GET /organisations/:orgId/workflow-templates` → 500
```
error: relation "workflow_templates" does not exist  (42P01)
```
**Cause :** schéma défini dans `packages/db/src/schema/workflows.ts:4-15`, **aucune migration SQL correspondante** (`grep -l workflow_templates packages/db/src/migrations/*.sql` ne sort rien).
**Impact :** **Agent Studio (P1-5) inaccessible en runtime** malgré le câblage frontend. Le mock `MOCK_WORKFLOW_TEMPLATES` a bien été retiré mais remplacé par un appel qui 500.

### 2.3 🔴 `POST /organisations/:orgId/search` → 500
```
error: relation "searchable_chunks" does not exist  (42P01)
```
**Cause :** migration `0022_searchable_chunks.sql` existe mais non appliquée.
**Impact :** ⌘K command palette (F-7) ne retournera jamais rien.

### 2.4 🔴 `GET /organisations/:orgId/mesh/conversations` → 500
```
error: relation "agent_conversations" does not exist  (42P01)
```
**Cause :** schéma dans `schema/mesh.ts:18-34`, **aucune migration SQL** pour `agent_conversations`, `agent_conversation_participants`, `agent_messages`.
**Impact :** page `/mesh` et tout le game-changer F-1 cassés côté runtime.

### 2.5 🔴 `GET /organisations/:orgId/analytics/throughput` → 500
```
error: column "missions.completed_at" must appear in the GROUP BY clause
       or be used in an aggregate function  (42803)
```
**Ce n'est PAS une migration, c'est un bug de code** dans `apps/api/src/services/analytics.ts` → `getThroughput()`. Le `SELECT` agrège sans inclure `missions.completed_at` dans `GROUP BY` ou dans un `MAX()`/`MIN()`. Passe inaperçu en tests car probablement pas couvert par les fixtures.
**Impact :** widget throughput du dashboard analytics en erreur.

### 2.6 🔴 `POST /agents/:id/pulse` → 500
```
error: column "simulation" of relation "pulses" does not exist  (42703)
```
**Cause :** schéma `packages/db/src/schema/pulses.ts:20` ajoute une colonne `simulation boolean NOT NULL DEFAULT false` à `pulses`, mais aucune migration `ALTER TABLE` pour l'ajouter à une DB existante.
**Impact :** **impossible de déclencher un pulse**, ce qui casse tout le flow « onboarding → mission → pulse » réclamé en conclusion de `AUDIT.md`.

### 2.7 🟠 `GET /api/v1/simulation/latest` → 404
Le hook `apps/web/src/pages/simulation/use-simulation-console.ts:21` fait `apiFetch<SimulationData>("/api/v1/simulation/latest")` mais **cette route n'existe pas**. La page `/simulation` affichera donc toujours un état vide / erreur silencieuse.

### 2.8 🟠 `POST /organisations/:orgId/audit-logs/search` → 404
`GET /audit-logs` fonctionne (200 vide). La variante POST `/search` est référencée quelque part dans la UI mais non mountée côté serveur.

### 2.9 🟡 6 fichiers frontend utilisent `fetch()` direct au lieu de `apiFetch()`
Rayon de casse : ces requêtes **n'injectent ni `X-Dev-Token` ni `Authorization`** → en dev sans login elles retournent 401 et déclenchent le fallback (souvent tableau vide).
```
apps/web/src/pages/notifications/use-notifications.ts
apps/web/src/pages/governance/use-governance.ts
apps/web/src/pages/settings/use-settings.ts
apps/web/src/pages/missions/use-mission.ts
apps/web/src/pages/agents/components/knowledge-assignment.tsx
apps/web/src/pages/agents/components/skill-assignment.tsx
```
Preuve :
```bash
curl /api/v1/organisations/:id/settings/api-keys                 → 401
curl -H "X-Dev-Token: dev" /api/v1/organisations/:id/settings/api-keys → 200 {"items":[]}
```
La UI Settings tombe donc en fallback `MOCK_KEYS = []` silencieusement (use-settings.ts:43,68).

### 2.10 🟡 `apps/web/.env.example` absent
`.env.example` existe à la racine et sous `apps/api/`. Le build web a besoin de `VITE_API_URL` qui n'est documenté nulle part.

### 2.11 🟡 Simulation page dépend d'un endpoint inexistant
`use-simulation-console.ts` n'a plus de `MOCK` mais tape `/api/v1/simulation/latest` qui n'est pas monté → page perpétuellement en état "chargement" (ou ligne de timeline vide selon le rendu).

---

## 3 · Claims `AUDIT.md` qui restent partiellement vrais

| Claim AUDIT.md | État audit1 | Preuve |
|---|---|---|
| §1.6 « dev forever » PGlite | ⚠️ vrai en partie | `DATABASE_MODE=pglite` default ; aucune migration auto au boot → causes les bugs §2.1-2.6 |
| §3.2 « orgId pas persisté localStorage » | ✅ résolu (P1-8), mais `useCurrentOrgId` fallback `"default"` maintenu (org-context.ts:38) |
| §3.3 incohérences FR/EN | ⚠️ non vérifié ici (zéro i18next) — P2-2 non implémenté |
| §3.4 « pages façades » | ⚠️ Agent Studio / Analytics branchés sur API mais bugs §2.2 et §2.5 ; Simulation toujours en façade (§2.7) |
| §3.5 duplication `STATUS_COLORS`, `formatDate`, `timeAgo` | ⚠️ non testé (P2-10) |
| §4 S2 RBAC | ⚠️ partiel, sso.ts et secrets.ts non protégés (§1.7) |
| §4 S4 tenant global variable | ✅ résolu, `tenant.ts` n'a plus de variable globale (§3.1 plus bas) |
| §4 S7 pas de /logout qui révoque | **non re-vérifié** ici (mais `auth.ts:50-52` a un `logoutSchema`, à confirmer qu'il supprime la session) |
| §5 Dette technique 1-25 | partiellement remboursée, cf. §1 |
| §6 Features manquantes : i18n, thème sombre testé, exports CSV/PDF | `reports.ts` implémente export PDF + CSV (`generatePdfStream`/`generateCsv`) ✅ — **dette partiellement remboursée** |
| §6 Jobs persistants BullMQ | ⚠️ code BullMQ installé mais fallback `setInterval` actif par défaut (log boot : *« REDIS_URL not set — using in-memory setInterval fallback »*) |

### 3.1 Détail : tenant context (§4 S4) — RÉSOLU
`apps/api/src/middleware/tenant.ts` :
- Plus de `let _defaultOrgId`.
- `resolveDefaultOrg()` fait un `db.select` par requête (Org.archivedAt IS NULL, limit 1).
- `tenantContext()` lit le token, puis le param URL, puis si `"default"` remonte à `resolveDefaultOrg()`.
Coût : +1 query DB par requête non-scopée. Acceptable vu le volume. Claim S4 fermé.

---

## 4 · Priorisation **réelle** pour le prochain sprint

### 🔴 P0 — Bloquants *découverts dans ce re-audit* (avant toute démo)
1. **Migrations manquantes / non appliquées.** Deux actions :
   - **(a) Écrire** `packages/db/src/migrations/0024_workflow_templates.sql` (CREATE TABLE workflow_templates + index) et `0025_mesh.sql` (agent_conversations, agent_conversation_participants, agent_messages + index).
   - **(b) Écrire** `0026_pulses_simulation.sql` avec `ALTER TABLE pulses ADD COLUMN simulation boolean NOT NULL DEFAULT false;` et `CREATE INDEX idx_pulses_simulation ON pulses(simulation, created_at);`.
   - **(c) Brancher** `packages/db/src/init.ts` au boot de l'API (appel idempotent dans `createApp()` quand `DATABASE_MODE=pglite`), ou au minimum ajouter un warning + exit si tables attendues absentes (cf. `SELECT 1 FROM workflow_templates LIMIT 0` sur boot).
   - **Fichiers :** `packages/db/src/migrations/*.sql` (neufs) · `apps/api/src/server.ts` (hook boot) · `packages/db/package.json` (script `db:up` idempotent).

2. **`analytics/throughput` 500.** Corriger la requête Drizzle : inclure `missions.completedAt` dans le `GROUP BY` ou supprimer la colonne du `SELECT`. Fichier : `apps/api/src/services/analytics.ts → getThroughput()`.

3. **Migrer les 6 hooks `fetch()` → `apiFetch()`.** Sinon les pages Settings / Governance / Notifications / Mission / Agent continueront de tomber en mock vide silencieux une fois login réel activé.

4. **Route `GET /api/v1/simulation/latest`** : soit ajouter un handler retournant le dernier `SimulationResult` (schéma déjà présent `pulses.ts:74`), soit câbler la page `/simulation` sur `/agents/:id/simulations` qui existe (`pulses.ts:226`).

### 🟠 P1 — Sécurité et parcours utilisateur
5. **Appliquer `requirePermission` sur `sso.ts` et `secrets.ts`** (matching `sso:admin`, `vault:write`). Sans ça un utilisateur authentifié minimal peut injecter un provider SAML malicieux.
6. **Sortir `apps/web/.env.example`** avec `VITE_API_URL=http://localhost:3001`, `VITE_ENABLE_PWA=false`, etc.
7. **Désactiver en prod le bypass dev définitivement** : `env.ts:75-78` accepte encore `ALLOW_DEV_AUTH=true` même si `NODE_ENV=production`. Forcer `false` par override dans le schéma.

### 🟡 P2 — Dette technique & finition
8. **Activer la sortie Prometheus** au moins en dev en branchant OTel par défaut (sinon `/metrics` restera 404 visible dans les sondes K8s).
9. **i18n** (P2-2) toujours pas démarré.
10. **BullMQ** : documenter dans `.env.example` que `REDIS_URL` est requis dès qu'on quitte la machine du dev. Log actuel est instructif mais facile à rater.
11. **Page `/agents` (liste globale)** toujours absente (claim §3.1 de AUDIT). Le `/organigramme` est le seul point d'entrée.
12. **Tests e2e** : ajouter spec qui trigger un pulse réel (trouvera bug §2.6 avant nous).

---

## 5 · Annexe — matrice fix.md (statut vérifié)

| ID | Titre | AUDIT → fix attendu | audit1 (runtime) |
|---|---|---|---|
| P0-1 | Dev auth bypass | Retirer + `ALLOW_DEV_AUTH` | ✅ implémenté & testé |
| P0-2 | ErrorCodes manquants | Ajouter 4 codes | ✅ `api-error.ts:94-97`, typecheck vert |
| P0-3 | 10 routes 404 | Monter handlers | ✅ 10/10 répondent 200 (sauf /budgets qui tombe à cause du bug DB §2.1) |
| P0-4 | /health + /ready | Créer | ✅ `routes/v1/health.ts`, 200 / 200 |
| P0-5 | env prod fail-fast | zod superRefine | ✅ warnings visibles en dev, reject en prod |
| P1-1 | RBAC middleware | Créer + appliquer | ⚠️ Créé, appliqué sur 5 domaines, **manque sso + secrets** |
| P1-2 | Page Pulses | list + new + detail | ✅ 3 pages + hook + route API |
| P1-3 | Bouton Créer Mission | Dialog Radix | ✅ `create-mission-dialog.tsx`, POST 201 OK |
| P1-4 | DnD persistent | Mutation onDragEnd | ✅ `board.tsx:131` mutate |
| P1-5 | Agent Studio API | Schéma + CRUD | ⚠️ Code complet mais **500 runtime** (§2.2) : migration manquante |
| P1-6 | Analytics réelles | widget registry | ✅ `use-analytics-data.ts` + routes (sauf bug §2.5 sur throughput) |
| P1-7 | Nav mobile | Redirect /missions | ✅ `main.tsx:122` |
| P1-8 | orgId persisté | Zustand | ✅ `org-context.ts` |
| P2-1 | Observabilité | OTel + Prom + Sentry | ⚠️ Installé & câblé, **désactivé par défaut** |
| P2-2 | i18n | i18next | ❌ **pas démarré** |
| P2-3 | BullMQ + Redis | 4 queues | ⚠️ Code présent, **fallback `setInterval` tant que REDIS_URL vide** |
| P2-4 | Docker + K8s | Dockerfiles + manifests | ✅ tous présents |
| P2-5 | CI vraie DB | PG service container | ✅ (commit `42f0b6f` : *add Postgres 17 service container with pgvector to CI test job*) |
| P2-6 | Error boundaries + 403/500 | Global EB + pages | ✅ `error-boundary.tsx`, 3 pages d'erreur routées |
| P2-7 | Tests e2e golden path | Playwright | ✅ 12 specs dont `golden-path.spec.ts` |
| P2-8 | .env.example + README deploy | | ⚠️ root + api oui, web manquant ; commit `b55732a` a ajouté la section "Security & Deployment" dans le README |
| P2-9 | Audit log écrit partout | Middleware | ✅ `middleware/audit-write.ts` utilisé partout (grep trouve `auditWrite(` dans 15+ routes) |
| P2-10 | Consolider design tokens | packages/ui | ⚠️ non vérifié ici |
| P2-11 | Tenant sans global var | | ✅ `tenant.ts` sans `_defaultOrgId` |
| P2-12 | Rate-limit login | 5/60s | ✅ `loginRateLimit` + `authRateLimit` |
| P2-13 | Services vides | | ⚠️ non revérifié en détail |
| P2-14 | CHANGELOG + ADRs | | ⚠️ non vérifié ici |
| F-7 | Search ⌘K universelle | | ⚠️ UI `command-palette/` + route POST /search existent, **backend 500** (§2.3) |
| F-3 | Budget badge | | ⚠️ `budget-badge.tsx` + socket `emitBudgetUpdate` présents, **backend 500** (§2.1) |
| F-1 | Agent-Mesh | | ⚠️ page /mesh + route + schéma présents, **backend 500** (§2.4) |

---

## 6 · Conclusion

Depuis `AUDIT.md` (2026-04-18, commit `42f0b6f..fac80ac`), l'équipe a **quasiment rempli le contrat P0+P1 promis en §7 de `AUDIT.md`** : les ~10 routes 404 sont mountées, les codes d'erreur manquants ajoutés, le bypass dev verrouillé, la page Pulses livrée, le Create Mission disponible, le DnD persisté, les error boundaries et pages 403/500 câblées, Docker/K8s/compose/CI prêts, et même plusieurs game-changers (`F-1 Mesh`, `F-3 Budget badge`, `F-7 ⌘K`) amorcés.

Mais **l'excellence du câblage cache un problème structurel** : le système de migrations PGlite n'est pas idempotent/appliqué automatiquement, et **au moins 3 tables (workflow_templates, agent_conversations, pulses.simulation) n'ont tout simplement pas de migration SQL écrite**. Résultat : un développeur qui clone le repo aujourd'hui et lance `pnpm dev` obtiendra 5 endpoints en 500 à la première visite du dashboard. C'est exactement le type de régression qu'un smoke test automatisé en CI aurait dû attraper — et qui d'ailleurs *est* théoriquement dans `tests/e2e/pulse-execution.spec.ts` (à vérifier s'il passe réellement contre un PGlite fraîchement initialisé).

**Reco immédiate :** bloquer le merge tant que :
1. Les 3 migrations manquantes sont écrites.
2. `init.ts` est appelé au boot de l'API en dev (ou un check runtime « fail-fast si tables attendues manquantes »).
3. `analytics/throughput` est corrigé.
4. Les 6 hooks `fetch()` passent à `apiFetch()`.

Une fois ces 4 points faits, le produit a vraiment un *walking skeleton* end-to-end, et on peut attaquer i18n, OTel/Redis par défaut, et le polissage des game-changers déjà amorcés.
