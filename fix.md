# Orchestrix — Plan de corrections (`fix.md`)

> Document opérationnel dérivé de `AUDIT.md`. Chaque entrée contient :
> **Contexte** (pourquoi), **Correction** (quoi faire concrètement), **Fichiers impactés**, **Critère d'acceptation**.
>
> Les identifiants (P0-1, P1-3, etc.) sont stables — référence-les dans les commits et PRs.

---

## 🔴 P0 — Bloquants (à corriger avant toute démo publique)

---

### P0-1 · Supprimer le bypass d'authentification en mode dev

**Contexte.** Aujourd'hui, `middleware/auth.ts:27-29` injecte un utilisateur factice `{ sub: "dev-user", role: "admin" }` dès que `NODE_ENV === "development"`. Deux conséquences catastrophiques :
1. Un déploiement qui oublie de passer `NODE_ENV=production` = **accès admin public**, sans token.
2. `"dev-user"` n'est pas un UUID → cascade de 500 côté DB (voir P0-2).

**Correction.**
- Retirer le `if (NODE_ENV === "development")` du middleware.
- Créer au seed un **utilisateur dev déterministe** : UUID fixe `00000000-0000-4000-8000-000000000001`, email `dev@orchestrix.local`, role `owner`, mot de passe en clair `dev`.
- En mode dev, fournir un **token JWT pré-signé** affiché en console au boot (ex. `pino.info("[dev] use this token: Bearer ...")`), ou accepter un header `X-Dev-Token: dev` qui ne marche *que* si `NODE_ENV === "development"` ET qu'une variable `ALLOW_DEV_AUTH=true` est explicitement posée.
- Côté frontend, `apps/web/src/lib/api.ts` doit attacher ce token automatiquement en dev.

**Fichiers impactés.**
- `apps/api/src/middleware/auth.ts`
- `packages/db/src/seeds/*` (ajouter le seed dev user)
- `apps/web/src/lib/api.ts`
- `apps/api/src/config/env.ts` (ajouter `ALLOW_DEV_AUTH`)

**Critère d'acceptation.**
- `NODE_ENV=production` sans token = 401 sur toutes les routes protégées.
- `NODE_ENV=development` + `ALLOW_DEV_AUTH=true` = `GET /api/v1/organisations/:id/notifications` répond 200 (plus de 22P02).
- Test unitaire qui simule `NODE_ENV=production` et vérifie le 401.

---

### P0-2 · Corriger les 4 codes d'erreur non déclarés

**Contexte.** `pnpm typecheck` échoue sur `apps/api/src/routes/v1/agents.ts` lignes 537, 567, 647, 681. Les codes `AGENT_CAPACITE_EXISTS`, `AGENT_CAPACITE_NOT_FOUND`, `DOCUMENT_NOT_FOUND`, `KNOWLEDGE_SHARE_NOT_FOUND` sont utilisés sans être dans l'enum `ErrorCode`. La CI est rouge — seul `tsx` en dev tolère ça.

**Correction.**
Ajouter les 4 codes dans l'enum + leur mapping HTTP.

```ts
// apps/api/src/errors/api-error.ts (ou le fichier qui définit ErrorCode)
export const ErrorCode = {
  // ... existants
  AGENT_CAPACITE_EXISTS: "AGENT_CAPACITE_EXISTS",      // 409
  AGENT_CAPACITE_NOT_FOUND: "AGENT_CAPACITE_NOT_FOUND",  // 404
  DOCUMENT_NOT_FOUND: "DOCUMENT_NOT_FOUND",              // 404
  KNOWLEDGE_SHARE_NOT_FOUND: "KNOWLEDGE_SHARE_NOT_FOUND", // 404
} as const;
```

**Fichiers impactés.**
- `apps/api/src/errors/api-error.ts` (enum + HTTP map)
- `packages/shared/src/types/errors.ts` si le contrat est partagé

**Critère d'acceptation.**
- `pnpm typecheck` passe (exit 0) sur toute la monorepo.
- GitHub Actions `ci.yml` vert.

---

### P0-3 · Monter les 10 routes 404 consommées par le frontend

**Contexte.** Le frontend appelle des endpoints scopés par organisation qui n'ont aucun handler. Conséquence UI : dashboard pulses vide, KPI coûts à 0, graphe activité vide, store vide, etc. Les routers existent (`pulses.ts`, `budgets.ts`, etc.) mais leur contenu ne correspond pas au path attendu.

