import { describe, expect, it } from "vitest"

/**
 * The drawer's stat strip.
 *
 * The six tiles were Students / Lecturers / Programmes / Courses / Staff /
 * Users — six counts of the same shape, three of which say almost the same
 * thing — where the draft draws Learners, Educators, Active courses, Storage,
 * Uptime (30d) and Open tickets: the six an operator opening a school's
 * profile is actually asking about. They also rendered `?? 0`, so a tenant
 * database that could not be read showed six confident zeroes.
 *
 * Two of the drawn deltas are withheld rather than invented — "this term"
 * claims a scope the course count does not have, and "SLA 99.9" names a
 * threshold bundle 13 settled does not exist — and uptime itself is the tile
 * the survey marked ⚠ verify: nothing measures a per-tenant uptime, so it is
 * the em dash.
 */
import { statStrip } from "@/modules/institutions/drawer/OverviewTab"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import type { MetricPoint } from "@/modules/platform-observability/types"

function point(over: Partial<MetricPoint> = {}): MetricPoint {
  return {
    capturedAt: "2026-09-13T02:00:00Z",
    healthScore: 96,
    students: 12_000,
    activeStudents: 9_000,
    lecturers: 4_800,
    programs: 120,
    courses: 1_318,
    enrollments: 40_000,
    activity24h: 900,
    logins24h: 700,
    invoicedTotal: 0,
    collectedTotal: 0,
    databaseBytes: 9_400_000_000,
    ...over,
  }
}

function fileStorage(
  over: Partial<NonNullable<Infrastructure["fileStorage"]>> = {}
): NonNullable<Infrastructure["fileStorage"]> {
  return {
    state: "DONE",
    prefix: "unilag/",
    bucket: "qhub-tenants",
    region: "af-south-1",
    providerConfigured: true,
    bytesUsed: 1_979_000_000_000,
    quotaBytes: 2_199_023_255_552,
    usedPercent: 89,
    overWarningLine: true,
    full: false,
    warnAtPercent: 85,
    trendBytes: null,
    migration: {
      totalBytes: null,
      movedBytes: null,
      percent: null,
      batch: 0,
      startedAt: null,
      completedAt: null,
      failedReason: null,
    },
    measuredAt: "2026-09-13T02:00:00Z",
    ...over,
  }
}

const READ = {
  current: {
    students: 12_480,
    lecturers: 4_812,
    courses: 1_318,
    stale: false,
  },
  series: [
    point({ students: 12_000, lecturers: 4_774 }),
    point({ students: 12_480, lecturers: 4_812 }),
  ],
  storage: fileStorage(),
  openTickets: 6,
  health: "OK" as const,
}

const EMPTY = {
  current: undefined,
  series: [],
  storage: undefined,
  openTickets: undefined,
  health: undefined,
}

describe("the stat strip", () => {
  it("is the six the draft draws, in its order", () => {
    expect(statStrip(READ).map((tile) => tile.label)).toEqual([
      "Learners",
      "Educators",
      "Active courses",
      "Storage",
      "Uptime (30d)",
      "Open tickets",
    ])
  })

  it("shows the read counts with their separators", () => {
    const [learners, educators, courses] = statStrip(READ)

    expect(learners?.value).toBe("12,480")
    expect(educators?.value).toBe("4,812")
    expect(courses?.value).toBe("1,318")
  })

  it("moves the counts over the captured window", () => {
    const [learners, educators] = statStrip(READ)

    expect(learners?.delta).toBe("+4%")
    expect(learners?.deltaColor).toBe("var(--accent)")

    expect(educators?.delta).toBe("+38")
    expect(educators?.deltaColor).toBe("var(--accent)")
  })

  it("reads a fall as a fall", () => {
    const [learners, educators] = statStrip({
      ...READ,
      series: [
        point({ students: 12_480, lecturers: 4_812 }),
        point({ students: 11_232, lecturers: 4_774 }),
      ],
    })

    expect(learners?.delta).toBe("-10%")
    expect(learners?.deltaColor).toBe("var(--neg)")

    expect(educators?.delta).toBe("-38")
    expect(educators?.deltaColor).toBe("var(--neg)")
  })

  it("shows file storage against its ceiling", () => {
    const storage = statStrip(READ)[3]

    expect(storage?.value).toBe("1.8 TB")
    expect(storage?.delta).toBe("of 2.0 TB")
    expect(storage?.deltaColor).toBe("var(--warn)")
  })

  it("does not paint a school well inside its quota as a warning", () => {
    const storage = statStrip({
      ...READ,
      storage: fileStorage({ usedPercent: 22, overWarningLine: false }),
    })[3]

    expect(storage?.deltaColor).toBe("var(--txt4)")
  })

  it("says nothing about a ceiling that was never set", () => {
    const storage = statStrip({
      ...READ,
      storage: fileStorage({ quotaBytes: null, usedPercent: null }),
    })[3]

    expect(storage?.value).toBe("1.8 TB")
    expect(storage?.delta).toBe("")
  })

  it("withholds the scope and the threshold nothing measures", () => {
    const [, , courses, , uptime] = statStrip(READ)

    // "this term" would claim a scope the count does not have: the metric is
    // every course the tenant holds.
    expect(courses?.delta).toBe("")

    // ⚠ verify, closed negative: no per-tenant uptime is measured, and
    // bundle 13 settled that no per-institution SLA exists.
    expect(uptime?.value).toBe("—")
    expect(uptime?.delta).toBe("")
  })

  it("carries this tenant's open tickets, red on a failing school", () => {
    const tickets = statStrip(READ)[5]

    expect(tickets?.value).toBe("6")
    expect(tickets?.color).toBe("var(--txt)")

    expect(statStrip({ ...READ, health: "FAIL" })[5]?.color).toBe("var(--neg)")
    expect(statStrip({ ...READ, health: "WARN" })[5]?.color).toBe("var(--txt)")
  })

  it("draws the em dash for every figure it could not read, never a zero", () => {
    const tiles = statStrip(EMPTY)

    expect(tiles.map((tile) => tile.value)).toEqual([
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
    ])

    // A single capture is not a window, so nothing claims a movement.
    expect(tiles.map((tile) => tile.delta)).toEqual(["", "", "", "", "", ""])
  })

  it("claims no movement from one capture alone", () => {
    const [learners, educators] = statStrip({
      ...READ,
      series: [point()],
    })

    expect(learners?.delta).toBe("")
    expect(educators?.delta).toBe("")
    expect(learners?.deltaColor).toBe("var(--txt4)")
  })

  it("shows a zero it has actually read", () => {
    const tickets = statStrip({ ...READ, openTickets: 0 })[5]

    expect(tickets?.value).toBe("0")
  })
})
