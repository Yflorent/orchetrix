# Orchestrix - Architecture Frontend

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

Le frontend Orchestrix est une SPA React 19 construite avec Vite 6, utilisant un design system maison basé sur Radix UI, Tailwind CSS 4 et Framer Motion. L'architecture privilégie les interactions visuelles riches (organigramme interactif, Kanban drag-and-drop, Timeline Gantt, dashboard temps réel).

---

## 2. Structure du Package Web

```
packages/web/src/
├── main.tsx                     # Entry point, providers
├── app/
│   ├── router.tsx               # React Router v7 config
│   ├── layouts/
│   │   ├── root-layout.tsx      # Shell: sidebar + header + content
│   │   ├── auth-layout.tsx      # Login/register layout
│   │   └── dashboard-layout.tsx # Dashboard spécifique
│   └── routes/
│       ├── auth/
│       │   ├── login.tsx
│       │   ├── register.tsx
│       │   └── sso-callback.tsx
│       ├── organisations/
│       │   ├── create.tsx       # Wizard création + choix template
│       │   ├── [orgId]/
│       │   │   ├── dashboard.tsx
│       │   │   ├── agents/
│       │   │   │   ├── index.tsx       # Organigramme interactif
│       │   │   │   └── [agentId].tsx   # Profil agent
│       │   │   ├── missions/
│       │   │   │   ├── board.tsx       # Kanban
│       │   │   │   ├── list.tsx        # Vue liste
│       │   │   │   ├── timeline.tsx    # Gantt
│       │   │   │   └── [missionId].tsx # Détail mission
│       │   │   ├── pulses/
│       │   │   │   ├── dashboard.tsx   # Dashboard temps réel
│       │   │   │   └── [runId].tsx     # Détail run
│       │   │   ├── analytics/
│       │   │   │   ├── kpi.tsx         # Dashboard KPI
│       │   │   │   ├── dependencies.tsx # Graphe dépendances
│       │   │   │   └── flow.tsx        # Flow de travail
│       │   │   ├── knowledge/
│       │   │   │   ├── index.tsx       # Explorer KB
│       │   │   │   └── [docId].tsx     # Document KB
│       │   │   ├── notifications/
│       │   │   │   └── center.tsx      # Centre de notifications
│       │   │   ├── settings/
│       │   │   │   ├── general.tsx
│       │   │   │   ├── security.tsx
│       │   │   │   └── integrations.tsx
│       │   │   └── marketplace/
│       │   │       ├── browse.tsx
│       │   │       └── [pluginId].tsx
│       │   └── index.tsx        # Liste organisations
│       └── index.tsx            # Landing / redirect
├── features/
│   ├── org-chart/               # Organigramme interactif
│   │   ├── org-chart-canvas.tsx
│   │   ├── org-chart-node.tsx
│   │   ├── org-chart-edge.tsx
│   │   ├── use-org-chart.ts
│   │   └── org-chart-controls.tsx
│   ├── kanban/                  # Board Kanban
│   │   ├── kanban-board.tsx
│   │   ├── kanban-column.tsx
│   │   ├── kanban-card.tsx
│   │   ├── use-kanban-dnd.ts
│   │   └── kanban-filters.tsx
│   ├── gantt/                   # Timeline Gantt
│   │   ├── gantt-chart.tsx
│   │   ├── gantt-row.tsx
│   │   ├── gantt-bar.tsx
│   │   ├── gantt-dependency-line.tsx
│   │   ├── gantt-header.tsx
│   │   └── use-gantt.ts
│   ├── dashboard-live/          # Dashboard temps réel
│   │   ├── live-dashboard.tsx
│   │   ├── agent-activity-card.tsx
│   │   ├── pulse-status-feed.tsx
│   │   ├── cost-ticker.tsx
│   │   └── use-live-data.ts
│   ├── heatmap/                 # Carte thermique activité
│   │   ├── activity-heatmap.tsx
│   │   └── use-heatmap-data.ts
│   ├── dependency-graph/        # Graphe dépendances missions
│   │   ├── dep-graph.tsx
│   │   ├── dep-graph-node.tsx
│   │   └── use-dep-graph.ts
│   ├── markdown-editor/         # Éditeur WYSIWYG
│   │   ├── markdown-editor.tsx
│   │   ├── toolbar.tsx
│   │   └── preview.tsx
│   └── notifications/           # Notifications in-app
│       ├── notification-bell.tsx
│       ├── notification-list.tsx
│       └── use-notifications.ts
├── components/                  # Composants partagés app-level
│   ├── mission-status-badge.tsx
│   ├── agent-avatar.tsx
│   ├── priority-indicator.tsx
│   ├── breadcrumb-nav.tsx
│   ├── search-command.tsx       # Command palette (Cmd+K)
│   └── empty-state.tsx
├── hooks/
│   ├── use-auth.ts
│   ├── use-organisation.ts
│   ├── use-websocket.ts
│   ├── use-keyboard-shortcuts.ts
│   └── use-responsive.ts
├── stores/
│   ├── auth.store.ts            # Auth state (Zustand)
│   ├── ui.store.ts              # UI state (sidebar, theme, modals)
│   └── realtime.store.ts        # WebSocket connection state
├── lib/
│   ├── api-client.ts            # Fetch wrapper avec auth
│   ├── query-client.ts          # TanStack Query config
│   ├── socket-client.ts         # Socket.io client
│   ├── date.ts                  # Date formatting (date-fns)
│   └── constants.ts
└── styles/
    └── globals.css              # Tailwind imports + custom properties
```