Liste :

| Endpoint attendu | Handler à créer/déplacer |
|---|---|
| `GET /api/v1/organisations/:orgId/pulses` | Liste paginée (routes/v1/pulses.ts) |
| `GET /api/v1/organisations/:orgId/analytics/costs` | Agrégat coûts J-N (analytics.ts) |
| `GET /api/v1/organisations/:orgId/analytics/hourly-activity` | Bucket horaire activité |
| `GET /api/v1/organisations/:orgId/marketplace/listings` | Alias scopé multi-tenant |
| `GET /api/v1/organisations/:orgId/budgets` | Budgets CRUD |
| `GET /api/v1/organisations/:orgId/reports` | Liste rapports |
| `GET /api/v1/organisations/:orgId/alerts` | Liste alertes |
| `GET /api/v1/organisations/:orgId/metrics` | Lecture metrics |
| `GET /api/v1/organisations/:orgId/integrations` | Liste intégrations |
| `GET /api/v1/organisations/:orgId/approvals` | Liste approvals |

**Correction.**
1. Uniformiser : tous les routers suivent le pattern `router.get("/organisations/:orgId/pulses", ...)` comme `missions.ts` / `agents.ts`.
2. Pour les endpoints qui n'ont pas encore de logique métier (reports, integrations…), retourner le shape `{ data: [], pagination: { page:1, limit:20, total:0, totalPages:0 } }` **en attendant l'implémentation réelle** — pas un 404.
3. Pour `analytics/costs` et `analytics/hourly-activity` : si pas de données, retourner `{ data: [], summary: { total: 0 } }` au lieu d'omettre la route.

**Fichiers impactés.**
- `apps/api/src/routes/v1/pulses.ts`
- `apps/api/src/routes/v1/analytics.ts`
- `apps/api/src/routes/v1/marketplace.ts`
- `apps/api/src/routes/v1/budgets.ts`, `reports.ts`, `alerts.ts`, `metrics.ts`, `integrations.ts`, `approvals.ts`

**Critère d'acceptation.**
- Script de smoke test `scripts/smoke.sh` qui probe ces 10 URLs et vérifie `code in {200, 401}` (pas de 404).
- Dashboard affiche 0 $, 0 pulses au lieu d'erreurs silencieuses.

---

### P0-4 · Ajouter `/api/v1/health` et `/api/v1/ready`

**Contexte.** Aucun endpoint de healthcheck → impossible de déployer derrière un load balancer ou sur K8s. Les probes renvoient 404.

**Correction.**
```ts
// apps/api/src/routes/v1/health.ts (nouveau)
router.get("/health", (_req, res) => res.json({ status: "ok", version: env.APP_VERSION }));
router.get("/ready", async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ status: "ready" });
  } catch (e) {
    res.status(503).json({ status: "not-ready", error: String(e) });
  }
});
```
Monter dans `routes/v1/index.ts` **avant** les middlewares d'auth pour qu'ils soient publics.

**Fichiers impactés.**
- `apps/api/src/routes/v1/health.ts` (nouveau)
- `apps/api/src/routes/v1/index.ts`

**Critère d'acceptation.**
- `curl /api/v1/health` → 200 `{status:"ok"}`.
- `curl /api/v1/ready` → 200 quand DB OK, 503 sinon.

---

### P0-5 · Durcir `env.ts` : pas de secrets par défaut en prod

**Contexte.** `config/env.ts` donne des valeurs par défaut à `JWT_SECRET`, `VAULT_ROOT_KEY`, `EMAIL_UNSUBSCRIBE_SECRET`, `INTEGRATIONS_STATE_SECRET`. Une prod qui oublie de les set = tokens prévisibles, chiffrement du vault cassé.

**Correction.**
- En **prod**, zod doit **échouer au boot** si ces variables ne sont pas fournies (pas de default).
- En **dev**, garder les defaults mais logger un warning pino au niveau `warn`.

```ts
const requireInProd = (name: string) =>
  z.string().min(32).superRefine((val, ctx) => {
    if (process.env.NODE_ENV === "production" && val.startsWith("orchestrix-")) {
      ctx.addIssue({ code: "custom", message: `${name} must be set in production` });
    }
  });
```

