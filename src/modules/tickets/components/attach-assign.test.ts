import { describe, expect, it, vi } from "vitest"

/**
 * Attachments on a reply, and handing a ticket to somebody.
 *
 * Two things the drawer could not do at all: the composer had no file input
 * and no FormData anywhere in it, and the only assignment the console offered
 * was the queue's bulk "Assign to me". The API had both ends built —
 * PlatformTicketController::reply reads `attachments[]`, /assign takes a
 * colleague or a bare address plus the note it files on the thread.
 *
 * The encoding tests are here because multipart is where a boolean stops
 * being a boolean: every field reaches PHP as a string, and the controller
 * casts with `(bool)`, under which "false" is TRUE.
 */
const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  queryOptions: (options: unknown) => options,
}))

import {
  assignCandidates,
  currentAssignee,
  emailOffered,
  noStaffMatch,
} from "@/modules/tickets/components/AssignTicketDialog"
import {
  ATTACHMENT_MIME_TYPES,
  withAttachments,
  withoutAttachment,
} from "@/modules/tickets/components/TicketDrawer"
import {
  assignTicketPayload,
  platformTicketsService,
  replyBody,
} from "@/modules/tickets/services/tickets.service"
import type { PlatformUser } from "@/modules/platform-team/types"
import type { Ticket } from "@/modules/tickets/types"

const file = (name: string, type = "image/png") =>
  new File(["x"], name, { type })

/** A ticket with only the fields these derivations read. */
const ticket = (fields: Partial<Ticket>): Ticket =>
  ({
    id: 1,
    reference: "TKT-4481",
    subject: "Results page is blank",
    category: "BUG",
    priority: "HIGH",
    status: "OPEN",
    raisedBy: null,
    createdAt: null,
    lastActivityAt: null,
    ...fields,
  }) as Ticket

const staff = (fields: Partial<PlatformUser> & { id: number }): PlatformUser =>
  ({
    email: `u${fields.id}@qhub.io`,
    username: `user${fields.id}`,
    firstName: null,
    lastName: null,
    isActive: true,
    lastLoginAt: null,
    roles: [],
    ...fields,
  }) as PlatformUser

describe("reply attachments", () => {
  it("sends the files as multipart when there are any", () => {
    const body = replyBody({
      body: "Screenshots attached.",
      isInternal: false,
      attachments: [
        file("blank-results.png"),
        file("console.txt", "text/plain"),
      ],
    })

    expect(body).toBeInstanceOf(FormData)

    const form = body as FormData
    const sent = form.getAll("attachments[]") as File[]

    expect(sent.map((f) => f.name)).toEqual([
      "blank-results.png",
      "console.txt",
    ])
    expect(form.get("body")).toBe("Screenshots attached.")
  })

  it("stays JSON when nothing is attached", () => {
    const body = replyBody({
      body: "Looking at it now.",
      isInternal: false,
      attachments: [],
    })

    expect(body).not.toBeInstanceOf(FormData)
    expect(body).toEqual({ body: "Looking at it now.", isInternal: false })
  })

  /**
   * The one that matters. Multipart has no booleans: "false" reaches PHP as a
   * non-empty string and `(bool) "false"` is true, so a reply written for the
   * institution would be stored as an internal note they never see — and the
   * composer would have shown it as sent.
   */
  it("encodes isInternal as a string PHP's (bool) cast reads correctly", () => {
    const toTenant = replyBody({
      body: "Fixed.",
      isInternal: false,
      attachments: [file("fix.png")],
    }) as FormData

    expect(toTenant.get("isInternal")).toBe("0")

    const note = replyBody({
      body: "Root cause was the cache.",
      isInternal: true,
      attachments: [file("trace.txt", "text/plain")],
    }) as FormData

    expect(note.get("isInternal")).toBe("1")
  })

  it("posts the multipart body to the reply endpoint", async () => {
    post.mockResolvedValueOnce({ data: ticket({}) })

    await platformTicketsService.reply(7, "Here it is.", false, [
      file("export.csv", "text/csv"),
    ])

    const [url, sent] = post.mock.calls[0] as [string, FormData]

    expect(url).toBe("/platform/tickets/7/reply")
    expect(sent).toBeInstanceOf(FormData)
    expect((sent.getAll("attachments[]")[0] as File).name).toBe("export.csv")
  })

  /**
   * apiClient's default is 10 seconds (apiClient.ts:143, and request() falls
   * back to axios.defaults.timeout). The API takes five files of ten megabytes
   * each; one 3MB screenshot on a domestic uplink already runs past ten
   * seconds, and the abort reaches the operator as "Could not send that" with
   * the reply still in the box. operations.service.ts:16-27 gives its upload
   * 120s for exactly this reason.
   */
  it("gives an upload the upload budget, not the client's 10s default", async () => {
    post.mockResolvedValueOnce({ data: ticket({}) })

    await platformTicketsService.reply(7, "Screenshot attached.", false, [
      file("blank-results.png"),
    ])

    expect(post.mock.calls.at(-1)?.[2]).toEqual({
      access_token: true,
      timeout: 120_000,
    })
  })

  it("leaves a text-only reply on the client's own default", async () => {
    post.mockResolvedValueOnce({ data: ticket({}) })

    await platformTicketsService.reply(7, "Looking at it now.", false)

    expect(post.mock.calls.at(-1)?.[2]).toEqual({ access_token: true })
  })
})

