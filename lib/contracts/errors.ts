/**
 * Shared Zod v4 contract for standardized API error responses.
 */
import { z } from "zod";

export const ApiErrorCodeSchema = z.enum([
  "unauthorized",
  "forbidden",
  "rate_limited",
  "expired",
  "already_used",
  "unsafe_guide",
  "not_configured",
  "bad_request",
  "conflict",
]);

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string().min(1),
  }),
});

export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