**Fichiers impactés.**
- `apps/api/src/config/env.ts`
- `.env.example` à créer à la racine d'`apps/api/`

**Critère d'acceptation.**
- `NODE_ENV=production` + secret par défaut = boot refuse (exit 1 avec message clair).
- `.env.example` documente les 4 secrets avec instructions de génération (`openssl rand -hex 32`).

---

## 🟠 P1 — MVP fonctionnel (1 semaine)

---

### P1-1 · Middleware RBAC appliqué sur les routes sensibles

**Contexte.** `customRoles` + `rolePermissions` + `userRoles` existent en DB (20+ permissions seedées) mais **aucune route ne vérifie les permissions**. Le frontend affiche une page Gouvernance complète, mais n'importe quel membre peut modifier n'importe quoi via l'API.

**Correction.**
1. Créer `middleware/require-permission.ts` :
```ts
export const requirePermission = (resource: string, action: string) =>
  async (req, res, next) => {
    const ok = await rbacService.check(req.user.sub, req.tenantOrgId, resource, action);
    if (!ok) return next(new ApiError(403, "FORBIDDEN", `Missing ${resource}:${action}`));
    next();
  };
```
2. Appliquer au minimum sur :
   - `missions.*` → `mission:read`, `mission:write`, `mission:delete`
   - `agents.*` → `agent:read`, `agent:write`
   - `rbac.*` → `rbac:admin`
   - `sso.*` → `sso:admin`
   - `marketplace.publish` → `marketplace:publish`
   - `vault.*` → `vault:read`, `vault:write`

**Fichiers impactés.**
- `apps/api/src/middleware/require-permission.ts` (nouveau)
- `apps/api/src/routes/v1/missions.ts`, `agents.ts`, `rbac.ts`, `sso.ts`, `marketplace.ts`, `secrets.ts`

**Critère d'acceptation.**
- Test e2e : un user avec role `viewer` reçoit 403 sur `POST /missions`.
- Un user avec role `owner` reçoit 200.

---

### P1-2 · Créer la page **Pulses** (core feature du produit)

**Contexte.** « Pulse » est *le* mot-vedette du produit (documenté dans le README comme concept central). Pourtant il n'existe aucune page dédiée : on les voit seulement en lecture dans le dashboard. Impossible de **créer**, **lancer**, **annuler** ou **consulter les logs** d'un pulse depuis l'UI.

**Fonctionnalité à construire.**
Nouvelle section `/pulses` dans la nav avec 3 sous-pages :
- **`/pulses`** — liste filtrable (statut, agent, trigger), colonnes : agent, trigger, statut, durée, coût, dernier run.
- **`/pulses/new`** — wizard 3 étapes : (1) choisir un agent, (2) choisir un trigger (scheduled/manual/event/webhook/mention), (3) simulation dry-run puis confirmation.
- **`/pulses/:id`** — détail : timeline d'exécution, logs pino filtrables, prompts envoyés, réponses LLM, outputs, coût, bouton « Replay » et « Cancel ».

**Correction.**
- API côté serveur : `pulse.ts` a déjà la logique — juste à exposer `POST /api/v1/organisations/:orgId/pulses` (trigger), `GET /api/v1/organisations/:orgId/pulses/:id/logs`, `POST /api/v1/organisations/:orgId/pulses/:id/cancel`.
- Côté frontend : nouvelles pages + hook `usePulses()` avec `useMutation` (TanStack Query).

**Fichiers impactés.**
- `apps/api/src/routes/v1/pulses.ts` (enrichir)
- `apps/web/src/pages/pulses/` (nouveau dossier)
- `apps/web/src/main.tsx` (ajouter routes)
- `apps/web/src/layouts/app-layout.tsx` (ajouter item nav)

**Critère d'acceptation.**
- Je peux créer un pulse via le wizard et le voir passer `pending → running → completed`.
- Les logs s'affichent en live (WebSocket ou polling 2s).
- Un test e2e Playwright couvre le flow complet.

---

### P1-3 · Bouton « Créer Mission » + modale

**Contexte.** Absent du board et de la liste. L'utilisateur créé une org, puis… bloqué. L'API `POST /api/v1/organisations/:orgId/missions` existe et fonctionne.

