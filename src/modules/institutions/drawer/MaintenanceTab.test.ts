import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The drawer's Maintenance tab has two states an operator must never confuse:
 * a window that is only announced, with the tenant's portal still serving,
 * and one that has actually closed the portal. The chip used to say
 * "ANNOUNCED" and "PORTAL CLOSED", which reads as the same tense twice —
 * the canvas says "ANNOUNCED · portal still open" and "PORTAL CLOSED NOW"
 * (MI:7127-7134) precisely because the difference is what is happening right
 * now to the tenant's learners.
 *
 * These pin the two chips, the close-now confirmation copy, and the fact
 * that reopening takes no confirmation beat — the canvas draws mwReopen
 * acting directly (MI:7161-7163).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/modules/platform-controls/hooks/use-controls", () => ({
  useScheduleMaintenance: () => ({ isPending: false, mutate: vi.fn() }),
  useClearMaintenance: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

import {
  MaintenanceTab,
  closePortalConfirm,
} from "@/modules/institutions/drawer/MaintenanceTab"
import type { Institution } from "@/modules/institutions/types"

type MaintenanceWindow = NonNullable<Institution["maintenance"]>

function institution(maintenance: MaintenanceWindow | null): Institution {
  return {
    id: 7,
    uuid: "2f6f0f4e-2a1a-4c5b-9a1e-6c3d0b7f4a11",
    name: "University of Lagos",
    slug: "unilag",
    shortName: "UNILAG",
    status: "ACTIVE",
    plan: "SCALE",
    maintenance,
    logoUrl: null,
    supportEmail: null,
    supportPhone: null,
    dedicatedDatabaseServer: false,
    provisionedAt: null,
    createdAt: null,
    domains: [],
  }
}

function markup(active: boolean): string {
  return renderToStaticMarkup(
    createElement(MaintenanceTab, {
      institution: institution({
        message: "Database upgrade — nothing to do on your side.",
        startsAt: "2026-09-19T01:00:00Z",
        endsAt: "2026-09-19T04:00:00Z",
        active,
      }),
    })
  )
}

/** The state chip: its words and the tone it is drawn in. */
function stateChip(active: boolean) {
  const found = markup(active).match(
    /<span class="qhub-mono" style="font-size:9\.5px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/
  )

  if (!found) throw new Error("no state chip rendered")

  const [, color, background, text] = found

  return { text, color, background }
}

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/MaintenanceTab.tsx"
  ),
  "utf8"
)

describe("the Maintenance tab state chip", () => {
  it("says the portal is closed NOW while the window is active", () => {
    expect(stateChip(true)).toEqual({
      text: "PORTAL CLOSED NOW",
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })

  it("says an announced window leaves the portal open", () => {
    expect(stateChip(false)).toEqual({
      text: "ANNOUNCED · portal still open",
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
  })

  it("no longer draws the two states in the same bare tense", () => {
    expect(markup(true)).not.toContain(">PORTAL CLOSED<")
    expect(markup(false)).not.toContain(">ANNOUNCED<")
  })

  it("offers close-now and cancel on an announced window only", () => {
    const announced = markup(false)

    expect(announced).toContain("Close portal now")
    expect(announced).toContain("Cancel window")
    expect(announced).not.toContain("Reopen now")
  })

  it("offers reopen on a closed portal only", () => {
    const closed = markup(true)

    expect(closed).toContain("Reopen now")
    expect(closed).not.toContain("Close portal now")
  })
})

describe("the close-portal-now confirmation", () => {
  it("names the tenant and what its people see, as drawn", () => {
    expect(closePortalConfirm("University of Lagos")).toEqual({
      title: "Close University of Lagos's portal for maintenance now?",
      body: "Every learner and staff member sees the branded maintenance page immediately, with your message and the reopening time. Active sessions are ended gracefully.",
      label: "Close portal",
      danger: true,
    })
  })

  it("carries whichever tenant the drawer is open on", () => {
    expect(closePortalConfirm("Makerere").title).toBe(
      "Close Makerere's portal for maintenance now?"
    )
  })

  it("is the copy the Close portal now button actually asks", () => {
    expect(source).toMatch(
      /await confirm\(\s*closePortalConfirm\(institution\.name\)\s*\)/
    )
  })
})

describe("reopening the portal", () => {
  it("acts directly, with no confirmation beat", () => {
    expect(source).toMatch(
      /<Outline tone="accent" onClick=\{\(\) => clear\.mutate\(\)\}>/
    )
    expect(source).not.toMatch(/label: "Reopen now"/)
  })

  it("leaves closing as the tab's one confirmed action", () => {
    expect(source.match(/await confirm\(/g)).toHaveLength(1)
  })
})
