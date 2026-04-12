import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { ApiError, type ApiErrorResponse } from "../errors/index.js";
import { logger } from "../utils/logger.js";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId ?? "unknown";

  if (err instanceof ApiError) {
    const body: ApiErrorResponse = {
      status: err.status,
      code: err.code,
      message: err.message,
      details: err.details,
      requestId,
    };
    if (err.status >= 500) {
      logger.error({ err, requestId }, err.message);
    }
    res.status(err.status).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const body: ApiErrorResponse = {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: err.flatten().fieldErrors,
      requestId,
    };
    res.status(400).json(body);
    return;
  }

  logger.error({ err, requestId }, "Unhandled error");

  const body: ApiErrorResponse = {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "Internal server error",
    requestId,
  };
  res.status(500).json(body);
}
