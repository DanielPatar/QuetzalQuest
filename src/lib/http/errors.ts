export type ErrorCode =
  | "UNAUTHENTICATED" | "ACCOUNT_LOCKED" | "NOT_FOUND" | "BAD_REQUEST" | "PAYLOAD_TOO_LARGE" | "CONFLICT"
  | "EVALUATION_IN_PROGRESS" | "RATE_LIMITED" | "BUDGET" | "AI_UNAVAILABLE" | "AI_FAILED" | "AI_CONSENT_REQUIRED"
  | "FORBIDDEN_ORIGIN" | "LIMIT_REACHED" | "REAUTH_REQUIRED" | "ONBOARDING_REQUIRED" | "INTERNAL";

export class ApiError extends Error {
  constructor(public readonly code: ErrorCode, public readonly status: number, public readonly extra: Record<string, unknown> = {}) {
    super(code);
  }
}

export const notFound = () => new ApiError("NOT_FOUND", 404);
export const badRequest = (details?: string) => new ApiError("BAD_REQUEST", 400, details ? { details } : {});
