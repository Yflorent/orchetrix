-- ASM-299: Audit trail enrichment + permission catalog seed.
-- Governance/RBAC/vault tables land via 0011_approvals_engine and 0011_security_vault_sso.
-- This migration adds the cross-cutting audit fields and baseline permission catalog.

ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "severity" varchar(20) DEFAULT 'info' NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "request_id" uuid;--> statement-breakpoint
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "user_agent" text;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_severity"
  ON "audit_logs" ("organisation_id", "severity", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_request"
  ON "audit_logs" ("request_id");--> statement-breakpoint

-- Seed baseline permission catalog (idempotent, global, no FK).
INSERT INTO "permissions" ("key", "resource", "action", "description") VALUES
  ('org:read',          'org',        'read',        'Lire les informations de l''organisation'),
  ('org:write',         'org',        'write',       'Modifier l''organisation'),
  ('org:manage',        'org',        'manage',      'Administration complete de l''organisation'),
  ('agent:read',        'agent',      'read',        'Voir les agents'),
  ('agent:manage',      'agent',      'manage',      'Creer, modifier, supprimer des agents'),
  ('agent:assign',      'agent',      'assign',      'Assigner des missions a des agents'),
  ('mission:read',      'mission',    'read',        'Lire les missions'),
  ('mission:manage',    'mission',    'manage',      'Creer, modifier, supprimer des missions'),
  ('mission:assign',    'mission',    'assign',      'Assigner des missions'),
  ('mission:update_own','mission',    'update_own',  'Modifier ses propres missions'),
  ('project:manage',    'project',    'manage',      'Gerer les projets'),
  ('objectif:manage',   'objectif',   'manage',      'Gerer les objectifs'),
  ('approval:decide',   'approval',   'decide',      'Approuver ou rejeter des demandes'),
  ('approval:request',  'approval',   'request',     'Creer des demandes d''approbation'),
  ('budget:read',       'budget',     'read',        'Consulter les budgets'),
  ('budget:manage',     'budget',     'manage',      'Gerer les budgets'),
  ('governance:manage', 'governance', 'manage',      'Gerer la gouvernance et les politiques'),
  ('secret:read',       'secret',     'read',        'Lire des secrets du coffre'),
  ('secret:write',      'secret',     'write',       'Creer et modifier des secrets'),
  ('secret:manage',     'secret',     'manage',      'Administration complete du coffre'),
  ('audit:read',        'audit',      'read',        'Consulter le journal d''audit')
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
