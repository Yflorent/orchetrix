import { inArray } from 'drizzle-orm';
import { randomBytes, createCipheriv } from 'node:crypto';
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
  labels,
  missionLabels,
  missionComments,
  missionDependencies,
  capacites,
  capaciteVersions,
  agentCapacites,
  marketplaceListings,
  marketplaceRatings,
  marketplaceInstallations,
  customRoles,
  permissions,
  rolePermissions,
  approvalPolicies,
  vaultKeys,
  knowledgeDocuments,
  knowledgeChunks,
  knowledgeTags,
  knowledgeDocumentTags,
  knowledgeShares,
} from '../schema/index';

const PERMISSION_CATALOG: { key: string; resource: string; action: string; description: string }[] = [
  { key: 'org:read',           resource: 'org',        action: 'read',       description: "Lire les informations de l'organisation" },
  { key: 'org:write',          resource: 'org',        action: 'write',      description: "Modifier l'organisation" },
  { key: 'org:manage',         resource: 'org',        action: 'manage',     description: "Administration complete de l'organisation" },
  { key: 'agent:read',         resource: 'agent',      action: 'read',       description: 'Voir les agents' },
  { key: 'agent:manage',       resource: 'agent',      action: 'manage',     description: 'Creer, modifier, supprimer des agents' },
  { key: 'agent:assign',       resource: 'agent',      action: 'assign',     description: 'Assigner des missions a des agents' },
  { key: 'mission:read',       resource: 'mission',    action: 'read',       description: 'Lire les missions' },
  { key: 'mission:manage',     resource: 'mission',    action: 'manage',     description: 'Creer, modifier, supprimer des missions' },
  { key: 'mission:assign',     resource: 'mission',    action: 'assign',     description: 'Assigner des missions' },
  { key: 'mission:update_own', resource: 'mission',    action: 'update_own', description: 'Modifier ses propres missions' },
  { key: 'project:manage',     resource: 'project',    action: 'manage',     description: 'Gerer les projets' },
  { key: 'objectif:manage',    resource: 'objectif',   action: 'manage',     description: 'Gerer les objectifs' },
  { key: 'approval:decide',    resource: 'approval',   action: 'decide',     description: 'Approuver ou rejeter des demandes' },
  { key: 'approval:request',   resource: 'approval',   action: 'request',    description: "Creer des demandes d'approbation" },
  { key: 'budget:read',        resource: 'budget',     action: 'read',       description: 'Consulter les budgets' },
  { key: 'budget:manage',      resource: 'budget',     action: 'manage',     description: 'Gerer les budgets' },
  { key: 'governance:manage',  resource: 'governance', action: 'manage',     description: 'Gerer la gouvernance et les politiques' },
  { key: 'secret:read',        resource: 'secret',     action: 'read',       description: 'Lire des secrets du coffre' },
  { key: 'secret:write',       resource: 'secret',     action: 'write',      description: 'Creer et modifier des secrets' },
  { key: 'secret:manage',      resource: 'secret',     action: 'manage',     description: 'Administration complete du coffre' },
  { key: 'audit:read',         resource: 'audit',      action: 'read',       description: "Consulter le journal d'audit" },
];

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

  const permissionRows = await db
    .select({ id: permissions.id, key: permissions.key })
    .from(permissions)
    .where(inArray(permissions.key, Array.from(new Set(template.roles.flatMap((r) => r.permissions)))));
  const permissionIdByKey = new Map(permissionRows.map((p) => [p.key, p.id]));

  for (const role of template.roles) {
    const [createdRole] = await db.insert(customRoles).values({
      organisationId: org.id,
      name: role.name,
      permissions: role.permissions,
      isSystem: true,
    }).returning();

    const rolePermValues = role.permissions
      .map((key) => permissionIdByKey.get(key))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({ roleId: createdRole.id, permissionId }));

    if (rolePermValues.length > 0) {
      await db.insert(rolePermissions).values(rolePermValues);
    }
  }
  console.log(`  Roles: ${template.roles.length} created (wired to permission catalog)`);

  if (template.templateType === 'enterprise') {
    await db.insert(approvalPolicies).values({
      organisationId: org.id,
      type: 'budget_increase',
      name: 'Augmentation budget > 5000 EUR',
      description: 'Approbation a deux niveaux: directeur puis conseil',
      slaHours: 48,
      steps: [
        { order: 1, name: 'Revue directeur', strategy: 'any', requiredCount: 1, requiredRoleName: 'directeur' },
        { order: 2, name: 'Validation conseil', strategy: 'any', requiredCount: 1, requiredRoleName: 'conseil' },
      ],
    });
    console.log(`  Approval policy: budget_increase (2 steps)`);
  }

  const wrapIv = randomBytes(12);
  const wrapKey = randomBytes(32);
  const cipher = createCipheriv('aes-256-gcm', wrapKey, wrapIv);
  const placeholderDek = randomBytes(32);
  const wrapped = Buffer.concat([cipher.update(placeholderDek), cipher.final()]);
  const wrapTag = cipher.getAuthTag();
  await db.insert(vaultKeys).values({
    organisationId: org.id,
    version: 1,
    status: 'active',
    wrappedKey: wrapped.toString('base64'),
    wrapIv: wrapIv.toString('base64'),
    wrapTag: wrapTag.toString('base64'),
  });
  console.log(`  Vault key v1 provisioned`);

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

  const [capV1] = await db.insert(capaciteVersions).values({
    capaciteId: cap.id,
    version: '1.0.0',
    major: 1,
    minor: 0,
    patch: 0,
    changelog: 'Version initiale: gestion schemas, migrations, indexes.',
    status: 'published',
    publishedAt: new Date(),
    metadata: { minPgVersion: '15', drizzleCompat: true },
  }).returning();

  const [capReact] = await db.insert(capacites).values({
    organisationId: org.id,
    name: 'Développement React',
    slug: 'react-dev',
    description: 'Composants React, hooks, state management, testing',
    type: 'builtin',
    category: 'frontend',
    icon: '⚛️',
    isPublic: true,
  }).returning();

  await db.insert(capaciteVersions).values({
    capaciteId: capReact.id,
    version: '1.0.0',
    major: 1,
    minor: 0,
    patch: 0,
    changelog: 'Version initiale: composants, hooks, tests.',
    status: 'published',
    publishedAt: new Date(),
  });

  const [capApi] = await db.insert(capacites).values({
    organisationId: org.id,
    name: 'API REST Express',
    slug: 'api-rest-express',
    description: 'Endpoints REST, middleware, validation Zod, error handling',
    type: 'builtin',
    category: 'backend',
    icon: '🔌',
    isPublic: true,
  }).returning();

  await db.insert(capaciteVersions).values({
    capaciteId: capApi.id,
    version: '1.0.0',
    major: 1,
    minor: 0,
    patch: 0,
    changelog: 'Version initiale: CRUD, middleware, validation.',
    status: 'published',
    publishedAt: new Date(),
  });

  const [listing1] = await db.insert(marketplaceListings).values({
    capaciteId: cap.id,
    organisationId: org.id,
    title: 'Gestion PostgreSQL Avancée',
    shortDescription: 'Schemas, migrations, optimisation et monitoring PostgreSQL',
    longDescription: 'Capacité complète de gestion PostgreSQL incluant la création de schémas, les migrations automatisées, l\'optimisation d\'indexes et le monitoring de performance.',
    category: 'database',
    tags: ['postgresql', 'database', 'sql', 'migrations'],
    icon: '🗄️',
    pricingModel: 'free',
    status: 'published',
    publishedAt: new Date(),
    installCount: 12,
    avgRating: 4,
    ratingCount: 3,
  }).returning();

  const [listing2] = await db.insert(marketplaceListings).values({
    capaciteId: capReact.id,
    organisationId: org.id,
    title: 'React Development Kit',
    shortDescription: 'Composants, hooks et patterns React modernes',
    longDescription: 'Kit complet de développement React incluant composants réutilisables, hooks personnalisés, state management et stratégies de test.',
    category: 'frontend',
    tags: ['react', 'typescript', 'frontend', 'components'],
    icon: '⚛️',
    pricingModel: 'free',
    status: 'published',
    publishedAt: new Date(),
    installCount: 25,
    avgRating: 5,
    ratingCount: 8,
  }).returning();

  await db.insert(marketplaceRatings).values([
    {
      listingId: listing1.id,
      organisationId: org.id,
      rating: 4,
      title: 'Très utile pour les migrations',
      review: 'Capacité solide pour gérer les schémas et migrations PostgreSQL.',
    },
    {
      listingId: listing2.id,
      organisationId: org.id,
      rating: 5,
      title: 'Indispensable',
      review: 'Les hooks et composants fournis accélèrent considérablement le développement.',
    },
  ]);

  await db.insert(marketplaceInstallations).values({
    listingId: listing1.id,
    capaciteId: cap.id,
    organisationId: org.id,
    versionId: capV1.id,
    status: 'active',
    autoUpdate: true,
  });

  if (agentMap['dba']) {
    await db.insert(agentCapacites).values({
      agentId: agentMap['dba'],
      capaciteId: cap.id,
      versionId: capV1.id,
    });
  }
  console.log(`  Capacités: ${cap.name}, ${capReact.name}, ${capApi.name}`);
  console.log(`  Marketplace: 2 listings, 2 ratings, 1 installation`);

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

  const insertedMissions: { id: string; number: number }[] = [];
  for (const m of missionData) {
    const [inserted] = await db.insert(missions).values({
      organisationId: org.id,
      identifier: `ORC-${m.number}`,
      missionNumber: m.number,
      title: m.title,
      description: `Description détaillée pour: ${m.title}`,
      status: m.status,
      priority: m.priority,
      objectifId: objectif.id,
      projectId: project.id,
      assigneeAgentId: firstAgentId,
    }).returning();
    insertedMissions.push({ id: inserted.id, number: m.number });
  }
  console.log(`  Missions: ${missionData.length} created`);

  const labelData = [
    { name: 'bug', color: '#e03131' },
    { name: 'feature', color: '#1971c2' },
    { name: 'infra', color: '#2f9e44' },
  ];
  const insertedLabels: string[] = [];
  for (const l of labelData) {
    const [inserted] = await db.insert(labels).values({
      organisationId: org.id,
      name: l.name,
      color: l.color,
    }).returning();
    insertedLabels.push(inserted.id);
  }
  console.log(`  Labels: ${labelData.length} created`);

  if (insertedMissions.length >= 2 && insertedLabels.length >= 2) {
    await db.insert(missionLabels).values([
      { missionId: insertedMissions[0].id, labelId: insertedLabels[2] },
      { missionId: insertedMissions[1].id, labelId: insertedLabels[1] },
    ]);

    await db.insert(missionDependencies).values({
      missionId: insertedMissions[1].id,
      dependsOnId: insertedMissions[0].id,
      type: 'finish_to_start',
    });

    await db.insert(missionComments).values([
      {
        missionId: insertedMissions[0].id,
        authorAgentId: firstAgentId,
        body: 'Infrastructure de base configurée et validée.',
      },
      {
        missionId: insertedMissions[1].id,
        authorAgentId: firstAgentId,
        body: 'Travail en cours sur le noyau organisationnel.',
      },
    ]);
    console.log(`  Labels, dependencies, and comments linked`);
  }

  const [kbTag1] = await db.insert(knowledgeTags).values({
    organisationId: org.id,
    name: 'Architecture',
    slug: 'architecture',
    color: '#6366f1',
    description: 'Documents relatifs à l\'architecture technique',
  }).returning();

  const [kbTag2] = await db.insert(knowledgeTags).values({
    organisationId: org.id,
    name: 'Onboarding',
    slug: 'onboarding',
    color: '#059669',
    description: 'Guides d\'onboarding et documentation interne',
  }).returning();

  const [kbDoc] = await db.insert(knowledgeDocuments).values({
    organisationId: org.id,
    title: 'Guide d\'Architecture Orchestrix',
    slug: 'guide-architecture',
    sourceType: 'manual',
    content: 'Ce document décrit l\'architecture globale de la plateforme Orchestrix, incluant le monorepo, les packages, et les conventions.',
    summary: 'Architecture technique de la plateforme Orchestrix.',
    language: 'fr',
    embeddingModel: 'text-embedding-3-small',
    status: 'indexed',
    indexedAt: new Date(),
    chunkCount: 2,
    createdByUserId: admin.id,
  }).returning();

  await db.insert(knowledgeChunks).values([
    {
      documentId: kbDoc.id,
      organisationId: org.id,
      chunkIndex: 0,
      content: 'Orchestrix est une plateforme d\'orchestration d\'agents IA. Elle utilise un monorepo pnpm avec TypeScript strict.',
      tokenCount: 28,
    },
    {
      documentId: kbDoc.id,
      organisationId: org.id,
      chunkIndex: 1,
      content: 'La base de données utilise PostgreSQL 17 avec Drizzle ORM. Les migrations sont gérées via drizzle-kit.',
      tokenCount: 25,
    },
  ]);

  await db.insert(knowledgeDocumentTags).values([
    { documentId: kbDoc.id, tagId: kbTag1.id },
    { documentId: kbDoc.id, tagId: kbTag2.id },
  ]);

  await db.insert(knowledgeShares).values({
    documentId: kbDoc.id,
    organisationId: org.id,
    shareType: 'organisation',
    permission: 'read',
    sharedByUserId: admin.id,
  });

  console.log(`  Knowledge base: 1 document, 2 chunks, 2 tags, 1 share`);

  return org;
}

