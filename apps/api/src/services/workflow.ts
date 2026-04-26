import { and, desc, eq } from "drizzle-orm";
import {
  agents,
  getDatabase,
  workflowRuns,
  workflowTemplates,
} from "@orchestrix/db";
import { AdapterFactory } from "../adapters/index.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("workflow");

// ── Types ──

/**
 * Shape the Agent Studio saves into workflow_templates.graph. Kept loose
 * because the editor evolves faster than the backend contract — the service
 * only needs id/type/edges/config.agentId.
 */
interface WorkflowNode {
  id: string;
  type?: string;
  data?: {
    nodeType?: string;
    label?: string;
    config?: {
      agentId?: string;
      description?: string;
      timeout?: number;
      condition?: string;
      loopCount?: number;
      transformCode?: string;
    };
  };
}

interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  data?: Record<string, unknown>;
}

interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

type NodeStatus = "pending" | "running" | "completed" | "skipped" | "failed";

interface NodeResult {
  status: NodeStatus;
  startedAt?: string;
  completedAt?: string;
  output?: unknown;
  error?: string;
}

type NodeResults = Record<string, NodeResult>;

export type RunStatus = "pending" | "running" | "completed" | "failed" | "cancelled";
export type TriggerKind = "manual" | "api" | "schedule";

// ── Helpers ──

function getNodeType(node: WorkflowNode): string {
  return node.data?.nodeType ?? node.type ?? "unknown";
}

function findStartNode(graph: WorkflowGraph): WorkflowNode | null {
  const start = graph.nodes.find((n) => getNodeType(n) === "start");
  if (start) return start;
  // Fallback: first node without incoming edges.
  const targets = new Set(graph.edges.map((e) => e.target));
  return graph.nodes.find((n) => !targets.has(n.id)) ?? null;
}

function successors(graph: WorkflowGraph, nodeId: string): string[] {
  return graph.edges.filter((e) => e.source === nodeId).map((e) => e.target);
}

// ── Public API ──

export interface StartRunInput {
  templateId: string;
  organisationId: string;
  userId: string | null;
  triggerKind?: TriggerKind;
  input?: Record<string, unknown>;
}

export async function startRun(args: StartRunInput) {
  const db = getDatabase();

  const [template] = await db
    .select()
    .from(workflowTemplates)
    .where(
      and(
        eq(workflowTemplates.id, args.templateId),
        eq(workflowTemplates.organisationId, args.organisationId),
      ),
    )
    .limit(1);

  if (!template) {
    throw ApiError.notFound("WORKFLOW_TEMPLATE_NOT_FOUND");
  }

  const graph = (template.graph ?? { nodes: [], edges: [] }) as WorkflowGraph;
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    throw ApiError.badRequest(
      "WORKFLOW_EMPTY",
      "Template has no nodes — add at least one node before running.",
    );
  }

  const [run] = await db
    .insert(workflowRuns)
    .values({
      organisationId: args.organisationId,
      templateId: args.templateId,
      status: "pending",
      triggerKind: args.triggerKind ?? "manual",
      graphSnapshot: graph,
      nodeResults: {},
      input: args.input ?? {},
      createdByUserId: args.userId,
    })
    .returning();

  // Fire & forget — the caller gets 202 + runId immediately.
  setImmediate(() => {
    executeRun(run!.id).catch((err) => {
      log.error({ err, runId: run!.id }, "workflow run crashed");
    });
  });

  return serializeRun(run!);
}

export async function getRun(runId: string, organisationId: string) {
  const db = getDatabase();
  const [run] = await db
    .select()
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.id, runId),
        eq(workflowRuns.organisationId, organisationId),
      ),
    )
    .limit(1);
  return run ? serializeRun(run) : null;
}

export async function listRuns(
  templateId: string,
  organisationId: string,
  { limit = 50, offset = 0 }: { limit?: number; offset?: number } = {},
) {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.templateId, templateId),
        eq(workflowRuns.organisationId, organisationId),
      ),
    )
    .orderBy(desc(workflowRuns.createdAt))
    .limit(Math.min(limit, 100))
    .offset(offset);
  return rows.map(serializeRun);
}

// ── Execution ──