---

## 3. State Management

### 3.1 Stratégie

| Type d'état | Solution | Justification |
|------------|----------|---------------|
| **Server state** | TanStack React Query v5 | Cache, revalidation, optimistic updates |
| **Client UI state** | Zustand | Sidebar, theme, modals - léger et simple |
| **Form state** | React Hook Form + Zod | Validation partagée avec le backend |
| **URL state** | React Router v7 | Filtres, pagination, onglets |
| **Real-time state** | Socket.io + Zustand | Données live via WebSocket |

### 3.2 React Query - Conventions

```typescript
// Clés de query structurées
const queryKeys = {
  organisations: {
    all: ['organisations'] as const,
    detail: (id: string) => ['organisations', id] as const,
    dashboard: (id: string) => ['organisations', id, 'dashboard'] as const,
  },
  missions: {
    all: (orgId: string) => ['missions', { orgId }] as const,
    list: (orgId: string, filters: MissionFilters) => ['missions', { orgId, ...filters }] as const,
    detail: (id: string) => ['missions', id] as const,
    comments: (id: string) => ['missions', id, 'comments'] as const,
  },
  agents: {
    all: (orgId: string) => ['agents', { orgId }] as const,
    detail: (id: string) => ['agents', id] as const,
    metrics: (id: string, range: DateRange) => ['agents', id, 'metrics', range] as const,
  },
  analytics: {
    velocity: (orgId: string, range: DateRange) => ['analytics', 'velocity', { orgId, range }] as const,
    costs: (orgId: string, range: DateRange) => ['analytics', 'costs', { orgId, range }] as const,
  },
} as const;

// Optimistic update pour checkout
const useCheckoutMission = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (missionId: string) => api.missions.checkout(missionId),
    onMutate: async (missionId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.missions.detail(missionId) });
      const previous = queryClient.getQueryData(queryKeys.missions.detail(missionId));
      queryClient.setQueryData(queryKeys.missions.detail(missionId), (old) => ({
        ...old, status: 'in_progress',
      }));
      return { previous };
    },
    onError: (_err, missionId, context) => {
      queryClient.setQueryData(queryKeys.missions.detail(missionId), context?.previous);
    },
    onSettled: (_data, _err, missionId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(missionId) });
    },
  });
};
```

### 3.3 Zustand Stores

```typescript
// ui.store.ts
interface UIStore {
  sidebarOpen: boolean;
  theme: 'light' | 'dark' | 'system';
  commandPaletteOpen: boolean;
  toggleSidebar: () => void;
  setTheme: (theme: UIStore['theme']) => void;
}

// realtime.store.ts
interface RealtimeStore {
  connected: boolean;
  activePulses: Map<string, PulseRunLive>;
  recentEvents: DomainEvent[];
  addEvent: (event: DomainEvent) => void;
  updatePulse: (runId: string, data: Partial<PulseRunLive>) => void;
}
```

---

## 4. Design System (@orchestrix/ui)

### 4.1 Design Tokens

