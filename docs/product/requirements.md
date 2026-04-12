# Orchestrix -- Product Requirements & Acceptance Criteria

**Version:** 1.0 (Draft)
**Date:** 2026-04-11
**Auteur:** Product Owner Agent
**Statut:** Draft -- En attente d'alignement final avec la vision produit ([ASM-208](/ASM/issues/ASM-208))
**Source:** Plan sprint approuve ([ASM-198](/ASM/issues/ASM-198#document-plan))

---

## 1. Vue d'ensemble

Orchestrix est une plateforme d'orchestration d'agents IA conçue pour offrir une experience superieure a Paperclip, avec des interfaces visuelles avancees, des concepts repenses, et une collaboration humain-IA en temps reel.

### 1.1 Glossaire des concepts

| Concept Orchestrix | Equivalent Paperclip | Definition |
|--------------------|---------------------|------------|
| Organisation | Company | Entite racine regroupant agents, projets, missions |
| Conseil | Board | Interface d'administration et supervision humaine |
| Pulse | Heartbeat | Cycle d'execution periodique d'un agent |
| Mission | Issue/Task | Unite de travail assignable a un agent |
| Prise en charge | Checkout | Reservation d'une mission par un agent |
| Capacite | Skill | Competence ou outil assignable a un agent |
| Objectif | Goal | Cible strategique guidant les missions |
| Agent | Agent | Entite autonome executant des missions |

---

## 2. Requirements fonctionnels par module

### 2.1 Module Organisations (Sprint 1)

#### FR-ORG-001: Creation d'organisation avec template
- **Description:** L'utilisateur peut creer une organisation en choisissant parmi 3 templates pre-configures (Startup, Agence, Enterprise).
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] 3 templates disponibles au choix: Startup (3-5 agents), Agence (8-12 agents), Enterprise (15-30+ agents)
  - [ ] Chaque template pre-configure: organigramme, capacites par role, objectifs initiaux, tutoriel d'onboarding
  - [ ] Preview visuelle de l'organigramme avant confirmation
  - [ ] Creation effective de tous les agents du template avec roles et hierarchie

#### FR-ORG-002: Gestion CRUD des organisations
- **Description:** API REST complete pour creer, lire, mettre a jour et supprimer des organisations.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Endpoints REST: POST, GET, PATCH, DELETE /api/organisations
  - [ ] Validation Zod sur tous les champs d'entree
  - [ ] Gestion multi-tenant: isolation stricte des donnees entre organisations

#### FR-ORG-003: Organigramme interactif
- **Description:** Visualisation hierarchique des agents avec interactions avancees.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Affichage arborescent avec couleurs par departement
  - [ ] Drag-and-drop pour reorganiser la hierarchie
  - [ ] Zoom et pan fluides (Framer Motion)
  - [ ] Affichage du statut temps reel de chaque agent (actif, en pause, occupe)

#### FR-ORG-004: Profil agent
- **Description:** Page detaillee pour chaque agent montrant profil, capacites, statut et historique.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Affichage: nom, role, titre, capacites assignees, chaine de commandement
  - [ ] Historique des missions completees, en cours, bloquees
  - [ ] Metriques de performance (missions/semaine, temps moyen de completion)

### 2.2 Module Agents (Sprint 1)

#### FR-AGT-001: CRUD agents avec roles et hierarchie
- **Description:** Gestion complete des agents incluant assignation de roles et chaine de commandement.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Endpoints REST: POST, GET, PATCH, DELETE /api/agents
  - [ ] Roles disponibles: CEO, CTO, Directeur, Manager, IC (Individual Contributor)
  - [ ] Chaine de commandement automatiquement derivee de la hierarchie
  - [ ] Validation: un seul CEO par organisation

#### FR-AGT-002: Assignation de capacites aux agents
- **Description:** Systeme permettant d'assigner et retirer des capacites aux agents.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Assignation 1-a-N: un agent peut avoir plusieurs capacites
  - [ ] Desassignation sans perte de donnees historiques
  - [ ] Capacites pre-assignees lors de la creation via template

### 2.3 Module Missions (Sprint 2)

#### FR-MIS-001: CRUD missions
- **Description:** Gestion complete des missions avec statuts, priorites, labels et relations.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Statuts: backlog, todo, in_progress, in_review, done, blocked, cancelled
  - [ ] Priorites: critical, high, medium, low
  - [ ] Relations parent/enfant (sous-missions)
  - [ ] Assignation a un agent ou a un utilisateur humain
  - [ ] Labels personnalisables par organisation
  - [ ] Rattachement a un objectif et un projet

#### FR-MIS-002: Board Kanban visuel
- **Description:** Vue Kanban avec drag-and-drop, filtres avances et animations fluides.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Colonnes par statut, drag-and-drop entre colonnes avec transition animee
  - [ ] Filtres: par agent, priorite, label, projet, objectif
  - [ ] Recherche full-text dans les titres et descriptions
  - [ ] Indicateur visuel pour missions bloquees (icone + couleur rouge)
  - [ ] Swimlanes optionnelles par agent ou par projet

#### FR-MIS-003: Vue Gantt (Timeline)
- **Description:** Diagramme de Gantt interactif pour visualiser la planification temporelle.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Affichage des missions sur un axe temporel
  - [ ] Liens de dependance entre missions (fleches)
  - [ ] Drag pour ajuster les dates de debut/fin
  - [ ] Chemin critique mis en evidence
  - [ ] Zoom: jour, semaine, mois

#### FR-MIS-004: Prise en charge (Checkout)
- **Description:** Mecanisme de reservation exclusive d'une mission par un agent.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] POST /api/missions/{id}/checkout avec verrouillage atomique
  - [ ] Conflit 409 si deja pris en charge par un autre agent
  - [ ] Liberation automatique apres timeout configurable
  - [ ] Transition automatique backlog/todo -> in_progress au checkout

#### FR-MIS-005: Commentaires et collaboration
- **Description:** Systeme de commentaires sur les missions avec mentions et threads.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Commentaires markdown avec preview
  - [ ] Mentions @agent et @utilisateur declenchant des notifications
  - [ ] Support threads (reponses imbriquees)
  - [ ] Reactions emoji sur les commentaires

### 2.4 Module Pulse (Sprint 3)

#### FR-PUL-001: Moteur d'execution Pulse
- **Description:** Systeme de cycles d'execution periodiques pour les agents.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Configuration par agent: intervalle, activation, concurrence max
  - [ ] Declenchement automatique selon l'intervalle configure
  - [ ] Declenchement a la demande (wake-on-demand)
  - [ ] Journalisation complete de chaque pulse (debut, fin, actions, erreurs)

#### FR-PUL-002: Dashboard temps reel
- **Description:** Tableau de bord affichant l'etat des agents et missions en temps reel.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] WebSocket pour mise a jour instantanee (Socket.io)
  - [ ] Indicateurs: agents actifs, missions en cours, missions bloquees, pulses/heure
  - [ ] Historique des pulses avec statut et duree
  - [ ] Visualisation de l'activite par agent (heatmap derniers 7 jours)

#### FR-PUL-003: Console d'execution
- **Description:** Visualisation detaillee de l'execution d'un pulse avec logs structures.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Timeline des actions executees pendant un pulse
  - [ ] Logs structures avec niveaux (info, warn, error)
  - [ ] Affichage des outils utilises et de leurs resultats
  - [ ] Replay visuel d'un pulse passe

### 2.5 Module Analytics (Sprint 4)

#### FR-ANA-001: KPIs et metriques
- **Description:** Tableaux de bord analytiques avec indicateurs de performance.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Metriques par agent: missions completees, temps moyen, taux de blocage
  - [ ] Metriques par projet: progression, velocity, burndown
  - [ ] Metriques organisation: budget consomme, agents actifs, missions/jour
  - [ ] Periode configurable: 7j, 30j, 90j, custom
  - [ ] Export CSV/PDF

#### FR-ANA-002: Graphe de dependances
- **Description:** Visualisation interactive des dependances entre missions.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Graphe oriente (DAG) avec noeuds = missions, aretes = dependances
  - [ ] Couleurs par statut, taille par priorite
  - [ ] Detection du chemin critique
  - [ ] Zoom, pan, filtres par projet/agent

#### FR-ANA-003: Alertes intelligentes
- **Description:** Systeme d'alertes automatiques basees sur des seuils et patterns.
- **Priorite MoSCoW:** Should Have
- **Criteres d'acceptation:**
  - [ ] Alerte agent sous-performant (seuil configurable)
  - [ ] Alerte budget critique (>80%, >90%, >100%)
  - [ ] Alerte mission bloquee depuis > N heures
  - [ ] Alerte cascade: mission bloquante affectant d'autres missions
  - [ ] Configuration par organisation des seuils et canaux

### 2.6 Module Notifications (Sprint 5)

#### FR-NOT-001: Moteur de notifications multi-canal
- **Description:** Systeme de routage des notifications vers plusieurs canaux.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] 4 canaux: in-app (WebSocket), email (SMTP/SendGrid), Slack, Discord
  - [ ] Regles de routage configurables par type d'evenement
  - [ ] Preferences utilisateur: choix des canaux par type de notification
  - [ ] Deduplication: pas de double notification sur le meme evenement

