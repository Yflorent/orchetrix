# Orchestrix - Schéma de Base de Données

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

Base de données PostgreSQL 17 avec extensions TimescaleDB (time-series) et pgvector (embeddings). ORM Drizzle pour type-safety et migrations. PGlite pour le mode développement local.

---

## 2. Extensions PostgreSQL

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";      -- UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";        -- Encryption
CREATE EXTENSION IF NOT EXISTS "pg_trgm";         -- Trigram search
CREATE EXTENSION IF NOT EXISTS "vector";          -- pgvector embeddings
CREATE EXTENSION IF NOT EXISTS "timescaledb";     -- Time-series
```

---

## 3. Schéma Détaillé

### 3.1 Organisations et Utilisateurs

```sql
-- Organisations (multi-tenant root)
CREATE TABLE organisations (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            VARCHAR(255) NOT NULL,
  slug            VARCHAR(100) NOT NULL UNIQUE,
  template_type   VARCHAR(50) NOT NULL DEFAULT 'startup',  -- startup, agence, enterprise
  settings        JSONB NOT NULL DEFAULT '{}',
  logo_url        TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at     TIMESTAMPTZ
);

CREATE INDEX idx_organisations_slug ON organisations(slug);

-- Utilisateurs humains
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   TEXT,                          -- NULL si SSO-only
  name            VARCHAR(255) NOT NULL,
  avatar_url      TEXT,
  sso_provider    VARCHAR(50),                   -- google, microsoft, okta
  sso_external_id VARCHAR(255),
  email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_users_sso ON users(sso_provider, sso_external_id) WHERE sso_provider IS NOT NULL;

-- Membres d'organisation (pivot users ↔ organisations)
CREATE TABLE organisation_members (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            VARCHAR(50) NOT NULL DEFAULT 'member',  -- conseil, admin, member, viewer
  permissions     JSONB NOT NULL DEFAULT '{}',
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organisation_id, user_id)
);

CREATE INDEX idx_org_members_org ON organisation_members(organisation_id);
CREATE INDEX idx_org_members_user ON organisation_members(user_id);

-- Sessions
CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  ip_address      INET,
  user_agent      TEXT,
  expires_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);
```

### 3.2 Agents

```sql
-- Agents IA
CREATE TABLE agents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name            VARCHAR(255) NOT NULL,
  title           VARCHAR(255),                  -- ex: "Développeur Full-Stack"
  role            VARCHAR(50) NOT NULL DEFAULT 'ic',  -- ceo, cto, manager, ic
  icon            VARCHAR(10),                   -- Emoji
  status          VARCHAR(50) NOT NULL DEFAULT 'idle',  -- idle, running, paused, disabled
  reports_to      UUID REFERENCES agents(id) ON DELETE SET NULL,
  
  -- Configuration adaptateur
  adapter_type    VARCHAR(50) NOT NULL,          -- claude, codex, gemini, http
  adapter_config  JSONB NOT NULL DEFAULT '{}',
  
  -- Budget
  budget_monthly_cents  INTEGER NOT NULL DEFAULT 0,
  spent_monthly_cents   INTEGER NOT NULL DEFAULT 0,
  
  -- Pulse config
  pulse_config    JSONB NOT NULL DEFAULT '{"enabled": false, "intervalSec": 3600, "maxConcurrentRuns": 1}',
  
  -- Metadata
  capabilities_summary TEXT,
  last_pulse_at   TIMESTAMPTZ,
  pause_reason    TEXT,
  paused_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agents_org ON agents(organisation_id);
CREATE INDEX idx_agents_reports_to ON agents(reports_to);
CREATE INDEX idx_agents_status ON agents(organisation_id, status);

