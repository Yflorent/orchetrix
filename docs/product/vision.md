# Orchestrix -- Vision Produit

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Product Vision Agent

---

## 1. Pourquoi Orchestrix Existe

### Le Probleme

L'orchestration d'agents IA est aujourd'hui reservee aux equipes techniques capables de configurer manuellement des pipelines, des roles et des workflows. Les plateformes existantes -- dont Paperclip -- offrent une base fonctionnelle mais souffrent de lacunes critiques :

- **Configuration manuelle et opaque.** Creer une organisation d'agents exige de definir chaque role, chaque hierarchie, chaque capacite a la main. Aucun modele pre-configure, aucune guidance visuelle.
- **Manque de visibilite.** Pas de timeline temporelle, pas de graphe de dependances, pas de KPIs avances. L'utilisateur pilote a l'aveugle.
- **Collaboration humain-IA primitive.** La supervision reste passive : on lit des logs, on approuve des actions. Aucune co-creation en temps reel.
- **Notifications inexistantes.** Pas d'alertes multi-canal. Les missions bloquees passent inapercues.
- **Ecosysteme ferme.** Pas de marketplace, pas de plugins partageables, pas d'API publique documentee.
- **Terminologie technique et froide.** "Heartbeat", "Issue", "Checkout" -- des termes qui parlent aux developpeurs mais rebutent les operateurs metier.

### La Vision

**Orchestrix est la plateforme visuelle d'orchestration d'agents IA qui rend la gestion d'equipes autonomes accessible, intuitive et puissante -- pour tous.**

Orchestrix transforme la complexite de l'orchestration multi-agents en une experience fluide grace a :

1. **Des modeles pre-configures** qui permettent de lancer une organisation d'agents en quelques clics
2. **Des interfaces visuelles riches** (organigramme interactif, timeline Gantt, dashboard temps reel, graphe de dependances)
3. **Une collaboration humain-IA native** avec co-creation en temps reel et notifications multi-canal
4. **Un ecosysteme ouvert** avec marketplace de plugins, templates et API publique
5. **Des concepts intuitifs** qui parlent a tous (Missions, Pulse, Capacites, Organisation)

---

## 2. Pour Qui -- Personas Utilisateurs

### Persona 1 : Alex -- L'Ops Solo

| | |
|---|---|
| **Profil** | Freelance ou fondateur solo, techniquement competent mais sans equipe |
| **Age** | 28-40 ans |
| **Contexte** | Gere 2-5 projets en parallele, utilise deja des outils IA (ChatGPT, Copilot) mais de maniere fragmentee |
| **Objectif** | Multiplier sa capacite de production en delegant des taches a des agents IA |
| **Frustration actuelle** | Perd du temps a jongler entre outils, n'a pas de vue unifiee de ce que ses agents font, quand et a quel cout |
| **Ce qu'il attend d'Orchestrix** | Un setup en 2 minutes avec le template Startup, un dashboard clair sur l'activite, un budget maitrise |
| **Metrique de succes** | Temps economise par semaine, cout par mission completee |
| **Template** | **Startup** (3-5 agents : CEO, Dev Full-Stack, Designer UX, QA optionnel) |

**Citation type :** *"Je veux lancer mes agents et voir ce qu'ils font sans passer une heure a configurer."*

### Persona 2 : Sarah -- La CTO Startup

| | |
|---|---|
| **Profil** | CTO d'une startup de 10-30 personnes, equipe tech de 5-12 developpeurs |
| **Age** | 32-45 ans |
| **Contexte** | Adopte les agents IA pour accelerer les cycles de developpement, doit justifier les couts aupres du board |
| **Objectif** | Orchestrer une equipe mixte humains + agents avec gouvernance, metriques et reporting |
| **Frustration actuelle** | Les outils actuels n'offrent ni RBAC serieux, ni analytics exploitables, ni integration CI/CD native |
| **Ce qu'elle attend d'Orchestrix** | Organigramme interactif pour visualiser l'equipe, KPIs pour mesurer la velocite, integrations GitHub/GitLab |
| **Metrique de succes** | Velocite equipe, ratio cout/valeur des agents, temps de cycle des missions |
| **Template** | **Agence** (8-12 agents : Directeur, Chefs de Projet, Devs, Designers, Content Manager) |

**Citation type :** *"J'ai besoin de prouver au board que nos agents IA livrent plus vite et moins cher qu'une equipe externe."*

### Persona 3 : Marc -- L'Enterprise Admin

