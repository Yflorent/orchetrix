export type ErrorCode =
  | "AUTH_INVALID_TOKEN"
  | "AUTH_INSUFFICIENT_PERMISSIONS"
  | "AUTH_TOKEN_EXPIRED"
  | "AUTH_EMAIL_EXISTS"
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_SESSION_EXPIRED"
  | "ORGANISATION_NOT_FOUND"
  | "ORGANISATION_SLUG_CONFLICT"
  | "MISSION_NOT_FOUND"
  | "MISSION_LOCKED"
  | "MISSION_STALE_UPDATE"
  | "MISSION_LOCK_EXPIRED"
  | "AGENT_NOT_FOUND"
  | "AGENT_BUDGET_EXCEEDED"
  | "AGENT_BUDGET_NOT_FOUND"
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
  | "INTERNAL_ERROR";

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