```typescript
// tokens/colors.ts
export const colors = {
  // Palette principale
  brand: {
    50: '#f0f4ff',
    100: '#dbe4ff',
    500: '#4c6ef5',   // Primary
    600: '#3b5bdb',
    900: '#1b2a6b',
  },
  // Statuts mission
  status: {
    backlog: '#868e96',
    todo: '#4dabf7',
    inProgress: '#ffd43b',
    inReview: '#da77f2',
    done: '#51cf66',
    blocked: '#ff6b6b',
    cancelled: '#adb5bd',
  },
  // Priorités
  priority: {
    critical: '#ff0000',
    high: '#ff6b35',
    medium: '#ffd43b',
    low: '#51cf66',
  },
  // Sémantique
  semantic: {
    success: '#51cf66',
    warning: '#ffd43b',
    error: '#ff6b6b',
    info: '#4dabf7',
  },
};

// tokens/spacing.ts - Base 4px
export const spacing = {
  0: '0px', 1: '4px', 2: '8px', 3: '12px', 4: '16px',
  5: '20px', 6: '24px', 8: '32px', 10: '40px', 12: '48px',
  16: '64px', 20: '80px', 24: '96px',
};

// tokens/typography.ts
export const typography = {
  fontFamily: {
    sans: 'Inter, system-ui, sans-serif',
    mono: 'JetBrains Mono, monospace',
  },
  fontSize: {
    xs: ['0.75rem', { lineHeight: '1rem' }],
    sm: ['0.875rem', { lineHeight: '1.25rem' }],
    base: ['1rem', { lineHeight: '1.5rem' }],
    lg: ['1.125rem', { lineHeight: '1.75rem' }],
    xl: ['1.25rem', { lineHeight: '1.75rem' }],
    '2xl': ['1.5rem', { lineHeight: '2rem' }],
    '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
  },
};
```

### 4.2 Composants Primitifs (Radix UI)

| Composant | Base Radix | Variantes |
|-----------|-----------|-----------|
| `Button` | - | primary, secondary, ghost, danger, sizes: sm/md/lg |
| `Dialog` | `@radix-ui/react-dialog` | standard, drawer |
| `DropdownMenu` | `@radix-ui/react-dropdown-menu` | - |
| `Popover` | `@radix-ui/react-popover` | - |
| `Select` | `@radix-ui/react-select` | single, multi |
| `Tabs` | `@radix-ui/react-tabs` | horizontal, vertical |
| `Tooltip` | `@radix-ui/react-tooltip` | - |
| `Toast` | `@radix-ui/react-toast` | success, error, warning, info |
| `Avatar` | `@radix-ui/react-avatar` | sizes, status indicator |
| `Badge` | - | status, priority, label |
| `Card` | - | standard, interactive, stat |
| `Input` | - | text, search, textarea |
| `Table` | - | sortable, selectable |

### 4.3 Animations (Framer Motion)

```typescript
// animations/presets.ts
export const pageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.2, ease: 'easeOut' },
};

export const cardHover = {
  whileHover: { scale: 1.02, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' },
  whileTap: { scale: 0.98 },
  transition: { type: 'spring', stiffness: 400, damping: 25 },
};

export const listStagger = {
  container: { transition: { staggerChildren: 0.05 } },
  item: {
    initial: { opacity: 0, x: -8 },
    animate: { opacity: 1, x: 0 },
  },
};

export const pulseIndicator = {
  animate: { scale: [1, 1.2, 1], opacity: [1, 0.7, 1] },
  transition: { duration: 2, repeat: Infinity },
};
```

---

## 5. Routing

### 5.1 Structure des Routes

```typescript
// app/router.tsx
const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '/sso/:provider/callback', element: <SSOCallback /> },
    ],
  },
  {
    element: <RootLayout />,  // Protected, avec sidebar
    children: [
      { path: '/', element: <OrganisationList /> },
      { path: '/organisations/create', element: <CreateOrganisation /> },
      {
        path: '/o/:orgId',
        element: <DashboardLayout />,
        children: [
          { index: true, element: <OrgDashboard /> },
          { path: 'agents', element: <AgentOrgChart /> },
          { path: 'agents/:agentId', element: <AgentProfile /> },
          { path: 'missions', element: <MissionBoard /> },         // Default: Kanban
          { path: 'missions/list', element: <MissionList /> },
          { path: 'missions/timeline', element: <MissionTimeline /> },
          { path: 'missions/:missionId', element: <MissionDetail /> },
          { path: 'pulses', element: <PulseDashboard /> },
          { path: 'pulses/:runId', element: <PulseRunDetail /> },
          { path: 'analytics', element: <AnalyticsKPI /> },
          { path: 'analytics/dependencies', element: <DependencyGraph /> },
          { path: 'analytics/flow', element: <WorkFlow /> },
          { path: 'knowledge', element: <KnowledgeExplorer /> },
          { path: 'knowledge/:docId', element: <KnowledgeDoc /> },
          { path: 'notifications', element: <NotificationCenter /> },
          { path: 'marketplace', element: <Marketplace /> },
          { path: 'marketplace/:pluginId', element: <PluginDetail /> },
          { path: 'settings/*', element: <Settings /> },
        ],
      },
    ],
  },
]);
```