-- Chaîne de commandement (vue matérialisée pour requêtes rapides)
CREATE MATERIALIZED VIEW agent_hierarchy AS
  WITH RECURSIVE chain AS (
    SELECT id, organisation_id, name, role, reports_to, 0 AS depth,
           ARRAY[id] AS path
    FROM agents WHERE reports_to IS NULL
    UNION ALL
    SELECT a.id, a.organisation_id, a.name, a.role, a.reports_to,
           c.depth + 1, c.path || a.id
    FROM agents a JOIN chain c ON a.reports_to = c.id
  )
  SELECT * FROM chain;

CREATE UNIQUE INDEX idx_agent_hierarchy_id ON agent_hierarchy(id);
```

### 3.3 Missions

```sql
-- Missions (unité de travail)
CREATE TABLE missions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  identifier      VARCHAR(20) NOT NULL,          -- ex: "ORC-42"
  mission_number  INTEGER NOT NULL,
  
  -- Contenu
  title           VARCHAR(500) NOT NULL,
  description     TEXT,
  
  -- Statut et priorité
  status          VARCHAR(50) NOT NULL DEFAULT 'backlog',
    -- backlog, todo, in_progress, in_review, done, blocked, cancelled
  priority        VARCHAR(20) NOT NULL DEFAULT 'medium',
    -- critical, high, medium, low
  
  -- Relations
  parent_id       UUID REFERENCES missions(id) ON DELETE SET NULL,
  objectif_id     UUID REFERENCES objectifs(id) ON DELETE SET NULL,
  project_id      UUID REFERENCES projects(id) ON DELETE SET NULL,
  
  -- Assignation
  assignee_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  assignee_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  
  -- Checkout (prise en charge atomique)
  locked_by       UUID REFERENCES agents(id) ON DELETE SET NULL,
  locked_at       TIMESTAMPTZ,
  checkout_run_id UUID,
  
  -- Dates
  due_date        DATE,
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  
  -- Création
  created_by_agent_id UUID REFERENCES agents(id),
  created_by_user_id  UUID REFERENCES users(id),
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_missions_org ON missions(organisation_id);
CREATE INDEX idx_missions_status ON missions(organisation_id, status);
CREATE INDEX idx_missions_assignee_agent ON missions(assignee_agent_id) WHERE assignee_agent_id IS NOT NULL;
CREATE INDEX idx_missions_assignee_user ON missions(assignee_user_id) WHERE assignee_user_id IS NOT NULL;
CREATE INDEX idx_missions_parent ON missions(parent_id);
CREATE INDEX idx_missions_objectif ON missions(objectif_id);
CREATE INDEX idx_missions_project ON missions(project_id);
CREATE INDEX idx_missions_identifier ON missions(identifier);

-- Full-text search sur missions
CREATE INDEX idx_missions_fts ON missions
  USING GIN (to_tsvector('french', coalesce(title, '') || ' ' || coalesce(description, '')));

-- Séquence identifiant par organisation
CREATE TABLE mission_sequences (
  organisation_id UUID PRIMARY KEY REFERENCES organisations(id) ON DELETE CASCADE,
  prefix          VARCHAR(10) NOT NULL DEFAULT 'ORC',
  last_number     INTEGER NOT NULL DEFAULT 0
);

-- Labels
CREATE TABLE labels (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL,
  color           VARCHAR(7) NOT NULL DEFAULT '#868e96',
  UNIQUE(organisation_id, name)
);

-- Mission ↔ Labels (M:N)
CREATE TABLE mission_labels (
  mission_id      UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  label_id        UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (mission_id, label_id)
);

-- Dépendances entre missions
CREATE TABLE mission_dependencies (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id      UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  depends_on_id   UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  type            VARCHAR(20) NOT NULL DEFAULT 'finish_to_start',
    -- finish_to_start, start_to_start, finish_to_finish
  UNIQUE(mission_id, depends_on_id),
  CHECK (mission_id != depends_on_id)
);

