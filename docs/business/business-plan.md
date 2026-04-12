# Orchestrix -- Business Strategy & Scope

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Business Strategy Agent

---

## 1. Executive Summary

Orchestrix est une plateforme d'orchestration d'agents IA de nouvelle generation. Elle se positionne comme une alternative superieure aux solutions existantes (Paperclip, CrewAI, AutoGen, LangGraph) en combinant une UX visuelle de qualite, des concepts renommes plus intuitifs, et des fonctionnalites manquantes chez les concurrents (templates d'organisation, Gantt natif, marketplace, KPI avances, collaboration temps reel).

Le modele economique repose sur un **open core** avec monetisation SaaS cloud et marketplace, visant la rentabilite au mois 18 et un ARR de 2M EUR au mois 24.

---

## 2. Value Proposition

### 2.1 Problemes du marche actuel

| Probleme | Impact |
|----------|--------|
| Configuration manuelle complexe | Les utilisateurs abandonnent avant d'avoir un setup fonctionnel |
| Pas de vue temporelle (Gantt) | Impossible de planifier les sprints d'agents |
| Metriques insuffisantes | Pas de visibilite sur la performance des agents |
| Isolation memoire entre agents | Perte de contexte, duplication d'effort |
| Pas de marketplace | Chaque organisation reinvente les memes capacites |
| Mobile inexistant | Supervision impossible en mobilite |

### 2.2 Proposition de valeur Orchestrix

**"Orchestrez vos agents IA comme un chef d'orchestre -- visuellement, intelligemment, a grande echelle."**

| Axe | Ce qu'apporte Orchestrix |
|-----|--------------------------|
| **Demarrage instantane** | 3 templates d'organisation pre-configures (Startup, Agence, Enterprise) -- en production en 5 minutes |
| **Visibilite totale** | Organigramme interactif, Kanban + Gantt natifs, dashboard KPI temps reel |
| **Intelligence collective** | Knowledge base partagee entre agents, partage de contexte semantique |
| **Extensibilite** | Marketplace de capacites et templates, API publique documentee |
| **Gouvernance** | RBAC granulaire, SSO, sandbox, audit trail complet |
| **Mobilite** | PWA installable, notifications push multi-canal |

### 2.3 Analyse concurrentielle detaillee

| Critere | Orchestrix | Paperclip | CrewAI | AutoGen | LangGraph |
|---------|------------|-----------|--------|---------|-----------|
| **Type** | Plateforme orchestration complete | Plateforme orchestration | Framework Python | Framework conversationnel | Framework graphe |
| **UI visuelle** | Organigramme + Kanban + Gantt | Board basique | Aucune (CLI) | Aucune (CLI) | Studio (basique) |
| **Templates org** | 3 pre-configures | Aucun | Aucun | Aucun | Aucun |
| **Marketplace** | Jour 1 (Sprint 8) | En roadmap | Hub communautaire | Aucun | Aucun |
| **Knowledge base** | Partagee, semantique | Memoire isolee | Memoire basique | Memoire conversation | Memoire graphe |
| **Gouvernance** | RBAC + SSO + sandbox | Basique | Aucune | Aucune | Aucune |
| **Mobile** | PWA + push | Responsive basique | N/A | N/A | N/A |
| **Real-time** | WebSocket natif | Basique | Non | Non | Non |
| **Open source** | Oui (core) | Non | Oui | Oui | Oui |
| **Self-hosted** | Oui + cloud | Oui + cloud | Oui | Oui | Oui |
| **Cible** | Equipes & entreprises | Equipes | Developpeurs | Chercheurs | Developpeurs |
| **Monetisation** | Open core + SaaS + marketplace | SaaS | Enterprise license | N/A (Microsoft) | Enterprise (LangChain) |

**Avantages competitifs cles:**

1. **vs Paperclip:** UX superieure (Gantt, organigramme interactif, 3 templates), open source, knowledge base partagee, marketplace, RBAC/SSO, mobile PWA
2. **vs CrewAI:** Interface visuelle complete (pas juste du code), templates d'organisation, gouvernance enterprise, marketplace
3. **vs AutoGen:** Plateforme complete vs framework conversationnel, UI native, persistence et audit, monetisation claire
4. **vs LangGraph:** Orchestration d'agents (pas juste de workflows), UI superieure a LangGraph Studio, organisation hierarchique native

---

## 3. Scope MVP (Sprints 0-6)

### 3.1 IN Scope -- Ce qui sera livre

| Sprint | Fonctionnalite | Justification business |
|--------|---------------|----------------------|
| **0** | Monorepo, CI/CD, Design System | Fondation technique, velocite de dev |
| **1** | Organisations (3 templates), organigramme interactif, agents | Differenciateur #1, premiere valeur utilisateur |
| **2** | Missions (Kanban + Gantt), checkout/prise en charge | Fonctionnalite coeur, parce que Paperclip n'a pas de Gantt |
| **3** | Pulse (execution agents), dashboard temps reel | Moteur d'execution, supervision |
| **4** | Analytics, graphe de dependances, alertes | Visibilite KPI, differenciateur vs tous |
| **5** | Notifications multi-canal, collaboration temps reel | Engagement utilisateur, supervision mobile |
| **6** | Capacites (knowledge base partagee), partage contexte | Intelligence collective, differenciateur vs Paperclip |

### 3.2 OUT of Scope -- Post-MVP (Sprints 7+)

| Fonctionnalite | Sprint prevu | Raison du report |
|----------------|-------------|-----------------|
| Gouvernance avancee (RBAC, SSO, sandbox) | Sprint 7 | Necessaire pour enterprise, pas pour early adopters |
| Marketplace + API publique | Sprint 8 | Ecosysteme -- besoin d'une base d'utilisateurs d'abord |
| PWA mobile + push | Sprint 9 | Nice-to-have, desktop-first pour le MVP |
| Integrations CI/CD (GitHub, GitLab) | Sprint 10 | Workflow avance, pas critique pour demo |
| Multi-tenant avec isolation | Post-Sprint 10 | Complexite infrastructure |
| SDK agents tiers (Python, Go) | Post-Sprint 10 | Focus sur TypeScript d'abord |

### 3.3 Decisions architecturales cles pour le MVP

- **Monorepo pnpm** -- simplicite, partage de types, CI unifiee
- **TypeScript strict partout** -- qualite, autocompletion, maintenabilite
- **PostgreSQL + Drizzle ORM** -- prouve, migrations simples, PGlite pour dev local
- **React 19 + Vite 6 + Tailwind 4** -- performance, DX, design system
- **WebSocket (Socket.io)** -- temps reel des Sprint 3
- **Pas de microservices** -- monolithe modulaire pour le MVP, scalabilite horizontale suffisante

---

## 4. Modele de Monetisation

### 4.1 Structure Open Core

```
+--------------------------------------------------+
|                  OPEN SOURCE (Core)               |
|  - Organisations (1 template: Startup)            |
|  - Missions (Kanban basique)                      |
|  - Pulse (execution agents, max 5 agents)         |
|  - API REST complete                              |
|  - Self-hosted (Docker)                           |
|  - Communaute GitHub                              |
+--------------------------------------------------+
                        |
+--------------------------------------------------+
|              PRO (Self-hosted ou Cloud)            |
|  + 3 templates d'organisation                     |
|  + Gantt + Timeline                               |
|  + Analytics avances + KPI dashboard              |
|  + Notifications multi-canal                      |
|  + Knowledge base partagee                        |
|  + Agents illimites                               |
|  + Support email                                  |
+--------------------------------------------------+
                        |
+--------------------------------------------------+
|             ENTERPRISE (Cloud ou On-premise)       |
|  + RBAC granulaire + SSO (SAML/OIDC)              |
|  + Sandbox + audit trail                          |
|  + SLA 99.9% + support prioritaire               |
|  + Deploiement on-premise assiste                 |
|  + Integrations enterprise (Jira, ServiceNow)     |
|  + Custom branding                                |
+--------------------------------------------------+
                        |
+--------------------------------------------------+
|                   MARKETPLACE                      |
|  Commission 20% sur les ventes de capacites       |
|  Commission 15% sur les templates d'organisation  |
|  Capacites premium first-party                    |
+--------------------------------------------------+
```

### 4.2 Grille tarifaire

| Plan | Prix/mois | Cible | Agents max |
|------|----------|-------|------------|
| **Community** | Gratuit | Developpeurs, hobbyistes | 5 |
| **Pro** | 49 EUR/org | Startups, equipes | Illimite |
| **Team** | 149 EUR/org | Agences, PME | Illimite + 5 membres |
| **Enterprise** | Sur devis (a partir de 499 EUR) | Grandes entreprises | Illimite + SSO + SLA |

### 4.3 Revenus Marketplace

| Source | Commission | Projection M24 |
|--------|-----------|----------------|
| Capacites tierces | 20% | 8K EUR/mois |
| Templates d'organisation | 15% | 3K EUR/mois |
| Capacites premium first-party | 100% | 15K EUR/mois |
| **Total Marketplace** | -- | **26K EUR/mois** |

### 4.4 Projections financieres

| Mois | Utilisateurs gratuits | Clients payants | MRR | ARR |
|------|----------------------|-----------------|-----|-----|
| M3 (lancement beta) | 200 | 0 | 0 | 0 |
| M6 | 1 000 | 30 | 3K EUR | 36K EUR |
| M9 | 3 000 | 100 | 12K EUR | 144K EUR |
| M12 | 8 000 | 300 | 40K EUR | 480K EUR |
| M18 | 20 000 | 800 | 100K EUR | 1.2M EUR |
| M24 | 50 000 | 1 500 | 170K EUR | 2M EUR |

**Seuil de rentabilite estime:** Mois 18 (avec equipe de 4-6 personnes)

---

## 5. Metriques de Succes (KPIs)

### 5.1 KPIs Produit

| KPI | Objectif M6 | Objectif M12 | Objectif M24 |
|-----|-------------|-------------|-------------|
| **Organisations creees** | 500 | 3 000 | 15 000 |
| **Agents actifs/mois** | 2 500 | 15 000 | 75 000 |
| **Missions executees/mois** | 10 000 | 100 000 | 1 000 000 |
| **Temps moyen premiere mission** | < 10 min | < 5 min | < 3 min |
| **Taux d'activation** (org creee -> 1ere mission) | 40% | 55% | 65% |
| **Retention M1** | 30% | 45% | 55% |

### 5.2 KPIs Business

| KPI | Objectif M6 | Objectif M12 | Objectif M24 |
|-----|-------------|-------------|-------------|
| **MRR** | 3K EUR | 40K EUR | 170K EUR |
| **Taux de conversion gratuit -> payant** | 3% | 4% | 3% |
| **Churn mensuel** | < 8% | < 5% | < 4% |
| **ARPU (payant)** | 100 EUR | 130 EUR | 113 EUR |
| **CAC** | < 50 EUR | < 80 EUR | < 100 EUR |
| **LTV/CAC** | > 3x | > 5x | > 8x |
| **NPS** | > 30 | > 45 | > 55 |

### 5.3 KPIs Communaute (Open Source)

| KPI | Objectif M6 | Objectif M12 | Objectif M24 |
|-----|-------------|-------------|-------------|
| **GitHub Stars** | 500 | 3 000 | 10 000 |
| **Contributors** | 10 | 40 | 100 |
| **Capacites marketplace** | 20 | 100 | 500 |
| **Templates marketplace** | 5 | 20 | 50 |
| **Discord members** | 200 | 1 500 | 5 000 |

---

## 6. Analyse des Risques et Mitigations

### 6.1 Risques Strategiques

| Risque | Probabilite | Impact | Mitigation |
|--------|------------|--------|------------|
| **Paperclip ajoute les fonctionnalites manquantes** | Haute | Haut | Executer vite (MVP en 14 semaines), se differencier sur l'UX et l'open source -- la communaute est un moat |
| **CrewAI/AutoGen lancent une UI** | Moyenne | Moyen | Notre UI est un differenciateur mais pas le seul -- les templates d'organisation et la knowledge base partagee sont des moats plus profonds |
| **Marche sature avant le lancement** | Faible | Haut | Cibler un segment specifique (agences francophones) puis elargir -- le positionnement francophone est un avantage initial |
| **LLM providers changent les prix** | Moyenne | Moyen | Architecture model-agnostic, support multi-provider (OpenAI, Anthropic, local via Ollama) |

### 6.2 Risques d'Execution

| Risque | Probabilite | Impact | Mitigation |
|--------|------------|--------|------------|
| **Retard sur le planning (22 semaines)** | Haute | Moyen | Priorisation stricte du MVP (Sprints 0-6 = 14 semaines), les sprints 7-10 peuvent etre reports |
| **Complexite technique du temps reel** | Moyenne | Moyen | Socket.io est mature, architecture event-driven des le Sprint 0, pas de custom protocol |
| **Difficulte a recruter des contributeurs open source** | Moyenne | Moyen | Documentation exemplaire, issues "good first issue", programme de reconnaissance, hackathons |
| **Qualite UX insuffisante** | Faible | Haut | Design system rigoureux des Sprint 0, tests utilisateur des Sprint 2, UX designer dedie |

### 6.3 Risques Financiers

| Risque | Probabilite | Impact | Mitigation |
|--------|------------|--------|------------|
| **Conversion gratuit -> payant trop faible** | Moyenne | Haut | Feature gating intelligent (Gantt et analytics en Pro), trial 14 jours, onboarding personnalise |
| **Churn eleve** | Moyenne | Haut | Investir dans le success client, feedback loops, amelioration continue basee sur les metriques |
| **Cout d'infrastructure cloud** | Faible | Moyen | Architecture efficace (pas de microservices inutiles), auto-scaling, monitoring des couts |

---

## 7. Go-to-Market Strategy

### 7.1 Phase 1 -- Community Building (M0-M3)

- Annonce open source sur GitHub, Product Hunt, Hacker News
- Contenu technique: blog posts, tutoriels, comparatifs
- Discord communautaire avec support direct
- Cible: developpeurs et early adopters

### 7.2 Phase 2 -- Beta Payante (M3-M6)

- Lancement plan Pro en beta (prix reduit -50%)
- Programme "Design Partner" avec 10 agences pilotes
- Feedback loops intensifs, iterations hebdomadaires
- Premiers cas d'usage documentes

### 7.3 Phase 3 -- General Availability (M6-M12)

- Lancement officiel avec les 4 plans
- Marketing de contenu: comparatifs detailles, webinaires
- Partenariats avec des consultants IA et integrateurs
- Premiere conference/meetup Orchestrix

### 7.4 Phase 4 -- Scale (M12-M24)

- Marketplace ouverte aux tiers
- Programme partenaire certifie
- Expansion internationale (anglais, espagnol)
- Equipe sales dediee pour Enterprise

---

## 8. Segments Cibles Prioritaires

| Segment | Taille estimee | Willingness to pay | Template recommande | Plan cible |
|---------|---------------|-------------------|-------------------|------------|
| **Agences digitales FR** | 5 000+ | Haute (ROI direct) | Agence (8-12 agents) | Team (149 EUR) |
| **Startups tech** | 50 000+ | Moyenne | Startup (3-5 agents) | Pro (49 EUR) |
| **Equipes DevOps/SRE** | 20 000+ | Haute | Startup/Agence | Pro/Team |
| **Equipes produit** | 30 000+ | Moyenne | Agence | Team |
| **Grandes entreprises** | 2 000+ | Tres haute | Enterprise (15-30+) | Enterprise |
| **Freelances IA** | 100 000+ | Faible | Startup (gratuit) | Community |

**Segment prioritaire initial:** Agences digitales francophones -- forte douleur (gestion multi-clients, multi-projets), haute capacite a payer, besoin de templates et gouvernance.

---

## 9. Resume Executif

Orchestrix se positionne comme la plateforme d'orchestration d'agents IA la plus complete et la plus accessible du marche:

- **10 differenciateurs concrets** vs la concurrence (templates, Gantt, KPI, marketplace, knowledge base, mobile, RBAC, SSO, collaboration temps reel, concepts renommes)
- **MVP en 14 semaines** (Sprints 0-6) couvrant le coeur de valeur
- **Modele open core** avec 4 tiers de monetisation et marketplace
- **ARR cible 2M EUR a M24** avec seuil de rentabilite a M18
- **Segment initial:** agences digitales francophones, puis expansion internationale

La cle du succes repose sur l'execution rapide du MVP, la qualite UX superieure, et la construction d'une communaute open source active.
