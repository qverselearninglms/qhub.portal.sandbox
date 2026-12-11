import { readFileSync } from "node:fs"
import path from "node:path"

import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"

import { institutionKeys } from "@/modules/institutions/hooks/query-keys"

/**
 * CONFIRMING A SHORT NAME HAS TO REFRESH THE READ THAT DISPLAYS IT.
 *
 * ===================================================================
 * THE GAP THIS CLOSES
 * ===================================================================
 * `ShortNameCard` invalidated `["institutions", tenantId]` only. That prefix
 * reaches the go-live checklist, whose key is
 * `["institutions", tenantId, "go-live"]` — which is exactly why row 2 has
 * always been the one row that ticks itself.
 *
 * It does NOT reach the institution itself. `institutionKeys.detail(id)` is
 * `["institutions", "detail", id]`, so element 1 is the literal `"detail"`
 * where the invalidation puts the tenant's id. Two keys that look
 * interchangeable and are not.
 *
 * That cost nothing while the drawer read only `name` and `shortName` off the
 * institution, because confirming a name does not change either. B207 ask 11
 * put `shortNameConfirmed` on that payload and made the go-live card's heading
 * depend on it — so without this, confirming "KASU" ticks row 2 to ✓ and
 * leaves the button beside it reading "Mark Kaduna State University live" for
 * up to the global two-minute staleTime, and across tab switches that keep the
 * query mounted. The operator sees the console half-agree with itself.
 *
 * ===================================================================
 * WHY THE PREFIX RULE IS ASSERTED AND NOT ASSUMED
 * ===================================================================
 * This is the whole defect, and it is a claim about a library's matching
 * semantics rather than about our code. So it is measured against a real
 * `QueryClient` — the same reason `go-live-freshness.test.tsx` exists.
 */
describe("confirming a short name and the institution read", () => {
  /** What the card does on a successful confirm, as keys. */
  const INVALIDATES = ["institutions", 41] as const

  const matches = (
    invalidated: readonly unknown[],
    key: readonly unknown[]
  ) => {
    const client = new QueryClient()

    client.setQueryData(key, { seen: true })
    client.invalidateQueries({ queryKey: invalidated })

    const state = client.getQueryCache().find({ queryKey: key })

    return state?.isStale() === true
  }

  it("reaches the go-live checklist, which is why row 2 self-ticks", () => {
    expect(matches(INVALIDATES, ["institutions", 41, "go-live"])).toBe(true)
  })

  it("does NOT reach the institution detail read on its own", () => {
    /*
     * The measurement the fix is built on. If this ever returns true the
     * second invalidation below is redundant and should go — but it returns
     * false, because `detail(41)` is ["institutions","detail",41].
     */
    expect(matches(INVALIDATES, institutionKeys.detail(41))).toBe(false)
    expect(institutionKeys.detail(41)[1]).toBe("detail")
  })

  it("is reached once the detail key is invalidated too", () => {
    expect(
      matches(institutionKeys.detail(41), institutionKeys.detail(41))
    ).toBe(true)
  })

  it("is invalidated by the card, which is the fix", () => {
    /*
     * Read off the source, because the invalidation lives in a mutation's
     * onSuccess — reachable only by driving a real confirm through the card,
     * which this module's other short-name test does not stand up either.
     *
     * Comments stripped first: the fix carries a docblock that names the key
     * it adds, so against the raw text this would pass on the explanation
     * alone, even if the call were deleted.
     */
    const source = readFileSync(
      path.join(__dirname, "ShortNameCard.tsx"),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

    expect(source).toContain("institutionKeys.detail(tenantId)")
  })
})
