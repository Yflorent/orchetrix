import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PulseContext } from "@orchestrix/shared";
import { AdapterFactory } from "./adapter.factory.js";
import { ClaudeAdapter } from "./claude.adapter.js";
import { CodexAdapter } from "./codex.adapter.js";
import { GeminiAdapter } from "./gemini.adapter.js";
import { HttpAdapter } from "./http.adapter.js";
import { withRetry, buildSystemPrompt, mapAdapterError } from "./adapter.utils.js";
import { ApiError } from "../errors/index.js";

vi.mock("@anthropic-ai/sdk", () => {
  class MockAnthropic {
    messages = {
      create: vi.fn().mockResolvedValue({
        content: [{ type: "text", text: "Claude response" }],
        usage: { input_tokens: 100, output_tokens: 50 },
        stop_reason: "end_turn",
      }),
    };
  }
  return { default: MockAnthropic };
});

vi.mock("openai", () => {
  class MockOpenAI {
    chat = {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [{ message: { content: "OpenAI response" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 120, completion_tokens: 60 },
        }),
      },
    };
  }
  return { default: MockOpenAI };
});

vi.mock("@google/generative-ai", () => {
  class MockGoogleGenerativeAI {
    getGenerativeModel = vi.fn().mockReturnValue({
      generateContent: vi.fn().mockResolvedValue({
        response: {
          text: () => "Gemini response",
          usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 40 },
          candidates: [{ finishReason: "STOP" }],
        },
      }),
    });
  }
  return { GoogleGenerativeAI: MockGoogleGenerativeAI };
});

const mockContext: PulseContext = {
  runId: "run-123",
  agentId: "agent-456",
  organisationId: "org-789",
  trigger: "manual",
  apiEndpoint: "http://localhost:3001/api",
  apiToken: "test-token",
  environment: {},
  mission: {
    id: "mission-001",
    title: "Test Mission",
    description: "A test mission for adapter testing",
    status: "in_progress",
    priority: "high",
  },
};

describe("AdapterFactory", () => {
  it("creates a ClaudeAdapter", () => {
    const adapter = AdapterFactory.create("claude", { apiKey: "test-key" });
    expect(adapter).toBeInstanceOf(ClaudeAdapter);
    expect(adapter.type).toBe("claude");
  });

  it("creates a CodexAdapter", () => {
    const adapter = AdapterFactory.create("codex", { apiKey: "test-key" });
    expect(adapter).toBeInstanceOf(CodexAdapter);
    expect(adapter.type).toBe("codex");
  });

  it("creates a GeminiAdapter", () => {
    const adapter = AdapterFactory.create("gemini", { apiKey: "test-key" });
    expect(adapter).toBeInstanceOf(GeminiAdapter);
    expect(adapter.type).toBe("gemini");
  });

  it("creates an HttpAdapter", () => {
    const adapter = AdapterFactory.create("http", { url: "http://example.com/api" });
    expect(adapter).toBeInstanceOf(HttpAdapter);
    expect(adapter.type).toBe("http");
  });

  it("throws for unknown adapter type", () => {
    expect(() => AdapterFactory.create("unknown", {})).toThrow(ApiError);
  });

  it("validates adapter types", () => {
    expect(AdapterFactory.isValidType("claude")).toBe(true);
    expect(AdapterFactory.isValidType("codex")).toBe(true);
    expect(AdapterFactory.isValidType("gemini")).toBe(true);
    expect(AdapterFactory.isValidType("http")).toBe(true);
    expect(AdapterFactory.isValidType("invalid")).toBe(false);
  });

  it("returns all supported types", () => {
    // Order follows ADAPTER_CONSTRUCTORS declaration order. Update here if
    // a new adapter is added so the guardrail stays meaningful.
    expect(AdapterFactory.supportedTypes()).toEqual([
      "claude",
      "claude-cli",
      "codex",
      "codex-cli",
      "gemini",
      "gemini-cli",
      "http",
      "mock",
    ]);
  });
});

