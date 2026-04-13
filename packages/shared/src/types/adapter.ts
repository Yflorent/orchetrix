export type AdapterType = "claude" | "codex" | "gemini" | "http";

export type PulseTrigger = "schedule" | "event" | "mention" | "webhook" | "manual";

export interface MissionContext {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
}

export interface PulseContext {
  runId: string;
  agentId: string;
  organisationId: string;
  mission?: MissionContext;
  trigger: PulseTrigger;
  apiEndpoint: string;
  apiToken: string;
  environment: Record<string, string>;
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
  metadata?: Record<string, unknown>;
}

export interface AdapterConfig {
  claude: ClaudeAdapterConfig;
  codex: CodexAdapterConfig;
  gemini: GeminiAdapterConfig;
  http: HttpAdapterConfig;
}

export interface ClaudeAdapterConfig {
  apiKey: string;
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
