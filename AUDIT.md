# Audit Orchestrix — Rapport Complet

> **Date:** 2026-04-19 · **Version auditée:** `0.1.0` · **Branche:** `master`
> **Méthode:** typecheck + smoke tests runtime (API `:3001` + Web `:3000`) + exploration statique des 36 routes REST, 21 pages React, 20 schémas DB, docs produit/ADRs.

---

## 0 · TL;DR — Vue d’ensemble

Le projet a une **façade produit très soignée** (README léché, ADRs, wireframes, terminologie métier bien pensée, 21 pages React animées, design system propre) mais **le cœur fonctionnel est en grande partie creux ou cassé** :

| Axe | État | Score |
|---|---|---|
| Vision & positionnement | Clair, différenciant, cohérent | 9/10 |
| Schéma DB | Très riche (60+ tables), bien modélisé | 8/10 |
| Architecture backend | Structurée mais incohérente avec le frontend | 5/10 |
| Routes REST réellement fonctionnelles | 17/36 routes OK en runtime | **≈47 %** |
| Pages frontend connectées à de vraies données | 13/21 | **≈62 %** |
| Cohérence workflow utilisateur end-to-end | Parcours **cassés** (pas de création Mission, pas de Pulse UI…) | 3/10 |
| Sécurité | Bypass auth en dev, RBAC jamais appliqué dans les routes, tenant bypass | 3/10 |
| Tests | 10 fichiers, couverture ≈15-20 % | 3/10 |
| Prêt production | Aucun Dockerfile app, aucune infra K8s, pas de `/health` | 1/10 |

**Verdict global : ~55/100.** C’est un **gros prototype de démo** bien packagé, pas un produit. Le frontend montre souvent de **belles vues… sur du néant** (analytics dashboards vides, Agent Studio mock complet, Simulation console synthétique).

---

## 1 · Bugs critiques détectés en lançant l’application

Serveurs démarrés (API Express 5 + Socket.io sur `:3001`, Vite sur `:3000`, PGlite persisté dans `apps/api/data/pglite`). Les probes suivants ont été faits via `curl` sur les endpoints réellement consommés par le frontend :

### 1.1 TypeScript refuse de compiler — `agents.ts`
`pnpm typecheck` échoue. 4 codes d’erreur utilisés mais **absents du type `ErrorCode`** :
```
apps/api/src/routes/v1/agents.ts(537): "AGENT_CAPACITE_EXISTS"
apps/api/src/routes/v1/agents.ts(567): "AGENT_CAPACITE_NOT_FOUND"
apps/api/src/routes/v1/agents.ts(647): "DOCUMENT_NOT_FOUND"
apps/api/src/routes/v1/agents.ts(681): "KNOWLEDGE_SHARE_NOT_FOUND"
```
→ **Build CI cassé.** Le serveur dev fonctionne quand même parce que `tsx` est permissif.

### 1.2 500 systématique : `invalid input syntax for type uuid: "dev-user"`
Le middleware dev bypass **injecte un `sub="dev-user"` en string** :
```ts
// apps/api/src/middleware/auth.ts (~L27)
if (env.NODE_ENV === "development") {
  req.user = { sub: "dev-user", role: "admin" };  // ← pas un UUID
  return next();
}
```
…mais plusieurs services font ensuite un `WHERE user_id = $userId` avec ce string, et PGlite rejette (`code 22P02`). **Deux routes explosent en 500 à chaque chargement** :
- `GET /api/v1/organisations/:orgId/notifications`
- `GET /api/v1/organisations/:orgId/rbac/roles`

→ Conséquence : la cloche de notifications du header est **toujours cassée** côté UI, et l’onglet Gouvernance / Rôles & permissions ne se charge pas.

### 1.3 10 endpoints en **404** alors que le frontend les appelle
Ces URLs sont émises par le frontend (vu dans les fichiers `use-*.ts`), mais **aucune route ne répond** :

