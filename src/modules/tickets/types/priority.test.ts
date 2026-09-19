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

import { platformTeamKeys } from "@/modules/platform-team/services/platform-team.service"
import { staffDirectoryQuery } from "@/modules/tickets/components/LogTicketDialog"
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
 * The ASSIGN TO pills come from GET /platform/team, which needs team.read.
 * The seeded support role logs tickets but does not hold it, so every open
 * of the dialog used to earn a 403 and three retries of it.
 */
describe("the ASSIGN TO staff directory", () => {
  it("is not asked for without team.read", () => {
    expect(staffDirectoryQuery(false).enabled).toBe(false)
    expect(staffDirectoryQuery(true).enabled).toBe(true)
  })

  it("does not retry a refusal, and keeps the default retries otherwise", () => {
    const retry = staffDirectoryQuery(true).retry as (
      failures: number,
      error: unknown
    ) => boolean

    expect(retry(0, { status: 403 })).toBe(false)
    expect(retry(0, { status: 500 })).toBe(true)
    expect(retry(2, { status: 500 })).toBe(true)
    expect(retry(3, { status: 500 })).toBe(false)
  })

  it("shares the team page's cache entry", () => {
    expect(staffDirectoryQuery(true).queryKey).toEqual(platformTeamKeys.users())
  })

  it("is gated on the session's team.read in the dialog", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/tickets/components/LogTicketDialog.tsx"
      ),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

    expect(code).toMatch(/const \{ can \} = usePlatformPermissions\(\)/)
    expect(code).toMatch(
      /useQuery\(staffDirectoryQuery\(can\("team\.read"\)\)\)/
    )
    expect(code).not.toMatch(/usePlatformUsers\(/)
  })
})