-- Commentaires
CREATE TABLE mission_comments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id      UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  author_agent_id UUID REFERENCES agents(id),
  author_user_id  UUID REFERENCES users(id),
  body            TEXT NOT NULL,
  parent_id       UUID REFERENCES mission_comments(id) ON DELETE CASCADE,  -- Threading
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_comments_mission ON mission_comments(mission_id, created_at);

-- Documents de mission (plan, specs, etc.)
CREATE TABLE mission_documents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id      UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  key             VARCHAR(100) NOT NULL,         -- ex: 'plan', 'spec'
  title           VARCHAR(500) NOT NULL,
  format          VARCHAR(20) NOT NULL DEFAULT 'markdown',
  body            TEXT NOT NULL,
  revision_id     UUID NOT NULL DEFAULT uuid_generate_v4(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(mission_id, key)
);

-- Pièces jointes
CREATE TABLE mission_attachments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id      UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  filename        VARCHAR(500) NOT NULL,
  content_type    VARCHAR(255) NOT NULL,
  size_bytes      BIGINT NOT NULL,
  storage_path    TEXT NOT NULL,
  uploaded_by_agent_id UUID REFERENCES agents(id),
  uploaded_by_user_id  UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.4 Objectifs et Projets

```sql
-- Objectifs (goals stratégiques)
CREATE TABLE objectifs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  title           VARCHAR(500) NOT NULL,
  description     TEXT,
  status          VARCHAR(50) NOT NULL DEFAULT 'active',  -- active, completed, archived
  level           VARCHAR(50) NOT NULL DEFAULT 'team',    -- company, department, team
  parent_id       UUID REFERENCES objectifs(id) ON DELETE SET NULL,
  target_date     DATE,
  progress        REAL NOT NULL DEFAULT 0,       -- 0.0 à 1.0
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_objectifs_org ON objectifs(organisation_id);

-- Projets
CREATE TABLE projects (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  status          VARCHAR(50) NOT NULL DEFAULT 'planned',  -- planned, active, completed, archived
  target_date     DATE,
  settings        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_projects_org ON projects(organisation_id);

-- Workspaces de projet
CREATE TABLE project_workspaces (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  cwd             TEXT,              -- Chemin local
  repo_url        TEXT,              -- URL repo distant
  branch          VARCHAR(255),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.5 Pulses (Exécution)

```sql
-- Runs de Pulse
CREATE TABLE pulse_runs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  agent_id        UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  mission_id      UUID REFERENCES missions(id) ON DELETE SET NULL,
  
  -- Exécution
  trigger         VARCHAR(50) NOT NULL,          -- schedule, event, mention, webhook, manual
  status          VARCHAR(50) NOT NULL DEFAULT 'pending',
    -- pending, running, completed, failed, cancelled, timeout
  
  -- Métriques
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  duration_ms     INTEGER,
  tokens_input    INTEGER DEFAULT 0,
  tokens_output   INTEGER DEFAULT 0,
  cost_cents      INTEGER DEFAULT 0,
  turns           INTEGER DEFAULT 0,
  
  -- Metadata
  error_message   TEXT,
  metadata        JSONB DEFAULT '{}',
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pulse_runs_agent ON pulse_runs(agent_id, created_at DESC);
CREATE INDEX idx_pulse_runs_org ON pulse_runs(organisation_id, created_at DESC);
CREATE INDEX idx_pulse_runs_mission ON pulse_runs(mission_id);
CREATE INDEX idx_pulse_runs_status ON pulse_runs(status) WHERE status IN ('pending', 'running');

-- Logs de Pulse (append-only)
CREATE TABLE pulse_run_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id          UUID NOT NULL REFERENCES pulse_runs(id) ON DELETE CASCADE,
  level           VARCHAR(20) NOT NULL DEFAULT 'info',  -- debug, info, warn, error
  message         TEXT NOT NULL,
  metadata        JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pulse_logs_run ON pulse_run_logs(run_id, created_at);
