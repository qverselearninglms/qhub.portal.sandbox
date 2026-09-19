import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Bulk resolve: the reply the API really sends, and what the queue says.
 *
 * The portal typed the bulk reply as {updated, skipped}. The API has always
 * sent {applied, failed:[{id, reference, reason}]}, so every bulk action
 * toasted "undefined updated" and never named the ticket it could not act
 * on. Resolve now reports in a banner above the queue, in the draft's words
 * (MI:2088-2092, 7866-7886), and toasts nothing.
 */
const { post, success, invalidateQueries } = vi.hoisted(() => ({
  post: vi.fn(),
  success: vi.fn(),
  invalidateQueries: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post } }))
vi.mock("sonner", () => ({ toast: { success, error: vi.fn() } }))
// Hands back the options each hook passes, so onSuccess runs as written
// without a React tree around it.
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries }),
}))

import {
  bulkResolveBanner,
  resolveConfirm,
  selectionText,
} from "@/modules/tickets/components/TicketQueueTable"
import {
  bulkActionToast,
  // Renamed: with react-query mocked above it is a plain function here, not
  // a hook call inside a component.
  useBulkTicketAction as bulkTicketActionOptions,
} from "@/modules/tickets/hooks/use-tickets"
import {
  platformTicketsService,
  type BulkTicketAction,
  type BulkTicketResult,
} from "@/modules/tickets/services/tickets.service"

/** PlatformTicketController::bulk — TicketService::bulk wrapped in `data`. */
const wire = (data: BulkTicketResult) => ({ data })

const DRAWN_REASON =
  "a tenant reply arrived after you selected it — read it before closing"

/** TicketService::assign's refusal for a closed ticket, as the API words it. */
const API_REASON = "This ticket is closed. Reopen it before assigning."

/** The mutation's onSuccess, exactly as useBulkTicketAction wires it. */
const onSuccess = bulkTicketActionOptions() as unknown as {
  onSuccess: (
    result: BulkTicketResult,
    variables: { ticketIds: number[]; action: BulkTicketAction }
  ) => void
}

beforeEach(() => {
  post.mockReset()
  success.mockReset()
  invalidateQueries.mockReset()
})

describe("platformTicketsService.bulk", () => {
  it("returns the API's {applied, failed} reply", async () => {
    const reply: BulkTicketResult = {
      applied: 2,
      failed: [{ id: 9, reference: "TKT-0009", reason: API_REASON }],
    }
    post.mockResolvedValueOnce(wire(reply))

    const result = await platformTicketsService.bulk([4, 5, 9], "resolve")

    expect(post).toHaveBeenCalledWith(
      "/platform/tickets/bulk",
      { ticketIds: [4, 5, 9], action: "resolve" },
      { access_token: true }
    )
    expect(result).toEqual(reply)
  })
})

describe("the bulk resolve banner", () => {
  it("full success reads as drawn, in the accent tone", () => {
    expect(bulkResolveBanner({ applied: 3, failed: [] })).toEqual({
      text: "3 tickets resolved.",
      color: "var(--accent)",
      background: "var(--good-bg)",
    })
  })

  it("partial success names the ticket and why, as drawn", () => {
    expect(
      bulkResolveBanner({
        applied: 2,
        failed: [{ id: 9, reference: "TKT-0009", reason: DRAWN_REASON }],
      })
    ).toEqual({
      text:
        "2 resolved. TKT-0009 was not — a tenant reply arrived after you " +
        "selected it — read it before closing. It stays selected-state open " +
        "in the queue.",
      color: "var(--series2)",
      background: "var(--warn-bg)",
    })
  })

  it("takes the API's full-sentence reason without doubling its full stop", () => {
    const { text } = bulkResolveBanner({
      applied: 1,
      failed: [{ id: 9, reference: "TKT-0009", reason: API_REASON }],
    })

    expect(text).toBe(
      "1 resolved. TKT-0009 was not — This ticket is closed. Reopen it " +
        "before assigning. It stays selected-state open in the queue."
    )
    expect(text).not.toContain("..")
  })

  it("repeats the drawn sentence for each ticket not resolved (D-39)", () => {
    const { text } = bulkResolveBanner({
      applied: 3,
      failed: [
        { id: 9, reference: "TKT-0009", reason: API_REASON },
        { id: 12, reference: "TKT-0012", reason: DRAWN_REASON },
      ],
    })

    expect(text).toBe(
      "3 resolved. " +
        "TKT-0009 was not — This ticket is closed. Reopen it before " +
        "assigning. It stays selected-state open in the queue. " +
        "TKT-0012 was not — a tenant reply arrived after you selected it — " +
        "read it before closing. It stays selected-state open in the queue."
    )
  })
})

describe("the drawn confirm and selection bar", () => {
  it("routes Resolve selected through the shared confirm", () => {
    expect(resolveConfirm(4)).toEqual({
      title: "Resolve 4 tickets?",
      body: "Tickets can be reopened individually if a tenant replies.",
      label: "Resolve selected",
      danger: false,
    })
  })

  /**
   * The draft's other sentence promised each tenant "the standard resolution
   * message on their thread". Nothing sends one: a bulk resolve writes the
   * status, the timestamps and an audit row, and posts to no thread. The
   * sentence is withheld rather than shipped as a promise to an operator.
   */
  it("promises no message on the tenant's thread", () => {
    expect(resolveConfirm(4).body).not.toMatch(/message|thread|tenant gets/i)
  })

  /**
   * A failed run must not leave the run before it reporting success over the
   * top of it, so the banner is cleared on the way into a new one.
   */
  it("clears the last run's banner before starting another", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/tickets/components/TicketQueueTable.tsx"
      ),
      "utf8"
    ).replace(/\/\/.*$/gm, "")

    expect(code).toMatch(
      /if \(!\(await confirm\(resolveConfirm\(ticketIds\.length\)\)\)\) return\s*setResolved\(null\)\s*bulk\.mutate\(/
    )
  })

  it("counts the selection in the draft's words", () => {
    expect(selectionText(1)).toBe("1 ticket selected")
    expect(selectionText(3)).toBe("3 tickets selected")
  })
})

describe("no toast says undefined", () => {
  it("resolve toasts nothing — the banner reports it", async () => {
    post.mockResolvedValueOnce(wire({ applied: 3, failed: [] }))
    const result = await platformTicketsService.bulk([1, 2, 3], "resolve")

    onSuccess.onSuccess(result, { ticketIds: [1, 2, 3], action: "resolve" })

    expect(success).not.toHaveBeenCalled()
    expect(bulkActionToast("resolve", result)).toBeNull()
    expect(bulkResolveBanner(result).text).not.toContain("undefined")
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["tickets"] })
  })

  it("assign to me counts from the API's real reply", async () => {
    post.mockResolvedValueOnce(
      wire({
        applied: 2,
        failed: [{ id: 9, reference: "TKT-0009", reason: API_REASON }],
      })
    )
    const partial = await platformTicketsService.bulk([4, 5, 9], "assign_to_me")

    onSuccess.onSuccess(partial, {
      ticketIds: [4, 5, 9],
      action: "assign_to_me",
    })

    post.mockResolvedValueOnce(wire({ applied: 3, failed: [] }))
    const full = await platformTicketsService.bulk([1, 2, 3], "assign_to_me")

    onSuccess.onSuccess(full, { ticketIds: [1, 2, 3], action: "assign_to_me" })

    expect(success.mock.calls).toEqual([
      ["2 updated · 1 skipped"],
      ["3 updated"],
    ])
    for (const [message] of success.mock.calls) {
      expect(String(message)).not.toContain("undefined")
    }
  })
})