| Appel frontend | Statut | Impact UI |
|---|---|---|
| `/api/v1/organisations/:id/pulses` | **404** | Dashboard « Pulses récents » vide |
| `/api/v1/organisations/:id/analytics/costs` | **404** | KPI coûts = 0 |
| `/api/v1/organisations/:id/analytics/hourly-activity` | **404** | Graphe activité horaire vide |
| `/api/v1/organisations/:id/marketplace/listings` | **404** | Store vide |
| `/api/v1/organisations/:id/budgets` | **404** | Pas de budgets |
| `/api/v1/organisations/:id/reports` | **404** | Pas de rapports |
| `/api/v1/organisations/:id/alerts` | **404** | Pas d’alertes |
| `/api/v1/organisations/:id/metrics` | **404** | Pas de metrics live |
| `/api/v1/organisations/:id/integrations` | **404** | Onglet intégrations vide |
| `/api/v1/organisations/:id/approvals` | **404** | Gouvernance approvals vide |

Les fichiers `pulses.ts`, `budgets.ts`, `reports.ts`, `alerts.ts`, `metrics.ts`, `integrations.ts`, `approvals.ts` existent bien dans `routes/v1/` et sont `router.use(...)` dans `routes/v1/index.ts`… mais **ils n’exposent aucun handler GET** à ces paths. Routers coquilles.

### 1.4 Divergence silencieuse : `marketplace/listings`
La route est montée **globale** à `/api/v1/marketplace/listings` (répond 200), **pas scopée par org** — mais le frontend (et la vision multi-tenant !) appelle `/organisations/:id/marketplace/listings`. Donc le Store s’affiche vide, alors que la DB contient des listings (`1 capacité publique` vérifiée en base).

### 1.5 Pas d’endpoint `/health`
Aucun endpoint healthcheck (404). Problématique pour tout déploiement K8s/LB.

### 1.6 Base en mode “dev forever”
PGlite par défaut (`DATABASE_MODE=pglite`). Aucune commande `pnpm db:migrate` pilotable sans l’API. Seed lancée automatiquement à chaque boot, il y a donc déjà **4 organisations** (dont 3 templates Startup/Agence/Enterprise + « bref » créée par l’utilisateur) qui s’accumulent.

---

## 2 · Vision produit vs Implémentation réelle

### 2.1 Ce que le README promet

> « Plateforme d’orchestration visuelle pour équipes d’agents IA. Organigramme interactif, Kanban, Gantt, graphe de dépendances, heatmap, templates Startup/Agence/Enterprise, marketplace, recherche sémantique (pgvector), collab temps réel, RBAC granulaire, SSO SAML/OIDC, audit trail, sandbox. »

### 2.2 Tableau promesse ↔ réalité

