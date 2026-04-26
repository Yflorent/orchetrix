export interface CapaciteTemplate {
  slug: string;
  name: string;
  description: string;
  type: string;
  category: string;
  icon: string;
  version: string;
  configSchema: Record<string, unknown>;
  tags: string[];
}

export const BUILTIN_TEMPLATES: CapaciteTemplate[] = [
  {
    slug: "code-review",
    name: "Code Review",
    description: "Automated code review with quality checks, security scanning, and style enforcement. Supports multiple languages and custom rulesets.",
    type: "tool",
    category: "development",
    icon: "\uD83D\uDD0D",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        languages: { type: "array", items: { type: "string" }, default: ["typescript", "python"] },
        severity: { type: "string", enum: ["info", "warning", "error"], default: "warning" },
        maxFileSize: { type: "number", default: 10000 },
        customRules: { type: "array", items: { type: "object" }, default: [] },
      },
    },
    tags: ["code-quality", "review", "security", "linting"],
  },
  {
    slug: "deployment",
    name: "Deployment Manager",
    description: "Automated deployment pipelines with rollback support, health checks, and multi-environment management (staging, production).",
    type: "tool",
    category: "devops",
    icon: "\uD83D\uDE80",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        environments: { type: "array", items: { type: "string" }, default: ["staging", "production"] },
        strategy: { type: "string", enum: ["rolling", "blue-green", "canary"], default: "rolling" },
        healthCheckUrl: { type: "string" },
        rollbackOnFailure: { type: "boolean", default: true },
        approvalRequired: { type: "boolean", default: true },
      },
    },
    tags: ["deploy", "ci-cd", "devops", "rollback"],
  },
  {
    slug: "test-runner",
    name: "Test Runner",
    description: "Comprehensive test execution with parallel runs, coverage reporting, flaky test detection, and test prioritization.",
    type: "tool",
    category: "testing",
    icon: "\u2705",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        framework: { type: "string", enum: ["jest", "vitest", "pytest", "mocha"], default: "vitest" },
        parallel: { type: "boolean", default: true },
        coverageThreshold: { type: "number", default: 80 },
        retryFlaky: { type: "boolean", default: true },
        maxRetries: { type: "number", default: 3 },
      },
    },
    tags: ["testing", "coverage", "ci", "quality"],
  },
  {
    slug: "monitoring",
    name: "Monitoring & Alerting",
    description: "Real-time system monitoring with custom metrics, anomaly detection, and multi-channel alerting (email, Slack, webhook).",
    type: "tool",
    category: "observability",
    icon: "\uD83D\uDCCA",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        metricsInterval: { type: "number", default: 60 },
        alertChannels: { type: "array", items: { type: "string", enum: ["email", "slack", "webhook"] }, default: ["email"] },
        anomalyDetection: { type: "boolean", default: true },
        retentionDays: { type: "number", default: 30 },
      },
    },
    tags: ["monitoring", "alerting", "metrics", "observability"],
  },
  {
    slug: "documentation",
    name: "Documentation Generator",
    description: "Auto-generate API docs, changelogs, architecture diagrams, and README files from code analysis and commit history.",
    type: "tool",
    category: "documentation",
    icon: "\uD83D\uDCDD",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        formats: { type: "array", items: { type: "string", enum: ["markdown", "html", "pdf"] }, default: ["markdown"] },
        includeApi: { type: "boolean", default: true },
        includeChangelog: { type: "boolean", default: true },
        includeArchitecture: { type: "boolean", default: false },
        outputDir: { type: "string", default: "./docs" },
      },
    },
    tags: ["docs", "api", "changelog", "readme"],
  },
  {
    slug: "security-scanner",
    name: "Security Scanner",
    description: "Vulnerability scanning for dependencies, secrets detection, OWASP compliance checks, and CVE monitoring.",
    type: "tool",
    category: "security",
    icon: "\uD83D\uDD12",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        scanDependencies: { type: "boolean", default: true },
        scanSecrets: { type: "boolean", default: true },
        severityThreshold: { type: "string", enum: ["low", "medium", "high", "critical"], default: "medium" },
        blockOnCritical: { type: "boolean", default: true },
        cveDatabase: { type: "string", default: "nvd" },
      },
    },
    tags: ["security", "vulnerability", "secrets", "compliance"],
  },
  {
    slug: "data-pipeline",
    name: "Data Pipeline",
    description: "ETL/ELT pipeline management with schema validation, data quality checks, incremental processing, and scheduling.",
    type: "integration",
    category: "data",
    icon: "\uD83D\uDD04",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        sourceType: { type: "string", enum: ["database", "api", "file", "stream"] },
        schedule: { type: "string", default: "0 */6 * * *" },
        batchSize: { type: "number", default: 1000 },
        retryPolicy: { type: "object", properties: { maxRetries: { type: "number", default: 3 }, backoffMs: { type: "number", default: 5000 } } },
        validation: { type: "boolean", default: true },
      },
    },
    tags: ["data", "etl", "pipeline", "processing"],
  },
  {
    slug: "knowledge-base",
    name: "Knowledge Base",
    description: "Curated knowledge management with RAG-powered search, document indexing, embedding generation, and context retrieval.",
    type: "knowledge",
    category: "intelligence",
    icon: "\uD83E\uDDE0",
    version: "1.0.0",
    configSchema: {
      type: "object",
      properties: {
        embeddingModel: { type: "string", default: "text-embedding-3-small" },
        chunkSize: { type: "number", default: 512 },
        chunkOverlap: { type: "number", default: 50 },
        searchTopK: { type: "number", default: 5 },
        supportedFormats: { type: "array", items: { type: "string" }, default: ["md", "txt", "pdf"] },
      },
    },
    tags: ["knowledge", "rag", "search", "embeddings"],
  },
];

