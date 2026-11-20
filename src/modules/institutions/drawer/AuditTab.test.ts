import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The institution drawer's Audit tab.
 *
 * Two things are pinned here. The filter row the draft draws over this log —
 * four actor classes, seven category chips, three date presets, the shared
 * custom range and a Reset that puts all of them back (MI:3293-3325) — and
 * the support-session history above it, where a session that is running now
 * says when it ends rather than how long it has been going (README 1518-1519,
 * ssHist MI:6867).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { sessions, events, asked, requests, queries } = vi.hoisted(() => ({
  sessions: { current: [] as unknown[] },
  events: { current: [] as unknown[] },
  /** What the tab asked the activity hook for, last render. */
  asked: {
    current: null as {
      id: number
      limit: number | undefined
      filters?: Record<string, string | undefined>
    } | null,
  },
  /** Every request the observability service put on the wire. */
  requests: { current: [] as { url: string; options: unknown }[] },
  /** Every query the react-query stub was handed. */
  queries: {
    current: [] as { queryKey: unknown; queryFn: () => Promise<unknown> }[],
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: {
    get: (url: string, options: unknown) => {
      requests.current.push({ url, options })

      return Promise.resolve({ data: [] })
    },
  },
}))

/*
 * The whole query layer this pane touches, not just the read.
 *
 * `useQuery` is what these cases are about; `useMutation` and
 * `useQueryClient` are here because the Configuration history card above the
 * log writes its own export row through them, and a partial mock of this
 * module throws on import rather than on use — so leaving them out failed
 * every case in the file, including the ones about the log's filter chips.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: {
    queryKey: unknown
    queryFn: () => Promise<unknown>
  }) => {
    queries.current.push(options)

    return { data: sessions.current }
  },
  useMutation: () => ({ mutate: () => {}, isPending: false }),
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
}))

vi.mock("@/modules/platform-observability/hooks/use-observability", () => ({
  useInstitutionActivity: (
    id: number,
    limit?: number,
    filters?: Record<string, string | undefined>
  ) => {
    asked.current = { id, limit, filters }

    /*
     * THE READ ANSWERS ROWS AND A TOTAL since B169 §3. `total: null` is the
     * honest default for a mock: it is the case where the server sent no
     * `meta.total`, and it keeps these render tests off the count's
     * filtered forms, which have their own unit tests above.
     */
    return { data: { rows: events.current, total: null }, isPending: false }
  },
}))

import {
  AUDIT_ACTORS,
  AUDIT_CATEGORIES,
  AUDIT_DATE_PRESETS,
  AUDIT_FILTERS_CLEARED,
  auditIsFiltered,
  auditQueryParams,
  AUDIT_WINDOW,
  AuditTab,
  actorClass,
  auditCategory,
  auditCount,
  chooseAuditPreset,
  chooseAuditRange,
  clearAuditRange,
  matchesAuditFilters,
  supportDuration,
  withinAuditDates,
  type AuditFilters,
} from "@/modules/institutions/drawer/AuditTab"
import {
  observabilityKeys,
  observabilityService,
} from "@/modules/platform-observability/services/observability.service"
import type { ActivityEntry } from "@/modules/platform-observability/types"

const SOURCE = readFileSync(
  path.resolve(process.cwd(), "src/modules/institutions/drawer/AuditTab.tsx"),
  "utf8"
)

/** The source with its line breaks flattened, so prettier's wrapping is not a test. */
const FLAT = SOURCE.replace(/\s+/g, " ")

/** A support-session row, as the endpoint returns one. */
function session(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    reference: "SUP-0001",
    by: "A. Rivera",
    reason: "Verifying the SIS sync failure the registry reported",
    readOnly: true,
    startedAt: "2026-09-19T08:12:00Z",
    expiresAt: "2026-09-19T08:42:00Z",
    endedAt: null,
    live: true,
    ip: "10.0.4.2",
    ...over,
  }
}

/** One row of the institution's own log. */
function event(over: Partial<ActivityEntry> = {}): ActivityEntry {
  return {
    id: 1,
    action: "CREATE",
    actor: "registry",
    entityType: "Student",
    entityId: "44",
    ipAddress: "197.210.44.12",
    createdAt: "2026-09-19T06:10:44Z",
    ...over,
  }
}

function render() {
  return renderToStaticMarkup(
    createElement(AuditTab, {
      tenantId: 7,
      institution: "University of Lagos",
      owner: "t.banda",
    })
  )
}

