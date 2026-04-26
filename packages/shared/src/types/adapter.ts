export type AdapterType = "claude" | "claude-cli" | "codex" | "codex-cli" | "gemini" | "gemini-cli" | "http" | "mock";

export type PulseTrigger = "schedule" | "event" | "mention" | "webhook" | "manual";

export interface MissionContext {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
}

export interface KnowledgeContextChunk {
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  similarity: number;
}

export interface KnowledgeContext {
  context: string;
  chunks: KnowledgeContextChunk[];
  totalTokens: number;
  totalChunks: number;
  cachedAt?: string;
}

export interface PulseContext {
  runId: string;
  agentId: string;
  organisationId: string;
  mission?: MissionContext;
  knowledge?: KnowledgeContext;
  /**
   * Free-form task description passed to the LLM as the user message. Filled
   * from the pulse metadata.prompt (for manual triggers). Falls back to a
   * generic "run this pulse" message when absent.
   */
  prompt?: string;
  /**
   * Provider session id to resume (Claude/Codex/Gemini CLI). Set by the
   * pulse orchestrator from the previous successful pulse on the same
   * (agent, mission) pair. CLI adapters pass it as `--resume <id>`.
   */
  resumeSessionId?: string | null;
  /**
   * Optional streaming callback — CLI adapters call this for each stdout /
   * stderr chunk so the orchestrator can forward them to connected clients
   * in realtime (populated server-side by the pulse runner, never by RPC).
   */
  onLog?: (stream: "stdout" | "stderr", chunk: string) => void;
  trigger: PulseTrigger;
  apiEndpoint: string;
  apiToken: string;
  environment: Record<string, string>;
  simulation?: boolean;
}

export interface SimulationConfig {
  enabled: boolean;
  defaultDryRun: boolean;
  captureOutputs: boolean;
  mockAdapterResponses: boolean;
  maxSimulationDurationMs: number;
  allowedTriggers: PulseTrigger[];
}

export interface SimulationCapturedCall {
  method: string;
  args: unknown[];
  timestamp: string;
  result?: unknown;
}

export interface SimulationResult {
  pulseId: string;
  agentId: string;
  adapterType: AdapterType;
  capturedOutput: PulseResult;
  capturedCalls: SimulationCapturedCall[];
  contextSnapshot: PulseContext;
  estimatedTokensIn: number;
  estimatedTokensOut: number;
  estimatedCostCents: number;
}

export interface SimulationDiff {
  pulseId: string;
  comparisonPulseId: string;
  outputDiff: {
    matched: boolean;
    simulatedOutput?: string;
    realOutput?: string;
    differences: string[];
  };
  metricsDiff: {
    tokensInDelta: number;
    tokensOutDelta: number;
    costDelta: number;
    latencyDelta: number;
  };
  statusMatch: boolean;
}

export interface PulseResult {
  success: boolean;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  costCents: number;
  model: string;
  output?: string;
  error?: string;
  /**
   * CLI provider session id captured from stream-json. Persisted on the
   * pulse so the next pulse on the same (agent, mission) pair can resume.
   */
  sessionId?: string | null;
  /**
   * "api" = billed against a pay-per-use key (decrements credit balance).
   * "subscription" = billed against a Pro/Max/Plus subscription via CLI.
   * null = adapter doesn't distinguish (mock, http, legacy).
   */
  billingType?: "api" | "subscription" | null;
  metadata?: Record<string, unknown>;
}

export interface AdapterConfig {
  claude: ClaudeAdapterConfig;
  "claude-cli": ClaudeCliAdapterConfig;
  codex: CodexAdapterConfig;
  "codex-cli": CodexCliAdapterConfig;
  gemini: GeminiAdapterConfig;
  "gemini-cli": GeminiCliAdapterConfig;
  http: HttpAdapterConfig;
}

export interface CodexCliAdapterConfig {
  command?: string;
  model?: string;
  cwd?: string;
  timeoutMs?: number;
}

export interface GeminiCliAdapterConfig {
  command?: string;
  model?: string;
  cwd?: string;
  timeoutMs?: number;
}

export interface ClaudeCliAdapterConfig {
  /**
   * Path to the `claude` binary. Defaults to looking up `claude` in PATH.
   */
  command?: string;
  /**
   * Optional model override passed via `--model`. If omitted, the CLI uses
   * the user's Claude Code default.
   */
  model?: string;
  /**
   * Max turns passed via `--max-turns`. Defaults to 1 (single exchange).
   */
  maxTurns?: number;
  /**
   * Working directory for the spawned CLI. Defaults to os.tmpdir().
   */
  cwd?: string;
  timeoutMs?: number;
}

export interface ClaudeAdapterConfig {
  apiKey: string;
  /**
   * "api_key" (default) sends the credential via the `x-api-key` header.
   * "oauth" sends it as `Authorization: Bearer <token>` plus the
   * `anthropic-beta: oauth-2025-04-20` header, which is required for OAuth
   * access tokens issued by Claude (e.g. `sk-ant-oat01-...`).
   */
  authType?: "api_key" | "oauth";
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface CodexAdapterConfig {
  apiKey: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  timeoutMs?: number;
  maxRetries?: number;
  organization?: string;
}

export interface GeminiAdapterConfig {
  apiKey: string;
  model?: string;
  maxOutputTokens?: number;
  temperature?: number;
  systemInstruction?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface HttpAdapterConfig {
  url: string;
  method?: "GET" | "POST" | "PUT" | "PATCH";
  headers?: Record<string, string>;
  bodyTemplate?: string;
  responseTokenPath?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface AdapterHealthStatus {
  healthy: boolean;
  latencyMs: number;
  error?: string;
}
