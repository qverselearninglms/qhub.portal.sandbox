import { beforeEach, describe, expect, it } from "vitest"

import {
  AUDIT_DEFAULT_PAGE_SIZE,
  AUDIT_LIVE_DOT_COLOR,
  AUDIT_PAGE_SIZES,
  AUDIT_STREAM_CAP,
  auditFeedStatus,
  matchesAuditFilters,
  mergeStreamedAudit,
  newlyStreamedIds,
  nextAuditCursor,
  shouldStreamAudit,
  useAuditLiveStore,
} from "@/modules/platform-team/store/audit-live"
import type { PlatformAuditEntry } from "@/modules/platform-team/types"

/**
 * The audit feed's shared state, and the arithmetic the page does on top of it.
 *
 * All of this used to be either absent or wrong: the table re-polled the whole
 * paged endpoint every six seconds, the nav had no dot to share state with,
 * and the page sizes were 25/50/100 against a ruling of 8/16/32.
 */

function entry(over: Partial<PlatformAuditEntry> & { id: number }) {
  return {
    action: "TENANT_PROVISIONED",
    actor: "k.osei",
    actorClass: "QHub",
    category: "Platform",
    institution: "University of Lagos",
    entityType: "Tenant",
    entityId: "7",
    ipAddress: "102.89.44.10",
    createdAt: "2026-09-19T09:00:00+01:00",
    ...over,
  } as PlatformAuditEntry
}

describe("page sizes", () => {
  it("offers the ruled 8 / 16 / 32 and opens on the smallest", () => {
    expect([...AUDIT_PAGE_SIZES]).toEqual([8, 16, 32])
    expect(AUDIT_DEFAULT_PAGE_SIZE).toBe(8)
  })
})

describe("the dot follows the connection", () => {
  beforeEach(() => {
    useAuditLiveStore.setState({ live: true, connected: true })
  })

  it("opens live, in the accent", () => {
    const state = useAuditLiveStore.getState()

    expect(auditFeedStatus(state)).toBe("live")
    expect(AUDIT_LIVE_DOT_COLOR[auditFeedStatus(state)]).toBe("var(--accent)")
  })

  it("goes lost when the poll stops coming back", () => {
    useAuditLiveStore.getState().setConnected(false)

    const state = useAuditLiveStore.getState()

    expect(auditFeedStatus(state)).toBe("lost")
    expect(AUDIT_LIVE_DOT_COLOR[auditFeedStatus(state)]).toBe("var(--txt4)")
  })

  it("comes back to live when it does", () => {
    useAuditLiveStore.getState().setConnected(false)
    useAuditLiveStore.getState().setConnected(true)

    expect(auditFeedStatus(useAuditLiveStore.getState())).toBe("live")
  })

  it("reads paused, not lost, while the operator has it paused", () => {
    useAuditLiveStore.getState().toggleLive()
    useAuditLiveStore.getState().setConnected(false)

    const state = useAuditLiveStore.getState()

    // Nothing is polling, so there is no connection to have dropped. Calling
    // it lost would invent a fault out of the operator's own button press.
    expect(state.live).toBe(false)
    expect(auditFeedStatus(state)).toBe("paused")
    expect(AUDIT_LIVE_DOT_COLOR[auditFeedStatus(state)]).toBe("var(--warn)")
  })

  it("is one switch: the page and the nav cannot disagree", () => {
    useAuditLiveStore.getState().toggleLive()

    expect(useAuditLiveStore.getState().live).toBe(false)

    useAuditLiveStore.getState().setLive(true)

    expect(useAuditLiveStore.getState().live).toBe(true)
  })
})

describe("when the page streams", () => {
  const onPageOne = {
    live: true,
    page: 1,
    placeholder: false,
    filtered: false,
  }

  it("streams an unfiltered page one that has really answered", () => {
    expect(shouldStreamAudit(onPageOne)).toBe(true)
  })

  it("stops while the operator has the stream paused", () => {
    expect(shouldStreamAudit({ ...onPageOne, live: false })).toBe(false)
  })

  it("stops away from the top of the log", () => {
    expect(shouldStreamAudit({ ...onPageOne, page: 2 })).toBe(false)
  })

  it("stops while the table still shows the previous page", () => {
    expect(shouldStreamAudit({ ...onPageOne, placeholder: true })).toBe(false)
  })

  it("stops under a filter, because the newest row on screen is not the head", () => {
    /*
     * The cursor endpoint takes an id and no filters, and the paged response
     * carries no head id. Under a filter the newest row on screen can be far
     * behind the head — set category=Billing and it is the newest BILLING row —
     * so polling after it walks the backlog forty rows at a time. Every row it
     * turns up was already in the log when the page was fetched, so it is
     * already inside the strip's 24h figures, and adding it again overstates
     * "Events (24h)" and "Security events" by the width of the window for as
     * long as the page is open.
     */
    expect(shouldStreamAudit({ ...onPageOne, filtered: true })).toBe(false)
  })
})