| Feature | Schéma DB | Route API | UI | Statut |
|---|---|---|---|---|
| Templates Startup/Agence/Enterprise | ✓ seed complet | ✓ | ✓ flow onboarding | **OK** |
| Organigramme (hiérarchie agents) | ✓ | ✓ `/workflow` | ✓ `/organisations/orgchart` | **OK** |
| Kanban missions | ✓ | ✓ | ✓ `/missions/board` (DnD local only) | **70 %** – pas de persistance DnD |
| Gantt timeline | ✓ | ✓ | ✓ `/missions/timeline` | **OK visuel**, éditable = non |
| Graphe dépendances | ✓ | ✓ | ✓ `/missions/dependency-graph` | **OK** |
| Heatmap activité | ✓ | ✓ `/activity/heatmap` | ✓ | **OK** |
| Mission rich edit + collab Yjs | ✓ snapshots + socket /collab | ✓ `/collab` | ✓ TipTap + presence | **OK** (meilleure feature du projet) |
| Notifications multi-canal | ✓ | ⚠ **500 runtime** | ✓ (mais cassée) | **Cassé** (1.2) |
| Analytics KPI (coûts, activité) | ✓ `metricsRaw/Hourly/Daily` | ✗ `/costs` & `/hourly-activity` **manquent** | ✓ | **Cassé** (1.3) |
| Pulses (exécution cycles) | ✓ | ✗ **route liste 404** | ⚠ **aucune page de création** | **Cassé** – feature cœur du produit non utilisable |
| Knowledge Base + pgvector | ✓ `knowledgeChunks.embedding vector(1536)` | ✓ ingestion | ✓ explorer | **Partiel** – search sémantique non câblée côté route |
| Marketplace de capacités | ✓ | ⚠ mal mounté (1.4) | ✓ | **Cassé en runtime** |
| RBAC granulaire | ✓ 20+ permissions | ⚠ **pas de middleware de check** | ✓ page gouvernance | **Façade** : rôles définis, mais **aucune route ne vérifie les permissions** |
| SSO SAML/OIDC | ✓ 3 tables | ⚠ config CRUD seulement | ⚠ | **Façade** – login OIDC/SAML pas câblé end-to-end |
| Audit trail | ✓ `auditLogs` + searchVector | ✓ lecture | ✓ | **OK** structure / ⚠ **peu d’écritures** dans les vrais handlers |
| Sandbox (copie gouvernée) | ✓ | ✓ | ⚠ | **OK** |
| SSO TimescaleDB | ✓ schéma compatible | ⚠ docker-compose utilise `postgres:17-alpine` (pas Timescale) | — | **Non active** |
| BullMQ workers | — | ❌ remplacé par `setInterval` maison (digest, escalation, sandbox cleanup) | — | **ADR mensonger** |
| Agent Studio (création visuelle d’agents) | — | — | ✓ UI complète | **100 % mock** – `MOCK_WORKFLOW_TEMPLATES` en dur |
| Simulation console (replay) | ✓ table | ⚠ service vide | ✓ UI playback | **100 % mock** |
| Analytics widgets dashboard | — | — | ✓ grille + picker | **Mock** – données non branchées |
| Page Pulses dédiée | — | — | **Absente** | **Manquante** |
| Création Mission (UI) | ✓ API | ✓ POST | **Absente** | **Manquante** |
| Liste globale Agents | ✓ | ✓ | **Absente** (accès uniquement via orgchart) | **Manquante** |
| i18n | — | — | — | **Zéro** – tout en dur FR/EN mélangés |

**Taux de conformité vision ↔ code : ~55 %.** Les « 16 / 16 features » revendiquées sont toutes « codées à un niveau quelconque », mais **seules 8 fonctionnent vraiment end-to-end**.

---

## 3 · Incohérences UX et workflow

### 3.1 Parcours utilisateur cassés
Le flow naturel attendu est :
```
Onboarding → Créer Org → Ajouter Agents → Créer Missions → Lancer Pulse → Voir Analytics
                                          ❌           ❌               ❌
```

- **Pas de bouton « Créer Mission »** visible depuis le board ni la liste. Le flow de création est soit absent, soit enterré.
- **Pas de page Pulses dédiée.** Alors que « Pulse » est **le mot-vedette du produit** (au point qu’il figure dans la table de terminologie du README), il n’y a **aucun écran pour en créer ni en exécuter un**. Les pulses n’existent qu’en lecture dans le dashboard.
- **Pas de liste d’agents globale.** Vue seulement via l’organigramme ou le dropdown d’assignation mission.
- **Pas de page « Capacités »** standalone. Noyée entre Store et Knowledge.
- **Pas de profil utilisateur / compte.** Alors que RBAC et SSO sont dans la fiche.

### 3.2 Bugs de navigation
- **Mobile bottom nav pointe vers `/missions`** (route inexistante, `main.tsx` route `/missions/board`, `/list`, etc.). → 404 mobile.
- `/organisations/new` → redirige vers `/dashboard` **sans persister l’`orgId` en localStorage**, donc les hooks se rabattent sur `resolveDefault` côté API.
- Drag & drop du Kanban (`board.tsx`) : les changements sont stockés dans un `localMissions` state mais **jamais envoyés à l’API** → refresh = perte.

### 3.3 Incohérences terminologiques
- Labels de navigation mélangés **FR / EN** : « Dashboard », « Agent Studio » ↔ « Tableau de bord », « Activité », « Gouvernance ».
- Concepts métier **partiellement appliqués** : « Capacité » dans la doc ≠ « Capability » dans le store ≠ « Knowledge » dans la KB. Trois mots pour un concept.
- « Objectif » est dans la promesse du README et les types (`GanttMission.objectifId`), mais **aucune UI dédiée aux objectifs**, aucune route `/objectifs`.
- Statuts missions `backlog | todo | in_progress | in_review | done | blocked | cancelled` côté schéma vs. labels FR dans les constantes frontend — OK, mais redéfinis dans 3+ fichiers.

