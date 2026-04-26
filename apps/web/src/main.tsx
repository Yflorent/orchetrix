import { StrictMode, lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import "./styles.css";
import { UpdatePrompt, InstallBanner } from "./pwa.js";
import { ThemeProvider } from "@orchestrix/ui";
import { AppLayout } from "./layouts/app-layout.js";
import { prefetchCriticalRoutes } from "./prefetch.js";
import { queryClient } from "./lib/api.js";
import { useOrgStore } from "./lib/org-context.js";
import { ErrorBoundary } from "./components/error-boundary.js";
import { AppToastProvider } from "./components/toast-provider.js";
import { ApiErrorHandler } from "./components/api-error-handler.js";
import { NotFoundPage } from "./pages/errors/not-found.js";
import { ForbiddenPage } from "./pages/errors/forbidden.js";
import { ServerErrorPage } from "./pages/errors/server-error.js";

const DashboardPage = lazy(() => import("./pages/dashboard/dashboard.js").then(m => ({ default: m.DashboardPage })));
const AnalyticsDashboardPage = lazy(() => import("./pages/dashboard/analytics.js").then(m => ({ default: m.AnalyticsDashboardPage })));
const CreateOrganisationPage = lazy(() => import("./pages/organisations/create.js").then(m => ({ default: m.CreateOrganisationPage })));
const OrgChartPage = lazy(() => import("./pages/organisations/orgchart.js").then(m => ({ default: m.OrgChartPage })));
const AgentDetailPage = lazy(() => import("./pages/agents/agent-detail.js").then(m => ({ default: m.AgentDetailPage })));
const MissionsListPage = lazy(() => import("./pages/missions/missions-list.js").then(m => ({ default: m.MissionsListPage })));
const MissionBoardPage = lazy(() => import("./pages/missions/board.js").then(m => ({ default: m.MissionBoardPage })));
const MissionTimelinePage = lazy(() => import("./pages/missions/timeline.js").then(m => ({ default: m.MissionTimelinePage })));
const MissionDetailPage = lazy(() => import("./pages/missions/mission-detail.js").then(m => ({ default: m.MissionDetailPage })));
const DependencyGraphPage = lazy(() => import("./pages/missions/dependency-graph.js").then(m => ({ default: m.DependencyGraphPage })));
const ActivityHeatmapPage = lazy(() => import("./pages/activity/activity-heatmap-page.js").then(m => ({ default: m.ActivityHeatmapPage })));
const WorkflowPage = lazy(() => import("./pages/workflow/workflow.js").then(m => ({ default: m.WorkflowPage })));
const NotificationCenterPage = lazy(() => import("./pages/notifications/notification-center.js").then(m => ({ default: m.NotificationCenterPage })));
const GovernancePanelPage = lazy(() => import("./pages/governance/governance-panel.js").then(m => ({ default: m.GovernancePanelPage })));
const KnowledgeExplorerPage = lazy(() => import("./pages/knowledge/explorer.js").then(m => ({ default: m.KnowledgeExplorerPage })));
const KnowledgeDetailPage = lazy(() => import("./pages/knowledge/detail.js").then(m => ({ default: m.KnowledgeDetailPage })));
const StorePage = lazy(() => import("./pages/store/store.js").then(m => ({ default: m.StorePage })));
const InstalledPage = lazy(() => import("./pages/store/installed.js").then(m => ({ default: m.InstalledPage })));
const SimulationConsolePage = lazy(() => import("./pages/simulation/simulation-console.js").then(m => ({ default: m.SimulationConsolePage })));
const AgentStudioPage = lazy(() => import("./pages/agents/agent-studio/agent-studio.js").then(m => ({ default: m.AgentStudioPage })));
const AgentsListPage = lazy(() => import("./pages/agents/agents-list.js").then(m => ({ default: m.AgentsListPage })));
const PulsesListPage = lazy(() => import("./pages/pulses/pulses-list.js").then(m => ({ default: m.PulsesListPage })));
const PulseDetailPage = lazy(() => import("./pages/pulses/pulse-detail.js").then(m => ({ default: m.PulseDetailPage })));
const PulseWizardPage = lazy(() => import("./pages/pulses/pulse-wizard.js").then(m => ({ default: m.PulseWizardPage })));
const SettingsPage = lazy(() => import("./pages/settings/settings.js").then(m => ({ default: m.SettingsPage })));
const OrganisationSettingsPage = lazy(() => import("./pages/organisations/settings.js").then(m => ({ default: m.OrganisationSettingsPage })));
const OrganisationsAdminPage = lazy(() => import("./pages/organisations/organisations-admin.js").then(m => ({ default: m.OrganisationsAdminPage })));
const LoginPage = lazy(() => import("./pages/auth/login.js").then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("./pages/auth/register.js").then(m => ({ default: m.RegisterPage })));
const MeshPage = lazy(() => import("./pages/mesh/mesh-page.js").then(m => ({ default: m.MeshPage })));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-[var(--color-border-focus)] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-[var(--color-text-secondary)]">Chargement…</span>
      </div>
    </div>
  );
}

function PrefetchTrigger() {
  useEffect(() => { prefetchCriticalRoutes(); }, []);
  return null;
}