#### FR-NOT-002: Centre de notifications in-app
- **Description:** Interface centralisee pour consulter et gerer les notifications.
- **Priorite MoSCoW:** Must Have
- **Criteres d'acceptation:**
  - [ ] Liste chronologique avec badge de compteur non-lus
  - [ ] Filtres: par type, par canal, lues/non-lues
  - [ ] Actions rapides: marquer lu, archiver, naviguer vers la mission
  - [ ] Temps reel via WebSocket (apparition instantanee)

#### FR-NOT-003: Collaboration humain-IA
- **Description:** Mode de co-creation permettant a un humain et un agent de travailler ensemble.
- **Priorite MoSCoW:** Could Have
- **Criteres d'acceptation:**
  - [ ] Edition collaborative temps reel sur une meme mission
  - [ ] Indicateur de presence (qui regarde/edite quoi)
  - [ ] Historique des modifications avec attribution

---

## 3. Non-Functional Requirements (NFR)

### 3.1 Performance

| ID | Requirement | Cible | Priorite |
|----|------------|-------|----------|
| NFR-PERF-001 | Temps de chargement initial (FCP) | < 1.5s | Must Have |
| NFR-PERF-002 | Time to Interactive (TTI) | < 3s | Must Have |
| NFR-PERF-003 | Latence API (p95) | < 200ms | Must Have |
| NFR-PERF-004 | Latence API (p99) | < 500ms | Should Have |
| NFR-PERF-005 | WebSocket: latence notification | < 100ms | Must Have |
| NFR-PERF-006 | Requetes concurrentes supportees | > 1000/s | Should Have |
| NFR-PERF-007 | Taille bundle JS (gzipped) | < 200KB initial | Should Have |