### 3.4 Pages façades
Pages entièrement pilotées par des mocks côté front :
- `/agents/studio` → `MOCK_WORKFLOW_TEMPLATES` dans `agent-studio/types.ts:76`, aucune persistance
- `/simulation` → `useSimulationConsole()` génère des données synthétiques
- `/dashboard/analytics` → widget registry interne, pas d’appel API réel
- `/settings` API keys → `MOCK_KEYS` fallback si l’endpoint échoue (`use-settings.ts:46,70`)
- `/missions/mission-detail.tsx:344` → `// TODO: upload files from e.dataTransfer.files`

### 3.5 Duplications / états manquants
- `formatDate`, `timeAgo`, `STATUS_COLORS`, `PRIORITY_LABELS` redéfinis dans 3-5 pages différentes (dashboard, missions, workflow…).
- États vides non traités uniformément (certaines pages ont « Aucun document », d’autres juste un spinner perpétuel).
- **Aucune error boundary globale** (juste un try/catch sur analytics). Un service qui plante → page blanche.

---

## 4 · Problèmes de sécurité

| # | Problème | Fichier | Sévérité |
|---|---|---|---|
| S1 | **Auth bypass permanent si `NODE_ENV=development`** (toujours authentifié comme admin) — piège si `NODE_ENV` est mal set en prod | `apps/api/src/middleware/auth.ts:27-29` | 🔴 Critique |
| S2 | RBAC défini en base (20+ permissions) mais **aucune route n’appelle `checkPermission()`** | partout dans `routes/v1/*.ts` | 🔴 Haute |
| S3 | `GET /api/v1/marketplace/listings` publique, **pas d’auth ni de tenant scope** | `routes/v1/marketplace.ts` | 🟠 Moyenne |
| S4 | `tenantContext()` utilise un `_defaultOrgId` **en variable globale**, jamais invalidé — toute la base fonctionne en « première org trouvée » | `middleware/tenant.ts:14` | 🟠 Moyenne |
| S5 | Les secrets par défaut (`JWT_SECRET`, `VAULT_ROOT_KEY`, `EMAIL_UNSUBSCRIBE_SECRET`, `INTEGRATIONS_STATE_SECRET`) ont des **valeurs par défaut hardcodées** dans `config/env.ts`. Une prod mal configurée = exploitation immédiate | `apps/api/src/config/env.ts:13-85` | 🔴 Haute |
| S6 | Pas de rate limit séparé sur `/auth/login` (rate limit global 100 req/60s seulement) | `apps/api/src/index.ts` | 🟡 Basse |
| S7 | Pas d’endpoint `/logout` qui révoque le refresh token côté serveur | `services/auth.ts` | 🟡 Basse |
| S8 | OAuth Slack/Discord : URLs hardcodées, `redirect_uri` non validée | `services/integrations.ts:479-630` | 🟠 Moyenne |

---

## 5 · Dette technique — Top 25 (fichiers:lignes)