describe("the three cards the canvas draws, and only three", () => {
  /** How many times a heading appears in the rendered tab. */
  const times = (html: string, heading: string) =>
    html.split(`>${heading}<`).length - 1

  it("draws each of the three headings exactly once", () => {
    // THE DEFECT THIS CATCHES SHIPPED. The tab rendered the withheld
    // "Support sessions" grid card (`ssBlockOn: false`, MI:8978) ABOVE its
    // own inline "Support access" card. Correcting the withheld card's copy
    // — rather than deleting the card — turned one wrong card into two
    // identical right ones, and the tab read as scattered.
    //
    // Counting is the whole assertion: `toContain("Support access")` passes
    // just as happily on one card as on two.
    const html = render()

    expect(times(html, "Configuration history")).toBe(1)
    expect(times(html, "Support access")).toBe(1)
    expect(times(html, "System audit log")).toBe(1)
  })

  it("draws nothing from the withheld grid card", () => {
    // B168 §8: "The grid card is dead. 'Support sessions', `ssHist`, is
    // removed from the canvas." Its heading and its four column heads are
    // the tell that it came back.
    const html = render()

    expect(html).not.toContain("Support sessions")

    for (const head of ["REASON GIVEN", "DURATION"]) {
      expect(html).not.toContain(`>${head}<`)
    }
  })
})

describe("a live support session says when it ends (B13)", () => {
  it("reads LIVE · ends HH:MM on the Lagos clock", () => {
    expect(supportDuration(session())).toBe("LIVE · ends 09:42")
  })

  it("falls back to LIVE when no expiry came back", () => {
    expect(supportDuration(session({ expiresAt: null }))).toBe("LIVE")
  })

  it("falls back to LIVE rather than print half an expiry", () => {
    expect(supportDuration(session({ expiresAt: "not a time" }))).toBe("LIVE")
  })

  it("keeps the minutes on a session that has ended", () => {
    expect(
      supportDuration(session({ live: false, endedAt: "2026-09-19T08:34:00Z" }))
    ).toBe("22 min")
  })

  it("has stopped counting minutes at a live session", () => {
    sessions.current = [session()]

    expect(FLAT).not.toContain("m · live")
    expect(render()).not.toContain("· live")
  })

  it("shows it in the live tone beside the red dot", () => {
    sessions.current = [session()]

    const html = render()

    expect(html).toContain("LIVE · ends 09:42")
    expect(html).toContain("color:var(--neg)")
    expect(html).toContain('title="Live now"')
  })

  it("reads — for an unstarted session that is not live", () => {
    expect(supportDuration(session({ live: false, startedAt: null }))).toBe("—")
  })
})

describe("the filter row over the log, as drawn", () => {
  it("offers the four drawn actor classes, in order (aActors)", () => {
    sessions.current = []
    events.current = []

    const html = render()

    expect([...AUDIT_ACTORS]).toEqual(["All", "Tenant", "QHub", "System"])
    for (const actor of AUDIT_ACTORS) {
      expect(html).toContain(`>${actor}</button>`)
    }
    // The pair this tab used to key the segment on is gone with it.
    expect(html).not.toContain(">All actors</button>")
    expect(html).not.toContain(">Institution</button>")
    expect(html).not.toContain(">QHub support</button>")
  })

  it("offers the seven drawn category chips, in order (aCats)", () => {
    events.current = []

    const html = render()

    expect([...AUDIT_CATEGORIES]).toEqual([
      "All",
      "Data",
      "Sync",
      "Security",
      "Access",
      "Platform",
      "Billing",
    ])
    for (const category of AUDIT_CATEGORIES) {
      expect(html).toContain(`>${category}</button>`)
    }
  })

  it("offers the three drawn date presets — no fourth (aDates)", () => {
    events.current = []

    const html = render()

    expect([...AUDIT_DATE_PRESETS]).toEqual([
      "All time",
      "Today",
      "Last 7 days",
    ])
    for (const preset of AUDIT_DATE_PRESETS) {
      expect(html).toContain(`>${preset}</button>`)
    }
    expect(html).not.toContain(">Last 30 days</button>")
  })

  it("carries the shared custom-range chip and the Reset", () => {
    events.current = []

    const html = render()

    expect(html).toContain("Custom range")
    expect(html).toContain(">Reset</button>")
  })

  it("scopes the range modal to this tenant's audit events", () => {
    expect(FLAT).toContain('target="audit"')
  })
})

describe("who a row belongs to", () => {
  it("calls a support-session row QHub's, whoever it names", () => {
    expect(
      actorClass(event({ action: "SUPPORT_SESSION_OPENED", actor: null }))
    ).toBe("QHub")
  })

  it("calls the support principal's own writes QHub's", () => {
    expect(actorClass(event({ action: "UPDATE", actor: "qhub_support" }))).toBe(
      "QHub"
    )
  })

  it("calls a row with no actor System — a collector or the scheduler", () => {
    expect(actorClass(event({ action: "SYNC", actor: null }))).toBe("System")
  })

  it("calls everything else the institution's own", () => {
    expect(actorClass(event({ action: "LOGIN", actor: "f.bello" }))).toBe(
      "Tenant"
    )
  })
})