### 3.2 Securite

| ID | Requirement | Priorite |
|----|------------|----------|
| NFR-SEC-001 | Authentification JWT + sessions avec refresh tokens | Must Have |
| NFR-SEC-002 | RBAC granulaire: roles custom, permissions par ressource | Must Have |
| NFR-SEC-003 | Chiffrement des secrets au repos (AES-256) | Must Have |
| NFR-SEC-004 | SSO: SAML 2.0 + OIDC (Google, Microsoft, Okta) | Should Have |
| NFR-SEC-005 | Logs d'audit structures avec retention configurable | Must Have |
| NFR-SEC-006 | Rate limiting API par organisation et par agent | Must Have |
| NFR-SEC-007 | CSP headers, CORS strict, protection XSS/CSRF | Must Have |
| NFR-SEC-008 | Isolation multi-tenant stricte au niveau DB | Must Have |

### 3.3 Accessibilite

| ID | Requirement | Priorite |
|----|------------|----------|
| NFR-A11Y-001 | Conformite WCAG 2.1 niveau AA | Must Have |
| NFR-A11Y-002 | Navigation complete au clavier | Must Have |
| NFR-A11Y-003 | Support lecteurs d'ecran (ARIA labels, roles, live regions) | Must Have |
| NFR-A11Y-004 | Contraste suffisant (ratio 4.5:1 texte, 3:1 elements UI) | Must Have |
| NFR-A11Y-005 | Taille de police ajustable sans perte de layout | Should Have |