1. `apps/api/src/middleware/auth.ts:27-29` — dev bypass **prod-dangerous**
2. `apps/api/src/routes/v1/agents.ts:537,567,647,681` — 4 codes d’erreur non déclarés (TypeScript error)
3. `apps/api/src/services/capacite-templates.ts:212` — `// TODO: implement capacite logic` (service quasi vide)
4. `apps/api/src/services/replay.ts` — stubs vides
5. `apps/api/src/services/reports.ts` — idem
6. `apps/api/src/routes/v1/mcp.ts` — fichier coquille (aucun handler GET mounté à `/mcp`)
7. `apps/api/src/routes/v1/workspaces.ts` — idem
8. `apps/api/src/routes/v1/context-sharing.ts` — skeleton
9. `apps/api/src/routes/v1/activity.ts` — squelette (mais 1 endpoint fonctionne : `/activity/heatmap`)
10. `apps/api/src/services/pulse.ts:29` — `mockAdapterResponses: true` par défaut (mode simulation activé en dev)
11. `apps/api/src/middleware/permission.ts` — `@ts-ignore` (type coercion)
12. `apps/api/src/services/*.test.ts` — 59 `@ts-ignore` dont `approvals.test.ts` x16
13. `apps/web/src/pages/agents/agent-studio/types.ts:76` — `MOCK_WORKFLOW_TEMPLATES`
14. `apps/web/src/pages/agents/agent-studio/node-palette.tsx:3` — consomme les mocks
15. `apps/web/src/pages/settings/use-settings.ts:46,55,70-72` — fallback mock API keys
16. `apps/web/src/pages/missions/mission-detail.tsx:344` — TODO upload drag-drop
17. `apps/web/src/pages/missions/board.tsx:56,68-70` — DnD sans persistence API
18. `apps/web/src/pages/missions/missions-list.tsx` — `batchUpdateStatus` déclaré mais n’émet aucune requête
19. `apps/web/src/pages/workflow/workflow.tsx:24-83` — tableaux `STATUS_COLORS/PRIORITY_COLORS/ROLE_COLORS` dupliqués
20. `apps/web/src/pages/dashboard/analytics/error-boundary.tsx` — `console.log` oublié
21. `apps/web/src/pages/simulation/*` — 100 % mock
22. `apps/web/src/pages/dashboard/analytics/*` — widget registry synthétique
23. `packages/db/docker-compose.yml` — `postgres:17-alpine` au lieu de TimescaleDB (contredit l’ADR-005)
24. Tests Playwright (`tests/e2e/`) : **4 specs minimales**, pas de couverture du flow onboarding → mission
25. Aucun `.env.example`, aucun Dockerfile pour API / Web, aucun manifest K8s

---

## 6 · Ce qui manque et qu’on attend d’un vrai produit de ce type

### 6.1 Fonctionnalités majeures absentes
- **Création et exécution de Pulse depuis l’UI** (c’est *le* concept cœur)
- **Création de Mission depuis le board / liste** (bouton, modale, wizard)
- **Page profil utilisateur** (compte, mot de passe, 2FA, sessions actives, tokens API)
- **Page agent : action « Tester »** (exec dry-run contre un prompt) — l’adapter HTTP/Claude/OpenAI est déjà là, juste pas exposé
- **Invitations & gestion de membres** (users, orgs, rôles assignés, pending invites)
- **Vrai onboarding guidé** (tour, tooltips, checklist « first run »)
- **Gestion des environnements** (dev/staging/prod par org avec secrets différents)
- **i18n complet** (i18next + clés extraites, FR par défaut + EN)
- **Thème sombre réellement testé** (des couleurs sont hardcodées hors tokens)
- **Recherche globale** (⌘K, fuzzy sur missions/agents/docs/capacités)
- **Exports** CSV/PDF/Excel pour missions, rapports, audit logs

### 6.2 Éléments de qualité manquants
- `/health` et `/ready` + healthcheck DB/Redis
- Observabilité : OpenTelemetry (traces), Prometheus metrics, Sentry
- Rate limiting spécifique login / reset / SSO
- Jobs persistants (BullMQ + Redis) — les `setInterval` actuels **perdent tous les jobs en cas de crash**
- Migrations DB testées en CI contre un vrai Postgres + TimescaleDB + pgvector (aujourd’hui juste PGlite)
- Error boundaries globales côté React + page 500 propre
- Tests e2e qui couvrent le *golden path*
- CHANGELOG maintenu (`docs/CHANGELOG.mdx` vide ou sommaire)

---

## 7 · Priorisation des fixes

### 🔴 P0 — À corriger avant toute démo publique (< 1 jour)
1. **S1** — Retirer le dev bypass et utiliser `X-Test-User` ou un seed user déterministe en e2e.
2. **1.1** — Ajouter `AGENT_CAPACITE_EXISTS / _NOT_FOUND / DOCUMENT_NOT_FOUND / KNOWLEDGE_SHARE_NOT_FOUND` à l’enum `ErrorCode`.
3. **1.2** — `dev-user` → un vrai UUID seedé en base (`0000…0001`) comme `req.user.sub` en dev.
4. **1.3** — Câbler effectivement les routes `pulses`, `analytics/costs`, `analytics/hourly-activity`, `marketplace/listings` au bon path. Déclarer les vraies routes dans `reports`, `alerts`, `metrics`, `budgets`, `integrations`, `approvals` (au minimum retourner `[]` avec le shape attendu).
5. **1.4** — Ajouter `/api/v1/health` (DB ping).

