import { z } from 'zod';

export const versionSchema = z.uint32();

export const accessTokenResponseSchema = z.object({
  accessToken: z.string().min(1),
  userId: z.uuid(),
});

/** `GET /api/v1/users/me` contract. Unknown permission codes are kept for forward compatibility. */
export const currentUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  userName: z.string(),
  fullName: z.string(),
  permissions: z.array(z.string()),
  hasAllWarehousesAccess: z.boolean(),
  warehouseIds: z.array(z.uuid()),
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

/** `PagedResult<T>` from the API: pages start at 1 and `pageSize` is capped server-side. */
export function pagedResultSchema<T extends z.ZodType>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalCount: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  });
}