describe("the fresh mark", () => {
  it("goes to the ids the batch actually brought in", () => {
    expect(
      newlyStreamedIds([{ id: 43 }], [{ id: 43 }, { id: 44 }, { id: 45 }])
    ).toEqual([44, 45])
  })

  it("is empty when the batch was all rows already held", () => {
    expect(newlyStreamedIds([{ id: 44 }], [{ id: 44 }])).toEqual([])
  })

  it("is empty when the poll brought nothing", () => {
    expect(newlyStreamedIds([{ id: 44 }], [])).toEqual([])
  })
})

describe("the cursor", () => {
  it("starts at the newest id the page holds", () => {
    expect(nextAuditCursor(null, [entry({ id: 40 }), entry({ id: 12 })])).toBe(
      40
    )
  })

  it("advances past the batch it just received", () => {
    expect(nextAuditCursor(40, [entry({ id: 41 }), entry({ id: 43 })])).toBe(43)
  })

  it("never goes backwards", () => {
    // A cursor that regressed would re-deliver events already on screen, and
    // would keep re-delivering them every six seconds.
    expect(nextAuditCursor(43, [entry({ id: 12 })])).toBe(43)
    expect(nextAuditCursor(43, [])).toBe(43)
  })

  it("stays unset while the page has nothing to start after", () => {
    expect(nextAuditCursor(null, [])).toBeNull()
  })
})

describe("merging a streamed batch", () => {
  it("puts the newest at the top", () => {
    // The endpoint returns ascending ids; the table reads newest-first.
    const merged = mergeStreamedAudit(
      [entry({ id: 40 })],
      [entry({ id: 41 }), entry({ id: 42 })]
    )

    expect(merged.map((row) => row.id)).toEqual([42, 41, 40])
  })

  it("drops events it already holds", () => {
    const merged = mergeStreamedAudit(
      [entry({ id: 41 })],
      [entry({ id: 41 }), entry({ id: 42 })]
    )

    expect(merged.map((row) => row.id)).toEqual([42, 41])
  })

  it("keeps the same array when nothing was new", () => {
    const held = [entry({ id: 41 })]

    expect(mergeStreamedAudit(held, [])).toBe(held)
    expect(mergeStreamedAudit(held, [entry({ id: 41 })])).toBe(held)
  })

  it("holds no more than the cap", () => {
    const batch = Array.from({ length: 60 }, (_, i) => entry({ id: i + 1 }))
    const merged = mergeStreamedAudit([], batch)

    expect(merged).toHaveLength(AUDIT_STREAM_CAP)
    expect(merged[0]?.id).toBe(60)
  })
})

describe("filters apply to streamed events too", () => {
  const all = { search: "", actor: "All", category: "All" }

  it("lets everything through with no filter", () => {
    expect(matchesAuditFilters(entry({ id: 1 }), all)).toBe(true)
  })

  it("holds back an event of another actor class or category", () => {
    // The cursor endpoint takes no filters, so an unjudged streamed row would
    // answer a question the operator did not ask.
    expect(
      matchesAuditFilters(entry({ id: 1 }), { ...all, actor: "System" })
    ).toBe(false)
    expect(
      matchesAuditFilters(entry({ id: 1 }), { ...all, category: "Security" })
    ).toBe(false)
  })

  it("searches the fields the server searches", () => {
    const row = entry({ id: 1 })

    for (const needle of [
      "tenant_prov",
      "102.89",
      "Tenant",
      "k.osei",
      "lagos",
    ]) {
      expect(matchesAuditFilters(row, { ...all, search: needle })).toBe(true)
    }

    expect(matchesAuditFilters(row, { ...all, search: "ibadan" })).toBe(false)
  })

  it("does not fall over on an event with nothing in those fields", () => {
    const row = entry({
      id: 1,
      actor: null,
      institution: null,
      entityType: null,
      ipAddress: null,
    })

    expect(matchesAuditFilters(row, { ...all, search: "osei" })).toBe(false)
  })
})
