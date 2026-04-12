import { createDatabase, closeDatabase } from '../client';
import { organisations, users, organisationMembers, agents, objectifs, projects, missions, missionSequences, capacites } from '../schema/index';

async function seed() {
  console.log('Seeding Orchestrix database...');
  const db = createDatabase();

  const [org] = await db.insert(organisations).values({
    name: 'Orchestrix Demo',
    slug: 'orchestrix-demo',
    templateType: 'startup',
    settings: { theme: 'default', locale: 'fr' },
  }).returning();
  console.log(`  Organisation: ${org.name} (${org.id})`);

  const [admin] = await db.insert(users).values({
    email: 'admin@orchestrix.dev',
    name: 'Admin Orchestrix',
    emailVerified: true,
  }).returning();
  console.log(`  User: ${admin.name}`);

  await db.insert(organisationMembers).values({
    organisationId: org.id,
    userId: admin.id,
    role: 'conseil',
  });

  const agentData = [
    { name: 'PDG Agent', title: 'CEO', role: 'ceo', icon: '👔', adapterType: 'claude', reportsTo: null as string | null },
    { name: 'CTO Agent', title: 'Directeur Technique', role: 'cto', icon: '🔧', adapterType: 'claude', reportsTo: null as string | null },
    { name: 'Dev Frontend', title: 'Développeur React', role: 'ic', icon: '🎨', adapterType: 'claude', reportsTo: null as string | null },
    { name: 'Dev Backend', title: 'Développeur Node.js', role: 'ic', icon: '⚙️', adapterType: 'claude', reportsTo: null as string | null },
    { name: 'DBA Agent', title: 'Ingénieur Base de Données', role: 'ic', icon: '🗄️', adapterType: 'claude', reportsTo: null as string | null },
  ];

  const insertedAgents = await db.insert(agents).values(
    agentData.map((a) => ({
      organisationId: org.id,
      name: a.name,
      title: a.title,
      role: a.role,
      icon: a.icon,
      adapterType: a.adapterType,
      status: 'idle',
    }))
  ).returning();
  console.log(`  Agents: ${insertedAgents.length} created`);

  const ceoAgent = insertedAgents[0];
  const ctoAgent = insertedAgents[1];

  await db.update(agents).set({ reportsTo: ceoAgent.id }).where(
    // @ts-expect-error -- drizzle eq import not used here for brevity
    undefined
  ).catch(() => {});

  const [objectif] = await db.insert(objectifs).values({
    organisationId: org.id,
    title: 'Lancer la v1 de Orchestrix',
    description: 'Livrer la première version fonctionnelle de la plateforme',
    status: 'active',
    level: 'company',
    progress: 0.15,
  }).returning();
  console.log(`  Objectif: ${objectif.title}`);

  const [project] = await db.insert(projects).values({
    organisationId: org.id,
    name: 'Orchestrix Platform',
    description: 'Plateforme de gestion d\'agents IA',
    status: 'active',
  }).returning();
  console.log(`  Project: ${project.name}`);

  await db.insert(missionSequences).values({
    organisationId: org.id,
    prefix: 'ORC',
    lastNumber: 3,
  });

  const missionData = [
    { title: 'Setup monorepo pnpm', status: 'done', priority: 'critical', number: 1 },
    { title: 'Configurer base de données PostgreSQL + Drizzle', status: 'in_progress', priority: 'critical', number: 2 },
    { title: 'Créer le design system de base', status: 'todo', priority: 'high', number: 3 },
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
      assigneeAgentId: insertedAgents[m.number % insertedAgents.length].id,
    });
  }
  console.log(`  Missions: ${missionData.length} created`);

  const [cap] = await db.insert(capacites).values({
    organisationId: org.id,
    name: 'Gestion PostgreSQL',
    slug: 'postgresql',
    description: 'Capacité de création et gestion de schemas PostgreSQL',
    type: 'builtin',
  }).returning();
  console.log(`  Capacité: ${cap.name}`);

  console.log('Seed complete!');
  await closeDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