export function getTemplate(slug: string): CapaciteTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.slug === slug);
}

export interface SdkScaffold {
  files: { path: string; content: string }[];
}

export function generateSdkScaffold(name: string, slug: string, type: string): SdkScaffold {
  const files: { path: string; content: string }[] = [
    {
      path: "capacite.yaml",
      content: `name: ${name}
slug: ${slug}
version: 1.0.0
type: ${type}
category: custom
description: "${name} capacite"
isPublic: false

configSchema:
  type: object
  properties:
    enabled:
      type: boolean
      default: true

dependencies: []
`,
    },
    {
      path: "src/index.ts",
      content: `export interface ${pascalCase(slug)}Config {
  enabled: boolean;
}

export async function execute(config: ${pascalCase(slug)}Config): Promise<void> {
  if (!config.enabled) return;
  // TODO: implement capacite logic
}

export default { execute };
`,
    },
    {
      path: "src/validate.ts",
      content: `import type { ${pascalCase(slug)}Config } from "./index.js";

export function validateConfig(config: unknown): config is ${pascalCase(slug)}Config {
  if (typeof config !== "object" || config === null) return false;
  const c = config as Record<string, unknown>;
  return typeof c.enabled === "boolean";
}
`,
    },
    {
      path: "tests/index.test.ts",
      content: `import { describe, it, expect } from "vitest";
import { execute } from "../src/index.js";
import { validateConfig } from "../src/validate.js";

describe("${name}", () => {
  it("should validate config", () => {
    expect(validateConfig({ enabled: true })).toBe(true);
    expect(validateConfig({})).toBe(false);
  });

  it("should execute when enabled", async () => {
    await expect(execute({ enabled: true })).resolves.toBeUndefined();
  });

  it("should skip when disabled", async () => {
    await expect(execute({ enabled: false })).resolves.toBeUndefined();
  });
});
`,
    },
    {
      path: "package.json",
      content: JSON.stringify({
        name: `@orchestrix/capacite-${slug}`,
        version: "1.0.0",
        type: "module",
        main: "src/index.ts",
        scripts: {
          test: "vitest run",
          build: "tsc",
          lint: "eslint src/",
        },
        devDependencies: {
          typescript: "^5.5.0",
          vitest: "^3.0.0",
        },
      }, null, 2) + "\n",
    },
    {
      path: "tsconfig.json",
      content: JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          strict: true,
          outDir: "./dist",
          rootDir: "./src",
          declaration: true,
        },
        include: ["src"],
      }, null, 2) + "\n",
    },
    {
      path: "README.md",
      content: `# ${name}

${name} capacite for Orchestrix.

## Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| enabled | boolean | true | Enable/disable this capacite |

## Development

\`\`\`bash
npm install
npm test
npm run build
\`\`\`

## Export

\`\`\`bash
# Export as YAML for marketplace
curl GET /capacites/{id}/export?format=yaml
\`\`\`
`,
    },
  ];

  return { files };
}

function pascalCase(s: string): string {
  return s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
}