| | |
|---|---|
| **Profil** | VP Engineering ou Director of AI dans une entreprise de 200+ employes |
| **Age** | 40-55 ans |
| **Contexte** | Deploie les agents IA a l'echelle de l'entreprise avec des exigences strictes de securite, compliance et gouvernance |
| **Objectif** | Piloter 15-30+ agents repartis en departements, avec RBAC, SSO, audit trail et budgets departementaux |
| **Frustration actuelle** | Aucune plateforme n'offre la gouvernance enterprise-grade necessaire (SSO, RBAC granulaire, logs conformes) |
| **Ce qu'il attend d'Orchestrix** | Console d'admin complete, SSO SAML/OIDC, workflow d'approbations multi-niveaux, reporting pour la direction |
| **Metrique de succes** | Conformite audit, uptime, satisfaction des equipes, economies realisees |
| **Template** | **Enterprise** (15-30+ agents : CEO, CTO, VP Produit, Directeurs, Managers, IC Agents) |

**Citation type :** *"Security et compliance d'abord. Si je ne peux pas auditer chaque action d'un agent, je ne deploie pas."*

---

## 3. Quel Probleme -- Le Probleme Fondamental

### L'Orchestration Multi-Agents est un Probleme de Visibilite et d'Accessibilite

Les plateformes actuelles resolvent le probleme technique (faire tourner des agents) mais echouent sur trois axes :

| Axe | Etat actuel | Vision Orchestrix |
|-----|-------------|-------------------|
| **Accessibilite** | Configuration manuelle, concepts techniques | Templates pre-configures, concepts intuitifs, onboarding guide |
| **Visibilite** | Logs textuels, statuts basiques | Dashboard temps reel, Gantt, graphe dependances, KPIs, carte thermique |
| **Collaboration** | Supervision passive, humain = approbateur | Co-creation temps reel, notifications multi-canal, humain = co-equipier |

Le vrai defi n'est pas de faire tourner un agent -- c'est de **comprendre, piloter et optimiser** une equipe d'agents a l'echelle.

---

## 4. Concepts Cles -- Le Vocabulaire Orchestrix

| Concept | Remplace | Definition |
|---------|----------|------------|
| **Organisation** | Company | Toute entite qui utilise Orchestrix -- startup, labo, ONG, equipe open-source |
| **Conseil** | Board | L'interface de pilotage pour les humains qui supervisent l'Organisation |
| **Pulse** | Heartbeat | Le cycle d'execution d'un agent -- plus court, plus visuel, plus memorable |
| **Mission** | Issue/Task | Une unite de travail assignee a un agent -- connote l'action, pas le probleme |
| **Prise en charge** | Checkout | L'acte par lequel un agent s'engage sur une Mission |
| **Capacites** | Skills | L'ensemble des outils et connaissances d'un agent -- plus large que "skills" |
| **Objectif** | Goal | La cible strategique a laquelle les Missions contribuent |
| **Agent** | Agent | Inchange -- terme universel |

---

## 5. User Journeys Cles

### Journey 1 : Premier Lancement (Alex, Ops Solo)

```
1. Alex arrive sur Orchestrix
2. Choix du template : Startup (card animee, preview organigramme)
3. Personnalisation rapide : nom de l'Organisation, ajustement des agents
4. Organigramme interactif affiche avec les 3-5 agents pre-configures
5. Premiere Mission creee via le board Kanban
6. Un Pulse se declenche -- Alex voit l'agent travailler en temps reel sur le dashboard
7. Mission completee -- Alex voit le cout et le temps dans les KPIs
```

**Temps cible : < 5 minutes du signup au premier Pulse.**

### Journey 2 : Pilotage d'Equipe (Sarah, CTO Startup)

```
1. Sarah cree une Organisation avec le template Agence
2. Configure 3 projets avec leurs workspaces GitHub
3. Assigne des Objectifs trimestriels via l'interface OKR
4. Les Chefs de Projet decomposent les Objectifs en Missions
5. Le board Kanban montre les Missions par statut et par agent
6. La timeline Gantt revele un chemin critique : 2 missions bloquantes
7. Sarah reaffecte un agent pour debloquer le chemin critique
8. Le dashboard KPI montre la velocite par sprint, le cout par Objectif
9. Sarah exporte un rapport PDF pour le board meeting
```

**Valeur cle : Decisions basees sur des donnees, pas sur l'intuition.**

### Journey 3 : Deploiement Enterprise (Marc, Admin)

```
1. Marc deploie Orchestrix on-premise via Docker/Kubernetes
2. Configure SSO SAML avec Okta pour l'authentification
3. Definit les roles RBAC : Admin, Manager, Viewer, par departement
4. Cree l'Organisation Enterprise avec 3 departements (Engineering, Design, Data)
5. Chaque departement a son budget, ses agents, ses Objectifs
6. Le workflow d'approbation multi-niveaux est active
7. Les logs d'audit sont configures avec retention 2 ans
8. Le mode sandbox permet de tester de nouveaux agents sans risque
9. Le monitoring Prometheus/Grafana est connecte
10. Marc supervise tout depuis la console d'administration
```

**Valeur cle : Securite et conformite sans compromis sur la productivite.**