describe("composer chips", () => {
  it("keeps what is already attached when more is picked", () => {
    const first = withAttachments([], [file("one.png")])
    const both = withAttachments(first, [file("two.png"), file("three.png")])

    expect(both.map((f) => f.name)).toEqual(["one.png", "two.png", "three.png"])
  })

  /** Add, remove, add again — the round trip a composer actually gets. */
  it("removes by position, so two files of one name stay distinguishable", () => {
    const attached = withAttachments(
      [],
      [file("screenshot.png"), file("screenshot.png"), file("log.txt")]
    )

    const afterRemove = withoutAttachment(attached, 0)

    expect(afterRemove.map((f) => f.name)).toEqual([
      "screenshot.png",
      "log.txt",
    ])

    const afterReAdd = withAttachments(afterRemove, [file("screenshot.png")])

    expect(afterReAdd).toHaveLength(3)
    expect(withoutAttachment(afterReAdd, 2).map((f) => f.name)).toEqual([
      "screenshot.png",
      "log.txt",
    ])
  })

  it("leaves the list alone when the index is not in it", () => {
    const attached = withAttachments([], [file("one.png")])

    expect(withoutAttachment(attached, 4)).toHaveLength(1)
  })

  /**
   * The reply is not transactional with its attachments. reply() writes the
   * message — delivered, first_responded_at set, TICKET_REPLIED logged — and
   * only THEN calls attachFiles, which aborts 422 on a type outside
   * TicketService::ATTACHMENT_MIME_TYPES. So a file the server will refuse
   * must never leave the composer: otherwise the institution has the reply,
   * the console says it failed and keeps the draft, and it gets sent twice.
   * `accept` on the input is a dialog hint, not a filter.
   */
  it("drops what the server would refuse, and keeps the rest in order", () => {
    const kept = withAttachments(
      [],
      [
        file("blank-results.png"),
        file("payload.zip", "application/zip"),
        file("export.csv", "text/csv"),
        file("run.sh", "application/x-sh"),
        file("report.pdf", "application/pdf"),
      ]
    )

    expect(kept.map((f) => f.name)).toEqual([
      "blank-results.png",
      "export.csv",
      "report.pdf",
    ])
  })

  it("drops a file the browser could not type at all", () => {
    expect(withAttachments([], [file("notes", "")])).toEqual([])
  })

  it("keeps every type the API's allow-list names", () => {
    const named = ATTACHMENT_MIME_TYPES.map((type, i) => file(`f${i}`, type))

    expect(withAttachments([], named)).toHaveLength(
      ATTACHMENT_MIME_TYPES.length
    )
  })
})

describe("assigning", () => {
  it("files the note the draft writes when a colleague is picked", () => {
    expect(assignTicketPayload({ assignedTo: 12, name: "T. Banda" })).toEqual({
      assignedTo: 12,
      note: "Assigned to T. Banda.",
    })
  })

  it("assigns a typed address as an address, with its own note", () => {
    expect(assignTicketPayload({ assignedEmail: "  f.eze@qhub.io " })).toEqual({
      assignedEmail: "f.eze@qhub.io",
      note: "Assigned to f.eze@qhub.io.",
    })
  })

  it("posts the note to the assign endpoint", async () => {
    post.mockResolvedValueOnce({ data: ticket({}) })

    await platformTicketsService.assign(
      9,
      assignTicketPayload({ assignedTo: 3, name: "M. Dlamini" })
    )

    expect(post.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      "/platform/tickets/9/assign",
      { assignedTo: 3, note: "Assigned to M. Dlamini." },
    ])
  })

  it("unassigns through the route that takes no body", async () => {
    post.mockResolvedValueOnce({ data: ticket({}) })

    await platformTicketsService.unassign(9)

    expect(post.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      "/platform/tickets/9/unassign",
      {},
    ])
  })
})

describe("the staff the modal offers", () => {
  const team = [
    staff({ id: 1, username: "M. Dlamini", email: "m.dlamini@qhub.io" }),
    staff({
      id: 2,
      username: "T. Banda",
      email: "t.banda@qhub.io",
      roles: [{ id: 4, name: "Support engineer" }],
    }),
    staff({ id: 3, username: "Gone", email: "gone@qhub.io", isActive: false }),
  ]

  it("leaves out accounts that can no longer sign in", () => {
    expect(assignCandidates(team, "").map((c) => c.name)).toEqual([
      "M. Dlamini",
      "T. Banda",
    ])
  })

  it("matches on name, address and role", () => {
    expect(assignCandidates(team, "dlamini").map((c) => c.id)).toEqual([1])
    expect(assignCandidates(team, "t.banda@").map((c) => c.id)).toEqual([2])
    expect(assignCandidates(team, "support eng").map((c) => c.id)).toEqual([2])
  })

  it("reads a role the account does not have as unmeasured", () => {
    expect(assignCandidates(team, "dlamini")[0]?.role).toBe("—")
  })

  it("offers the address only once no colleague matches it", () => {
    expect(emailOffered("f.eze@qhub.io", 0)).toBe(true)
    expect(emailOffered("t.banda@qhub.io", 1)).toBe(false)
    expect(emailOffered("banda", 0)).toBe(false)
    // A leading "@" is not an address.
    expect(emailOffered("@qhub.io", 0)).toBe(false)
  })

  it("says nothing matched only when something was typed", () => {
    expect(noStaffMatch("zzz", 0)).toBe(true)
    expect(noStaffMatch("", 0)).toBe(false)
    expect(noStaffMatch("f.eze@qhub.io", 0)).toBe(false)
    expect(noStaffMatch("banda", 1)).toBe(false)
  })

  it("names whoever has it now, address included", () => {
    expect(currentAssignee(ticket({ assignedTo: "T. Banda" }))).toBe("T. Banda")
    expect(currentAssignee(ticket({ assignedEmail: "f.eze@qhub.io" }))).toBe(
      "f.eze@qhub.io"
    )
    expect(currentAssignee(ticket({}))).toBe("Unassigned")
  })
})