### 🟠 P1 — Fonctionnel minimum viable (1 semaine)
6. Implémenter RBAC en middleware + l’appliquer au moins sur `missions.*`, `agents.*`, `rbac.*`, `sso.*`, `marketplace.publish`.
7. Créer la **page Pulses** (liste, création, trigger, logs) + **bouton “Créer mission”** (modale).
8. Persister le Kanban DnD (PATCH status sur drop).
9. Brancher Agent Studio sur l’API (CRUD workflow templates) au lieu des mocks.
10. Brancher Analytics dashboard sur le widget registry alimenté par l’API metrics.
11. Corriger le bug mobile bottom nav (route `/missions` → `/missions/board`).
12. Remplacer les valeurs par défaut de secrets dans `env.ts` par `.optional()` + fail-fast si manquants en prod.

### 🟡 P2 — Qualité & plateforme (2-4 semaines)
13. Observabilité (Pino → OTel, Sentry DSN, Prom exporter).
14. i18next + extraction FR/EN.
15. Remplacer les schedulers custom par BullMQ + Redis.
16. Vrai docker-compose (Postgres+Timescale+pgvector+Redis) + Dockerfile API + Dockerfile Web + manifests K8s.
17. CI qui exécute typecheck + tests sur Postgres réel (Service container GitHub Actions).
18. `.env.example` + section « Security & deployment » dans le README.
19. Error boundaries + page 500 + page 403 + toast d’erreur globaux.
20. Tests e2e Playwright du flow « onboarding → org → agent → mission → pulse → analytics ».

---

## 8 · Fonctionnalités **game-changer** à rajouter

Ces idées exploitent ce que la base de données et les adapters LLM permettent *déjà*, mais sans passer à la moulinette du « me-too » des concurrents (LangGraph, CrewAI, AutoGen, Paperclip).

### 8.1 🧠 **Agent-Mesh : canal pair-à-pair entre agents**
Plutôt que chaque agent exécute isolément son pulse et finit sa mission, permets à **deux agents d’ouvrir une “conversation” vivante** (WebSocket room dédiée), où ils s’envoient des messages typés (`request`, `offer`, `question`, `approval_request`). Les humains voient la discussion en direct (à la Slack), peuvent intervenir. Mission et knowledge chunks sont cités en-ligne avec backlinks. **Différenciant** : c’est la première plateforme où les agents se parlent *comme une équipe Slack*, pas en workflow linéaire.

### 8.2 📹 **Mission Replay “Loom-style”**
À la fin d’une mission, génération **automatique d’une timeline vidéo-like** : chaque Pulse devient une slide (prompt → réponse LLM → tool calls → outputs → fichiers touchés → coût), scrubable en 20 secondes. Téléchargeable en MP4 via `ffmpeg-wasm`. Les CTO adorent ça pour les post-mortems. Exploite ton schema `metricsRaw` + `auditLogs` déjà là.

### 8.3 💸 **Budget temps-réel avec arrêt automatique**
Dépenses LLM affichées **en live dans un badge dans la topbar** (`$0.42 / $10`). Quand le budget mensuel de l’org approche 80 %, les nouveaux pulses basculent automatiquement sur un modèle plus petit (Haiku) ou sont **mis en file d’attente pour validation humaine**. Schéma `budget.ts` existe déjà, il suffit de brancher le décideur dans `adapter.factory.ts`.

### 8.4 🔁 **“Forks” d’organisation pour tester une décision**
Tu as déjà `organisationSandboxes` dans le schéma (TTL, governance clone). Pousse-le plus loin : **“Fork this org”** = clone complet en lecture seule + sandbox d’exécution, l’utilisateur teste un changement de politique RBAC ou de pulse, compare les KPI, puis **merge back** dans la vraie org. Aucun concurrent n’a ça.

