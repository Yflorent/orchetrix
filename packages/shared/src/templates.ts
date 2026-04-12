export interface AgentNode {
  id: string;
  name: string;
  role: string;
  children?: AgentNode[];
}

export interface OrganisationTemplate {
  id: string;
  name: string;
  description: string;
  agentCount: string;
  color: string;
  icon: string;
  orgChart: AgentNode;
}

export const ORGANISATION_TEMPLATES: OrganisationTemplate[] = [
  {
    id: "startup",
    name: "Startup",
    description:
      "Equipe resserree et agile. Ideal pour les projets rapides avec une hierarchie plate.",
    agentCount: "3-5 agents",
    color: "#6366f1",
    icon: "rocket",
    orgChart: {
      id: "ceo",
      name: "CEO",
      role: "ceo",
      children: [
        { id: "fullstack", name: "Full-Stack Dev", role: "developer" },
        { id: "ux", name: "UX Designer", role: "designer" },
        { id: "qa", name: "QA Tester", role: "qa" },
      ],
    },
  },
  {
    id: "agence",
    name: "Agence",
    description:
      "Structure multi-projets avec chefs de projet dedies et equipes specialisees.",
    agentCount: "8-12 agents",
    color: "#8b5cf6",
    icon: "building",
    orgChart: {
      id: "director",
      name: "Directeur",
      role: "director",
      children: [
        {
          id: "pm1",
          name: "Chef de Projet A",
          role: "manager",
          children: [
            { id: "dev1", name: "Dev Frontend", role: "developer" },
            { id: "dev2", name: "Dev Backend", role: "developer" },
          ],
        },
        {
          id: "pm2",
          name: "Chef de Projet B",
          role: "manager",
          children: [
            { id: "dev3", name: "Dev Full-Stack", role: "developer" },
            { id: "designer1", name: "Designer", role: "designer" },
          ],
        },
        { id: "qa1", name: "QA Lead", role: "qa" },
      ],
    },
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description:
      "Organisation structuree avec VP, leads techniques et equipes departementales.",
    agentCount: "15-30+ agents",
    color: "#ec4899",
    icon: "globe",
    orgChart: {
      id: "cto",
      name: "CTO",
      role: "cto",
      children: [
        {
          id: "vp-product",
          name: "VP Product",
          role: "vp",
          children: [
            { id: "pm-lead", name: "PM Lead", role: "manager" },
            { id: "ux-lead", name: "UX Lead", role: "designer" },
          ],
        },
        {
          id: "vp-eng",
          name: "VP Engineering",
          role: "vp",
          children: [
            {
              id: "tech-lead-fe",
              name: "Tech Lead Frontend",
              role: "lead",
              children: [
                { id: "fe1", name: "Dev Senior", role: "developer" },
                { id: "fe2", name: "Dev Junior", role: "developer" },
              ],
            },
            {
              id: "tech-lead-be",
              name: "Tech Lead Backend",
              role: "lead",
              children: [
                { id: "be1", name: "Dev Senior", role: "developer" },
                { id: "be2", name: "Dev Junior", role: "developer" },
              ],
            },
          ],
        },
        { id: "qa-director", name: "QA Director", role: "qa" },
      ],
    },
  },
];
