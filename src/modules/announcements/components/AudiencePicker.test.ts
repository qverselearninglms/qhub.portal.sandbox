import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * Who an announcement goes to, and how large that is.
 *
 * The picker used to offer a third audience nobody drew ("By programme type"),
 * label the tenant cards with a slug, and say "Reaches 3 institutions" without
 * ever counting a learner. The canvas counts both, in one sentence, before the
 * send.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
import {
  AUDIENCE_SEGMENT,
  AudiencePicker,
  TARGET_CARDS,
  audienceNote,
  compact,
  estateTenants,
  largestTenants,
  reachOf,
  reachText,
  tenantSub,
  type AudienceTenant,
} from "@/modules/announcements/components/AudiencePicker"
import type { EstateInstitution } from "@/modules/platform-observability/types"

const FLEET = { institutions: 118, learners: 1_240_000 }

function institution(
  over: Partial<EstateInstitution> & { id: number; name: string }
): EstateInstitution {
  return {
    slug: over.name.toLowerCase().replace(/\s+/g, "-"),
    domain: null,
    ownerName: null,
    status: "ACTIVE",
    plan: null,
    programCategories: [],
    health: "OK",
    issues: 0,
    openIssue: null,
    contactEmail: null,
    students: 0,
    lecturers: 0,
    programs: 0,
    activity24h: 0,
    capturedAt: null,
    healthScore: null,
    modules: [],
    integrations: {},
    storage: { usedBytes: 0, quotaBytes: null },
    ...over,
  }
}

const estate = [
  institution({ id: 1, name: "Adeyemi College", students: 8320 }),
  institution({ id: 2, name: "Bells University", students: 2140 }),
  institution({ id: 3, name: "Crescent University", students: 940 }),
]

const tenants = estateTenants(estate)

function render(
  audience: "ALL" | "SELECTED",
  tenantIds: number[] = []
): string {
  return renderToStaticMarkup(
    createElement(AudiencePicker, {
      audience,
      tenantIds,
      tenants: largestTenants(tenants),
      reach: reachOf(audience, tenantIds, tenants, FLEET),
      onChange: vi.fn(),
    })
  )
}

describe("the audience segment", () => {
  it("offers the two drawn audiences and no programme-type third", () => {
    expect(AUDIENCE_SEGMENT.map((o) => o.label)).toEqual([
      "All institutions",
      "Select institutions",
    ])
    expect(render("ALL")).not.toContain("By programme type")
  })

  it("shows the tenant cards only while targeting", () => {
    expect(render("ALL")).not.toContain("Adeyemi College")
    expect(render("SELECTED")).toContain("Adeyemi College")
  })
})

describe("the tenant cards", () => {
  it("shows the largest tenants first, and only as many as the note promises", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      institution({ id: i + 1, name: `School ${i + 1}`, students: i * 100 })
    )

    const cards = largestTenants(estateTenants(many))

    expect(cards).toHaveLength(TARGET_CARDS)
    expect(cards[0]!.name).toBe("School 12")
    expect(cards.map((c) => c.learners)).toEqual([
      1100, 1000, 900, 800, 700, 600, 500, 400,
    ])
  })

  it("names the learners it can count and marks the country it cannot", () => {
    expect(tenantSub({ id: 1, name: "Adeyemi College", learners: 8320 })).toBe(
      "8,320 learners · —"
    )
    expect(render("SELECTED")).toContain("8,320 learners · —")
  })
})

describe("the tally", () => {
  it("is the whole estate fleet-wide", () => {
    expect(reachOf("ALL", [], tenants, FLEET)).toEqual(FLEET)
    expect(audienceNote("ALL", FLEET)).toBe(
      "Fleet-wide · 118 institutions · ~1.24M learners. The eight largest tenants are shown when targeting."
    )
  })

  it("counts the picked institutions and their learners", () => {
    expect(reachOf("SELECTED", [1, 3], tenants, FLEET)).toEqual({
      institutions: 2,
      learners: 9260,
    })
    expect(
      audienceNote("SELECTED", reachOf("SELECTED", [1, 3], tenants, FLEET))
    ).toBe("2 selected · 9,260 learners")
  })

  it("refuses to short-count a tenant the estate has no figure for", () => {
    // An id the rollup does not carry: the count would be missing a whole
    // institution's learners and read as a smaller send than it is.
    expect(reachOf("SELECTED", [1, 99], tenants, FLEET)).toEqual({
      institutions: 2,
      learners: null,
    })
    expect(audienceNote("SELECTED", { institutions: 2, learners: null })).toBe(
      "2 selected · — learners"
    )
  })

  it("claims nothing while the estate has not answered", () => {
    const unmeasured = { institutions: null, learners: null }

    expect(reachText("ALL", unmeasured)).toBe("— institutions · — learners")
    expect(audienceNote("SELECTED", unmeasured)).toBe("0 selected · — learners")
  })

  it("abbreviates the way the rest of the console does", () => {
    expect(compact(1_240_000)).toBe("1.24M")
    expect(compact(10_460)).toBe("10.5k")
    expect(compact(8320)).toBe("8,320")
  })
})

describe("picking", () => {
  it("marks a picked card pressed", () => {
    expect(render("SELECTED", [1])).toContain('aria-pressed="true"')
    expect(render("SELECTED")).not.toContain('aria-pressed="true"')
  })
})

describe("the estate rows", () => {
  it("carries each tenant's id, name and learner count", () => {
    const first: AudienceTenant = tenants[0]!

    expect(first).toEqual({ id: 1, name: "Adeyemi College", learners: 8320 })
  })
})
