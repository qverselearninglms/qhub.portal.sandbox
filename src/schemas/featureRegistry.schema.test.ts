import { describe, expect, it } from "vitest"

import {
  featureRegistryListResponseSchema,
  featureRegistryRecordSchema,
  upsertFeatureRegistrySchema,
} from "@/schemas/featureRegistry.schema"

/**
 * The registry schema against what the server actually sends.
 *
 * TWO DEFECTS MET AT ONCE HERE, and the second is why this file exists rather
 * than a line in someone's notes.
 *
 * The first: `createdAt` and `updatedAt` were REQUIRED, and
 * `GET /portal-settings/registry` sends neither.
 * `FeatureRegistryController::serialize()` takes `$withTimestamps = false` and
 * only `store()` passes true, so the list response has never carried them.
 * `featureRegistryListResponseSchema.parse()` would therefore have thrown on
 * every tenant.
 *
 * The second is why nobody noticed: `featureRegistryApi.list()` is
 * `apiClient.get<FeatureRegistryListResponse>(...)`, a type ASSERTION. The
 * parse path was declared and never called, so the schema was describing a
 * shape nothing checked it against. A schema that is never run is a comment
 * with syntax.
 *
 * The five marks have the same history from the other direction: the server
 * has always sent `follows`, `surfaces`, `retired`, `supersedes` and now
 * `addOn`, and the schema described none of them — so the one thing a surface
 * needs in order to know a row is NOT a switch was being dropped silently (the
 * object is not `.strict()`, so an undeclared field is stripped without
 * error). B176 §3's locked-row treatment is built entirely out of these five.
 *
 * The fixtures below are the server's own serialiser read field by field, not
 * a shape invented here.
 */

/** One row of `GET /portal-settings/registry`, as serialize() emits it. */
function wireRow(over: Record<string, unknown> = {}) {
  return {
    id: 7,
    key: "messaging",
    label: "Messaging · paid add-on",
    category: "Communication",
    dependencies: [],
    defaultEnabled: false,
    follows: null,
    surfaces: { portal: "shipped", student: "shipped" },
    retired: false,
    supersedes: null,
    addOn: true,
    ...over,
  }
}

describe("a row of the list response", () => {
  it("parses what the list endpoint sends, timestamps and all absent", () => {
    const parsed = featureRegistryRecordSchema.parse(wireRow())

    expect(parsed.key).toBe("messaging")
    expect(parsed.addOn).toBe(true)
    expect(parsed.createdAt).toBeUndefined()
    expect(parsed.updatedAt).toBeUndefined()
  })

  it("still parses the upsert response, which DOES send timestamps", () => {
    // store() serialises with $withTimestamps = true, so both shapes have to
    // pass one schema — which is the reason the fields are optional rather
    // than removed.
    const parsed = featureRegistryRecordSchema.parse(
      wireRow({
        createdAt: "2026-11-09T20:55:02.000Z",
        updatedAt: "2026-11-09T20:55:02.000Z",
      })
    )

    expect(parsed.createdAt).toBe("2026-11-09T20:55:02.000Z")
  })

  it("keeps all five marks instead of stripping them", () => {
    const parsed = featureRegistryRecordSchema.parse(
      wireRow({
        key: "hostel_management",
        label: "Hostel management (legacy)",
        retired: true,
        addOn: false,
        surfaces: { portal: "pending", student: "shipped" },
        follows: "payments",
        supersedes: "something_else",
      })
    )

    // Named individually rather than with toMatchObject: the defect was that
    // each one was absent from the schema and therefore dropped, so each one
    // has to be read back.
    expect(parsed.follows).toBe("payments")
    expect(parsed.surfaces).toEqual({ portal: "pending", student: "shipped" })
    expect(parsed.retired).toBe(true)
    expect(parsed.supersedes).toBe("something_else")
    expect(parsed.addOn).toBe(false)
  })

  it("refuses a response that stopped sending a mark", () => {
    /*
     * THE DISCRIMINATING CASE. Optional-with-a-default would also make every
     * case above pass, and would read a server that stopped sending `addOn`
     * as "not an add-on" — i.e. a paid module drawn with a live switch. The
     * marks decide whether a control exists at all, so their absence is a
     * parse error, not a default.
     */
    for (const mark of [
      "follows",
      "surfaces",
      "retired",
      "supersedes",
      "addOn",
    ]) {
      const row = wireRow()
      delete (row as Record<string, unknown>)[mark]

      expect(
        featureRegistryRecordSchema.safeParse(row).success,
        `a response missing '${mark}' parsed anyway, so a locked row could draw as a switch`
      ).toBe(false)
    }
  })

  it("accepts only the two surface words", () => {
    expect(
      featureRegistryRecordSchema.safeParse(
        wireRow({ surfaces: { portal: "soon", student: "shipped" } })
      ).success
    ).toBe(false)
  })

  it("parses a whole list response", () => {
    const parsed = featureRegistryListResponseSchema.parse({
      registry: [
        wireRow(),
        wireRow({ key: "payments", label: "Fee payments", addOn: false }),
      ],
    })

    expect(parsed.registry).toHaveLength(2)
    expect(parsed.registry.map((r) => r.addOn)).toEqual([true, false])
  })
})

describe("the upsert payload", () => {
  it("still offers exactly the five writable fields", () => {
    /*
     * The marks must NOT join this pick. `FeatureRegistryController::store()`
     * refuses to write any of them, and `add_on` in particular is what stops
     * a school raising a module it has not bought — an upsert that could
     * clear it would make that refusal one request deep. Asserted as the
     * exact key set, because a widened pick is invisible at the typecheck.
     */
    expect(Object.keys(upsertFeatureRegistrySchema.shape).sort()).toEqual([
      "category",
      "defaultEnabled",
      "dependencies",
      "key",
      "label",
    ])
  })
})