```

### 3.6 Métriques (TimescaleDB)

```sql
-- Métriques time-series (hypertable TimescaleDB)
CREATE TABLE metrics (
  time            TIMESTAMPTZ NOT NULL,
  organisation_id UUID NOT NULL,
  metric_name     VARCHAR(100) NOT NULL,
  agent_id        UUID,
  mission_id      UUID,
  value           DOUBLE PRECISION NOT NULL,
  tags            JSONB DEFAULT '{}'
);

SELECT create_hypertable('metrics', 'time');

CREATE INDEX idx_metrics_org_name ON metrics(organisation_id, metric_name, time DESC);
CREATE INDEX idx_metrics_agent ON metrics(agent_id, metric_name, time DESC) WHERE agent_id IS NOT NULL;

-- Métriques pré-calculées
-- Exemples: mission_completion_time, agent_throughput_daily, cost_daily, velocity_weekly

-- Agrégations continues (TimescaleDB)
CREATE MATERIALIZED VIEW metrics_hourly
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 hour', time) AS bucket,
  organisation_id,
  metric_name,
  agent_id,
  AVG(value) AS avg_value,
  SUM(value) AS sum_value,
  COUNT(*) AS count,
  MIN(value) AS min_value,
  MAX(value) AS max_value
FROM metrics
GROUP BY bucket, organisation_id, metric_name, agent_id;

CREATE MATERIALIZED VIEW metrics_daily
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 day', time) AS bucket,
  organisation_id,
  metric_name,
  agent_id,
  AVG(value) AS avg_value,
  SUM(value) AS sum_value,
  COUNT(*) AS count
FROM metrics
GROUP BY bucket, organisation_id, metric_name, agent_id;
```

### 3.7 Notifications

```sql
-- Notifications
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  recipient_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  recipient_agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  
  type            VARCHAR(100) NOT NULL,         -- mission.assigned, pulse.completed, budget.warning, etc.
  title           VARCHAR(500) NOT NULL,
  body            TEXT,
  data            JSONB DEFAULT '{}',            -- Données contextuelles (mission_id, agent_id, etc.)
  
  -- Delivery status
  read_at         TIMESTAMPTZ,
  channels_sent   JSONB DEFAULT '[]',            -- ["in_app", "email", "slack"]
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(recipient_user_id, created_at DESC)
  WHERE recipient_user_id IS NOT NULL;
CREATE INDEX idx_notifications_unread ON notifications(recipient_user_id, read_at)
  WHERE read_at IS NULL;

-- Préférences de notification
CREATE TABLE notification_preferences (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  channel         VARCHAR(50) NOT NULL,          -- in_app, email, slack, discord, push
  event_type      VARCHAR(100) NOT NULL,         -- '*' pour tous, ou type spécifique
  enabled         BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE(user_id, organisation_id, channel, event_type)
);
```

### 3.8 Capacités et Knowledge Base

```sql
-- Capacités (skills installables)
CREATE TABLE capacites (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name            VARCHAR(255) NOT NULL,
  slug            VARCHAR(100) NOT NULL,
  description     TEXT,
  version         VARCHAR(50) NOT NULL DEFAULT '1.0.0',
  type            VARCHAR(50) NOT NULL DEFAULT 'custom',  -- builtin, custom, marketplace
  config_schema   JSONB,                         -- JSON Schema pour la config
  source_url      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organisation_id, slug)
);

-- Agent ↔ Capacités (M:N)
CREATE TABLE agent_capacites (
  agent_id        UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  capacite_id     UUID NOT NULL REFERENCES capacites(id) ON DELETE CASCADE,
  config          JSONB DEFAULT '{}',
  installed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (agent_id, capacite_id)
);

-- Knowledge Base documents
CREATE TABLE knowledge_documents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  title           VARCHAR(500) NOT NULL,
  body            TEXT NOT NULL,
  format          VARCHAR(20) NOT NULL DEFAULT 'markdown',
  category        VARCHAR(100),
  tags            TEXT[] DEFAULT '{}',
  embedding       vector(1536),                  -- pgvector pour recherche sémantique
  created_by_agent_id UUID REFERENCES agents(id),
  created_by_user_id  UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_knowledge_org ON knowledge_documents(organisation_id);