async function seedPermissionCatalog(db: ReturnType<typeof createDatabase>) {
  const existing = await db.select({ key: permissions.key }).from(permissions);
  const existingKeys = new Set(existing.map((p) => p.key));
  const missing = PERMISSION_CATALOG.filter((p) => !existingKeys.has(p.key));
  if (missing.length > 0) {
    await db.insert(permissions).values(missing);
  }
  console.log(`Permission catalog: ${PERMISSION_CATALOG.length} total (${missing.length} inserted)`);
}

async function seedDevUser(db: ReturnType<typeof createDatabase>) {
  const DEV_USER_ID = '00000000-0000-4000-8000-000000000001';
  const existing = await db.select({ id: users.id }).from(users).where(inArray(users.id, [DEV_USER_ID]));
  if (existing.length === 0) {
    await db.insert(users).values({
      id: DEV_USER_ID,
      email: 'dev@orchestrix.local',
      name: 'Dev Admin',
      emailVerified: true,
    });
    console.log(`Dev user created: ${DEV_USER_ID}`);
  } else {
    console.log(`Dev user already exists: ${DEV_USER_ID}`);
  }
}

async function seed() {
  console.log('Seeding Orchestrix database with 3 templates...');
  const db = createDatabase();

  await seedPermissionCatalog(db);
  await seedDevUser(db);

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