---

## 6. Fonctionnalités Visuelles Clés

### 6.1 Organigramme Interactif

- Rendu Canvas/SVG avec zoom, pan, drag-and-drop
- Nœuds: avatar agent, nom, rôle, statut (couleur), missions en cours
- Arêtes: liens hiérarchiques, épaisseur proportionnelle à l'activité
- Interactions: clic → profil agent, drag → réorganiser hiérarchie
- Animations: apparition progressive, transition lors de réorganisation
- Librairie: implémentation custom avec SVG + Framer Motion (pas de dépendance lourde type React Flow pour garder le contrôle)

### 6.2 Board Kanban

- Colonnes par statut (configurable: par agent, par priorité en swimlanes)
- Drag-and-drop natif via `@dnd-kit/core`
- Cards: titre, assignee avatar, priorité badge, labels, commentaires count
- Animations: layout animation Framer Motion sur les colonnes
- Filtres: assignee, priorité, label, recherche texte
- Actions rapides: clic droit → changer statut, assigner, priorité

### 6.3 Timeline Gantt

- Échelle configurable: jour, semaine, mois
- Barres: durée mission, couleur par statut, progression %
- Dépendances: flèches entre missions liées
- Chemin critique: mise en évidence automatique
- Interaction: drag pour modifier dates, resize pour durée
- Today line: marqueur visuel du jour actuel
- Librairie: implémentation custom SVG (meilleur contrôle que les libs existantes)

### 6.4 Dashboard Temps Réel

- Mise à jour via WebSocket, pas de polling
- Widgets: agents actifs, pulses en cours, coûts live, missions récentes
- Graphes: activité dernières 24h, coûts cumulés
- Feed: événements en temps réel (style terminal)
- Carte thermique: activité agents (style GitHub contributions)

---

## 7. Performance

### 7.1 Optimisations Build

| Technique | Implémentation |
|-----------|---------------|
| Code splitting | Lazy loading par route (`React.lazy`) |
| Tree shaking | Vite 6 natif |
| Asset optimization | Vite image optimizer |
| Bundle analysis | `rollup-plugin-visualizer` |
| Compression | Brotli/gzip via CDN |

### 7.2 Optimisations Runtime

| Technique | Usage |
|-----------|-------|
| Virtualisation | Listes longues (missions, logs) via `@tanstack/react-virtual` |
| Memoization | `React.memo` sur composants de liste, `useMemo` pour calculs coûteux |
| Debounce | Recherche texte (300ms), resize, scroll events |
| Optimistic updates | Checkout, changement statut, commentaires |
| Stale-while-revalidate | TanStack Query `staleTime: 30_000` pour données peu volatiles |
| Canvas offscreen | Organigramme et Gantt en canvas pour performances avec 100+ nœuds |

### 7.3 PWA

```typescript
// vite.config.ts
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.orchestrix\.\w+\/api\/v1\//,
            handler: 'NetworkFirst',
            options: { cacheName: 'api-cache', expiration: { maxEntries: 200 } },
          },
        ],
      },
      manifest: {
        name: 'Orchestrix',
        short_name: 'Orchestrix',
        theme_color: '#4c6ef5',
        display: 'standalone',
      },
    }),
  ],
});
```

---

## 8. Accessibilité

- Tous les composants basés sur Radix UI (ARIA natif)
- Navigation clavier complète (Tab, Enter, Escape, flèches)
- Command palette (`Cmd+K`) pour navigation rapide
- Contraste WCAG AA minimum sur tous les textes
- Focus visible sur tous les éléments interactifs
- Screen reader: labels ARIA sur les visualisations (organigramme, Gantt)
- Mode réduit: option pour désactiver animations (Framer Motion `prefers-reduced-motion`)
- Tailles de texte ajustables via `rem` partout

---

## 9. Internationalisation

- Architecture prête pour i18n via `react-intl` ou `i18next`
- Sprint 0: interface en français (marché cible initial)
- Strings externalisées dans des fichiers JSON par locale
- Dates et nombres via `Intl` API native
- Direction RTL supportée via Tailwind CSS logical properties
