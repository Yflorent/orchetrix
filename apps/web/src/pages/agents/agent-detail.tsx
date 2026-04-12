import { useParams, Link } from "react-router";
import { motion } from "framer-motion";
import { ProfileHeader } from "./components/profile-header.js";
import { MetricsRow } from "./components/metrics-row.js";
import { CapabilitiesList } from "./components/capabilities-list.js";
import { ActivitySparkline } from "./components/activity-sparkline.js";
import { HierarchySection } from "./components/hierarchy-section.js";
import { MissionHistory } from "./components/mission-history.js";
import { useAgent } from "./use-agent.js";
import { MOCK_AGENT } from "./mock-data.js";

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
  const { agent: apiAgent, loading, error } = useAgent(id);

  // Use API data when available, fall back to mock data during development
  const agent = apiAgent ?? (!loading && !error ? { ...MOCK_AGENT, id: id ?? MOCK_AGENT.id } : null);

  return (
    <div className="min-h-screen bg-[var(--color-bg-secondary)]">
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

      {!loading && error && !apiAgent && <ErrorState message={error} />}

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

          <div className="mb-8">
            <MetricsRow metrics={agent.metrics} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <CapabilitiesList capabilities={agent.capabilities} />
            <ActivitySparkline />
          </div>

          <div className="mb-8">
            <HierarchySection hierarchy={agent.hierarchy} />
          </div>

          <MissionHistory missions={agent.recentMissions} />
        </motion.div>
      )}
    </div>
  );
}
