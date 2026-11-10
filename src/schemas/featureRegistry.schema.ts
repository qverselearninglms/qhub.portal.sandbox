import { z } from "zod"

export const featureRegistryRecordSchema = z.object({
  key: z
    .string()
    .min(2, "Feature key must be at least 2 characters")
    .max(50, "Feature key is too long")
    .regex(
      /^[a-z][a-z0-9_]*$/,
      "Feature key must be snake_case and start with a letter"
    ),
  label: z.string().min(2, "Label is required").max(100),
  category: z.string().max(50).optional().nullable(),
  dependencies: z.array(z.string().min(1)).default([]),
  defaultEnabled: z.boolean().default(false),
  /*
   * THE FIVE MARKS, which the server has always sent and this schema has
   * never described. `FeatureRegistryController::serialize()` emits every one
   * of them unconditionally, and they are what tells a surface that a row is
   * not a switch: B176 §3's locked-row treatment is built out of exactly
   * these.
   *
   * Required rather than optional, because the server always sends them —
   * an absent one means the API changed under us, which is worth a parse
   * error rather than a silently-live control.
   */
  /** The key this row is a read-only alias of (B83 #3c), or null. */
  follows: z.string().nullable(),
  /** Which of the module's screens this build serves (B82 #1). */
  surfaces: z.object({
    portal: z.enum(["shipped", "pending"]),
    student: z.enum(["shipped", "pending"]),
  }),
  /** The module is being withdrawn, so the switch only moves off (B82 #2). */
  retired: z.boolean(),
  /** The key this one replaces (B82 #2), or null. Sits on the SUCCESSOR. */
  supersedes: z.string().nullable(),
  /** Sold separately, so only a QHub operator may switch it (B176 §3). */
  addOn: z.boolean(),
  /*
   * OPTIONAL, and this was a latent bug rather than a tidy-up. Both were
   * required, and `GET /portal-settings/registry` does not send either:
   * `serialize()` takes `$withTimestamps = false` by default and only
   * `store()` passes true. So this schema described a response shape the list
   * endpoint has never returned, and `featureRegistryListResponseSchema
   * .parse()` would have thrown on every tenant. Nothing noticed because
   * `featureRegistryApi.list()` casts instead of parsing — the parse path was
   * declared and never used.
   */
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  deletedAt: z.string().nullable().optional(),
})

export type FeatureRegistryRecord = z.infer<typeof featureRegistryRecordSchema>

export const upsertFeatureRegistrySchema = featureRegistryRecordSchema.pick({
  key: true,
  label: true,
  category: true,
  dependencies: true,
  defaultEnabled: true,
})

export type UpsertFeatureRegistryPayload = z.infer<
  typeof upsertFeatureRegistrySchema
>

export const featureRegistryListResponseSchema = z.object({
  registry: z.array(featureRegistryRecordSchema),
})

export const featureFlagsResponseSchema = z.object({
  flags: z.record(z.string(), z.boolean()),
})