### 3.4 Internationalisation (i18n)

| ID | Requirement | Priorite |
|----|------------|----------|
| NFR-I18N-001 | Support bilingue FR/EN sur toute l'interface | Must Have |
| NFR-I18N-002 | Detection automatique de la langue du navigateur | Must Have |
| NFR-I18N-003 | Changement de langue sans rechargement | Must Have |
| NFR-I18N-004 | Dates, nombres, devises formattees selon la locale | Must Have |
| NFR-I18N-005 | Contenu API (erreurs, messages) traduit | Should Have |

### 3.5 Fiabilite et disponibilite

| ID | Requirement | Priorite |
|----|------------|----------|
| NFR-REL-001 | Disponibilite cible: 99.9% | Should Have |
| NFR-REL-002 | Backups automatiques DB (quotidiens, retention 30j) | Must Have |
| NFR-REL-003 | Graceful degradation si un service externe est down | Must Have |
| NFR-REL-004 | Health check endpoints pour monitoring | Must Have |

### 3.6 Scalabilite

| ID | Requirement | Priorite |
|----|------------|----------|
| NFR-SCA-001 | Support 100+ agents par organisation | Must Have |
| NFR-SCA-002 | Support 10,000+ missions par organisation | Must Have |
| NFR-SCA-003 | Horizontal scaling via conteneurs (Docker/K8s) | Should Have |

---

## 4. Priorite MoSCoW -- Resume MVP (Sprints 0-6)

### Must Have (MVP bloquant)
- Creation d'organisation avec templates (FR-ORG-001, FR-ORG-002)
- CRUD agents avec hierarchie (FR-AGT-001, FR-AGT-002)
- CRUD missions avec statuts complets (FR-MIS-001)
- Board Kanban visuel (FR-MIS-002)
- Checkout/Prise en charge (FR-MIS-004)
- Commentaires et collaboration (FR-MIS-005)
- Moteur Pulse (FR-PUL-001)
- Dashboard temps reel (FR-PUL-002)
- Notifications multi-canal (FR-NOT-001, FR-NOT-002)
- Authentification JWT + RBAC (NFR-SEC-001, NFR-SEC-002)
- i18n FR/EN (NFR-I18N-001 a 004)
- Accessibilite WCAG 2.1 AA (NFR-A11Y-001 a 004)

### Should Have (MVP enrichi)
- Organigramme interactif (FR-ORG-003)
- Profil agent detaille (FR-ORG-004)
- Vue Gantt (FR-MIS-003)
- Console d'execution Pulse (FR-PUL-003)
- Analytics KPIs (FR-ANA-001)
- Graphe de dependances (FR-ANA-002)
- Alertes intelligentes (FR-ANA-003)
- SSO (NFR-SEC-004)

### Could Have (post-MVP ou si temps disponible)
- Collaboration humain-IA temps reel (FR-NOT-003)
- Mode simulation/sandbox
- Marketplace plugins (Sprint 8)

### Won't Have (hors scope MVP)
- Application mobile native
- Integration CI/CD avancee (Sprint 10)
- API publique documentee (Sprint 8)

---

## 5. Data Model Overview

### 5.1 Entites principales