async function executeRun(runId: string): Promise<void> {
  const db = getDatabase();
  const [run] = await db
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.id, runId))
    .limit(1);
  if (!run) return;

  const graph = run.graphSnapshot as WorkflowGraph;
  const start = findStartNode(graph);
  if (!start) {
    await finishRun(runId, "failed", "No start node");
    return;
  }

  await db
    .update(workflowRuns)
    .set({ status: "running", startedAt: new Date() })
    .where(eq(workflowRuns.id, runId));

  const results: NodeResults = {};
  const visited = new Set<string>();
  const queue: string[] = [start.id];
  let lastOutput: unknown = run.input ?? {};

  while (queue.length > 0) {
    const nodeId = queue.shift()!;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);

    const node = graph.nodes.find((n) => n.id === nodeId);
    if (!node) continue;

    results[nodeId] = { status: "running", startedAt: new Date().toISOString() };
    await db
      .update(workflowRuns)
      .set({ currentNodeId: nodeId, nodeResults: { ...results } })
      .where(eq(workflowRuns.id, runId));

    try {
      lastOutput = await executeNode(node, lastOutput, run.organisationId);
      results[nodeId] = {
        status: "completed",
        startedAt: results[nodeId]!.startedAt,
        completedAt: new Date().toISOString(),
        output: lastOutput,
      };
    } catch (err) {
      results[nodeId] = {
        status: "failed",
        startedAt: results[nodeId]!.startedAt,
        completedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
      };
      await db
        .update(workflowRuns)
        .set({ nodeResults: { ...results } })
        .where(eq(workflowRuns.id, runId));
      await finishRun(
        runId,
        "failed",
        `Node ${nodeId} failed: ${results[nodeId]!.error}`,
      );
      return;
    }

    if (getNodeType(node) === "end") break;

    const next = successors(graph, nodeId);
    queue.push(...next);
  }

  await db
    .update(workflowRuns)
    .set({
      nodeResults: { ...results },
      output: { lastOutput, visitedNodes: Array.from(visited) },
    })
    .where(eq(workflowRuns.id, runId));
  await finishRun(runId, "completed", null);
}

async function executeNode(
  node: WorkflowNode,
  input: unknown,
  organisationId: string,
): Promise<unknown> {
  const type = getNodeType(node);

  switch (type) {
    case "start":
    case "end":
      return input;

    case "agent":
      return executeAgentNode(node, input, organisationId);

    // MVP: condition/loop/transform fall through to the first outgoing edge
    // without evaluating. Logged so the UI can show "skipped" later.
    case "condition":
    case "loop":
    case "transform":
      log.info({ nodeId: node.id, type }, "workflow node type not yet executed — passthrough");
      return input;

    default:
      log.warn({ nodeId: node.id, type }, "unknown workflow node type");
      return input;
  }
}

async function executeAgentNode(
  node: WorkflowNode,
  input: unknown,
  organisationId: string,
): Promise<unknown> {
  const agentId = node.data?.config?.agentId;
  if (!agentId) {
    throw new Error(`Agent node ${node.id} has no agentId configured`);
  }

  const db = getDatabase();
  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.organisationId, organisationId)))
    .limit(1);
  if (!agent) {
    throw new Error(`Agent ${agentId} not found in org ${organisationId}`);
  }

  const adapter = AdapterFactory.create(
    agent.adapterType,
    (agent.adapterConfig as Record<string, unknown>) ?? {},
  );

  await adapter.connect();
  try {
    const prompt =
      node.data?.config?.description ??
      node.data?.label ??
      `Execute workflow node ${node.id}`;
    const result = await adapter.execute({
      runId: node.id,
      agentId: agent.id,
      organisationId,
      prompt: typeof input === "string" ? `${prompt}\n\n${input}` : prompt,
      trigger: "manual",
      apiEndpoint: "",
      apiToken: "",
      environment: {},
      simulation: true,
    });
    return {
      output: result.output ?? null,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      model: result.model,
    };
  } finally {
    await adapter.disconnect();
  }
}

async function finishRun(
  runId: string,
  status: RunStatus,
  errorMessage: string | null,
): Promise<void> {
  const db = getDatabase();
  await db
    .update(workflowRuns)
    .set({
      status,
      errorMessage,
      completedAt: new Date(),
      currentNodeId: null,
    })
    .where(eq(workflowRuns.id, runId));
}

// ── Serialization ──

type RunRow = typeof workflowRuns.$inferSelect;

function serializeRun(row: RunRow) {
  return {
    ...row,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
