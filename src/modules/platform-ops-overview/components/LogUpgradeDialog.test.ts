import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * "Log upgrade" as the draft draws it (MI:4207-4256).
 *
 * Two things had drifted. The COMPONENT chips listed the platform's own
 * services (API, Console, Moodle bridge…) rather than the six the canvas
 * offers, and the ROLLOUT segments sent SELECTED and CANARY — the names
 * "Cohort" and "Single tenant" were stored under before the central migration
 * 2026_09_20_000005 renamed the rows. Picking either of those two now gets a
 * 422 from the API, so these pin the keys as well as the labels.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/platform-ops-overview/hooks/use-ops-overview", () => ({
  useLogUpgrade: () => ({ isPending: false, mutate: vi.fn() }),
}))

import {
  LogUpgradeDialog,
  ROLLOUT,
  upgradePayload,
} from "@/modules/platform-ops-overview/components/LogUpgradeDialog"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-ops-overview/components/LogUpgradeDialog.tsx"
  ),
  "utf8"
)

/**
 * The source with its comments dropped and its line breaks flattened, so
 * prettier's wrapping is not a test and the paragraph explaining why the old
 * scope names are gone does not read as one of them.
 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

function render() {
  return (
    renderToStaticMarkup(createElement(LogUpgradeDialog, { onClose: () => {} }))
      .replace(/\s+/g, " ")
      // React escapes an apostrophe in text; a curly one would come through
      // as itself, so this decodes without hiding the difference.
      .replace(/&#x27;/g, "'")
  )
}

describe("the drawn chips and segments", () => {
  it("offers the six components the canvas draws", () => {
    const html = render()

    for (const component of [
      "Core",
      "Media",
      "Analytics",
      "Exports",
      "Identity",
      "Integrations",
    ]) {
      expect(html).toContain(`>${component}</button>`)
    }
  })

  it("drops the component list that was not drawn", () => {
    const html = render()

    for (const component of [
      "API",
      "Console",
      "Moodle bridge",
      "Database",
      "Payments",
      "Reports",
    ]) {
      expect(html).not.toContain(`>${component}</button>`)
    }
  })

  it("names the rollout segments Fleet-wide, Cohort and Single tenant", () => {
    const html = render()

    expect(ROLLOUT.map((r) => r.label)).toEqual([
      "Fleet-wide",
      "Cohort",
      "Single tenant",
    ])
    for (const label of ["Fleet-wide", "Cohort", "Single tenant"]) {
      expect(html).toContain(`>${label}</button>`)
    }
    expect(html).not.toContain(">Selected</button>")
    expect(html).not.toContain(">Canary</button>")
  })

  it("keeps the drawn WHEN segments and the footer sentence", () => {
    const html = render()

    expect(html).toContain(">Rolling out</button>")
    expect(html).toContain(">Scheduled</button>")
    expect(html).toContain(
      "Scheduled upgrades can be announced from the Announcements module."
    )
  })

  /** The canvas prints a straight apostrophe here (MI:4212). */
  it("writes tenants' consoles with a straight apostrophe", () => {
    expect(render()).toContain(
      "Tracked here and posted to affected tenants' consoles when it starts rolling out."
    )
    expect(CODE).not.toContain("&rsquo;")
  })
})

describe("what POST /platform/upgrades is asked for", () => {
  const form = {
    title: "  Grade export batching improvements  ",
    component: "Exports",
    version: " v1.4.0 ",
    scope: "FLEET_WIDE",
    status: "ROLLING_OUT",
    scheduledFor: "",
  }

  it("sends the scope values the API validates, not the old two", () => {
    expect(ROLLOUT.map((r) => r.key)).toEqual([
      "FLEET_WIDE",
      "COHORT",
      "SINGLE_TENANT",
    ])
    for (const { key } of ROLLOUT) {
      expect(upgradePayload({ ...form, scope: key }).rolloutScope).toBe(key)
    }
    expect(CODE).not.toContain("SELECTED")
    expect(CODE).not.toContain("CANARY")
  })

  it("trims the title and version, and sends a blank version as null", () => {
    expect(upgradePayload(form)).toEqual({
      title: "Grade export batching improvements",
      component: "Exports",
      version: "v1.4.0",
      rolloutScope: "FLEET_WIDE",
      status: "ROLLING_OUT",
      scheduledFor: null,
    })
    expect(upgradePayload({ ...form, version: "  " }).version).toBeNull()
  })

  it("reads a scheduled date on the Lagos clock, and only when scheduled", () => {
    expect(
      upgradePayload({
        ...form,
        status: "SCHEDULED",
        scheduledFor: "2026-09-03T02:00",
      }).scheduledFor
    ).toBe("2026-09-03T01:00:00.000Z")

    // A date left behind by a switch back to Rolling out is not sent.
    expect(
      upgradePayload({ ...form, scheduledFor: "2026-09-03T02:00" }).scheduledFor
    ).toBeNull()
  })
})
