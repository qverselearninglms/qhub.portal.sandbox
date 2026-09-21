import { readFileSync } from "node:fs"
import path from "node:path"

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

import {
  emailWins,
  logTicketPayload,
  platformTicketsService,
} from "@/modules/tickets/services/tickets.service"
import {
  PRIORITY_LEVELS,
  PRIORITY_TO_ENUM,
  priorityDisplay,
  priorityLevel,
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

  it("folds LOW into P3 on read, in the P3 tone (D-01)", () => {
    expect(priorityLevel("LOW")).toBe("P3")
    expect(priorityDisplay("LOW")).toEqual({
      label: "P3",
      color: "var(--txt3)",
      background: "var(--panel)",
    })
    expect(priorityDisplay("LOW")).toEqual(priorityDisplay("NORMAL"))
  })

  it("labels every stored priority — none renders its raw enum text", () => {
    for (const stored of BACKEND_PRIORITIES as TicketPriority[]) {
      expect(PRIORITY_LEVELS).toContain(priorityDisplay(stored).label)
    }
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