function RootRedirect() {
  const [target, setTarget] = useState<string | null>(null);
  const setCurrentOrgId = useOrgStore((s) => s.setCurrentOrgId);
  const currentOrgId = useOrgStore((s) => s.currentOrgId);

  useEffect(() => {
    fetch("/api/v1/organisations")
      .then((r) => r.ok ? r.json() : Promise.reject(r))
      .then((data) => {
        const orgs = Array.isArray(data) ? data : data?.data ?? [];
        if (orgs.length > 0 && !currentOrgId) {
          setCurrentOrgId(orgs[0].id);
        }
        setTarget(orgs.length > 0 ? "/dashboard" : "/organisations/new");
      })
      .catch(() => setTarget("/organisations/new"));
  }, []);

  if (!target) return <PageLoader />;
  return <Navigate to={target} replace />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="system">
    <AppToastProvider>
    <BrowserRouter>
      <ApiErrorHandler />
      <Routes>
        <Route path="/login" element={<Suspense fallback={<PageLoader />}><LoginPage /></Suspense>} />
        <Route path="/register" element={<Suspense fallback={<PageLoader />}><RegisterPage /></Suspense>} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Suspense fallback={<PageLoader />}><DashboardPage /></Suspense>} />
          <Route path="/dashboard/analytics" element={<Suspense fallback={<PageLoader />}><AnalyticsDashboardPage /></Suspense>} />
          <Route
            path="/organisations"
            element={<Suspense fallback={<PageLoader />}><OrganisationsAdminPage /></Suspense>}
          />
          <Route
            path="/organisations/new"
            element={<Suspense fallback={<PageLoader />}><CreateOrganisationPage /></Suspense>}
          />
          <Route
            path="/organisations/orgchart/:orgId?"
            element={<Suspense fallback={<PageLoader />}><OrgChartPage /></Suspense>}
          />
          <Route
            path="/organisations/:id/settings"
            element={<Suspense fallback={<PageLoader />}><OrganisationSettingsPage /></Suspense>}
          />
          <Route path="/agents" element={<Suspense fallback={<PageLoader />}><AgentsListPage /></Suspense>} />
          <Route path="/agents/studio" element={<Suspense fallback={<PageLoader />}><AgentStudioPage /></Suspense>} />
          <Route path="/agents/:id" element={<Suspense fallback={<PageLoader />}><AgentDetailPage /></Suspense>} />
          <Route path="/missions" element={<Navigate to="/missions/board" replace />} />
          <Route path="/missions/list" element={<Suspense fallback={<PageLoader />}><MissionsListPage /></Suspense>} />
          <Route path="/missions/board" element={<Suspense fallback={<PageLoader />}><MissionBoardPage /></Suspense>} />
          <Route path="/missions/timeline" element={<Suspense fallback={<PageLoader />}><MissionTimelinePage /></Suspense>} />
          <Route path="/missions/dependency-graph" element={<Suspense fallback={<PageLoader />}><DependencyGraphPage /></Suspense>} />
          <Route path="/missions/:id" element={<Suspense fallback={<PageLoader />}><MissionDetailPage /></Suspense>} />
          <Route path="/workflow" element={<Suspense fallback={<PageLoader />}><WorkflowPage /></Suspense>} />
          <Route path="/activity/heatmap" element={<Suspense fallback={<PageLoader />}><ActivityHeatmapPage /></Suspense>} />
          <Route path="/notifications" element={<Suspense fallback={<PageLoader />}><NotificationCenterPage /></Suspense>} />
          <Route path="/governance" element={<Suspense fallback={<PageLoader />}><GovernancePanelPage /></Suspense>} />
          <Route path="/knowledge/explorer" element={<Suspense fallback={<PageLoader />}><KnowledgeExplorerPage /></Suspense>} />
          <Route path="/knowledge/:id" element={<Suspense fallback={<PageLoader />}><KnowledgeDetailPage /></Suspense>} />
          <Route path="/store" element={<Suspense fallback={<PageLoader />}><StorePage /></Suspense>} />
          <Route path="/store/installed" element={<Suspense fallback={<PageLoader />}><InstalledPage /></Suspense>} />
          <Route path="/pulses" element={<Suspense fallback={<PageLoader />}><PulsesListPage /></Suspense>} />
          <Route path="/pulses/new" element={<Suspense fallback={<PageLoader />}><PulseWizardPage /></Suspense>} />
          <Route path="/pulses/:id" element={<Suspense fallback={<PageLoader />}><PulseDetailPage /></Suspense>} />
          <Route path="/mesh" element={<Suspense fallback={<PageLoader />}><MeshPage /></Suspense>} />
          <Route path="/simulation" element={<Suspense fallback={<PageLoader />}><SimulationConsolePage /></Suspense>} />
          <Route path="/settings" element={<Suspense fallback={<PageLoader />}><SettingsPage /></Suspense>} />
          <Route path="/errors/403" element={<ForbiddenPage />} />
          <Route path="/errors/500" element={<ServerErrorPage />} />
          <Route index element={<RootRedirect />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
    </AppToastProvider>
    </ThemeProvider>
    </QueryClientProvider>
    </ErrorBoundary>
    <PrefetchTrigger />
    <UpdatePrompt />
    <InstallBanner />
  </StrictMode>,
);
