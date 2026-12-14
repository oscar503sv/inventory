import { z } from 'zod';

/** RFC 7807 payload as produced by the API's exception middleware. */
export const problemDetailsSchema = z.object({
  type: z.string().optional(),
  code: z.string().optional(),
  productId: z.uuid().optional(),
  title: z.string().optional(),
  status: z.number().int().optional(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  correlationId: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
});

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
