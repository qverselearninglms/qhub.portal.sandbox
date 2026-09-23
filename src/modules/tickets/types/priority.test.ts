import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Ticket priority: P1–P3 on screen, the stored enum on the wire.
 *
 * Log ticket posted the P-label as-is and the API refused every submit with a
 * 422, because it validates against Ticket::PRIORITIES and "P1" is not one of
 * them. One map now carries the label both ways; these pin it.
 */
const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post } }))

/**
 * Enough of the drawer's surroundings to render it to a string: the ticket it
 * shows, the session it reads the signed-in account from, and the mutations
 * its buttons hang off. No DOM, no JSX in this file — createElement, like
 * the drawer Tickets tab's own tests.
 */
const { drawn } = vi.hoisted(() => ({
  drawn: { current: null as unknown },
}))

vi.mock("next-auth/react", () => ({ useSession: () => ({ data: null }) }))

vi.mock("@/modules/tickets/hooks/use-tickets", () => {
  const mutation = () => ({ isPending: false, mutate: vi.fn() })

  return {
    usePlatformTicket: () => ({ data: drawn.current }),
    useReplyToTicket: mutation,
    useUpdateTicket: mutation,
    useAcceptTicket: mutation,
    useAssignTicket: mutation,
    useTicketAssignees: () => ({ data: [] }),
    useUnassignTicket: mutation,
  }
})

import {
  emailWins,
  logTicketPayload,
  platformTicketsService,
} from "@/modules/tickets/services/tickets.service"
import { TicketDrawer } from "@/modules/tickets/components/TicketDrawer"
import {
  PRIORITY_LEVELS,
  PRIORITY_TO_ENUM,
  priorityDisplay,
  priorityLevel,
  priorityMeta,
  type Ticket,
  type TicketPriority,
} from "@/modules/tickets/types"

/** app/Models/Central/Ticket.php PRIORITIES — the backend's `Rule::in`. */
const BACKEND_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"]

/** PlatformTicketController::logForTenant's validated keys. */
const BACKEND_LOG_KEYS = [
  "tenantId",
  "subject",
  "category",
  "priority",
  "body",
  "assignedTo",
  "assignedEmail",
]

const form = (
  overrides: Partial<Parameters<typeof logTicketPayload>[0]> = {}
) => ({
  tenantId: 7,
  subject: "  Video delivery failing  ",
  body: "  Since 03:02 WAT  ",
  priority: "P2" as const,
  assignedTo: null,
  assignedEmail: "",
  ...overrides,
})