### 8.5 🏪 **Marketplace avec revenue share intégré**
Ton schéma a déjà `pricingModel` + `marketplaceInstallations`. Câble **Stripe Connect** : chaque publisher branche son compte, tu prends 20 %, paiement automatique au seuil. Les « capacités » deviennent un vrai side-revenue pour les contributeurs → **effet de réseau très puissant** à J+1.

### 8.6 🛡️ **Sandbox éphémère par Pull Request**
Webhook GitHub → pour chaque PR qui modifie un agent/template, l’API spawn **une sandbox isolée** (déjà supportée) avec un lien preview dans le commentaire de la PR. Les reviewers cliquent, testent le nouvel agent contre un jeu de missions fixture, fermeture auto à la merge. Tu cannibalises Vercel Preview pour les agents.

### 8.7 🔍 **Search sémantique universelle (⌘K)**
Tu as `pgvector` + `knowledgeChunks.embedding`. Élargis : embed **tout ce qui bouge** (missions, commentaires, décisions d’approval, audit logs). L’utilisateur tape « qui a décidé de la migration SAML ? » → renvoie le log d’approval + le commentaire de mission qui en parle. **Instant aha moment** pour les équipes enterprise.

### 8.8 🤖 **“AI copilot” pour humain dans les missions**
Une sidebar droite optionnelle sur chaque page mission : un petit agent système qui lit le contexte courant, lit ta knowledge base, propose des prochaines étapes (« Crée une sous-mission pour… », « Assigne à Dev Mobile »). Un bouton = création. Exploite déjà Anthropic SDK + CONTEXT_INJECTION_ENABLED + tes adapters.

### 8.9 📜 **Audit “who can do what” interrogeable en langage naturel**
Page Gouvernance avec un prompt : « Quels agents peuvent modifier les secrets prod ? ». Ton code traduit en requête RBAC (tu as déjà le graph permissions). Les auditeurs externes tombent amoureux — argument SOC 2 en or.

### 8.10 🌍 **Mode “Meeting Mode” pour les Pulses**
Au lieu d’exécutions batch silencieuses, planifie un « meeting » (cron) où plusieurs agents *se retrouvent* dans une mission, discutent pendant N minutes, et produisent un compte-rendu. Les humains peuvent rejoindre en direct. Transforme Orchestrix en *“Zoom pour agents IA”*. Gros potentiel viral.

### 8.11 🎓 **Capsules de formation auto-générées**
À chaque fois qu’un agent résout une mission avec succès, génère **automatiquement un “playbook” markdown** (prompt + contexte + étapes) et l’ajoute à la Knowledge Base. L’org *apprend* au fil du temps, les nouvelles missions similaires sont résolues plus vite (few-shot). Exploite `knowledge.ts` qui existe.

### 8.12 📱 **PWA offline-first avec approbations hors ligne**
Ton code a déjà un `pwa.tsx`. Pousse-le : permettre aux managers de **voir et approuver les demandes depuis leur mobile en offline** (queue locale → sync au retour online). Beaucoup d’enterprise aiment.

---

## 9 · Conclusion

Orchestrix est un **prototype ambitieux et bien intentionné** : la vision est claire, la terminologie est soignée, la base de données est impressionnante (60+ tables modélisent réellement le domaine), et quelques features — notamment la mission riche + collab Yjs — sont d’un niveau **industriel**.

Mais l’audit révèle un gap **dangereux** entre la *surface produit* (README, wireframes, design system) et la *réalité* : des routes entières sont 404, un bug UUID tue deux routes critiques à chaque requête, la sécurité RBAC est décorative, l’onboarding mène dans des impasses (pas de création mission, pas de Pulse UI), et plusieurs pages majeures sont 100 % mock (Agent Studio, Simulation, Analytics widgets).

**Recommandation :** geler les nouvelles features, passer 1 à 2 sprints sur les blocs **P0 + P1** ci-dessus pour obtenir un vrai *walking skeleton* end-to-end, puis capitaliser sur 2-3 game-changers (§8.1, §8.2, §8.4) pour se différencier vraiment des concurrents. La base technique est suffisamment saine pour y arriver vite.