describe("ClaudeAdapter", () => {
  let adapter: ClaudeAdapter;

  beforeEach(() => {
    adapter = new ClaudeAdapter({ apiKey: "test-key" });
  });

  it("connects and executes successfully", async () => {
    await adapter.connect();
    const result = await adapter.execute(mockContext);

    expect(result.success).toBe(true);
    expect(result.tokensIn).toBe(100);
    expect(result.tokensOut).toBe(50);
    expect(result.output).toBe("Claude response");
    expect(result.model).toBe("claude-sonnet-4-20250514");
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("throws when not connected", async () => {
    await expect(adapter.execute(mockContext)).rejects.toThrow("Adapter not connected");
  });

  it("reports health when not connected", async () => {
    const health = await adapter.healthCheck();
    expect(health.healthy).toBe(false);
    expect(health.error).toBe("Adapter not connected");
  });

  it("reports health when connected", async () => {
    await adapter.connect();
    const health = await adapter.healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("cancels a run", async () => {
    await adapter.connect();
    await adapter.cancel("run-123");
  });

  it("disconnects cleanly", async () => {
    await adapter.connect();
    await adapter.disconnect();
    await expect(adapter.execute(mockContext)).rejects.toThrow("Adapter not connected");
  });
});

describe("CodexAdapter", () => {
  let adapter: CodexAdapter;

  beforeEach(() => {
    adapter = new CodexAdapter({ apiKey: "test-key" });
  });

  it("connects and executes successfully", async () => {
    await adapter.connect();
    const result = await adapter.execute(mockContext);

    expect(result.success).toBe(true);
    expect(result.tokensIn).toBe(120);
    expect(result.tokensOut).toBe(60);
    expect(result.output).toBe("OpenAI response");
    expect(result.model).toBe("gpt-4o");
  });

  it("throws when not connected", async () => {
    await expect(adapter.execute(mockContext)).rejects.toThrow("Adapter not connected");
  });
});

describe("GeminiAdapter", () => {
  let adapter: GeminiAdapter;

  beforeEach(() => {
    adapter = new GeminiAdapter({ apiKey: "test-key" });
  });

  it("connects and executes successfully", async () => {
    await adapter.connect();
    const result = await adapter.execute(mockContext);

    expect(result.success).toBe(true);
    expect(result.tokensIn).toBe(80);
    expect(result.tokensOut).toBe(40);
    expect(result.output).toBe("Gemini response");
    expect(result.model).toBe("gemini-2.0-flash");
  });

  it("throws when not connected", async () => {
    await expect(adapter.execute(mockContext)).rejects.toThrow("Adapter not connected");
  });
});

describe("HttpAdapter", () => {
  let adapter: HttpAdapter;

  beforeEach(() => {
    adapter = new HttpAdapter({ url: "http://example.com/api" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: () => Promise.resolve(JSON.stringify({ output: "HTTP response", tokensIn: 10, tokensOut: 20 })),
        headers: new Headers({ "content-type": "application/json" }),
      }),
    );
  });

  it("connects and executes successfully", async () => {
    await adapter.connect();
    const result = await adapter.execute(mockContext);

    expect(result.success).toBe(true);
    expect(result.tokensIn).toBe(10);
    expect(result.tokensOut).toBe(20);
    expect(result.output).toBe("HTTP response");
    expect(result.model).toBe("http");
  });

  it("handles failed HTTP responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.resolve("Internal Server Error"),
        headers: new Headers(),
      }),
    );

    await adapter.connect();
    const result = await adapter.execute(mockContext);

    expect(result.success).toBe(false);
    expect(result.error).toContain("HTTP 500");
  });

  it("cancels active runs", async () => {
    await adapter.connect();
    await adapter.cancel("run-123");
  });

  it("health check uses HEAD request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200 }),
    );

    const health = await adapter.healthCheck();
    expect(health.healthy).toBe(true);
  });
});

describe("withRetry", () => {
  it("succeeds on first try", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    const result = await withRetry(fn, { maxRetries: 3 });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on retryable error and succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("503 service unavailable"))
      .mockResolvedValue("ok");

    const result = await withRetry(fn, { maxRetries: 3, baseDelayMs: 10 });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-retryable errors", async () => {
    const err = new ApiError(400, "VALIDATION_ERROR", "bad request");
    const fn = vi.fn().mockRejectedValue(err);

    await expect(withRetry(fn, { maxRetries: 3 })).rejects.toThrow(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("exhausts retries and throws last error", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("503 overloaded"));

    await expect(withRetry(fn, { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 50 })).rejects.toThrow("503 overloaded");
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe("buildSystemPrompt", () => {
  it("includes agent and org info", () => {
    const prompt = buildSystemPrompt(mockContext);
    expect(prompt).toContain("agent-456");
    expect(prompt).toContain("org-789");
    expect(prompt).toContain("manual");
    expect(prompt).toContain("run-123");
  });

  it("includes mission details when present", () => {
    const prompt = buildSystemPrompt(mockContext);
    expect(prompt).toContain("Test Mission");
    expect(prompt).toContain("A test mission");
    expect(prompt).toContain("in_progress");
    expect(prompt).toContain("high");
  });

  it("works without mission", () => {
    const contextNoMission = { ...mockContext, mission: undefined };
    const prompt = buildSystemPrompt(contextNoMission);
    expect(prompt).toContain("agent-456");
    expect(prompt).not.toContain("Test Mission");
  });
});

describe("mapAdapterError", () => {
  it("passes through ApiError", () => {
    const err = new ApiError(400, "VALIDATION_ERROR", "bad");
    expect(mapAdapterError(err, "claude")).toBe(err);
  });

  it("maps auth errors to 502", () => {
    const mapped = mapAdapterError(new Error("invalid_api_key"), "claude");
    expect(mapped.status).toBe(502);
    expect(mapped.code).toBe("ADAPTER_AUTH_FAILED");
  });

  it("maps rate limit errors to 429", () => {
    const mapped = mapAdapterError(new Error("429 rate limit"), "codex");
    expect(mapped.status).toBe(429);
    expect(mapped.code).toBe("ADAPTER_RATE_LIMITED");
  });

  it("maps timeout errors to 504", () => {
    const mapped = mapAdapterError(new Error("ETIMEDOUT"), "gemini");
    expect(mapped.status).toBe(504);
    expect(mapped.code).toBe("ADAPTER_TIMEOUT");
  });

  it("maps unknown errors to 502", () => {
    const mapped = mapAdapterError(new Error("something broke"), "http");
    expect(mapped.status).toBe(502);
    expect(mapped.code).toBe("ADAPTER_ERROR");
  });
});