**Fonctionnalité.**
- Bouton primaire `+ Nouvelle mission` dans l'en-tête de `/missions/board` et `/missions/list`.
- Modale Radix Dialog avec : titre, description (TipTap léger), agent assigné (select), priorité, due date, labels. Bouton « Créer » → `POST` → ferme + invalide la query `missions`.

**Fichiers impactés.**
- `apps/web/src/pages/missions/components/create-mission-dialog.tsx` (nouveau)
- `apps/web/src/pages/missions/board.tsx`, `list.tsx`
- `apps/web/src/pages/missions/use-missions.ts` (ajouter `useCreateMission`)

**Critère d'acceptation.**
- Création fonctionne sans recharger la page (optimistic update).
- La mission apparaît immédiatement dans la bonne colonne du Kanban.

---

### P1-4 · Persister le Kanban DnD

**Contexte.** `board.tsx:56,68-70` : le drag&drop stocke dans `localMissions` mais n'appelle jamais l'API. Refresh = perte du changement.

**Correction.**
Sur `onDragEnd`, appeler `PATCH /api/v1/organisations/:orgId/missions/:id` avec `{ status: newStatus }` via un `useMutation` qui fait :
- Optimistic update : mise à jour immédiate du cache react-query.
- Rollback si l'API répond une erreur.
- Invalidation de la query après succès.

**Fichiers impactés.**
- `apps/web/src/pages/missions/board.tsx`
- `apps/web/src/pages/missions/use-missions.ts` (ajouter `useUpdateMissionStatus`)

**Critère d'acceptation.**
- Drag d'une carte, refresh, elle est toujours dans la nouvelle colonne.

---

### P1-5 · Brancher Agent Studio sur l'API

**Contexte.** `agent-studio/types.ts:76` → `MOCK_WORKFLOW_TEMPLATES` en dur. Toute la page est décorative.

**Correction.**
1. Créer les tables DB : `workflowTemplates` (id, orgId, name, description, graph jsonb, createdAt) et `workflowTemplateRuns` si pas déjà.
2. Routes `GET/POST/PATCH/DELETE /api/v1/organisations/:orgId/workflow-templates`.
3. Frontend : remplacer `MOCK_WORKFLOW_TEMPLATES` par `useWorkflowTemplates()`.

**Fichiers impactés.**
- `packages/db/src/schema/workflow.ts` (ou nouveau)
- `apps/api/src/routes/v1/workflow.ts` (enrichir)
- `apps/web/src/pages/agents/agent-studio/*`

**Critère d'acceptation.**
- Je peux dessiner un workflow dans Agent Studio, cliquer « Enregistrer », refresh, il est toujours là.

---

### P1-6 · Analytics dashboard : données réelles

**Contexte.** `/dashboard/analytics` affiche des widgets pilotés par un registry interne, pas par l'API. Invisible côté utilisateur qu'il s'agit d'une démo.

**Correction.**
- Chaque widget déclare son `source` (ex. `"analytics.costs"`, `"analytics.velocity"`, `"analytics.agents.topPerformers"`).
- Hook `useWidgetData(source, params)` qui mappe vers une vraie route API.
- Les routes manquantes sont créées dans `analytics.ts` (cf. P0-3 qui initialise le pattern).

**Fichiers impactés.**
- `apps/web/src/pages/dashboard/analytics/widget-registry.ts`
- `apps/web/src/pages/dashboard/analytics/use-analytics-data.ts` (nouveau)
- `apps/api/src/routes/v1/analytics.ts`

**Critère d'acceptation.**
- Les chiffres affichés dans les widgets correspondent à ceux d'un `curl` direct sur l'endpoint.

---

### P1-7 · Corriger la nav mobile

**Contexte.** Le bottom-nav mobile pointe vers `/missions` (404, car les routes existantes sont `/missions/board`, `/list`, etc.).

**Correction.**
- Remplacer `/missions` par `/missions/board` dans `layouts/app-layout.tsx`.
- Dans `main.tsx`, ajouter une redirect : `<Route path="/missions" element={<Navigate to="/missions/board" replace />} />` pour absorber les anciens liens.

**Fichiers impactés.**
- `apps/web/src/layouts/app-layout.tsx`
- `apps/web/src/main.tsx`

**Critère d'acceptation.**
- Sur mobile, clic sur « Missions » → board s'affiche.

---

