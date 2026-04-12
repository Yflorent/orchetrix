import type { Request, Response, NextFunction } from "express";
import { type ZodSchema } from "zod";
import { ApiError } from "../errors/index.js";

interface ValidationSchemas {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const errors: Record<string, unknown> = {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) errors.params = result.error.flatten().fieldErrors;
      else req.params = result.data as typeof req.params;
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) errors.query = result.error.flatten().fieldErrors;
      else req.query = result.data as typeof req.query;
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) errors.body = result.error.flatten().fieldErrors;
      else req.body = result.data;
    }

    if (Object.keys(errors).length > 0) {
      throw ApiError.badRequest("VALIDATION_ERROR", "Validation failed", errors);
    }

    next();
  };
}