describe("the priority map", () => {
  it.each([
    ["P1", "URGENT"],
    ["P2", "HIGH"],
    ["P3", "NORMAL"],
  ] as const)("round-trips %s <-> %s", (level, stored) => {
    expect(PRIORITY_TO_ENUM[level]).toBe(stored)
    expect(priorityLevel(stored)).toBe(level)
    expect(priorityLevel(PRIORITY_TO_ENUM[level])).toBe(level)
  })

  it("has no path to LOW", () => {
    expect(Object.values(PRIORITY_TO_ENUM)).not.toContain("LOW")

    for (const level of PRIORITY_LEVELS) {
      expect(logTicketPayload(form({ priority: level })).priority).not.toBe(
        "LOW"
      )
    }
  })

  it("draws each level in the P map's tone", () => {
    expect(priorityDisplay("URGENT")).toEqual({
      label: "P1",
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
    expect(priorityDisplay("HIGH")).toEqual({
      label: "P2",
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(priorityDisplay("NORMAL")).toEqual({
      label: "P3",
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })

  it("folds LOW into P3 on the chip, in the P3 tone (README:1487)", () => {
    expect(priorityLevel("LOW")).toBe("P3")
    expect(priorityDisplay("LOW")).toEqual({
      label: "P3",
      color: "var(--txt3)",
      background: "var(--panel)",
    })

    // Narrowed to the chip by bundle 67 ruling 13, which left this half of
    // D-01 standing: the pill a LOW ticket wears is still byte-identical to
    // a NORMAL one. What the ruling corrected is the meta line, and that is
    // priorityMeta's, below.
    expect(priorityDisplay("LOW")).toEqual(priorityDisplay("NORMAL"))
  })

  it("labels every stored priority — none renders its raw enum text", () => {
    for (const stored of BACKEND_PRIORITIES as TicketPriority[]) {
      expect(PRIORITY_LEVELS).toContain(priorityDisplay(stored).label)
    }
  })
})

/**
 * Bundle 67 ruling 13 (README:1487): LOW folds into P3 on display
 * ("P3 · low" in the meta); never created.
 *
 * The fold stands — a LOW ticket is a P3 — but the meta no longer hides
 * which stored priority it was folded from. That correction is the half of
 * D-01 the ruling overturned; the never-created half it left alone, and the
 * map above still has no path to LOW.
 */
describe("priorityMeta", () => {
  it("says the fold out loud for a stored LOW", () => {
    expect(priorityMeta("LOW")).toBe("P3 · low")
  })

  it("is the bare P-label for every priority the console can write", () => {
    expect(priorityMeta("NORMAL")).toBe("P3")
    expect(priorityMeta("HIGH")).toBe("P2")
    expect(priorityMeta("URGENT")).toBe("P1")
  })

  it("tells LOW from NORMAL, where the chip deliberately does not", () => {
    expect(priorityMeta("LOW")).not.toBe(priorityMeta("NORMAL"))
    expect(priorityDisplay("LOW")).toEqual(priorityDisplay("NORMAL"))
  })

  it("heads its answer with the same P-label the chip carries", () => {
    for (const stored of BACKEND_PRIORITIES as TicketPriority[]) {
      expect(
        priorityMeta(stored).startsWith(priorityDisplay(stored).label)
      ).toBe(true)
    }
  })
})

/** A ticket carrying only the fields the drawer's header reads. */
const drawerTicket = (priority: TicketPriority): Ticket =>
  ({
    id: 1,
    reference: "TKT-4481",
    subject: "Results page is blank",
    category: "BUG",
    priority,
    status: "OPEN",
    institution: "University of Lagos",
    raisedBy: "A. Bello",
    createdAt: null,
    lastActivityAt: null,
    messages: [],
  }) as unknown as Ticket

/** The header's meta line, the one under the subject, as the drawer renders it. */
const META =
  /<div style="font-size:12px;color:var\(--txt3\);margin-top:2px">([^<]*)<\/div>/

/**
 * The drawer rendered to a string, with the separators React puts between
 * adjacent text nodes on the server dropped, so the meta reads as one line.
 */
function drawerMeta(priority: TicketPriority): string {
  drawn.current = drawerTicket(priority)

  const markup = renderToStaticMarkup(
    createElement(TicketDrawer, { ticketId: 1, onClose: () => {} })
  ).replace(/<!--[\s\S]*?-->/g, "")

  return META.exec(markup)?.[1] ?? ""
}

describe("the drawer meta line", () => {
  it('heads a LOW ticket\'s meta with "P3 · low" (README:1487)', () => {
    expect(drawerMeta("LOW")).toBe(
      "P3 · low · University of Lagos · BUG · raised by A. Bello"
    )
  })

  it("heads every other ticket with the P-label alone", () => {
    expect(drawerMeta("NORMAL")).toBe(
      "P3 · University of Lagos · BUG · raised by A. Bello"
    )
    expect(drawerMeta("NORMAL")).not.toContain("low")
    expect(drawerMeta("URGENT")).toBe(
      "P1 · University of Lagos · BUG · raised by A. Bello"
    )
    expect(drawerMeta("HIGH")).toBe(
      "P2 · University of Lagos · BUG · raised by A. Bello"
    )
  })
})

/**
 * The fold is one way. LOW is drawn as P3; P3 is still written as NORMAL, so
 * nothing the console sends can create a LOW ticket.
 */
describe("the fold is read-only", () => {
  it("writes P3 as NORMAL, never as LOW", () => {
    expect(PRIORITY_TO_ENUM.P3).toBe("NORMAL")
    expect(logTicketPayload(form({ priority: "P3" })).priority).toBe("NORMAL")
  })
})

/** The draft's assignee rule, in the one place the form and payload share. */
describe("emailWins", () => {
  it("is true for an address, whatever the spacing", () => {
    expect(emailWins("ops@partner.ng")).toBe(true)
    expect(emailWins("  ops@partner.ng  ")).toBe(true)
  })

  it("is false for nothing typed, or for text that is not an address", () => {
    for (const typed of ["", "   ", "ops", "@partner.ng", " @partner.ng "]) {
      expect(emailWins(typed)).toBe(false)
    }
  })

  it("decides the payload's assignee the same way", () => {
    for (const assignedEmail of ["ops@partner.ng", "ops", ""]) {
      const payload = logTicketPayload(form({ assignedTo: 12, assignedEmail }))

      expect("assignedEmail" in payload).toBe(emailWins(assignedEmail))
      expect("assignedTo" in payload).toBe(!emailWins(assignedEmail))
    }
  })

  it("is the test the dialog shows its pills by", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/tickets/components/LogTicketDialog.tsx"
      ),
      "utf8"
    )

    expect(code).toMatch(/const byEmail = emailWins\(assignedEmail\)/)
    expect(code).not.toMatch(/assignedEmail\.trim\(\)\.indexOf/)
  })
})

describe("logTicketPayload", () => {
  it("sends URGENT for P1", () => {
    expect(logTicketPayload(form({ priority: "P1" })).priority).toBe("URGENT")
  })

  it("sends the typed address, and only that, when a pill is also chosen", () => {
    const payload = logTicketPayload(
      form({ assignedTo: 12, assignedEmail: "  ops@partner.ng " })
    )

    expect(payload.assignedEmail).toBe("ops@partner.ng")
    expect(payload).not.toHaveProperty("assignedTo")
  })

  it("sends the chosen colleague when no address is typed", () => {
    const payload = logTicketPayload(form({ assignedTo: 12 }))

    expect(payload.assignedTo).toBe(12)
    expect(payload).not.toHaveProperty("assignedEmail")
  })

  it("sends no assignee for Unassigned, or for text that is not an address", () => {
    for (const assignedEmail of ["", "ops", "@partner.ng"]) {
      const payload = logTicketPayload(form({ assignedEmail }))

      expect(payload).not.toHaveProperty("assignedTo")
      expect(payload).not.toHaveProperty("assignedEmail")
    }
  })

  it("trims the subject and body", () => {
    const payload = logTicketPayload(form())

    expect(payload.subject).toBe("Video delivery failing")
    expect(payload.body).toBe("Since 03:02 WAT")
  })
})

describe("platformTicketsService.logForTenant", () => {
  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({ data: { id: 1 } })
  })

  it("posts a body the backend rule accepts, for every level", async () => {
    for (const level of PRIORITY_LEVELS) {
      post.mockClear()

      await platformTicketsService.logForTenant(
        logTicketPayload(
          form({ priority: level, assignedTo: 3, assignedEmail: "a@qhub.io" })
        )
      )

      const [url, sent] = post.mock.calls[0] as [
        string,
        Record<string, unknown>,
      ]

      expect(url).toBe("/platform/tickets/log")
      expect(BACKEND_PRIORITIES).toContain(sent.priority as TicketPriority)
      expect(sent.priority).not.toBe(level)

      for (const key of Object.keys(sent)) {
        expect(BACKEND_LOG_KEYS).toContain(key)
      }
    }
  })

  it("sends URGENT and the address for a P1 assigned by email", async () => {
    await platformTicketsService.logForTenant(
      logTicketPayload(
        form({ priority: "P1", assignedTo: 3, assignedEmail: "a@qhub.io" })
      )
    )

    expect(post).toHaveBeenCalledWith(
      "/platform/tickets/log",
      {
        tenantId: 7,
        subject: "Video delivery failing",
        body: "Since 03:02 WAT",
        priority: "URGENT",
        assignedEmail: "a@qhub.io",
      },
      { access_token: true }
    )
  })
})

/**
 * The ASSIGN TO pills used to come from GET /platform/team, which needs
 * team.read — a permission the seeded support role, the one that logs
 * tickets, does not hold. They now come from GET /platform/tickets/assignees
 * under tickets.manage; what that query promises is pinned beside the hook
 * it lives in, in hooks/assignees.test.ts. What is left here is the one
 * thing this file is about: the dialog reads the list and does not filter it
 * again.
 */
describe("the ASSIGN TO staff directory", () => {
  it("offers what the endpoint returned, unfiltered", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/tickets/components/LogTicketDialog.tsx"
      ),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

    // The route returns active accounts only, so a second isActive filter
    // here would be a rule kept true in two places.
    expect(code).toMatch(/const staff = team \?\? \[\]/)
    expect(code).not.toMatch(/isActive/)
    expect(code).not.toMatch(/usePlatformUsers\(/)
  })
})