CREATE INDEX idx_knowledge_embedding ON knowledge_documents USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX idx_knowledge_fts ON knowledge_documents
  USING GIN (to_tsvector('french', coalesce(title, '') || ' ' || coalesce(body, '')));
```

### 3.9 Audit Trail

```sql
-- Audit trail immutable
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL,
  actor_agent_id  UUID,
  actor_user_id   UUID,
  action          VARCHAR(100) NOT NULL,         -- mission.created, agent.checkout, pulse.started
  resource_type   VARCHAR(50) NOT NULL,          -- mission, agent, organisation, pulse_run
  resource_id     UUID NOT NULL,
  changes         JSONB,                         -- { field: { old: x, new: y } }
  metadata        JSONB DEFAULT '{}',
  ip_address      INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_org ON audit_logs(organisation_id, created_at DESC);
CREATE INDEX idx_audit_resource ON audit_logs(resource_type, resource_id, created_at DESC);
CREATE INDEX idx_audit_actor_agent ON audit_logs(actor_agent_id, created_at DESC) WHERE actor_agent_id IS NOT NULL;
CREATE INDEX idx_audit_actor_user ON audit_logs(actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;

-- Politique de rétention (configurable par org)
-- Default: 90 jours, Enterprise: 365+ jours
```

### 3.10 Gouvernance

```sql
-- Rôles personnalisés
CREATE TABLE custom_roles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL,
  permissions     JSONB NOT NULL DEFAULT '[]',   -- Liste de permissions
  inherits_from   UUID REFERENCES custom_roles(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organisation_id, name)
);

-- Approbations
CREATE TABLE approvals (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  type            VARCHAR(100) NOT NULL,         -- agent.create, mission.escalate, budget.increase
  status          VARCHAR(50) NOT NULL DEFAULT 'pending',  -- pending, approved, rejected, expired
  requester_agent_id UUID REFERENCES agents(id),
  requester_user_id  UUID REFERENCES users(id),
  reviewer_user_id   UUID REFERENCES users(id),
  data            JSONB NOT NULL DEFAULT '{}',
  decision_reason TEXT,
  decided_at      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_approvals_org ON approvals(organisation_id, status);
```

---

## 4. Conventions Drizzle ORM

```typescript
// packages/db/src/schema/organisations.ts
import { pgTable, uuid, varchar, timestamp, jsonb } from 'drizzle-orm/pg-core';

export const organisations = pgTable('organisations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  templateType: varchar('template_type', { length: 50 }).notNull().default('startup'),
  settings: jsonb('settings').notNull().default({}),
  logoUrl: varchar('logo_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});
```

---

## 5. Migrations

- Outil: `drizzle-kit` pour génération et application des migrations
- Naming: `NNNN_description.sql` (ex: `0001_initial_schema.sql`)
- Politique: toutes les migrations sont forward-only, pas de rollback automatique
- Environnement dev: PGlite avec migrations appliquées au démarrage
- CI: validation des migrations dans le pipeline

---

## 6. Politique de Rétention

| Données | Rétention | Justification |
|---------|-----------|---------------|
| Missions actives | Illimitée | Données métier core |
| Missions done/cancelled | 2 ans | Historique et analytics |
| Pulse runs | 90 jours (détail), 1 an (agrégé) | Coûts stockage |
| Pulse logs | 30 jours | Volume élevé |
| Métriques brutes | 30 jours | Agrégées en hourly/daily |
| Métriques agrégées | 2 ans | Analytics long terme |
| Audit logs | 90j (standard), 365j (enterprise) | Compliance |
| Sessions expirées | 7 jours post-expiration | Nettoyage |
| Notifications lues | 90 jours | UX propre |