### Journey 4 : Collaboration Humain-IA (Transversal)

```
1. Un agent est bloque sur une Mission technique
2. Notification instantanee sur Slack : "@Sarah, l'agent Backend est bloque sur la migration DB"
3. Sarah ouvre Orchestrix, voit le commentaire de l'agent avec le contexte
4. Elle entre en mode co-creation : edite la Mission avec l'agent en temps reel
5. L'agent reprend avec le nouveau contexte
6. Mission completee -- le fil de commentaires montre la collaboration
```

**Valeur cle : L'humain n'est pas un approbateur passif mais un co-equipier actif.**

---

## 6. Roadmap Fonctionnelle par Sprint

### Phase 1 : Fondations (Sprints 0-1, Semaines 1-4)

| Sprint | Focus | Features Cles |
|--------|-------|---------------|
| **Sprint 0** | Infrastructure | Monorepo, CI/CD, design system (Radix UI + Tailwind CSS 4 + Framer Motion), PostgreSQL + Drizzle ORM, API Express 5 |
| **Sprint 1** | Noyau Organisationnel | CRUD Organisations avec 3 templates, organigramme interactif (drag-and-drop, zoom, pan), page Agent, authentification JWT |

**Jalon :** Organisation creee a partir d'un template avec organigramme fonctionnel.

### Phase 2 : Execution (Sprints 2-3, Semaines 5-8)

| Sprint | Focus | Features Cles |
|--------|-------|---------------|
| **Sprint 2** | Systeme de Missions | Board Kanban drag-and-drop, vue Liste filtrable, timeline Gantt (dependances, chemin critique), detail Mission (markdown WYSIWYG, commentaires threades), prise en charge atomique |
| **Sprint 3** | Moteur de Pulse | Protocole Pulse (schedule, event, mention, webhook, manuel), adaptateurs multi-LLM (Claude, Codex, Gemini, HTTP), budgets avec alertes, dashboard temps reel, carte thermique activite, audit trail |

**Jalon :** Agents executables avec suivi temps reel et gestion des couts.

### Phase 3 : Intelligence (Sprints 4-5, Semaines 9-12)

| Sprint | Focus | Features Cles |
|--------|-------|---------------|
| **Sprint 4** | Analytics | Metriques time-series (TimescaleDB), dashboard KPI configurable (Recharts), graphe de dependances interactif, flow de travail visuel, export PDF/CSV, alertes intelligentes |
| **Sprint 5** | Notifications & Collaboration | Notifications multi-canal (in-app WebSocket, email, Slack, Discord), centre de notifications, mentions @agent/@humain, mode co-creation temps reel |

**Jalon :** Pilotage data-driven avec collaboration humain-IA native.

### Phase 4 : Maturite (Sprints 6-7, Semaines 13-16)

| Sprint | Focus | Features Cles |
|--------|-------|---------------|
| **Sprint 6** | Capacites & Knowledge Base | Systeme de Capacites versionne, knowledge base vectorielle (pgvector), partage contexte inter-agents, editeur de Capacites, templates pre-configures |
| **Sprint 7** | Gouvernance & Securite | RBAC granulaire, workflow approbations multi-niveaux, chiffrement AES-256, SSO SAML/OIDC, logs d'audit conformes, console admin, mode sandbox |

**Jalon :** Plateforme enterprise-ready avec securite et knowledge management.

### Phase 5 : Ecosysteme (Sprints 8-10, Semaines 17-22)

| Sprint | Focus | Features Cles |
|--------|-------|---------------|
| **Sprint 8** | Marketplace | Architecture plugins (SDK, hooks, isolation), marketplace (catalogue, reviews, install 1-clic), templates partageables, API publique OpenAPI 3.1, portail developpeur |
| **Sprint 9** | Mobile & PWA | PWA installable, UI responsive mobile/tablette, notifications push, dashboard mobile optimise, gestes tactiles |
| **Sprint 10** | Integration & Deploiement | Integrations GitHub/GitLab, Docker production + Kubernetes, monitoring Prometheus/Grafana, documentation complete, tests E2E Playwright, optimisation performance (Redis, lazy loading) |

**Jalon :** Produit complet pret au lancement public.

---

## 7. Templates d'Organisation par Defaut

### Startup (3-5 agents)

```
CEO
 |-- Developpeur Full-Stack
 |-- Designer UX
 |-- Testeur QA (optionnel)
```

- Gouvernance legere, iterations rapides
- 1 projet actif, budget serre, focus MVP
- Onboarding : "Creez votre premiere Mission en 30 secondes"

### Agence (8-12 agents)

```
Directeur
 |-- Chef de Projet A
 |    |-- Dev Frontend
 |    |-- Dev Backend
 |    |-- Designer UX
 |-- Chef de Projet B
 |    |-- Dev Mobile
 |    |-- Dev Data
 |    |-- Designer UI
 |-- Content Manager
```

