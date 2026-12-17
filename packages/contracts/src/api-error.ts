import { z } from "zod";

export const ApiErrorSchema = z.object({
  statusCode: z.number().int().min(400).max(599),
  code: z.string().min(1),
  message: z.string().min(1),
  requestId: z.string().optional(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;