describe("what category an action falls in", () => {
  /*
   * The backend has already ruled on these strings (AuditCategory::for). A row
   * that reads Security in the fleet log and Platform in the drawer would make
   * both filters untrustworthy, so the same answers are pinned on both sides.
   */
  it("agrees with the backend on the actions both logs carry", () => {
    expect(auditCategory("SUPPORT_SESSION_OPENED")).toBe("Security")
    expect(auditCategory("MFA_POLICY_SCAN")).toBe("Security")
    expect(auditCategory("TENANT_DATA_EXPORT")).toBe("Data")
    expect(auditCategory("TENANT_COURSES_IMPORTED")).toBe("Sync")
    expect(auditCategory("PLATFORM_ROLE_UPDATED")).toBe("Access")
    expect(auditCategory("INVOICE_VOID")).toBe("Billing")
  })

  it("classifies the verbs the institution's own log writes", () => {
    expect(auditCategory("CREATE")).toBe("Data")
    expect(auditCategory("ENROLL")).toBe("Data")
    expect(auditCategory("BULK_IMPORT")).toBe("Data")
    expect(auditCategory("SYNC")).toBe("Sync")
    expect(auditCategory("LOGIN")).toBe("Access")
    expect(auditCategory("LOGOUT")).toBe("Access")
    expect(auditCategory("PAYMENT")).toBe("Billing")
  })

  it("puts an action nobody has classified under Platform, not nowhere", () => {
    expect(auditCategory("TENANT_SUSPENDED")).toBe("Platform")
    expect(auditCategory("SOMETHING_ADDED_NEXT_YEAR")).toBe("Platform")
  })

  /** A chip nothing can ever fall under is a filter that always empties. */
  it("can reach every chip the row offers", () => {
    const reachable = new Set(
      [
        "CREATE",
        "SYNC",
        "SUPPORT_SESSION_OPENED",
        "LOGIN",
        "TENANT_SUSPENDED",
        "PAYMENT",
      ].map(auditCategory)
    )

    for (const category of AUDIT_CATEGORIES) {
      if (category === "All") continue

      expect([...reachable]).toContain(category)
    }
  })
})

