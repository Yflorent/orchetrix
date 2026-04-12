# ADR-004: Radix UI + Tailwind CSS 4 + Framer Motion pour le Design System

**Statut:** Accepté
**Date:** 2026-04-11
**Décideurs:** Software Architect

## Contexte

Orchestrix nécessite un design system riche avec composants accessibles, animations fluides et personnalisation poussée. Les visualisations (organigramme, Gantt, heatmap) nécessitent un contrôle fin sur le rendu.

## Décision

Construire le design system sur **Radix UI** (primitives), **Tailwind CSS 4** (styling) et **Framer Motion** (animations).

## Justification

### Radix UI
- Composants headless accessibles (ARIA natif, keyboard navigation)
- Pas de styles imposés, contrôle total du design
- Composants essentiels couverts: Dialog, Dropdown, Select, Tabs, Tooltip, Toast, etc.

### Tailwind CSS 4
- Utility-first: itérations rapides sur le design
- v4: CSS-native (pas de PostCSS nécessaire), performances améliorées
- Design tokens via CSS custom properties
- Responsive et dark mode intégrés

### Framer Motion
- API déclarative pour animations React
- Layout animations (transitions fluides lors de réorganisation)
- Gestures (drag, hover, tap)
- AnimatePresence pour les transitions enter/exit
- `prefers-reduced-motion` supporté nativement

## Alternatives Considérées

- **shadcn/ui**: basé sur Radix + Tailwind mais pré-stylé — nous voulons un design distinctif, pas un clone
- **MUI / Ant Design**: trop opinionné visuellement, difficile à personnaliser en profondeur
- **Chakra UI**: bon compromis mais moins de contrôle que Radix headless
- **CSS Modules / Vanilla Extract**: moins productif que Tailwind pour l'itération rapide

## Conséquences

- Le design system est un package interne (`@orchestrix/ui`)
- Chaque composant Radix est wrappé avec nos styles Tailwind
- Les animations sont centralisées dans des presets Framer Motion réutilisables
- Accessibilité WCAG AA assurée par Radix (mais doit être testée pour nos wrappers)