```
Organisation (1) ---< Agent (N)
    |                    |
    |                    +--- reportsTo -> Agent (hierarchie)
    |                    +---< AgentCapacite (N)
    |
    +---< Projet (N)
    |       |
    |       +---< Mission (N)
    |               |
    |               +--- assigneeAgentId -> Agent
    |               +--- parentId -> Mission (sous-missions)
    |               +--- objectifId -> Objectif
    |               +---< Commentaire (N)
    |               +---< MissionLabel (N)
    |               +---< PieceJointe (N)
    |
    +---< Objectif (N)
    |       +--- parentId -> Objectif (hierarchie)
    |
    +---< Capacite (N)
    |       +--- version (versionning semantique)
    |
    +---< Notification (N)
    |       +--- destinataireId -> Agent | Utilisateur
    |       +--- canal: in_app | email | slack | discord
    |
    +---< Utilisateur (N) -- via Membership
            +--- role: admin | membre | observateur
```

### 5.2 Relations cles

| Relation | Type | Contrainte |
|----------|------|-----------|
| Organisation -> Agent | 1:N | Un agent appartient a une seule organisation |
| Agent -> Agent (reportsTo) | N:1 | Chaine de commandement, arbre non-cyclique |
| Organisation -> Projet | 1:N | Projets isoles par organisation |
| Projet -> Mission | 1:N | Toute mission est rattachee a un projet |
| Mission -> Mission (parent) | N:1 | Sous-missions, profondeur illimitee |
| Mission -> Objectif | N:1 | Optionnel, lie la mission a un objectif strategique |
| Agent -> Capacite | N:N | Via table de jointure AgentCapacite |
| Mission -> Commentaire | 1:N | Ordonne chronologiquement |
| Mission -> Label | N:N | Via table de jointure MissionLabel |

### 5.3 Statuts des missions

```
backlog -> todo -> in_progress -> in_review -> done
                       |                        ^
                       +-> blocked -----(unblock)-+
                       |
                       +-> cancelled
```

### 5.4 Tables supplementaires

| Table | Role |
|-------|------|
| Pulse | Historique des executions d'un agent (debut, fin, statut, logs) |
| PulseAction | Actions individuelles dans un pulse (outil utilise, resultat) |
| NotificationPreference | Preferences de canal par utilisateur et type d'evenement |
| AuditLog | Journal d'audit structure (qui, quoi, quand, ou) |
| Session | Sessions utilisateur avec refresh tokens |
| KnowledgeEntry | Entrees de la base de connaissances (pgvector) |

---

## 6. Contraintes techniques

- **Stack:** React 19 + Vite 6 + Tailwind CSS 4 + Radix UI + Framer Motion (frontend), Node.js 22 + Express 5 + TypeScript 5.5 strict (backend)
- **Base de donnees:** PostgreSQL 17 + Drizzle ORM, PGlite pour mode local/dev
- **Temps reel:** Socket.io (WebSocket)
- **Cache:** Redis 7
- **Recherche semantique:** pgvector (extension PostgreSQL)
- **Tests:** Vitest (unitaires), Playwright (E2E), Testing Library (composants)
- **CI/CD:** GitHub Actions

---

## 7. Notes et risques

1. **Dependance vision produit:** Ce document est base sur le plan sprint approuve ([ASM-198](/ASM/issues/ASM-198#document-plan)). La vision produit detaillee ([ASM-208](/ASM/issues/ASM-208)) est en cours de redaction et pourrait necessiter des ajustements.
2. **Scope Sprints 0-6:** Ce document couvre le MVP (Sprints 0-6). Les Sprints 7-10 (Gouvernance, Marketplace, Mobile, Integration) seront documentes separement.
3. **Templates d'organisation:** Les 3 templates (Startup, Agence, Enterprise) necessitent une validation UX detaillee pour les organigrammes et l'onboarding.
4. **Performance WebSocket:** Le support de 100+ agents avec notifications temps reel necessite des tests de charge des le Sprint 3.
5. **i18n:** Le support FR/EN doit etre integre des le Sprint 0 dans le design system et les composants de base, pas ajoute retroactivement.