describe("the server's category wins over this file's map", () => {
  /*
   * THE DEFECT THIS CATCHES SHIPPED, and it put the filter and the label on
   * one screen disagreeing with each other.
   *
   * The endpoint selects rows with `AuditCategory::for($action)` — 87 arms —
   * while `auditCategory()` above has 42, whose keys are a strict subset. So
   * lighting the "Data" chip returned a `REGISTRATION_EXPORT` row that this
   * tab then painted "Platform", and lighting "Platform" hid that same row
   * although its own label read Platform. The server has served `category`
   * all along, for exactly this reason — "one action must not read Security
   * in the fleet log and Platform here" — and the fleet log consumes it;
   * `ActivityEntry` simply never declared the field, so the value was
   * unreachable here.
   *
   * THE FIX IS TO READ IT, NOT TO PORT THE 45 MISSING ARMS. A hand-synced
   * mirror would be correct until the 88th verb. That is why these cases
   * pin agreement with the WIRE rather than agreement between two tables:
   * a test asserting two copies match passes forever while both are wrong,
   * which is the lesson the chip-tone case below was rewritten for.
   */

  /** The verb these cases turn on, server-DATA and absent from the map here. */
  const VERB = "REGISTRATION_EXPORT"

  it("has no arm of its own for the verb these cases turn on", () => {
    /*
     * THE FIXTURE'S OWN GUARD. If this ever answers "Data", the cases below
     * have stopped discriminating — the client map grew the arm, and the two
     * sides then agree by accident instead of by construction. Replace the
     * fixture with another server-only verb rather than deleting this.
     *
     * `REGISTRATION_EXPORT` is also LIVE, which the fixture needs to be:
     * `RegistrationSubmissionsController` really writes it, on this feed. A
     * verb nobody emits would exercise the branch while pinning a row that
     * can never arrive.
     */
    expect(auditCategory(VERB)).toBe("Platform")
  })

  /** Label and tone together, by the same reading as the chip-tone case. */
  const chipsOf = (html: string) =>
    [
      ...html.matchAll(
        /<span style="font-size:10\.5px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
      ),
    ].map(([, color, background, label]) => ({ label, color, background }))

  it("chips the row with the category the wire sent, not the derived one", () => {
    sessions.current = []
    events.current = [event({ id: 1, action: VERB, category: "Data" })]

    /*
     * The TONE is asserted with the label on purpose. A row that reads Data
     * in Platform's neutral grey is the half-fixed state this would
     * otherwise pass on, and the tone is the part an operator scans first.
     */
    expect(chipsOf(render())).toEqual([
      { label: "Data", color: "var(--accent)", background: "var(--good-bg)" },
    ])
  })

  it("falls back to this file's map when the wire carries no category", () => {
    /*
     * A stale deploy, and the backend's own empty-with-error answer for a
     * tenant whose database could not be read, both send rows without the
     * field. Degrading to the old behaviour is the point of the `??`; a
     * blank chip would be a worse failure than the one being fixed.
     */
    sessions.current = []
    events.current = [event({ id: 1, action: VERB })]

    expect(chipsOf(render())).toEqual([
      { label: "Platform", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  it("searches the category the wire sent, so the row answers to it", () => {
    /*
     * THE SIBLING PROJECTION, and the reason this is four cases and not two.
     * `matchesAuditFilters` builds the query haystack from the category too,
     * so a row the server calls Data has to be findable by typing "data".
     * Fixing only the chip would have left the search disagreeing with the
     * label printed beside it — the same defect, one projection along.
     */
    const q = { ...AUDIT_FILTERS_CLEARED, query: "data" }

    expect(
      matchesAuditFilters(event({ action: VERB, category: "Data" }), q)
    ).toBe(true)
    expect(matchesAuditFilters(event({ action: VERB }), q)).toBe(false)
  })
})

describe("a preset and a custom range clear each other", () => {
  const range = { from: "2026-09-03", to: "2026-09-09" }

  it("drops the range when a preset is picked (aDates)", () => {
    expect(chooseAuditPreset("Last 7 days")).toEqual({
      preset: "Last 7 days",
      range: null,
    })
  })

  it("resets the preset to All time when a range is applied (rgApply)", () => {
    expect(chooseAuditRange(range)).toEqual({ preset: "All time", range })
  })

  it("leaves nothing filtered once the range chip is cleared", () => {
    expect(clearAuditRange({ preset: "All time", range })).toEqual({
      preset: "All time",
      range: null,
    })
  })

  it("never lights a preset pill while a range is on", () => {
    expect(FLAT).toContain(
      "filters.dates.preset === preset && filters.dates.range === null"
    )
  })
})

describe("Reset puts every filter back", () => {
  it("clears the search, the actor, the category and the date", () => {
    expect(AUDIT_FILTERS_CLEARED).toEqual({
      query: "",
      actor: "All",
      category: "All",
      dates: { preset: "All time", range: null },
    })
  })

  /*
   * The draft's Reset sets the date back to "All time", and its own preset
   * pills drop the custom range whenever they set the date. Applied
   * consistently, that means Reset drops the range too — otherwise the chip
   * would still read "3 Sep – 9 Sep" with nothing left to turn it off.
   */
  it("takes the custom range with it", () => {
    expect(AUDIT_FILTERS_CLEARED.dates.range).toBeNull()
  })

  it("is what the Reset button sets", () => {
    expect(FLAT).toContain("onClick={() => setFilters(AUDIT_FILTERS_CLEARED)}")
  })
})

describe("which events the filters keep", () => {
  const now = new Date("2026-09-19T09:00:00Z")
  const all: AuditFilters = AUDIT_FILTERS_CLEARED

  it("keeps everything with nothing filtered", () => {
    expect(matchesAuditFilters(event(), all)).toBe(true)
  })

  it("no longer filters the actor or the category in the browser", () => {
    // B168 §10 moved both into the query. Re-applying them here would change
    // no row — same predicates, same values — but the count beside the
    // filters is `shown of served`, so a second pass that removes nothing
    // makes it read "20 of 20 events" under every filter.
    const qhub: AuditFilters = { ...all, actor: "QHub" }
    const sync: AuditFilters = { ...all, category: "Sync" }

    expect(
      matchesAuditFilters(event({ action: "LOGIN", actor: "f.bello" }), qhub)
    ).toBe(true)
    expect(matchesAuditFilters(event({ action: "CREATE" }), sync)).toBe(true)
  })

  it("searches the action, the actor, the category and the IP", () => {
    const row = event({
      action: "SYNC",
      actor: "system",
      ipAddress: "10.0.4.2",
    })

    for (const q of ["sync", "SYSTEM", "10.0.4", "Sync"]) {
      expect(matchesAuditFilters(row, { ...all, query: q })).toBe(true)
    }
    expect(matchesAuditFilters(row, { ...all, query: "gradebook" })).toBe(false)
  })

  it("reads Today as the Lagos day, not the browser's", () => {
    const dates = chooseAuditPreset("Today")

    // 23:30 WAT on the 19th is 22:30Z — still today in Lagos.
    expect(
      withinAuditDates({ createdAt: "2026-09-19T22:30:00Z" }, dates, now)
    ).toBe(true)
    // 00:30 WAT on the 19th is 23:30Z on the 18th — yesterday everywhere else.
    expect(
      withinAuditDates({ createdAt: "2026-09-18T23:30:00Z" }, dates, now)
    ).toBe(true)
    expect(
      withinAuditDates({ createdAt: "2026-09-18T12:00:00Z" }, dates, now)
    ).toBe(false)
  })

  it("reaches back seven whole days for Last 7 days", () => {
    const dates = chooseAuditPreset("Last 7 days")

    expect(
      withinAuditDates({ createdAt: "2026-09-12T08:00:00Z" }, dates, now)
    ).toBe(true)
    expect(
      withinAuditDates({ createdAt: "2026-09-11T08:00:00Z" }, dates, now)
    ).toBe(false)
  })

  it("keeps both ends of a custom range inside it", () => {
    const dates = chooseAuditRange({ from: "2026-09-03", to: "2026-09-09" })

    expect(
      withinAuditDates({ createdAt: "2026-09-03T08:00:00Z" }, dates, now)
    ).toBe(true)
    expect(
      withinAuditDates({ createdAt: "2026-09-09T20:00:00Z" }, dates, now)
    ).toBe(true)
    expect(
      withinAuditDates({ createdAt: "2026-09-10T08:00:00Z" }, dates, now)
    ).toBe(false)
  })

  it("never claims an unreadable time for a date filter", () => {
    expect(withinAuditDates({ createdAt: null }, all.dates, now)).toBe(true)
    expect(
      withinAuditDates({ createdAt: null }, chooseAuditPreset("Today"), now)
    ).toBe(false)
  })
})

describe("the filters the endpoint is given (B168 §10)", () => {
  const at = new Date("2026-11-07T09:00:00Z")

  it("sends nothing at all when nothing is filtered", () => {
    // "All" IS ABSENCE. The endpoint reads an unrecognised `category` or
    // `actorClass` as a filter matching NOTHING — deliberately, so a typo
    // cannot read as "no filter" — so sending "All" would empty the log.
    expect(auditQueryParams(AUDIT_FILTERS_CLEARED, at)).toEqual({
      from: undefined,
      to: undefined,
      category: undefined,
      actorClass: undefined,
    })
  })

  it("lower-cases the actor chip into the class the endpoint takes", () => {
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, actor: "QHub" }, at)
        .actorClass
    ).toBe("qhub")
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, actor: "System" }, at)
        .actorClass
    ).toBe("system")
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, actor: "Tenant" }, at)
        .actorClass
    ).toBe("tenant")
  })

  it("passes the category through, because both sides spell it the same", () => {
    // `AuditCategory::DATA` is 'Data' — the server's constants and the drawn
    // chips are the same six strings, so this one needs no translation.
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, category: "Data" }, at)
        .category
    ).toBe("Data")
  })

  it("turns a preset into the span it means", () => {
    const today = auditQueryParams(
      { ...AUDIT_FILTERS_CLEARED, dates: { preset: "Today", range: null } },
      at
    )

    expect(today.from).toBe(today.to)

    const week = auditQueryParams(
      {
        ...AUDIT_FILTERS_CLEARED,
        dates: { preset: "Last 7 days", range: null },
      },
      at
    )

    expect(week.to).toBe(today.to)
    expect(week.from).not.toBe(week.to)
    // Seven days back, not seven rows back.
    expect(week.from! < week.to!).toBe(true)
  })

  it("lets an explicit range win over a preset", () => {
    // They cannot both be set from the UI — `chooseAuditPreset()` clears the
    // range — but if they ever were, the explicit one is what the reader
    // actually chose.
    const params = auditQueryParams(
      {
        ...AUDIT_FILTERS_CLEARED,
        dates: {
          preset: "Today",
          range: { from: "2026-01-01", to: "2026-01-31" },
        },
      },
      at
    )

    expect(params.from).toBe("2026-01-01")
    expect(params.to).toBe("2026-01-31")
  })
})

