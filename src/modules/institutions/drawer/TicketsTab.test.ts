import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The institution drawer's Tickets tab draws priority P1–P3, like every other
 * ticket surface, through the one shared map in tickets/types.
 *
 * It used to print the stored enum (URGENT, HIGH, NORMAL) with its own
 * two-tone rule, and its composer offered LOW–URGENT pills. These pin the
 * canvas P map on the rows, the P-labels on the pills, and the write going
 * back out as the enum.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { rows } = vi.hoisted(() => ({ rows: { current: [] as unknown[] } }))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => ({
    data: {
      data: rows.current,
      meta: {
        total: rows.current.length,
        currentPage: 1,
        lastPage: 1,
        openCount: rows.current.length,
        unassignedCount: 0,
      },
    },
  }),
  useLogTicketForTenant: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/tickets/components/TicketDrawer", () => ({
  TicketDrawer: () => null,
}))

import {
  TicketsTab,
  newTicketPayload,
} from "@/modules/institutions/drawer/TicketsTab"
import type { Ticket, TicketPriority } from "@/modules/tickets/types"

function ticket(id: number, priority: TicketPriority): Ticket {
  return {
    id,
    reference: `TKT-${4400 + id}`,
    subject: `Subject ${id}`,
    category: "GENERAL",
    priority,
    status: "OPEN",
    raisedBy: null,
    createdAt: null,
    lastActivityAt: null,
  }
}

/** The PRIORITY column chip of each rendered row, in row order. */
function priorityChips(...priorities: TicketPriority[]) {
  rows.current = priorities.map((p, i) => ticket(i + 1, p))

  const html = renderToStaticMarkup(
    createElement(TicketsTab, {
      tenantId: 7,
      institution: "University of Lagos",
    })
  )

  return [
    ...html.matchAll(
      /<span class="qhub-mono" style="font-size:10px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
    ),
  ].map(([, color, background, label]) => ({ label, color, background }))
}

describe("the drawer Tickets tab PRIORITY column", () => {
  it("renders an URGENT row as P1 in the canvas P1 tone", () => {
    expect(priorityChips("URGENT")).toEqual([
      { label: "P1", color: "var(--neg)", background: "var(--neg-bg)" },
    ])
  })

  it("renders HIGH as P2 and NORMAL as P3 in their canvas tones", () => {
    expect(priorityChips("HIGH", "NORMAL")).toEqual([
      { label: "P2", color: "var(--warn)", background: "var(--warn-bg)" },
      { label: "P3", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  it("folds a LOW row into P3, like every other ticket surface (D-01)", () => {
    expect(priorityChips("LOW")).toEqual([
      { label: "P3", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  it("labels the priority filter pills P1–P3, not the enum's words", () => {
    rows.current = []

    const html = renderToStaticMarkup(
      createElement(TicketsTab, { tenantId: 7, institution: "Makerere" })
    )

    for (const level of ["P1", "P2", "P3"]) {
      expect(html).toContain(`>${level}</button>`)
    }
    for (const word of ["Urgent", "High", "Normal"]) {
      expect(html).not.toContain(`>${word}</button>`)
    }
  })
})

describe("the drawer composer's Create ticket", () => {
  it.each([
    ["P1", "URGENT"],
    ["P2", "HIGH"],
    ["P3", "NORMAL"],
  ] as const)("writes %s as %s", (level, stored) => {
    expect(
      newTicketPayload({
        tenantId: 7,
        subject: "  Video delivery failing  ",
        body: "  Since 03:02 WAT  ",
        priority: level,
      })
    ).toEqual({
      tenantId: 7,
      subject: "Video delivery failing",
      body: "Since 03:02 WAT",
      priority: stored,
    })
  })

  it("sends what newTicketPayload builds, starting on the drawn P2", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/institutions/drawer/TicketsTab.tsx"
      ),
      "utf8"
    )

    expect(code).toMatch(/log\.mutate\(\s*newTicketPayload\(/)
    expect(code).toMatch(/useState<PriorityLevel>\("P2"\)/)
    expect(code).not.toMatch(/"LOW"/)
  })
})
