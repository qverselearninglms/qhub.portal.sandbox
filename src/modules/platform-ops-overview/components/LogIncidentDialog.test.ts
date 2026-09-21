import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * "Log platform incident" as the draft draws it (MI:4175-4205).
 *
 * The dialog that shipped was a near-miss of that drawing: its own title, its
 * own subtitle, its own placeholder, a free-text "what is known so far" box
 * the canvas has no field for, three severity cards with glosses under them,
 * and "WHO IS AFFECTED" over a Platform-wide banner and a two-column grid.
 * These pin the drawn copy on the surface and the improvised parts off it.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { institutions } = vi.hoisted(() => ({
  institutions: { current: [] as Array<{ id: number; name: string }> },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitutions: () => ({ data: { data: institutions.current } }),
}))

vi.mock("@/modules/platform-ops-overview/hooks/use-ops-overview", () => ({
  useOpenIncident: () => ({ isPending: false, mutate: vi.fn() }),
}))

import {
  LogIncidentDialog,
  incidentPayload,
} from "@/modules/platform-ops-overview/components/LogIncidentDialog"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-ops-overview/components/LogIncidentDialog.tsx"
  ),
  "utf8"
)

/** The source with its line breaks flattened, so prettier's wrapping is not a test. */
const FLAT = SOURCE.replace(/\s+/g, " ")

function render() {
  institutions.current = [
    { id: 4, name: "University of Lagos" },
    { id: 9, name: "Ahmadu Bello University" },
  ]

  // The markup with its line breaks flattened too: a sentence React wrapped
  // over two source lines is one sentence on the page.
  return renderToStaticMarkup(
    createElement(LogIncidentDialog, { onClose: () => {} })
  ).replace(/\s+/g, " ")
}

describe("the drawn copy", () => {
  it("is titled Log platform incident, not Log incident", () => {
    const html = render()

    expect(html).toContain("Log platform incident")
    expect(html).toContain('aria-label="Log platform incident"')
    expect(html).not.toContain(">Log incident<")
  })

  it("says what opening one does, in the drawn sentence", () => {
    expect(render()).toContain(
      "Opens as Investigating, owned by you. Monitoring alarms open SEV-1s automatically."
    )
  })

  it("carries the drawn placeholder", () => {
    expect(render()).toContain(
      'placeholder="e.g. Video delivery failing in the Lagos PoP"'
    )
    expect(render()).not.toContain("Grade exports failing for large cohorts")
  })

  it("labels the chip row AFFECTED", () => {
    const html = render()

    expect(html).toContain(">AFFECTED<")
    expect(html).not.toContain("WHO IS AFFECTED")
  })

  /**
   * D-03: open incidents show in the affected tenants' own portals through
   * the existing maintenance/notice banner, and this sentence stays. It is
   * the drawn footer verbatim (MI:4197).
   */
  it("keeps the drawn footer sentence about the tenant status banner", () => {
    expect(render()).toContain(
      "Affected tenants see a status banner in their console while the incident is open."
    )
  })
})

describe("the fields the canvas draws, and only those", () => {
  it("offers SEV-1/2/3 beside the title, with no glosses under them", () => {
    const html = render()

    for (const label of ["SEV-1", "SEV-2", "SEV-3"]) {
      expect(html).toContain(`>${label}</button>`)
    }
    for (const gloss of [
      "Students cannot work",
      "Badly degraded",
      "Noticeable, not blocking",
    ]) {
      expect(html).not.toContain(gloss)
    }
    expect(html).not.toContain(">SEVERITY<")
  })

  it("drops the description box, in the markup and in the payload", () => {
    const html = render()

    expect(html).not.toContain("<textarea")
    expect(html).not.toContain("it is the internal record")
    expect(
      incidentPayload({
        title: "x",
        severity: "SEV2",
        platformWide: true,
        tenantIds: [],
      })
    ).not.toHaveProperty("detail")
  })

  it("draws Platform-wide as the first chip, not a banner over a grid", () => {
    const html = render()

    expect(html).toContain(">Platform-wide</button>")
    expect(html).not.toContain(
      "Every institution is told. Only when it genuinely affects all of them."
    )
    expect(html).not.toContain("repeat(2, 1fr)")
    expect(html).toContain(">University of Lagos</button>")
    expect(html).toContain(">Ahmadu Bello University</button>")
  })

  /** The running audience line under the chips is in no canvas. */
  it("drops the improvised audience line", () => {
    const html = render()

    expect(html).not.toContain("Pick who is affected")
    expect(html).not.toContain("will see a banner")
  })
})

describe("what POST /platform/incidents is asked for", () => {
  const form = {
    title: "  Video delivery failing in the Lagos PoP  ",
    severity: "SEV1",
    platformWide: false,
    tenantIds: [4, 9],
  }

  it("sends the trimmed title, the severity enum and the picked tenants", () => {
    expect(incidentPayload(form)).toEqual({
      title: "Video delivery failing in the Lagos PoP",
      severity: "SEV1",
      isPlatformWide: false,
      tenantIds: [4, 9],
    })
  })

  it("sends the API's severity keys, not the canvas labels", () => {
    for (const severity of ["SEV1", "SEV2", "SEV3"]) {
      expect(incidentPayload({ ...form, severity }).severity).toBe(severity)
    }
    expect(FLAT).not.toContain('key: "SEV-1"')
  })

  it("drops the tenant list once the incident is platform-wide", () => {
    expect(incidentPayload({ ...form, platformWide: true })).toEqual({
      title: "Video delivery failing in the Lagos PoP",
      severity: "SEV1",
      isPlatformWide: true,
      tenantIds: [],
    })
  })
})