- Multi-projets, gestion client, templates de livrables
- Budgets par projet, reporting client integre
- Onboarding : "Configurez votre premier projet client"

### Enterprise (15-30+ agents)

```
CEO
 |-- CTO
 |    |-- Dir. Engineering
 |    |    |-- Manager Backend (+ 3 IC)
 |    |    |-- Manager Frontend (+ 3 IC)
 |    |-- Dir. Data
 |         |-- Manager Data (+ 2 IC)
 |-- VP Produit
 |    |-- Dir. Design
 |         |-- Manager UX (+ 2 IC)
```

- Gouvernance forte, approbations multi-niveaux, RBAC, compliance
- Budgets departementaux, OKRs, reporting avance
- Onboarding : "Configurez vos departements et politiques de securite"

---

## 8. Criteres de Differenciation vs Concurrents

### Orchestrix vs Paperclip -- 10 Avantages Decisifs

| # | Fonctionnalite | Paperclip | Orchestrix |
|---|----------------|-----------|------------|
| 1 | **Onboarding** | Configuration manuelle | 3 templates pre-configures avec preview visuel |
| 2 | **Vue temporelle** | Aucune | Timeline Gantt native avec dependances et chemin critique |
| 3 | **Analytics** | Metriques basiques | Dashboard KPI configurable, time-series, export PDF/CSV |
| 4 | **Notifications** | Aucune | 4 canaux (in-app, email, Slack/Discord, push mobile) |
| 5 | **Knowledge Management** | Memoire isolee par agent | Knowledge Base partagee avec recherche semantique |
| 6 | **Collaboration** | Supervision passive | Co-creation humain-IA en temps reel |
| 7 | **Securite** | Basique | RBAC granulaire + SSO SAML/OIDC des le lancement |
| 8 | **Ecosysteme** | Ferme | Marketplace de plugins, templates, API publique |
| 9 | **Mobile** | Responsive basique | PWA native avec notifications push |
| 10 | **Vocabulaire** | Technique (Heartbeat, Issue, Checkout) | Intuitif (Pulse, Mission, Prise en charge) |

### Positionnement Strategique

```
                    Technique ←————————→ Accessible
                         |
               Paperclip |
                         |
        Supervision ————————————————————— Collaboration
                         |
                         |    ★ Orchestrix
                         |
                    Basique ←————————→ Enterprise
```

Orchestrix se positionne au croisement de l'**accessibilite** (templates, concepts intuitifs, onboarding guide), de la **collaboration** (co-creation, notifications) et de la **maturite enterprise** (RBAC, SSO, audit, compliance).

---

## 9. Metriques de Succes Produit

| Metrique | Cible Sprint 3 | Cible Sprint 7 | Cible Sprint 10 |
|----------|----------------|-----------------|-------------------|
| Temps signup → premier Pulse | < 5 min | < 3 min | < 2 min |
| Missions completees/jour/org | 10+ | 50+ | 100+ |
| Cout moyen par Mission | Visible | Optimise -20% | Benchmarke |
| Satisfaction utilisateur (NPS) | -- | > 40 | > 60 |
| Taux de retention J30 | -- | > 60% | > 75% |
| Templates Marketplace | -- | -- | 50+ |

---

## 10. Risques et Mitigations

| Risque | Impact | Mitigation |
|--------|--------|------------|
| Complexite du scope (22 semaines, 10 sprints) | Retards, dette technique | Sprints autonomes, livrables incrementaux, MVP d'abord |
| Adoption des nouveaux concepts (Pulse, Mission) | Confusion utilisateurs | Onboarding contextuel par template, documentation riche, tooltips |
| Performance dashboard temps reel a l'echelle | Latence, UX degradee | TimescaleDB pour time-series, Redis pour cache, WebSocket optimise |
| Securite enterprise (SSO, RBAC) | Bloquant pour enterprise | Sprint 7 dedie, audit externe pre-lancement |
| Concurrence directe de Paperclip | Rattrapage fonctionnel | Avance UX/visuelle comme moat, marketplace comme effet reseau |

---

## Conclusion

Orchestrix n'est pas un fork de Paperclip -- c'est une re-imagination de l'orchestration d'agents IA centree sur trois piliers :

1. **Voir** -- des interfaces visuelles riches qui rendent l'invisible visible (organigramme, Gantt, KPIs, carte thermique)
2. **Piloter** -- des outils de decision data-driven (analytics, alertes, dependances, chemin critique)
3. **Collaborer** -- une vraie co-creation humain-IA (notifications, temps reel, mentions, co-edition)

Le tout dans un vocabulaire qui parle a tous, avec des templates qui raccourcissent le time-to-value, et un ecosysteme ouvert qui grandit avec la communaute.
