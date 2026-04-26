import { useState } from "react";
import { useParams, Link } from "react-router";
import { motion } from "framer-motion";
import { ProfileHeader } from "./components/profile-header.js";
import { MetricsRow } from "./components/metrics-row.js";
import { CapabilitiesList } from "./components/capabilities-list.js";
import { ActivitySparkline } from "./components/activity-sparkline.js";
import { HierarchySection } from "./components/hierarchy-section.js";
import { MissionHistory } from "./components/mission-history.js";
import { AgentConfigTab } from "./components/agent-config-tab.js";
import { SkillAssignment } from "./components/skill-assignment.js";
import { KnowledgeAssignment } from "./components/knowledge-assignment.js";
import { useAgent } from "./use-agent.js";

type TabKey = "profile" | "configuration" | "resources";

const TABS: { key: TabKey; label: string }[] = [
  { key: "profile", label: "Profil" },
  { key: "resources", label: "Ressources" },
  { key: "configuration", label: "Configuration" },
];

function LoadingSkeleton() {
  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6 animate-pulse">
      <div className="flex flex-col sm:flex-row gap-6 items-start pb-6 border-b border-[var(--color-border)] mb-8">
        <div className="w-16 h-16 rounded-full bg-[var(--color-bg-tertiary)]" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-48 bg-[var(--color-bg-tertiary)] rounded" />
          <div className="h-4 w-32 bg-[var(--color-bg-tertiary)] rounded" />
          <div className="flex gap-2">
            <div className="h-6 w-20 bg-[var(--color-bg-tertiary)] rounded-full" />
            <div className="h-6 w-16 bg-[var(--color-bg-tertiary)] rounded-full" />
            <div className="h-6 w-24 bg-[var(--color-bg-tertiary)] rounded-full" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-[var(--color-bg-tertiary)] rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="h-48 bg-[var(--color-bg-tertiary)] rounded-lg" />
        <div className="h-48 bg-[var(--color-bg-tertiary)] rounded-lg" />
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
          <span className="text-red-600 text-xl font-bold">!</span>
        </div>
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
          Impossible de charger l&apos;agent
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)] max-w-md">
          {message}
        </p>
      </div>
    </div>
  );
}

export function AgentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { agent, loading, error } = useAgent(id);
  const [activeTab, setActiveTab] = useState<TabKey>("profile");

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      <header className="h-14 border-b border-[var(--color-border)] bg-[var(--color-bg-primary)] sticky top-0 z-10 flex items-center px-6 gap-3">
        <Link
          to="/"
          className="text-sm text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          &larr; Agents
        </Link>
        <span className="text-[var(--color-text-tertiary)]">/</span>
        <h1 className="text-base font-semibold tracking-tight text-[var(--color-text-primary)]">
          Profil agent
        </h1>
      </header>

      {loading && <LoadingSkeleton />}

      {!loading && error && !agent && <ErrorState message={error} />}

      {agent && (
        <motion.div
          className="max-w-[960px] mx-auto px-4 sm:px-6 py-6"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <div className="mb-8">
            <ProfileHeader agent={agent} />
          </div>

          <div className="mb-6 border-b border-[var(--color-border)]">
            <nav className="flex gap-6" aria-label="Tabs">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`pb-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
                    activeTab === tab.key
                      ? "border-[var(--color-border-focus)] text-[var(--color-text-primary)]"
                      : "border-transparent text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {activeTab === "profile" && (
            <>
              <div className="mb-8">
                <MetricsRow metrics={agent.metrics} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                <CapabilitiesList capabilities={agent.capabilities} />
                <ActivitySparkline agentId={id} />
              </div>

              <div className="mb-8">
                <HierarchySection hierarchy={agent.hierarchy} />
              </div>

              <MissionHistory missions={agent.recentMissions} />
            </>
          )}

          {activeTab === "resources" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <SkillAssignment agentId={agent.id} orgId={agent.organisationId} />
              <KnowledgeAssignment agentId={agent.id} orgId={agent.organisationId} />
            </div>
          )}

          {activeTab === "configuration" && (
            <AgentConfigTab agent={agent} />
          )}
        </motion.div>
      )}
    </div>
  );
}
