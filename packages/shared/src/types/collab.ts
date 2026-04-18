export interface CursorPosition {
  anchor: number;
  head: number;
}

export type ActivityState = "active" | "idle" | "viewing";

export interface CollabPresence {
  clientId: string;
  name: string;
  color: string;
  kind: "human" | "agent";
  agentId?: string;
  userId?: string;
  cursor?: CursorPosition | null;
  activity?: ActivityState;
  lastActiveAt?: string;
}

export interface CollabChatMessage {
  id: string;
  missionId: string;
  authorUserId: string | null;
  authorAgentId: string | null;
  body: string;
  createdAt: string;
}

export interface CollabSyncStep1 {
  stateVector: Uint8Array;
}

export interface CollabSyncStep2 {
  update: Uint8Array;
}

export interface CollabChangeEntry {
  id: string;
  missionId: string;
  clientId: string;
  authorUserId: string | null;
  authorAgentId: string | null;
  authorName: string;
  authorColor: string;
  authorKind: "human" | "agent";
  changeType: "insert" | "delete" | "format";
  contentPreview: string | null;
  createdAt: string;
}

export type CollabServerEvent =
  | { type: "sync-step-1"; stateVector: ArrayBuffer }
  | { type: "sync-step-2"; update: ArrayBuffer }
  | { type: "update"; update: ArrayBuffer; clientId: string }
  | { type: "awareness"; states: ArrayBuffer }
  | { type: "chat:message"; message: CollabChatMessage }
  | { type: "presence:join"; presence: CollabPresence }
  | { type: "presence:leave"; clientId: string }
  | { type: "presence:update"; presence: CollabPresence }
  | { type: "history:entry"; entry: CollabChangeEntry };

export type CollabClientEvent =
  | { type: "sync-step-1"; stateVector: ArrayBuffer }
  | { type: "sync-step-2"; update: ArrayBuffer }
  | { type: "update"; update: ArrayBuffer }
  | { type: "awareness"; states: ArrayBuffer }
  | { type: "chat:message"; body: string }
  | { type: "cursor:update"; cursor: CursorPosition | null }
  | { type: "activity:update"; activity: ActivityState };
