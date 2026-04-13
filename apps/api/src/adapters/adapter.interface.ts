import type { PulseContext, PulseResult, AdapterHealthStatus, AdapterType } from "@orchestrix/shared";

export interface AgentAdapter {
  readonly type: AdapterType;

  connect(): Promise<void>;
  execute(context: PulseContext): Promise<PulseResult>;
  cancel(runId: string): Promise<void>;
  disconnect(): Promise<void>;
  healthCheck(): Promise<AdapterHealthStatus>;
}
