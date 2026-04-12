import { eq } from 'drizzle-orm';
import { createDatabase, closeDatabase } from '../client';
import {
  organisations,
  users,
  organisationMembers,
  agents,
  objectifs,
  projects,
  missions,
  missionSequences,
  capacites,
  agentCapacites,
  customRoles,
} from '../schema/index';

interface AgentSeed {
  name: string;
  title: string;
  role: string;
  icon: string;
  reportsToKey?: string;
  capabilitiesSummary: string;
}

interface TemplateDef {
  name: string;
  slug: string;
  templateType: string;
  agents: Record<string, AgentSeed>;
  roles: { name: string; permissions: string[] }[];
}

const templates: TemplateDef[] = [
  {
    name: 'Startup Demo',
    slug: 'startup-demo',
    templateType: 'startup',
    agents: {
      pdg: { name: 'PDG', title: 'Président Directeur Général', role: 'ceo', icon: '👔', capabilitiesSummary: 'Stratégie, décisions, coordination générale' },
      cto: { name: 'CTO', title: 'Directeur Technique', role: 'cto', icon: '🔧', reportsToKey: 'pdg', capabilitiesSummary: 'Architecture, choix techniques, revue de code' },
      dev: { name: 'Dev Full-Stack', title: 'Développeur Full-Stack', role: 'ic', icon: '💻', reportsToKey: 'cto', capabilitiesSummary: 'Frontend React, Backend Node.js, API REST' },
      dba: { name: 'DBA', title: 'Ingénieur Base de Données', role: 'ic', icon: '🗄️', reportsToKey: 'cto', capabilitiesSummary: 'PostgreSQL, schémas, migrations, optimisation' },
    },
    roles: [
      { name: 'conseil', permissions: ['org:read', 'org:write', 'agent:manage', 'mission:manage', 'approval:decide'] },
      { name: 'manager', permissions: ['org:read', 'agent:read', 'mission:manage', 'mission:assign'] },
      { name: 'contributeur', permissions: ['org:read', 'agent:read', 'mission:read', 'mission:update_own'] },
    ],
  },
  {
    name: 'Agence Digitale',
    slug: 'agence-demo',
    templateType: 'agence',
    agents: {
      pdg: { name: 'PDG', title: 'Président Directeur Général', role: 'ceo', icon: '👔', capabilitiesSummary: 'Direction générale, stratégie commerciale' },
      dg: { name: 'Directeur Général', title: 'Directeur Général', role: 'cto', icon: '📋', reportsToKey: 'pdg', capabilitiesSummary: 'Coordination opérationnelle, gestion équipes' },
      da: { name: 'Directeur Artistique', title: 'Directeur Artistique', role: 'ic', icon: '🎨', reportsToKey: 'dg', capabilitiesSummary: 'Direction créative, identité visuelle, UX' },
      cto: { name: 'CTO', title: 'Directeur Technique', role: 'cto', icon: '🔧', reportsToKey: 'dg', capabilitiesSummary: 'Architecture technique, stack, DevOps' },
      fe1: { name: 'Dev Frontend Senior', title: 'Développeur React Senior', role: 'ic', icon: '🖥️', reportsToKey: 'cto', capabilitiesSummary: 'React, TypeScript, design system' },
      fe2: { name: 'Dev Frontend Junior', title: 'Développeur React Junior', role: 'ic', icon: '🌐', reportsToKey: 'cto', capabilitiesSummary: 'Intégration, composants UI, tests' },
      be1: { name: 'Dev Backend Senior', title: 'Développeur Node.js Senior', role: 'ic', icon: '⚙️', reportsToKey: 'cto', capabilitiesSummary: 'API REST, microservices, performance' },
      be2: { name: 'Dev Backend Junior', title: 'Développeur Node.js Junior', role: 'ic', icon: '🔩', reportsToKey: 'cto', capabilitiesSummary: 'CRUD, validation, tests unitaires' },
      dba: { name: 'DBA', title: 'Ingénieur Base de Données', role: 'ic', icon: '🗄️', reportsToKey: 'cto', capabilitiesSummary: 'PostgreSQL, schémas, requêtes, migrations' },
      devops: { name: 'DevOps', title: 'Ingénieur DevOps', role: 'ic', icon: '🚀', reportsToKey: 'cto', capabilitiesSummary: 'CI/CD, Docker, monitoring, déploiement' },
    },
    roles: [
      { name: 'conseil', permissions: ['org:read', 'org:write', 'agent:manage', 'mission:manage', 'approval:decide'] },
      { name: 'directeur', permissions: ['org:read', 'agent:read', 'agent:assign', 'mission:manage', 'mission:assign', 'objectif:manage'] },
      { name: 'manager', permissions: ['org:read', 'agent:read', 'mission:manage', 'mission:assign'] },
      { name: 'contributeur', permissions: ['org:read', 'agent:read', 'mission:read', 'mission:update_own'] },
    ],
  },
  {
    name: 'Enterprise Corp',
    slug: 'enterprise-demo',
    templateType: 'enterprise',
    agents: {
      pdg: { name: 'PDG', title: 'Président Directeur Général', role: 'ceo', icon: '👔', capabilitiesSummary: 'Stratégie globale, gouvernance, vision' },
      coo: { name: 'COO', title: 'Directeur des Opérations', role: 'cto', icon: '📊', reportsToKey: 'pdg', capabilitiesSummary: 'Opérations, processus, coordination inter-équipes' },
      cto: { name: 'CTO', title: 'Directeur Technique', role: 'cto', icon: '🔧', reportsToKey: 'pdg', capabilitiesSummary: 'Architecture, R&D, standards techniques' },
      cpo: { name: 'CPO', title: 'Directeur Produit', role: 'cto', icon: '📦', reportsToKey: 'pdg', capabilitiesSummary: 'Roadmap produit, priorisation, UX research' },
      archfe: { name: 'Architecte Frontend', title: 'Architecte Frontend', role: 'ic', icon: '🏛️', reportsToKey: 'cto', capabilitiesSummary: 'Architecture React, design system, performance' },
      archbe: { name: 'Architecte Backend', title: 'Architecte Backend', role: 'ic', icon: '🏗️', reportsToKey: 'cto', capabilitiesSummary: 'Architecture API, microservices, patterns' },
      fe1: { name: 'Dev Frontend 1', title: 'Développeur React Senior', role: 'ic', icon: '🖥️', reportsToKey: 'archfe', capabilitiesSummary: 'React, TypeScript, composants complexes' },
      fe2: { name: 'Dev Frontend 2', title: 'Développeur React', role: 'ic', icon: '🌐', reportsToKey: 'archfe', capabilitiesSummary: 'Intégration, responsive, accessibilité' },
      fe3: { name: 'Dev Frontend 3', title: 'Développeur UI', role: 'ic', icon: '🎨', reportsToKey: 'archfe', capabilitiesSummary: 'Design system, Storybook, CSS-in-JS' },
      be1: { name: 'Dev Backend 1', title: 'Développeur Node.js Senior', role: 'ic', icon: '⚙️', reportsToKey: 'archbe', capabilitiesSummary: 'API REST, GraphQL, authentication' },
      be2: { name: 'Dev Backend 2', title: 'Développeur Node.js', role: 'ic', icon: '🔩', reportsToKey: 'archbe', capabilitiesSummary: 'Services métier, intégrations externes' },
      be3: { name: 'Dev Backend 3', title: 'Développeur Node.js', role: 'ic', icon: '🔗', reportsToKey: 'archbe', capabilitiesSummary: 'Workers, queues, traitement asynchrone' },
      dba: { name: 'DBA Senior', title: 'Ingénieur BDD Senior', role: 'ic', icon: '🗄️', reportsToKey: 'cto', capabilitiesSummary: 'PostgreSQL, optimisation, réplication, backup' },
      dba2: { name: 'DBA Junior', title: 'Ingénieur BDD', role: 'ic', icon: '💾', reportsToKey: 'dba', capabilitiesSummary: 'Migrations, seeds, requêtes, monitoring' },
      devops: { name: 'DevOps Lead', title: 'Lead DevOps', role: 'ic', icon: '🚀', reportsToKey: 'cto', capabilitiesSummary: 'CI/CD, infrastructure, Kubernetes, monitoring' },
      devops2: { name: 'DevOps Engineer', title: 'Ingénieur DevOps', role: 'ic', icon: '☁️', reportsToKey: 'devops', capabilitiesSummary: 'Docker, pipelines, alerting, logs' },
      pm: { name: 'Product Manager', title: 'Chef de Produit', role: 'ic', icon: '📝', reportsToKey: 'cpo', capabilitiesSummary: 'User stories, specs, suivi roadmap' },
      qa: { name: 'QA Engineer', title: 'Ingénieur Qualité', role: 'ic', icon: '🧪', reportsToKey: 'coo', capabilitiesSummary: 'Tests E2E, stratégie qualité, automatisation' },
    },
    roles: [
      { name: 'conseil', permissions: ['org:read', 'org:write', 'agent:manage', 'mission:manage', 'approval:decide', 'governance:manage'] },
      { name: 'directeur', permissions: ['org:read', 'agent:read', 'agent:assign', 'mission:manage', 'mission:assign', 'objectif:manage', 'budget:read'] },
      { name: 'architecte', permissions: ['org:read', 'agent:read', 'mission:manage', 'mission:assign', 'project:manage'] },
      { name: 'manager', permissions: ['org:read', 'agent:read', 'mission:manage', 'mission:assign'] },
      { name: 'contributeur', permissions: ['org:read', 'agent:read', 'mission:read', 'mission:update_own'] },
      { name: 'observateur', permissions: ['org:read', 'agent:read', 'mission:read'] },
    ],
  },
];