describe("the count beside the filters", () => {
  const at = new Date("2026-11-07T09:00:00Z")

  it("says what it counts, unfiltered — B169 §3's first form", () => {
    // NO "match", because nothing was matched against. The old wording said
    // "{m} of {n} events" under every condition, which read as a filtered
    // answer even when nothing was filtered.
    expect(auditCount(10, 10, false)).toBe("10 events")
  })

  it("prefers the log's own total to the row count when unfiltered", () => {
    // They are the same number unless the window clipped the read, and then
    // the log's size is the honest one.
    expect(auditCount(200, 4312, false)).toBe("4312 events")
  })

  it("counts matches out of the whole log when filtered — second form", () => {
    expect(auditCount(3, 4312, true)).toBe("3 of 4312 events match")
  })

  it("drops the whole-log figure when the server sent none — third form", () => {
    // §3's third case. `{m} of {m}` would read as "everything matched",
    // which is the degeneration this rewording exists to end.
    expect(auditCount(3, null, true)).toBe("3 events match")
    expect(auditCount(3, null, true)).not.toContain(" of ")
  })

  it("gives the three cases three different sentences", () => {
    const said = [
      auditCount(3, 10, false),
      auditCount(3, 10, true),
      auditCount(3, null, true),
    ]

    expect(new Set(said).size).toBe(3)
  })

  it("knows a filter is set from any of the four controls", () => {
    expect(auditIsFiltered(AUDIT_FILTERS_CLEARED)).toBe(false)

    expect(auditIsFiltered({ ...AUDIT_FILTERS_CLEARED, query: "sync" })).toBe(
      true
    )
    expect(auditIsFiltered({ ...AUDIT_FILTERS_CLEARED, actor: "QHub" })).toBe(
      true
    )
    expect(
      auditIsFiltered({ ...AUDIT_FILTERS_CLEARED, category: "Data" })
    ).toBe(true)
    expect(
      auditIsFiltered({
        ...AUDIT_FILTERS_CLEARED,
        dates: { preset: "Today", range: null },
      })
    ).toBe(true)
    expect(
      auditIsFiltered({
        ...AUDIT_FILTERS_CLEARED,
        dates: { preset: "All time", range: { from: "a", to: "b" } },
      })
    ).toBe(true)
  })

  it("sends the search to the server as `q`", () => {
    // §3's last of the four. Whitespace is not a search.
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, query: "  sync  " }, at).q
    ).toBe("sync")
    expect(
      auditQueryParams({ ...AUDIT_FILTERS_CLEARED, query: "   " }, at).q
    ).toBeUndefined()
  })

  it("is what the row prints", () => {
    events.current = [
      event({ id: 1, action: "CREATE" }),
      event({ id: 2, action: "SYNC", actor: null }),
    ]

    // Unfiltered, and the mock sends no `meta.total`, so §3's first form
    // falls back to the row count: "{n} events", with no "match".
    expect(render()).toContain("2 events")
  })
})

