export type ErrorCode =
  | "AUTH_INVALID_TOKEN"
  | "AUTH_INSUFFICIENT_PERMISSIONS"
  | "AUTH_TOKEN_EXPIRED"
  | "AUTH_EMAIL_EXISTS"
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_SESSION_EXPIRED"
  | "AUTH_ACCOUNT_LOCKED"
  | "ORGANISATION_NOT_FOUND"
  | "ORGANISATION_SLUG_CONFLICT"
  | "MISSION_NOT_FOUND"
  | "MISSION_LOCKED"
  | "MISSION_STALE_UPDATE"
  | "MISSION_LOCK_EXPIRED"
  | "LABEL_NOT_FOUND"
  | "LABEL_DUPLICATE"
  | "AGENT_NOT_FOUND"
  | "AGENT_BUDGET_EXCEEDED"
  | "AGENT_BUDGET_NOT_FOUND"
  | "AGENT_SELF_REPORT"
  | "BUDGET_INVALID_AMOUNT"
  | "PULSE_CONCURRENT_LIMIT"
  | "ADAPTER_ERROR"
  | "ADAPTER_AUTH_FAILED"
  | "ADAPTER_RATE_LIMITED"
  | "ADAPTER_TIMEOUT"
  | "ADAPTER_NOT_FOUND"
  | "ADAPTER_CANCELLED"
  | "ALERT_RULE_NOT_FOUND"
  | "ALERT_NOT_FOUND"
  | "EMAIL_CONFIG"
  | "INVALID_TOKEN"
  | "VALIDATION_ERROR"
  | "RATE_LIMIT_EXCEEDED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR"
  | "VAULT_KEY_NOT_FOUND"
  | "VAULT_SECRET_NOT_FOUND"
  | "VAULT_DECRYPT_FAILED"
  | "SSO_PROVIDER_NOT_FOUND"
  | "SSO_INVALID_STATE"
  | "SSO_INVALID_ASSERTION"
  | "SSO_SIGNATURE_INVALID"
  | "SSO_ISSUER_MISMATCH"
  | "SSO_TOKEN_EXCHANGE_FAILED"
  | "SSO_DISABLED"
  | "APPROVAL_POLICY_NOT_FOUND"
  | "APPROVAL_POLICY_INVALID"
  | "APPROVAL_REQUEST_NOT_FOUND"
  | "APPROVAL_STEP_NOT_FOUND"
  | "APPROVAL_NOT_PENDING"
  | "APPROVAL_FORBIDDEN"
  | "APPROVAL_DELEGATION_NOT_FOUND"
  | "APPROVAL_DELEGATION_INVALID"
  | "RBAC_ROLE_NOT_FOUND"
  | "RBAC_ROLE_CONFLICT"
  | "RBAC_ROLE_CYCLE"
  | "RBAC_ROLE_INVALID"
  | "RBAC_ROLE_SYSTEM"
  | "RBAC_ROLE_HAS_CHILDREN"
  | "RBAC_DEPT_NOT_FOUND"
  | "RBAC_DEPT_CONFLICT"
  | "RBAC_DEPT_INVALID"
  | "RBAC_PERMISSION_UNKNOWN"
  | "KNOWLEDGE_DOC_NOT_FOUND"
  | "KNOWLEDGE_DOC_SLUG_CONFLICT"
  | "KNOWLEDGE_DOC_NOT_INDEXED"
  | "KNOWLEDGE_TAG_NOT_FOUND"
  | "KNOWLEDGE_TAG_SLUG_CONFLICT"
  | "KNOWLEDGE_CHUNK_NOT_FOUND"
  | "KNOWLEDGE_EMBEDDING_FAILED"
  | "KNOWLEDGE_RAG_NO_RESULTS"
  | "CAPACITE_NOT_FOUND"
  | "CAPACITE_SLUG_CONFLICT"
  | "CAPACITE_VERSION_NOT_FOUND"
  | "CAPACITE_VERSION_CONFLICT"
  | "CAPACITE_VERSION_INVALID"
  | "CAPACITE_DEPENDENCY_CYCLE"
  | "CAPACITE_DEPENDENCY_NOT_FOUND"
  | "CAPACITE_IMPORT_INVALID"
  | "SANDBOX_NOT_FOUND"
  | "SANDBOX_SLUG_CONFLICT"
  | "SANDBOX_QUOTA_EXCEEDED"
  | "SANDBOX_SOURCE_NOT_FOUND"
  | "SANDBOX_EXPIRED"
  | "REPLAY_SCENARIO_NOT_FOUND"
  | "REPLAY_RUN_NOT_FOUND"
  | "REPLAY_ALREADY_RUNNING"
  | "REPLAY_NO_PULSES"
  | "MCP_SERVER_NOT_FOUND"
  | "MCP_SERVER_NAME_CONFLICT"
  | "WORKSPACE_NOT_FOUND"
  | "WORKSPACE_PROJECT_NOT_FOUND"
  | "WORKSPACE_AGENT_ALREADY_ASSIGNED"
  | "WORKSPACE_REQUIRES_PATH"
  | "AGENT_CAPACITE_EXISTS"
  | "AGENT_CAPACITE_NOT_FOUND"
  | "DOCUMENT_NOT_FOUND"
  | "KNOWLEDGE_SHARE_NOT_FOUND"
  | "WORKFLOW_TEMPLATE_NOT_FOUND"
  | "WORKFLOW_RUN_NOT_FOUND"
  | "WORKFLOW_EMPTY";

export interface ApiErrorResponse {
  status: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
  requestId: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown) {
    return new ApiError(400, code, message, details);
  }

  static unauthorized(message = "Authentication required") {
    return new ApiError(401, "AUTH_INVALID_TOKEN", message);
  }

  static forbidden(message = "Insufficient permissions") {
    return new ApiError(403, "AUTH_INSUFFICIENT_PERMISSIONS", message);
  }

  static notFound(code: ErrorCode = "NOT_FOUND", message = "Resource not found") {
    return new ApiError(404, code, message);
  }

  static conflict(code: ErrorCode, message: string) {
    return new ApiError(409, code, message);
  }

  static tooMany(code: ErrorCode = "RATE_LIMIT_EXCEEDED", message = "Too many requests") {
    return new ApiError(429, code, message);
  }
}
