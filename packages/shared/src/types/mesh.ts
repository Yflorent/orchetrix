export type MeshMessageType =
  | 'request'
  | 'offer'
  | 'question'
  | 'approval_request'
  | 'response'
  | 'status_update'
  | 'human_directive';

export type ConversationStatus = 'active' | 'paused' | 'archived';

export type ParticipantRole = 'initiator' | 'participant' | 'observer';

export interface MeshCitation {
  type: 'mission' | 'knowledge' | 'message' | 'external';
  missionId?: string;
  missionIdentifier?: string;
  documentId?: string;
  documentTitle?: string;
  chunkIndex?: number;
  messageId?: string;
  url?: string;
  excerpt?: string;
}

export interface MeshMessagePayload {
  id: string;
  conversationId: string;
  messageType: MeshMessageType;
  authorAgentId?: string | null;
  authorUserId?: string | null;
  authorName: string;
  authorKind: 'agent' | 'human';
  body: string;
  citations: MeshCitation[];
  parentId?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface MeshConversation {
  id: string;
  organisationId: string;
  title: string;
  status: ConversationStatus;
  missionId?: string | null;
  createdByAgentId?: string | null;
  createdByUserId?: string | null;
  metadata: Record<string, unknown>;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeshParticipant {
  id: string;
  conversationId: string;
  agentId?: string | null;
  userId?: string | null;
  role: ParticipantRole;
  joinedAt: string;
  leftAt?: string | null;
  name?: string;
  kind?: 'agent' | 'human';
}

export interface MeshSendPayload {
  messageType: MeshMessageType;
  body: string;
  citations?: MeshCitation[];
  parentId?: string | null;
}