async function seedTemplate(db: ReturnType<typeof createDatabase>, template: TemplateDef) {
  console.log(`\n--- Template: ${template.name} (${template.templateType}) ---`);

  const [org] = await db.insert(organisations).values({
    name: template.name,
    slug: template.slug,
    templateType: template.templateType,
    settings: { theme: 'default', locale: 'fr' },
  }).returning();
  console.log(`  Organisation: ${org.name} (${org.id})`);

  const [admin] = await db.insert(users).values({
    email: `admin@${template.slug}.orchestrix.dev`,
    name: `Admin ${template.name}`,
    emailVerified: true,
  }).returning();

  await db.insert(organisationMembers).values({
    organisationId: org.id,
    userId: admin.id,
    role: 'conseil',
  });
  console.log(`  User: ${admin.name}`);

  for (const role of template.roles) {
    await db.insert(customRoles).values({
      organisationId: org.id,
      name: role.name,
      permissions: role.permissions,
    });
  }
  console.log(`  Roles: ${template.roles.length} created`);

  const agentMap: Record<string, string> = {};
  const agentEntries = Object.entries(template.agents);

  for (const [key, a] of agentEntries) {
    const [inserted] = await db.insert(agents).values({
      organisationId: org.id,
      name: a.name,
      title: a.title,
      role: a.role,
      icon: a.icon,
      adapterType: 'claude',
      status: 'idle',
      capabilitiesSummary: a.capabilitiesSummary,
      reportsTo: a.reportsToKey ? agentMap[a.reportsToKey] : null,
    }).returning();
    agentMap[key] = inserted.id;
  }
  console.log(`  Agents: ${agentEntries.length} created`);

  const [cap] = await db.insert(capacites).values({
    organisationId: org.id,
    name: 'Gestion PostgreSQL',
    slug: 'postgresql',
    description: 'Création et gestion de schémas PostgreSQL',
    type: 'builtin',
  }).returning();

  if (agentMap['dba']) {
    await db.insert(agentCapacites).values({
      agentId: agentMap['dba'],
      capaciteId: cap.id,
    });
  }
  console.log(`  Capacité: ${cap.name}`);

  const [objectif] = await db.insert(objectifs).values({
    organisationId: org.id,
    title: `Lancer la v1 - ${template.name}`,
    description: 'Livrer la première version fonctionnelle de la plateforme',
    status: 'active',
    level: 'company',
    progress: 0,
  }).returning();

  const [project] = await db.insert(projects).values({
    organisationId: org.id,
    name: 'Orchestrix Platform',
    description: "Plateforme de gestion d'agents IA",
    status: 'active',
  }).returning();

  await db.insert(missionSequences).values({
    organisationId: org.id,
    prefix: 'ORC',
    lastNumber: 2,
  });

  const firstAgentId = agentMap[agentEntries[1]?.[0] ?? agentEntries[0][0]];
  const missionData = [
    { title: 'Configurer infrastructure de base', status: 'done', priority: 'critical', number: 1 },
    { title: 'Implémenter le noyau organisationnel', status: 'in_progress', priority: 'critical', number: 2 },
  ];

  for (const m of missionData) {
    await db.insert(missions).values({
      organisationId: org.id,
      identifier: `ORC-${m.number}`,
      missionNumber: m.number,
      title: m.title,
      status: m.status,
      priority: m.priority,
      objectifId: objectif.id,
      projectId: project.id,
      assigneeAgentId: firstAgentId,
    });
  }
  console.log(`  Missions: ${missionData.length} created`);

  return org;
}

async function seed() {
  console.log('Seeding Orchestrix database with 3 templates...');
  const db = createDatabase();

  for (const template of templates) {
    await seedTemplate(db, template);
  }

  console.log('\nSeed complete! Created 3 organisation templates.');
  await closeDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
