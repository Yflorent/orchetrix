import type { AdapterType } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { ClaudeAdapter } from "./claude.adapter.js";
import { ClaudeCliAdapter } from "./claude-cli.adapter.js";
import { CodexAdapter } from "./codex.adapter.js";
import { CodexCliAdapter } from "./codex-cli.adapter.js";
import { GeminiAdapter } from "./gemini.adapter.js";
import { GeminiCliAdapter } from "./gemini-cli.adapter.js";
import { HttpAdapter } from "./http.adapter.js";
import { MockAdapter } from "./mock.adapter.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:factory");

const ADAPTER_CONSTRUCTORS: Record<AdapterType, new (config: never) => AgentAdapter> = {
  claude: ClaudeAdapter as new (config: never) => AgentAdapter,
  "claude-cli": ClaudeCliAdapter as new (config: never) => AgentAdapter,
  codex: CodexAdapter as new (config: never) => AgentAdapter,
  "codex-cli": CodexCliAdapter as new (config: never) => AgentAdapter,
  gemini: GeminiAdapter as new (config: never) => AgentAdapter,
  "gemini-cli": GeminiCliAdapter as new (config: never) => AgentAdapter,
  http: HttpAdapter as new (config: never) => AgentAdapter,
  mock: MockAdapter as new (config: never) => AgentAdapter,
};

export class AdapterFactory {
  static create(type: string, config: Record<string, unknown>): AgentAdapter {
    const Constructor = ADAPTER_CONSTRUCTORS[type as AdapterType];
    if (!Constructor) {
      throw ApiError.badRequest("ADAPTER_NOT_FOUND", `Unknown adapter type: ${type}`);
    }

    log.info({ type }, "creating adapter");
    return new Constructor(config as never);
  }

  static isValidType(type: string): type is AdapterType {
    return type in ADAPTER_CONSTRUCTORS;
  }

  static supportedTypes(): AdapterType[] {
    return Object.keys(ADAPTER_CONSTRUCTORS) as AdapterType[];
  }
}
