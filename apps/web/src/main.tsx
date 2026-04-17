import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router";
import "./styles.css";
import { AppLayout } from "./layouts/app-layout.js";
import { CreateOrganisationPage } from "./pages/organisations/create.js";
import { OrgChartPage } from "./pages/organisations/orgchart.js";
import { AgentDetailPage } from "./pages/agents/agent-detail.js";
import { MissionsListPage } from "./pages/missions/missions-list.js";
import { MissionBoardPage } from "./pages/missions/board.js";
import { MissionTimelinePage } from "./pages/missions/timeline.js";
import { MissionDetailPage } from "./pages/missions/mission-detail.js";
import { DashboardPage } from "./pages/dashboard/dashboard.js";
import { AnalyticsDashboardPage } from "./pages/dashboard/analytics.js";
import { ActivityHeatmapPage } from "./pages/activity/activity-heatmap-page.js";
import { DependencyGraphPage } from "./pages/missions/dependency-graph.js";
import { WorkflowPage } from "./pages/workflow/workflow.js";
import { NotificationCenterPage } from "./pages/notifications/notification-center.js";
import { GovernancePanelPage } from "./pages/governance/governance-panel.js";
import { KnowledgeExplorerPage } from "./pages/knowledge/explorer.js";
import { KnowledgeDetailPage } from "./pages/knowledge/detail.js";
import { StorePage } from "./pages/store/store.js";
import { InstalledPage } from "./pages/store/installed.js";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/dashboard/analytics" element={<AnalyticsDashboardPage />} />
          <Route
            path="/organisations/new"
            element={<CreateOrganisationPage />}
          />
          <Route
            path="/organisations/orgchart"
            element={<OrgChartPage />}
          />
          <Route path="/agents/:id" element={<AgentDetailPage />} />
          <Route path="/missions/list" element={<MissionsListPage />} />
          <Route path="/missions/board" element={<MissionBoardPage />} />
          <Route path="/missions/timeline" element={<MissionTimelinePage />} />
          <Route path="/missions/dependency-graph" element={<DependencyGraphPage />} />
          <Route path="/missions/:id" element={<MissionDetailPage />} />
          <Route path="/workflow" element={<WorkflowPage />} />
          <Route path="/activity/heatmap" element={<ActivityHeatmapPage />} />
          <Route path="/notifications" element={<NotificationCenterPage />} />
          <Route path="/governance" element={<GovernancePanelPage />} />
          <Route path="/knowledge/explorer" element={<KnowledgeExplorerPage />} />
          <Route path="/knowledge/:id" element={<KnowledgeDetailPage />} />
          <Route path="/store" element={<StorePage />} />
          <Route path="/store/installed" element={<InstalledPage />} />
          <Route
            path="*"
            element={
              <div className="flex items-center justify-center min-h-screen text-[var(--color-text-secondary)]">
                Orchestrix
              </div>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
