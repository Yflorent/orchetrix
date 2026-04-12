# Orchestrix - UX Design & Wireframes

**Version:** 2.0
**Date:** 2026-04-12
**Designer:** UX Agent

---

## Design System

### Design Direction
Clean, white, sober, human-first. Inspired by Linear, Notion, and Apple design language.
No glassmorphism, no neon glows, no dark-first theme.

### Tokens
All design tokens are defined in `design-tokens.css` and include:
- **Color palette**: Light theme (primary) + Dark theme override via `[data-theme="dark"]`
- **Typography**: Inter for both headlines and body — clean, neutral, professional
- **Spacing scale**: 4px base unit, 12 steps from 0 to 80px
- **Border radius**: 6 levels from 4px to full
- **Shadows**: 5 elevation levels — subtle, natural shadows (no glows)
- **Transitions**: 3 speed levels (120ms, 200ms, 300ms)
- **Layout constants**: Sidebar 240px, topbar 56px, content max-width 1280px

### Color Semantics
| Color | Token | Usage |
|-------|-------|-------|
| Indigo #6366f1 | `--color-primary-500` | Primary actions, active states, brand |
| Gray #6b7280 | `--color-gray-500` | Secondary text, neutral elements |
| Green #059669 | `--color-success` | Success, completed, online status |
| Red #dc2626 | `--color-error` | Errors, blocked, critical alerts |
| Amber #d97706 | `--color-warning` | Warnings, attention |
| Blue #2563eb | `--color-info` | Informational, in-progress states |

---

## Navigation Architecture

```
Orchestrix
+-- Onboarding (01-onboarding.html)
|   +-- Step 1: Choix template organisation
|   +-- Step 2: Configuration agents
|   +-- Step 3: Objectifs initiaux
|
+-- Dashboard (02-dashboard.html) [Default landing]
|   +-- KPI Cards (Agents, Missions, Completion, Temps moyen)
|   +-- Activity bar chart (7 jours)
|   +-- Missions recentes (table)
|
+-- Missions
|   +-- Board Kanban (03-kanban.html) [Default view]
|   |   +-- Colonnes: A faire > En cours > En revue > Termine
|   |   +-- Filtres: Tous / Mes missions / Equipe
|   +-- Timeline Gantt (04-gantt.html)
|   |   +-- Zoom: Jour / Semaine / Mois
|   |   +-- Indicateur "Aujourd'hui"
|   |   +-- Barres par phase et statut
|   +-- Detail mission (10-mission-detail.html)
|       +-- Description markdown
|       +-- Sous-taches avec progression
|       +-- Commentaires
|       +-- Pieces jointes
|       +-- Sidebar: proprietes, dependances
|
+-- Organigramme (05-orgchart.html)
|   +-- Vue arbre hierarchique
|   +-- Departements color-coded (bordure gauche)
|   +-- Noeuds agent avec statut
|
+-- Analytique
|   +-- Carte thermique (06-heatmap.html)
|   |   +-- Heatmap (style GitHub contributions)
|   |   +-- Stats KPI (actions, jour actif, agents, moyenne)
|   |   +-- Table activite par agent avec sparklines
|   +-- Dependances (07-dependencies.html)
|       +-- Graphe SVG (noeuds = missions, aretes = dependances)
|       +-- Chemin critique (tirets rouges)
|       +-- Legende et zoom
|
+-- Gestion
|   +-- Agents (09-agent-profile.html)
|   |   +-- Profil: avatar, role, tags competences
|   |   +-- Metriques: missions, taux reussite, temps moyen
|   |   +-- Capacites (5 niveaux dot)
|   |   +-- Historique missions
|   +-- Notifications (08-notifications.html)
|       +-- Tabs: Toutes / Non lues / Mentions / Systeme
|       +-- Groupement temporel
|       +-- Icones semantiques (succes, info, warning, erreur)
```

---

## Wireframe Index

| # | Ecran | Fichier | Description |
|---|-------|---------|-------------|
| 01 | Onboarding | `01-onboarding.html` | Selection template organisation (Startup/Agence/Enterprise) |
| 02 | Dashboard | `02-dashboard.html` | Vue d'ensemble avec KPIs, chart activite, missions |
| 03 | Kanban Board | `03-kanban.html` | Board drag-and-drop avec 4 colonnes et filtres |
| 04 | Gantt Timeline | `04-gantt.html` | Timeline avec barres, phases, marqueur aujourd'hui |
| 05 | Organigramme | `05-orgchart.html` | Arbre hierarchique avec departements |
| 06 | Heatmap | `06-heatmap.html` | Carte thermique activite (style GitHub) |
| 07 | Dependances | `07-dependencies.html` | Graphe SVG des dependances entre missions |
| 08 | Notifications | `08-notifications.html` | Centre notifications avec tabs et groupes |
| 09 | Profil Agent | `09-agent-profile.html` | Profil complet: metriques, capacites, historique |
| 10 | Detail Mission | `10-mission-detail.html` | Detail avec description, commentaires, sidebar |

---

## Responsive Breakpoints

| Breakpoint | Comportement |
|------------|-------------|
| Desktop (>900px) | Layout complet avec sidebar fixe |
| Tablet (640-900px) | Sidebar cachee, grids adaptees |
| Mobile (<640px) | Layout mono-colonne, navigation simplifiee |

---

## Theme Support

Toutes les pages supportent le light/dark theme via l'attribut `data-theme` sur `<html>`:
- **Light** (defaut): `data-theme="light"` — Background #ffffff, surfaces blanches, bordures subtiles
- **Dark**: `data-theme="dark"` — Background #18181b, surfaces sombres neutres (pas de bleu/violet)

---

## Animation Guidelines (Framer Motion)

| Interaction | Duration | Easing | Notes |
|-------------|----------|--------|-------|
| Card hover | 120ms | ease | translateY(-1px) + subtle shadow |
| Drag start | 200ms | ease | scale(1.02) |
| Drag drop | 300ms | ease | Snap to position |
| Page transition | 200ms | ease | Fade |
| Notification enter | 300ms | ease | Slide from right |

---

## UX Principles

1. **White, sober, human**: Clean white backgrounds, subtle gray accents, no flashy effects
2. **Visual hierarchy**: Large numbers for KPIs, muted labels, clear grouping
3. **Consistent color semantics**: Indigo=action, Green=success, Red=error, Amber=warning
4. **Generous whitespace**: Breathable layouts without feeling empty
5. **Subtle interactions**: Hover states use background tints, not glows or shadows
6. **Accessibility**: Sufficient contrast, focus indicators, semantic HTML
