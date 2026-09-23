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
  BULK_RESOLVE_LINE_CAP,
  bulkResolveBanner,
  notResolvedCsv,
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

/**
 * The queue's own source, for the two things a returned value cannot show:
 * that the last run's banner is cleared on the way into a new one, and that
 * the overflow line's "download the list" is wired to a real download.
 */
const queueSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/tickets/components/TicketQueueTable.tsx"
  ),
  "utf8"
)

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

/** The drawn sentence for one refusal (MI:8138), for the reason given. */
const notResolvedLine = (reference: string, why: string) =>
  reference +
  " was not — " +
  why +
  ". It stays selected-state open in the queue."

/** n refusals, each with a reference of its own so the file can be read. */
const failures = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: 100 + i,
    reference: "TKT-" + String(1000 + i),
    reason: API_REASON,
  }))

describe("the bulk resolve banner", () => {
  it("full success reads as drawn, in the accent tone", () => {
    expect(bulkResolveBanner({ applied: 3, failed: [] })).toEqual({
      lead: "3 tickets resolved.",
      lines: [],
      more: null,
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
      lead: "2 resolved.",
      lines: [
        "TKT-0009 was not — a tenant reply arrived after you selected it — " +
          "read it before closing. It stays selected-state open in the queue.",
      ],
      more: null,
      color: "var(--series2)",
      background: "var(--warn-bg)",
    })
  })

  it("takes the API's full-sentence reason without doubling its full stop", () => {
    const { lines } = bulkResolveBanner({
      applied: 1,
      failed: [{ id: 9, reference: "TKT-0009", reason: API_REASON }],
    })

    expect(lines).toEqual([
      "TKT-0009 was not — This ticket is closed. Reopen it before assigning. " +
        "It stays selected-state open in the queue.",
    ])
    expect(lines[0]).not.toContain("..")
  })

  /**
   * Bundle 67 ruling 14 (README:1488-1489): ONE LINE PER FAILURE. D-39 ran
   * them together into a single string, so this is the correction, not a
   * regression — two refusals are two lines, never one paragraph.
   */
  it("gives each ticket not resolved a line of its own (ruling 14)", () => {
    const { lead, lines, more } = bulkResolveBanner({
      applied: 3,
      failed: [
        { id: 9, reference: "TKT-0009", reason: API_REASON },
        { id: 12, reference: "TKT-0012", reason: DRAWN_REASON },
      ],
    })

    expect(lead).toBe("3 resolved.")
    expect(lines).toHaveLength(2)
    expect(lines).toEqual([
      notResolvedLine(
        "TKT-0009",
        "This ticket is closed. Reopen it before assigning"
      ),
      notResolvedLine("TKT-0012", DRAWN_REASON),
    ])
    expect(more).toBeNull()
  })

  /** Five lines and no more; the rest are counted (README:1488-1489). */
  it("caps the lines at five and counts the rest", () => {
    const { lines, more } = bulkResolveBanner({
      applied: 1,
      failed: failures(7),
    })

    expect(BULK_RESOLVE_LINE_CAP).toBe(5)
    expect(lines).toHaveLength(5)
    expect(lines[0]).toBe(
      notResolvedLine(
        "TKT-1000",
        "This ticket is closed. Reopen it before assigning"
      )
    )
    expect(lines[4]).toBe(
      notResolvedLine(
        "TKT-1004",
        "This ticket is closed. Reopen it before assigning"
      )
    )
    expect(more).toBe("and 2 more (download the list)")
  })

  it("says nothing about more when exactly five fail", () => {
    expect(
      bulkResolveBanner({ applied: 1, failed: failures(5) }).more
    ).toBeNull()
  })

  it("counts one refusal past the cap in the singular figure", () => {
    expect(bulkResolveBanner({ applied: 1, failed: failures(6) }).more).toBe(
      "and 1 more (download the list)"
    )
  })
})

/**
 * The overflow line's control is real (no dead controls): the file carries
 * EVERY refusal, including the ones the banner had no room to name.
 */
describe("the downloaded list", () => {
  it("carries all seven refusals, not the five that were shown", () => {
    const failed = failures(7)
    const csv = notResolvedCsv(failed)
    const rows = csv.split("\n")

    expect(rows).toHaveLength(8)
    expect(rows[0]).toBe('"reference","reason"')
    for (const f of failed) expect(csv).toContain(f.reference)
    expect(csv).toContain("TKT-1005")
    expect(csv).toContain("TKT-1006")
  })

  it("quotes a reason that carries quotes and commas of its own", () => {
    const csv = notResolvedCsv([
      {
        id: 4,
        reference: "TKT-0004",
        reason: 'Level "Year 7" is not provisioned, so it cannot close.',
      },
    ])

    expect(csv.split("\n")[1]).toBe(
      '"TKT-0004","Level ""Year 7"" is not provisioned, so it cannot close."'
    )
  })

  it("is empty but for its header when nothing failed", () => {
    expect(notResolvedCsv([])).toBe('"reference","reason"')
  })

  /**
   * "download the list" is drawn as a control, so it is one — a button that
   * builds the file on the spot and hands it over, not words in a sentence.
   */
  it("hangs a real download off the overflow line", () => {
    expect(queueSource).toMatch(/link\.download = NOT_RESOLVED_FILE_NAME/)
    expect(queueSource).toMatch(/notResolvedCsv\(result\.failed\)/)
    expect(queueSource).toMatch(
      /onClick=\{download\}[\s\S]{0,200}\{DOWNLOAD_THE_LIST\}/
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
   * The draft's other sentence promised each tenant "Each tenant gets the
   * standard resolution message on their thread." Nothing sends one: a bulk
   * resolve writes the status, the timestamps and an audit row, and posts to
   * no thread (the reasoning is at TicketQueueTable.tsx:204-217). Bundle 67
   * rules on the RESULT banner (ruling 14, README:1488-1489) and is silent on
   * this body, so the withhold stands and is pinned HERE — the mechanism that
   * would make the sentence true is not in this slice, and a later lift must
   * not quietly re-add a promise the product does not keep.
   */
  it("promises no message on the tenant's thread", () => {
    expect(resolveConfirm(4).body).not.toMatch(/message|thread|tenant gets/i)
    expect(resolveConfirm(4).body).not.toContain(
      "Each tenant gets the standard resolution message on their thread."
    )
  })

  /**
   * A failed run must not leave the run before it reporting success over the
   * top of it, so the banner is cleared on the way into a new one.
   */
  it("clears the last run's banner before starting another", () => {
    const code = queueSource.replace(/\/\/.*$/gm, "")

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

    const banner = bulkResolveBanner(result)

    for (const line of [banner.lead, ...banner.lines, banner.more ?? ""]) {
      expect(line).not.toContain("undefined")
    }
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
