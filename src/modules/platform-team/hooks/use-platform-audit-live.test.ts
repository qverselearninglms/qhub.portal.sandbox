import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The audit table cursor-polls; it does not re-read the page it already has.
 *
 * README:1467-1468 — "The audit feed POLLS a cursor endpoint (not SSE)" — and
 * bundle 12's stated numbers put the cadence at six seconds (README:1497).
 * What shipped instead re-fetched the whole paged /platform/audit every six
 * seconds: fifty rows asked for and thrown away to read the two at the top
 * that were new, with the table jumping under whoever was reading row forty.
 *
 * The cursor endpoint has been there the whole time and was never called.
 *
 * The suite is node-only (see vitest.config.ts), so react-query is replaced by
 * an identity useQuery: what is under test is the options each hook builds,
 * which is what react-query acts on.
 */

const { get, held } = vi.hoisted(() => ({
  get: vi.fn(),
  // What the last poll of this generation left in the query cache.
  held: { current: undefined as unknown },
}))

vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({
    getQueryData: () => held.current,
    invalidateQueries: vi.fn(),
  }),
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import {
  usePlatformAudit,
  usePlatformAuditLive,
} from "@/modules/platform-team/hooks/use-platform-team"

/* The hooks above are read back as plain options objects, not rendered. */
/* eslint-disable react-hooks/rules-of-hooks */

type Polling = {
  queryKey: readonly unknown[]
  queryFn: () => Promise<{
    cursor: number
    rows: { id: number; institution: string | null; category: string }[]
    latest: number[]
  }>
  enabled: boolean
  refetchInterval: number | false
}

function live(from: number | null, generation = 1, enabled = true): Polling {
  return usePlatformAuditLive(from, generation, enabled) as unknown as Polling
}

/** One event, shaped the way the live feed shapes it. */
function wireRow(id: number) {
  return {
    id,
    action: "TENANT_DATA_EXPORT",
    actor: "k.osei",
    actorClass: "QHub",
    category: "Data",
    // The live feed calls it `tenant`; the paged log calls it `institution`.
    tenant: "University of Lagos",
    entityType: "Tenant",
    entityId: "7",
    ipAddress: "102.89.44.10",
    createdAt: "2026-09-19 09:14:02",
  }
}

beforeEach(() => {
  get.mockReset()
  get.mockResolvedValue({ data: { cursor: 0, data: [] } })
  held.current = undefined
})

describe("the cursor poll", () => {
  it("asks the cursor endpoint for everything after the id it holds", async () => {
    await live(12).queryFn()

    expect(get).toHaveBeenCalledTimes(1)

    const [path, options] = get.mock.calls[0] as [
      string,
      { params: Record<string, unknown> },
    ]

    expect(path).toBe("/platform/live/audit")
    // The endpoint names its cursor `after` and requires it
    // (routes/api/platform.php:340) — a `since` would 422 every six seconds.
    expect(options.params.after).toBe(12)
    expect(options.params).not.toHaveProperty("since")
  })

  it("advances the cursor it sends as events arrive", async () => {
    get.mockResolvedValue({ data: { cursor: 43, data: [wireRow(43)] } })

    // First poll of this generation: nothing held, so it starts where the page
    // below it ends.
    const first = await live(42).queryFn()

    expect(first.cursor).toBe(43)

    // The next poll reads what the last one left and asks for what is after
    // that, rather than asking the same question again.
    held.current = first
    get.mockResolvedValue({ data: { cursor: 44, data: [wireRow(44)] } })

    const second = await live(42).queryFn()

    const sent = get.mock.calls.map(
      (call) => (call[1] as { params: { after: number } }).params.after
    )

    expect(sent).toEqual([42, 43])
    expect(second.cursor).toBe(44)
  })

  it("never asks for a cursor behind the one it holds", async () => {
    held.current = { cursor: 90, rows: [] }
    // A late or stale answer must not drag the cursor back: it would re-deliver
    // the same events every six seconds for as long as the page stayed open.
    get.mockResolvedValue({ data: { cursor: 12, data: [] } })

    expect((await live(42).queryFn()).cursor).toBe(90)
  })

  it("keeps the run of events it has already received", async () => {
    held.current = { cursor: 43, rows: [{ id: 43 }] }
    get.mockResolvedValue({ data: { cursor: 44, data: [wireRow(44)] } })

    const stream = await live(42).queryFn()

    // Newest first, and the one already held is still there.
    expect(stream.rows.map((row) => row.id)).toEqual([44, 43])
  })

  it("hands the fresh mark to the events that just arrived", async () => {
    // MI:4737 marks the arrival and clears the mark off everything already
    // streamed, in the same breath. Anything wider leaves up to forty rows in
    // the accent until the next paged fetch, which may be minutes away.
    held.current = { cursor: 43, rows: [wireRow(43)], latest: [43] }
    get.mockResolvedValue({
      data: { cursor: 45, data: [wireRow(44), wireRow(45)] },
    })

    const stream = await live(42).queryFn()

    expect(stream.rows.map((row) => row.id)).toEqual([45, 44, 43])
    expect(stream.latest).toEqual([44, 45])
    expect(stream.latest).not.toContain(43)
  })

  it("leaves the mark where it is when a poll brings nothing", async () => {
    // The canvas only clears `fresh` when a new event arrives to take it, and
    // a quiet six seconds is not an event.
    held.current = { cursor: 44, rows: [wireRow(44)], latest: [44] }
    get.mockResolvedValue({ data: { cursor: 44, data: [] } })

    expect((await live(42).queryFn()).latest).toEqual([44])
  })

  it("does not re-mark an event it already holds", async () => {
    // A poll racing a page refetch can re-deliver a row; it is not new, so it
    // does not light up again.
    held.current = { cursor: 44, rows: [wireRow(44)], latest: [] }
    get.mockResolvedValue({ data: { cursor: 44, data: [wireRow(44)] } })

    const stream = await live(42).queryFn()

    expect(stream.rows.map((row) => row.id)).toEqual([44])
    expect(stream.latest).toEqual([])
  })

  it("starts a new run when the page under it is re-fetched", () => {
    // A re-fetched page comes back holding what had streamed in above it, so
    // the generation — the paged query's dataUpdatedAt — is the reset.
    expect(live(42, 1).queryKey).not.toEqual(live(42, 2).queryKey)
    expect(live(42, 2).queryKey).toContain(2)
  })

  it("polls every six seconds", () => {
    expect(live(12).refetchInterval).toBe(6_000)
  })

  it("stays off until the page knows where it is", () => {
    // `after` is required by the endpoint; there is no "from the beginning"
    // that would not replay the oldest forty events as brand new.
    expect(live(null).enabled).toBe(false)
    expect(live(12).enabled).toBe(true)
  })

  it("stays off while the stream is paused or the operator has paged away", () => {
    expect(live(12, 1, false).enabled).toBe(false)
  })

  it("reads the feed's tenant as the table's institution", async () => {
    get.mockResolvedValue({ data: { cursor: 43, data: [wireRow(43)] } })

    const stream = await live(42).queryFn()

    expect(stream.rows).toHaveLength(1)
    expect(stream.rows[0]?.institution).toBe("University of Lagos")
    expect(stream.rows[0]?.category).toBe("Data")
  })
})

describe("the paged table", () => {
  it("no longer re-polls itself", () => {
    const paged = usePlatformAudit({ page: 1, perPage: 8 }) as unknown as {
      refetchInterval?: unknown
    }

    // The table's rows now arrive by cursor; re-reading the whole page on a
    // timer moved it under the operator for events they could already see.
    expect(paged.refetchInterval).toBeUndefined()
  })
})