### P1-8 · Persistance de l'`orgId` côté client

**Contexte.** `/organisations/new` crée une org et redirige vers `/dashboard` sans stocker l'id. Les hooks suivants se rabattent sur « première org trouvée » via `resolveDefaultOrgId()` → l'utilisateur voit potentiellement une autre org.

**Correction.**
- Créer `lib/org-context.ts` avec un store Zustand qui persiste `currentOrgId` dans localStorage.
- Tous les hooks (`useDashboard`, `useMissions`, etc.) lisent `useCurrentOrgId()` au lieu de `"default"`.
- Ajouter un org-switcher dans le header (déjà désigné dans les wireframes).

**Fichiers impactés.**
- `apps/web/src/lib/org-context.ts` (nouveau)
- Tous les `use-*.ts` qui utilisent actuellement `"default"` comme `orgId`

**Critère d'acceptation.**
- Après création d'une org, le dashboard affiche les données de *cette* org, pas d'une autre.

---

## 🟡 P2 — Qualité & plateforme (2-4 semaines)

| # | Titre | Contexte court | Action |
|---|---|---|---|
| P2-1 | **Observabilité** | Aucune trace, aucune métrique exportée, aucune error tracking. | OpenTelemetry SDK (traces HTTP + DB), Prometheus exporter à `/metrics`, Sentry DSN optionnel. |
| P2-2 | **i18n complet** | Tout hardcodé FR/EN. | `i18next` + `react-i18next`, extraction avec `i18next-parser`, FR + EN au moins. |
| P2-3 | **BullMQ + Redis** | Les schedulers actuels sont des `setInterval` maison → tous les jobs sont perdus en cas de crash (incohérent avec l'ADR qui annonce BullMQ). | Remplacer par BullMQ, 4 queues : `pulse`, `notifications`, `analytics`, `cleanup`. |
| P2-4 | **Docker + K8s** | `docker-compose.yml` n'a que Postgres basique, pas de Dockerfile app. | Vrai compose (Postgres+Timescale+pgvector+Redis+API+Web), Dockerfile multistage pour API et Web, manifests K8s de base. |
| P2-5 | **CI contre vraie DB** | Les tests passent sur PGlite, features Postgres-only non testées (pgvector, tsvector, TimescaleDB). | GH Actions Service container `postgres:17` avec extensions, `DATABASE_MODE=postgres` en CI. |
| P2-6 | **Error boundaries + pages 500/403** | Un composant qui plante → page blanche. | Error boundary global à `main.tsx`, pages dédiées 500 / 403 / 404 cohérentes, toast global sur erreurs API. |
| P2-7 | **Tests e2e du golden path** | 4 specs Playwright minimales. | Flow complet : onboarding → org → agent → mission → pulse → analytics. |
| P2-8 | **`.env.example` + README deploy** | Rien ne documente comment déployer. | Fichier `.env.example` commenté, section « Security & deployment » dans le README. |
| P2-9 | **Audit log : écrire plus** | Table présente, peu de handlers y écrivent. | Middleware `auditWrite(action, entity)` appliqué sur toutes les mutations (missions, agents, rbac, sso, vault, approvals). |
| P2-10 | **Consolidation design tokens** | `STATUS_COLORS`, `PRIORITY_LABELS`, `formatDate`, `timeAgo` dupliqués dans 3-5 fichiers. | Tout centraliser dans `packages/ui/src/tokens/` ou `packages/shared/src/ui-constants.ts`. |
| P2-11 | **Tenant context sans variable globale** | `_defaultOrgId` en global statique → race conditions multi-org. | Calculer à chaque requête depuis le JWT `user.defaultOrgId` ou le param URL. |
| P2-12 | **Rate-limit login** | Rate limit global 100/60s. Le brute-force sur `/auth/login` reste possible. | Rate limit dédié 5/60s par IP + lockout progressif. |
| P2-13 | **Services vides** | `capacite-templates.ts:212`, `replay.ts`, `reports.ts`, `settings.ts` (service) sont stubs. | Soit implémenter, soit retirer du router (ne pas laisser des routers coquilles). |
| P2-14 | **CHANGELOG + docs à jour** | `docs/CHANGELOG.mdx` sommaire, ADRs pas à jour. | Automatiser via `changesets`, mettre à jour ADR-005 (TimescaleDB) et ADR-006 (pgvector) avec l'état réel. |

---

## ✨ Nouvelles fonctionnalités à construire (game-changers)

Ces features sont des **créations** (pas des corrections). Pour chacune : 1 paragraphe pour aligner vision produit + une amorce technique. À prioriser *après* P0 + P1.

---

### F-1 · 🧠 Agent-Mesh (conversations pair-à-pair)

**Pitch.** Permettre à deux (ou N) agents d'ouvrir une *conversation Slack-like* plutôt qu'un workflow linéaire. Les agents s'envoient des messages typés (`request`, `offer`, `question`, `approval_request`), citent des missions et des chunks de connaissance en-ligne, et un humain peut intervenir à tout moment. Premier produit où les agents **dialoguent comme une équipe**, pas comme un DAG.

**Amorce technique.**
- Nouvelle table `agentConversations` + `agentMessages` (reuse schéma `missionComments`).
- Namespace Socket.io `/mesh` avec rooms `conversation:${id}`.
- Adapter LLM reçoit une mémoire conversation + une intention typée, répond avec un message typé (format JSON contraint).

---

### F-2 · 📹 Mission Replay « Loom-style »

**Pitch.** À la fin d'une mission, générer automatiquement une **timeline scrubable** où chaque Pulse devient une slide (prompt → réponse → tool calls → outputs → coût). Export MP4 via `ffmpeg-wasm`. Adoré des CTO pour les post-mortems et des ventes pour les démos.

**Amorce technique.**
- Service `replay.ts` (actuellement stub) : agrège `pulseRuns` + `metricsRaw` + `auditLogs` d'une mission, produit un JSON timeline.
- Frontend : composant `ReplayPlayer` avec seeker Framer Motion, export via MediaRecorder API ou `ffmpeg-wasm`.

---

### F-3 · 💸 Budget temps-réel + auto-downgrade

**Pitch.** Badge live dans la topbar (`$0.42 / $10`). À 80 % du budget mensuel org, les nouveaux pulses passent automatiquement sur un modèle moins cher (Haiku au lieu d'Opus) OU sont mis en file d'attente pour validation humaine.

**Amorce technique.**
- `budget.ts` (service) : check avant chaque `pulse.trigger()`, renvoie un `BudgetDecision` (`allow | downgrade | require_approval`).
- `adapter.factory.ts` : lit la décision, choisit l'adapter/modèle.
- WebSocket `budget:updated` pour le badge temps réel.

---

### F-4 · 🔁 Fork d'organisation pour tester une décision

**Pitch.** Un bouton « Fork this org » clone la gouvernance + les agents en sandbox. L'utilisateur teste un changement de RBAC ou une nouvelle config Pulse, compare les KPI, puis **merge back**. Aucun concurrent n'a ça.

**Amorce technique.**
- `organisationSandboxes` (table existe, TTL supporté) déjà en place.
- Nouvelle API `POST /forks` + `POST /forks/:id/merge` qui calcule un diff et demande confirmation.
- UI dédiée `/governance/sandboxes` avec comparateur side-by-side.

---

### F-5 · 🏪 Marketplace monétisé (Stripe Connect)

**Pitch.** Chaque publisher branche son compte Stripe Connect ; Orchestrix prend 20 % ; paiement auto dès qu'un seuil est atteint. Transforme l'écosystème en side-revenue pour les contributeurs = effet réseau fort.

**Amorce technique.**
- Table `publisherAccounts` (stripeAccountId, ownerOrgId, payoutThreshold).
- Webhooks Stripe (`charge.succeeded`, `transfer.created`).
- UI `/store/publish` + dashboard publisher `/store/my-publications`.

---

### F-6 · 🛡️ Sandbox éphémère par Pull Request GitHub

**Pitch.** Webhook GitHub : pour chaque PR qui modifie un template d'agent, l'API spawn une sandbox isolée, commente sur la PR avec un lien preview. Les reviewers testent le nouvel agent contre un jeu de missions fixture, fermeture auto à la merge.

**Amorce technique.**
- Webhook `/webhooks/github` → crée une sandbox via `sandbox.ts`.
- GitHub App avec permission `pull_requests:write`.
- Cleanup lié au `pull_request.closed` event.

---

### F-7 · 🔍 Search sémantique universelle (⌘K)

**Pitch.** Au lieu de chercher uniquement dans la Knowledge Base, embedder aussi les missions, commentaires, décisions d'approval, audit logs. Tape « qui a décidé de la migration SAML ? » → renvoie le log d'approval + le commentaire mission. *Instant aha moment* enterprise.

**Amorce technique.**
- Étendre `knowledgeChunks` en `searchableChunks` générique avec colonne `sourceType` (`mission | comment | approval | audit | document`).
- Worker d'ingestion qui reprend l'historique et embed les nouveaux événements.
- Composant frontend `CommandPalette` Cmd+K avec résultats groupés par type.

---

### F-8 · 🤖 AI Copilot dans les missions

**Pitch.** Sidebar droite contextuelle : un agent système lit la mission courante + la KB, suggère les prochaines étapes (« Crée une sous-mission pour… », « Assigne à Dev Mobile »). Un clic = action. Exploite les adapters LLM + `CONTEXT_INJECTION_ENABLED` déjà en place.

**Amorce technique.**
- Endpoint `POST /api/v1/organisations/:orgId/copilot/suggest` prenant un `context` et renvoyant N `Action[]` typées.
- Chaque action a un `type` (`create_sub_mission`, `assign_agent`, `add_comment`) et un handler côté frontend qui déclenche la bonne mutation.

---

### F-9 · 📜 Audit RBAC interrogeable en langage naturel

**Pitch.** Page Gouvernance : prompt « Quels agents peuvent modifier les secrets prod ? ». Le code traduit en requête RBAC (graph de permissions). Auditeurs externes = argument SOC 2 en or.

**Amorce technique.**
- Endpoint `POST /api/v1/organisations/:orgId/rbac/query` qui prend une question en NL, appelle un LLM avec le schéma RBAC comme contexte, renvoie une query SQL générée + résultat.
- UI `/governance/query` avec historique des questions récentes.

---

### F-10 · 🌍 Meeting Mode pour les Pulses

**Pitch.** Planifier un « meeting » cron où plusieurs agents se retrouvent sur une mission, discutent N minutes, produisent un compte-rendu. Humains peuvent rejoindre en direct. *« Zoom pour agents IA »*.

**Amorce technique.**
- Nouveau type de trigger pulse : `meeting` (dans `pulseTriggerTypes`).
- Orchestrateur qui fait s'enchaîner les tours de parole selon un protocole (ex. round-robin, vote implicite).
- UI live view avec transcription temps réel via Socket.io.

---

### F-11 · 🎓 Capsules de formation auto-générées

**Pitch.** À chaque mission réussie, générer automatiquement un *playbook markdown* (prompt + contexte + étapes) → Knowledge Base. L'org apprend au fil du temps, les missions similaires sont résolues plus vite (few-shot retrieval).

**Amorce technique.**
- Hook `on mission.completed` → pipeline : extraire trace d'exécution → summariser via LLM → push dans `knowledgeDocuments` avec tag `playbook`.
- Retrieval : `pulse.ts` récupère les top-3 playbooks similaires avant l'exécution.

---

### F-12 · 📱 PWA offline-first avec approvals hors ligne

**Pitch.** `pwa.tsx` déjà présent. Pousser : managers peuvent consulter ET approuver les demandes depuis leur mobile en offline (queue locale → sync au retour online).

**Amorce technique.**
- Service worker avec IndexedDB queue (Workbox).
- API `/approvals/:id/decision` idempotente avec clé côté client (évite les doublons au resync).
- UI Badge « offline changes pending ».

---

## 📋 Ordre d'exécution recommandé

```
Semaine 1        P0-1, P0-2, P0-3, P0-4, P0-5
Semaine 2        P1-1, P1-3, P1-4, P1-7, P1-8
Semaine 3        P1-2 (Pulses)
Semaine 4        P1-5 (Agent Studio), P1-6 (Analytics)
Semaine 5-6      P2-1 (observabilité), P2-3 (BullMQ), P2-4 (Docker/K8s), P2-5 (CI)
Semaine 7-8      P2-2 (i18n), P2-6 (error boundaries), P2-7 (e2e), le reste
Semaine 9+       F-1, F-2, F-4  ← choisir 2-3 game-changers pour se différencier
```

Priorité absolue : **avoir un walking skeleton end-to-end sans 404 ni 500** avant de parler de game-changers.