describe("the drawn columns", () => {
  it("heads the five drawn columns, CATEGORY and SOURCE IP among them", () => {
    events.current = []

    const html = render()

    for (const head of ["WHEN", "ACTOR", "ACTION", "CATEGORY", "SOURCE IP"]) {
      expect(html).toContain(`>${head}</div>`)
    }
    expect(html).toContain(
      "grid-template-columns:150px 150px minmax(0,1.6fr) 110px 120px"
    )
  })

  it("chips each row's category in the tone the CANVAS draws", () => {
    /*
     * THIS TEST USED TO PIN THE FLEET LOG, AND THE FLEET LOG WAS WRONG.
     * Its name said "the tone the fleet log uses", which was true and was
     * the whole defect: the drawer copied `categoryTone` from
     * `PlatformAuditPanel`, and that table had never matched the drawing. A
     * test asserting agreement between two copies passes forever while both
     * are wrong, so the oracle is now the canvas itself.
     *
     * Counted across every `cat:`/`tone:`/`bg:` triple in
     * `b170/Marketing Intelligence.dc.html` rather than read off one
     * fixture — Security ×6, Data ×5, Access ×4, Sync ×4, Billing ×3 — so
     * each expectation below is the drawing's settled answer. Three of them
     * had shipped wrong, and those three cover every row actually present on
     * the sandbox estate, which is why the table read as unchanged after a
     * deploy that did land.
     *
     * Sync is included deliberately: it had NO case and fell to the neutral
     * default, so it is the one whose breakage was invisible rather than
     * merely wrong.
     */
    events.current = [
      event({ id: 1, action: "SUPPORT_SESSION_OPENED", actor: null }),
      event({ id: 2, action: "CREATE" }),
      event({ id: 3, action: "LOGIN" }),
      event({ id: 4, action: "SYNC" }),
      event({ id: 5, action: "TENANT_SUSPENDED" }),
    ]

    const chips = [
      ...render().matchAll(
        /<span style="font-size:10\.5px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
      ),
    ].map(([, color, background, label]) => ({ label, color, background }))

    expect(chips).toEqual([
      // ×6 in the canvas, and the one tone that already shipped correctly.
      { label: "Security", color: "var(--neg)", background: "var(--neg-bg)" },
      // ×5. Shipped --warn/--warn-bg, i.e. amber where the canvas draws green.
      { label: "Data", color: "var(--accent)", background: "var(--good-bg)" },
      // ×4. Shipped --accent/--accent-soft, i.e. blue where the canvas draws
      // series2 on amber.
      {
        label: "Access",
        color: "var(--series2)",
        background: "var(--warn-bg)",
      },
      // ×4, and it had no case at all — it fell to the neutral default.
      { label: "Sync", color: "var(--warn)", background: "var(--warn-bg)" },
      /*
       * PLATFORM IS THE DEFAULT ON PURPOSE. It is the one category the canvas
       * does not answer once: seven instances carry three different pairs
       * (--txt3/--panel ×3, --neg/--neg-bg ×2, --warn/--warn-bg ×2). Whether
       * that is a severity rule or drift is Design's to say, so this asserts
       * the default — which is also its most-drawn pair — rather than letting
       * a guess harden into a pinned expectation.
       */
      { label: "Platform", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  it("says nothing matched in the drawn words", () => {
    events.current = []

    expect(render()).toContain("No audit events match these filters.")
  })
})

/**
 * How much of the log the filters get to see.
 *
 * The endpoint takes no filter but `limit`, so the window it serves is the
 * whole of what the four drawn filters can find — and the drawn empty state
 * speaks for the window while reading as though it spoke for the log. The
 * server-side filter that would close that is on a controller this slice may
 * not touch; what is testable here is that the tab asks for the widest window
 * the endpoint will answer with rather than the short default meant for the
 * surfaces that only show the most recent few.
 */
describe("the window the filters run over", () => {
  it("asks for the clamp the endpoint applies, not the short default", () => {
    // PlatformObservabilityController::activity — min(200, max(1, limit)).
    expect(AUDIT_WINDOW).toBe(200)
    expect(AUDIT_WINDOW).toBeGreaterThan(25)
  })

  it("asks the hook for that window every render", () => {
    asked.current = null
    events.current = []

    render()

    /*
     * ONE DEEP ASSERTION rather than three reads. `asked.current = null`
     * above narrows the ref to `null` for the rest of the block, so every
     * `asked.current?.x` is `never` to TypeScript however it is aliased —
     * passing the whole object to `toEqual` sidesteps that, and says more.
     *
     * `filters: {}` is the claim that NOTHING is filtered: `toEqual` treats
     * an explicitly-undefined property as absent, so this passes only while
     * every parameter is undefined. Sent empty instead, the endpoint would
     * read them as filters matching nothing.
     */
    expect(asked.current).toEqual({
      id: 7,
      limit: AUDIT_WINDOW,
      filters: {},
    })
  })

  it("hands the window through the hook to the key and the fetch", async () => {
    // The real hook, not the stub the rest of this file renders against.
    const { useInstitutionActivity } = await vi.importActual<
      typeof import("@/modules/platform-observability/hooks/use-observability")
    >("@/modules/platform-observability/hooks/use-observability")

    queries.current = []
    requests.current = []

    useInstitutionActivity(7, AUDIT_WINDOW)

    const query = queries.current.at(-1)

    expect(query?.queryKey).toEqual(observabilityKeys.activity(7, AUDIT_WINDOW))

    await query?.queryFn()

    expect(requests.current[0]?.options).toEqual({
      access_token: true,
      params: { limit: AUDIT_WINDOW },
    })
  })

  it("puts the window on the wire as the endpoint's own parameter", async () => {
    requests.current = []

    await observabilityService.activity(7, AUDIT_WINDOW)

    expect(requests.current).toEqual([
      {
        url: "/platform/tenants/7/activity",
        options: { access_token: true, params: { limit: 200 } },
      },
    ])
  })

  it("leaves the short default alone for the callers that did not ask", async () => {
    requests.current = []

    await observabilityService.activity(7)

    expect(requests.current[0]?.options).toEqual({
      access_token: true,
      params: { limit: 25 },
    })
  })

  it("keys the two windows apart so neither overwrites the other", () => {
    expect(observabilityKeys.activity(7, AUDIT_WINDOW)).not.toEqual(
      observabilityKeys.activity(7, 25)
    )
    expect(observabilityKeys.activity(7)).toEqual(
      observabilityKeys.activity(7, 25)
    )
  })

  it("keys EVERY filter the params composer can send", () => {
    /*
     * THE GUARD FOR A WHOLE CLASS OF DEAD FEATURE, written after `q` shipped
     * inert. B169 §3's search reached the server and was never seen: the
     * service declared `q`, forwarded it and the endpoint answered it, but
     * the key builder omitted it, so every search term produced the SAME key
     * and react-query served the cached page. The only thing that moved on
     * screen was the count re-wording itself to "62 of 62 events match" with
     * the same 62 rows under it — a deployed feature that looked like a
     * working search finding nothing.
     *
     * DRIVEN OFF `auditQueryParams`'s OWN RETURN rather than a hand-written
     * list, so a filter added to the composer and forgotten in the key fails
     * HERE instead of shipping silently. A hardcoded list of five would have
     * passed `q` the day it was added, which is exactly what happened.
     *
     * Each field is varied ALONE against the same baseline, so the assertion
     * is that this field reaches the key — not merely that some field does.
     */
    const everyFilter = auditQueryParams(
      {
        ...AUDIT_FILTERS_CLEARED,
        actor: "QHub",
        category: "Security",
        /*
         * `query` is the BOX; `q` is the PARAM. The composer renames it,
         * which is part of why the omission survived review — the field the
         * key was missing is not spelled the way the filter state spells it.
         */
        query: "bello",
        dates: { preset: "Last 7 days", range: null },
      },
      new Date("2026-11-07T09:00:00Z")
    )

    const fields = Object.keys(everyFilter).filter(
      (field) => everyFilter[field as keyof typeof everyFilter] !== undefined
    )

    // The composer must actually be producing them, or the loop below is vacuous.
    expect(fields).toContain("q")
    expect(fields.length).toBeGreaterThanOrEqual(4)

    const base = observabilityKeys.activity(7, AUDIT_WINDOW, {})

    for (const field of fields) {
      const moved = observabilityKeys.activity(7, AUDIT_WINDOW, {
        [field]: "something-else",
      })

      expect(
        moved,
        `the activity query key ignores '${field}', so changing it cannot refetch`
      ).not.toEqual(base)
    }
  })

  it("keeps both windows under the prefix the console invalidates", () => {
    for (const key of [
      observabilityKeys.activity(7, AUDIT_WINDOW),
      observabilityKeys.activity(7, 25),
    ]) {
      expect(key.slice(0, observabilityKeys.all.length)).toEqual([
        ...observabilityKeys.all,
      ])
    }
  })

  it("draws the count the composer gives it", () => {
    events.current = Array.from({ length: 30 }, (_, i) =>
      event({ id: i + 1, action: i < 4 ? "SYNC" : "CREATE" })
    )

    expect(render()).toContain(auditCount(30, null, false))
  })
})

/* ───────────────── the log row's drawn treatment — canvas:3850-3855 ─────── */

/**
 * Three deviations the fidelity audit found in this one row, all in the same
 * direction: the mono face had spread to cells the canvas sets in the body
 * font, and the emphasis had moved from ACTOR to ACTION. Plus an amber wash
 * on our own rows that the canvas does not draw at all.
 *
 * Read off the source, with comments stripped: every fix below is explained
 * in a comment that QUOTES what it replaced, so prose about `qhub-mono` or
 * `var(--warn-bg)` would read as the thing itself. `focus-ring.test.ts` and
 * `verbatim-diff.mjs` both strip for that reason and both say so.
 */
describe("the audit log row's drawn treatment", () => {
  const BARE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/AuditTab.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /** The row's own JSX, from its key to the CATEGORY chip after it. */
  const ROW = (() => {
    const start = BARE.indexOf("{rows.map((a) => {")

    expect(start).toBeGreaterThan(-1)

    return BARE.slice(start, BARE.indexOf("{category}", start))
  })()

  it("washes no row by actor", () => {
    /*
     * The canvas draws these rows uniformly and distinguishes nothing by
     * actor inside the table — the actor distinction is the `aActors` filter
     * segment, which ships. Which rows to wash, in which colour and how
     * strongly were three decisions nobody drew, and amber reads as a
     * warning about the row rather than a statement about who wrote it.
     */
    expect(ROW).not.toContain("var(--warn-bg)")
    expect(ROW).not.toContain("var(--warn)")
    expect(ROW).not.toContain("isSupport")
  })

  it("draws the hover the row carries, and answers focus with it", () => {
    // `style-hover="background:var(--row-hover)"` (:3850), and it had none.
    expect(ROW).toContain("var(--row-hover)")

    /*
     * THROUGH `litRow`, not through bare pointer handlers. An inline style
     * has no `:hover` rule behind it, so the wash is painted out of state —
     * and state written for the pointer alone leaves a keyboard sitting on a
     * row that stays flat while every mouse user watches it light up.
     * `focus-ring.test.ts` holds the whole module to this and caught the
     * first version of this row.
     */
    expect(ROW).toContain("litRowHandlers(")
    expect(ROW).toContain("litRow(hovered, focused)")
    expect(ROW).not.toContain("onMouseEnter=")
  })

  it("keeps the ACTION cell in the body font", () => {
    /*
     * canvas:3853 sets `color:var(--txt2)` and the ellipsis trio on this
     * cell and no family. The WHEN and SOURCE IP cells are the two the
     * canvas does write mono on (:3851, :3855), so the guard is scoped to
     * the row and the next case keeps those two.
     */
    const action = ROW.slice(ROW.indexOf("{a.actor"))

    // B171 §12 put the cell through `recordedLine()`; the SUBJECT of this
    // case is unchanged — the cell is drawn in the body face, not mono.
    // B172 §1 added the entity suffix; the SUBJECT is unchanged — the cell
    // is drawn in the body face, and §1 says so out loud for this surface:
    // "no mono and no capitals".
    const cell = "{auditActionLine(a.action, a.entityType)}"

    expect(action).toContain(cell)
    expect(action.slice(0, action.indexOf(cell))).not.toContain("qhub-mono")
  })

  it("still draws mono on the two cells that are drawn mono", () => {
    // So the guard above cannot become "no mono in this row".
    expect(ROW).toContain("qhub-mono")
  })

  it("puts the weight on ACTOR, which is where the canvas puts it", () => {
    // canvas:3852 is `font-weight:500` with no colour; :3853 is the reverse.
    const actor = ROW.slice(ROW.indexOf("{a.createdAt"))

    expect(actor.slice(0, actor.indexOf("{a.actor"))).toContain(
      "fontWeight: 500"
    )
  })
})

/* ──────────── the support-access card is drawn without an empty state ───── */

describe("Support access", () => {
  const BARE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/AuditTab.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("invents no empty state, because the canvas draws none", () => {
    /*
     * `supHist` (:3788-3805) is the one list in this pane the canvas does NOT
     * give an explicit empty branch, and both its neighbours get one — so the
     * sentence that filled this slot was authored here. Grepped across all
     * 119 files in the handoff directory: neither the string nor its
     * distinctive fragments appear anywhere.
     */
    expect(BARE).not.toContain(
      "No support sessions have been opened into this institution."
    )
  })

  it("keeps the two empty states the canvas DOES draw", () => {
    // The deletion above must not take its neighbours with it.
    expect(BARE).toContain("No audit events match these filters.")
  })
})
