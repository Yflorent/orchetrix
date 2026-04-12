import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router";
import "./styles.css";
import { AppLayout } from "./layouts/app-layout.js";
import { CreateOrganisationPage } from "./pages/organisations/create.js";
import { OrgChartPage } from "./pages/organisations/orgchart.js";
import { AgentDetailPage } from "./pages/agents/agent-detail.js";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            path="/organisations/new"
            element={<CreateOrganisationPage />}
          />
          <Route
            path="/organisations/orgchart"
            element={<OrgChartPage />}
          />
          <Route path="/agents/:id" element={<AgentDetailPage />} />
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
