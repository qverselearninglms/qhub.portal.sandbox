import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  AUDIT_DATE_PRESETS,
  chooseAuditPreset,
  chooseAuditRange,
} from "@/modules/institutions/drawer/AuditTab"
import { ALL_INSTITUTIONS as MEDIA_ALL_INSTITUTIONS } from "@/modules/platform-media/components/UploadMediaDialog"
import {
  RANGE_SCOPES,
  rangeLabel,
} from "@/modules/platform-shared/DateRangeModal"
import {
  ACTORS,
  ALL_INSTITUTIONS,
  FLEET_AUDIT_CLEARED,
  auditFleetFiltered,
  auditFleetQuery,
  type FleetAuditFilters,
} from "@/modules/platform-team/components/PlatformAuditPanel"
import { shouldStreamAudit } from "@/modules/platform-team/store/audit-live"

/**
 * The fleet audit log reads two trails now: QHub's own, and a mirror of what
 * the institutions did inside their own portals (README 348-351, G28).
 *
 * Three things follow for this panel, and each is a way the table could lie
 * rather than a preference about how it looks.
 */

describe("the actor-class segments", () => {
  /* MI:7748 — ["All", "Tenant", "QHub", "System"], in that order. */
  it("offers Tenant, in the drawn order", () => {
    expect([...ACTORS]).toEqual(["All", "Tenant", "QHub", "System"])
  })

  /*
   * The segment is the whole of the filter: the panel sends the label as
   * `actorClass` for every segment but All, and the merged read answers
   * "Tenant" by reading the mirror alone. A segment spelt any other way would
   * filter to nothing rather than fail.
   */
  it("spells the class the way the API filters on it", () => {
    expect(ACTORS).toContain("Tenant")
    expect(ACTORS).not.toContain("tenant")
    expect(ACTORS).not.toContain("Institution")
  })
})

/*
 * THE ACTION COLUMN'S SENTENCES MOVED TO `audit-sentence.test.ts`, with the
 * composer, when B144 §G3 gave three of them an operand. What stays here is
 * the one thing that is this FILE's subject rather than the composer's: §G3's
 * fallback is a shape, not a string, and only the row can draw it.
 */
describe("B144 §G3's fallback is drawn in mono", () => {
  const panelSource = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/PlatformAuditPanel.tsx"
    ),
    "utf8"
  )

  /*
   * COMMENTS STRIPPED, because the row's own comment QUOTES the ruling —
   * `"Recorded \`{event}\`", with the event name in mono` — and a scan that
   * read prose would match the explanation of the rule instead of the code
   * obeying it. It failed exactly that way before the strip went in.
   */
  const panel = panelSource
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

  /*
   * "Recorded `{event}`, with the event name in mono." A composer returning a
   * string could not carry that, so the row draws the two kinds apart. Pinned
   * as source because this file has no DOM: it renders nothing.
   */
  it("sets the machine name in the mono face, not the body face", () => {
    // B171 §12 wraps the event in `recordedEvent()`; the mono face is
    // B144 §G3's shape and is unchanged.
    expect(panel).toContain(
      '<span className="qhub-mono">{recordedEvent(said.event)}</span>'
    )
    expect(panel).not.toContain('className="qhub-mono">{said.event}<')
  })

  /* The word itself comes from the composer, so the two cannot drift apart. */
  it("takes the word from the composer rather than spelling it", () => {
    expect(panel).not.toContain('"Recorded ')
    expect(panel).toContain("AUDIT_RECORDED")
  })
})

describe("where the live feed starts", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/PlatformAuditPanel.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /*
   * The cursor endpoint takes a `platform_audit_logs` id, and a mirrored row
   * carries an id from the mirror's own space offset clear of those
   * (PlatformTeamController::TENANT_ROW_ID_BASE). Starting the poll from the
   * newest row on the page therefore asked for everything after an id no
   * platform row reaches, on any page whose newest row was an institution's:
   * the endpoint accepts it and answers empty every six seconds, so the feed
   * goes quiet under a console still drawing LIVE.
   */
  it("takes the cursor the server served, not the newest row on the page", () => {
    expect(code).toContain("meta?.liveCursor")
    expect(code).not.toContain("(meta?.total ?? 0) === 0")
  })
})

describe("the fleet filter row", () => {
  /*
   * Bundle 67 ruling 30: "Draw both filters (tenant select + date range) —
   * README 350 stands." README 350 asks for "search + tenant/actor/category/
   * date filters, custom range"; three of the five shipped, and D-12 had
   * already built the endpoint's half of the other two.
   */
  const clear = FLEET_AUDIT_CLEARED
  /** A fixed instant so the preset days are the same on every run. */
  const NOW = new Date("2026-09-19T12:00:00+01:00")

  it("narrows nothing when nothing is chosen", () => {
    expect(auditFleetQuery(clear, NOW)).toEqual({})
    expect(auditFleetFiltered(clear, NOW)).toBe(false)
  })

  it("sends the chosen tenant as the id the read filters on", () => {
    const picked = { ...clear, tenant: "42" }

    expect(auditFleetQuery(picked, NOW)).toEqual({ tenantId: 42 })
    expect(auditFleetFiltered(picked, NOW)).toBe(true)
  })

  /*
   * The option that means every institution is the console's shipped one, and
   * it must not reach the query: `tenantId=0` would filter to a tenant that
   * does not exist and answer an empty log.
   */
  it("keeps All institutions out of the query", () => {
    // The same words the console's other estate-wide option uses, so the two
    // cannot drift into two names for one thing.
    expect(ALL_INSTITUTIONS).toBe("All institutions")
    expect(ALL_INSTITUTIONS).toBe(MEDIA_ALL_INSTITUTIONS)
    expect(auditFleetQuery(clear, NOW)).not.toHaveProperty("tenantId")
  })

  it("sends a preset as the day it reaches back to", () => {
    const today = { ...clear, dates: chooseAuditPreset("Today") }
    const week = { ...clear, dates: chooseAuditPreset("Last 7 days") }

    expect(auditFleetQuery(today, NOW)).toEqual({ from: "2026-09-19" })
    expect(auditFleetQuery(week, NOW)).toEqual({ from: "2026-09-12" })
    expect(auditFleetFiltered(today, NOW)).toBe(true)
    expect(auditFleetFiltered(week, NOW)).toBe(true)
  })

  /* The drawn presets, in the drawn order (AUDIT_DATE_PRESETS, MI:7299). */
  it("offers the drawn presets and the custom range", () => {
    expect([...AUDIT_DATE_PRESETS]).toEqual([
      "All time",
      "Today",
      "Last 7 days",
    ])
    expect(rangeLabel(null)).toBe("Custom range")
  })

  /* Picking a preset clears the custom range — one date control, not two. */
  it("clears a custom range when a preset is chosen", () => {
    const ranged = chooseAuditRange({ from: "2026-09-01", to: "2026-09-08" })
    const preset = chooseAuditPreset("Today")

    expect(ranged.range).not.toBeNull()
    expect(preset.range).toBeNull()
    expect(auditFleetQuery({ ...clear, dates: preset }, NOW)).toEqual({
      from: "2026-09-19",
    })
  })

  /* And applying a range resets the preset, so neither pill stays lit. */
  it("resets the preset when a custom range is applied", () => {
    const ranged = chooseAuditRange({ from: "2026-09-01", to: "2026-09-08" })

    expect(ranged.preset).toBe("All time")
    expect(auditFleetQuery({ ...clear, dates: ranged }, NOW)).toEqual({
      from: "2026-09-01",
      to: "2026-09-08",
    })
    expect(auditFleetFiltered({ ...clear, dates: ranged }, NOW)).toBe(true)
  })

  /* Both ends of a range are inside it, which is what the read does with them. */
  it("sends both ends of a custom range", () => {
    const ranged = chooseAuditRange({ from: "2026-08-26", to: "2026-08-26" })
    const query = auditFleetQuery({ ...clear, dates: ranged }, NOW)

    expect(query.from).toBe("2026-08-26")
    expect(query.to).toBe("2026-08-26")
  })

  it("still narrows on the three that already shipped", () => {
    expect(auditFleetQuery({ ...clear, search: "  lagos " }, NOW)).toEqual({
      search: "lagos",
    })
    expect(auditFleetQuery({ ...clear, actor: "Tenant" }, NOW)).toEqual({
      actorClass: "Tenant",
    })
    expect(auditFleetQuery({ ...clear, category: "Security" }, NOW)).toEqual({
      category: "Security",
    })
  })
})

/*
 * The trap in this slice.
 *
 * Only an unfiltered page one streams (shouldStreamAudit). A filter that
 * narrowed the paged read while leaving `filtered` false would go on polling
 * the cursor and prepending events the filter excludes — rows above a page
 * that says they are not in the answer — and would overstate the strip's 24h
 * figures by every event the poll turned up.
 */
describe("the live stream under the new filters", () => {
  const NOW = new Date("2026-09-19T12:00:00+01:00")
  const onPageOne = (filters: FleetAuditFilters) => ({
    live: true,
    page: 1,
    placeholder: false,
    filtered: auditFleetFiltered(filters, NOW),
  })

  it("streams while nothing is filtered", () => {
    expect(shouldStreamAudit(onPageOne(FLEET_AUDIT_CLEARED))).toBe(true)
  })

  it("stops streaming once a tenant is chosen", () => {
    expect(
      shouldStreamAudit(onPageOne({ ...FLEET_AUDIT_CLEARED, tenant: "42" }))
    ).toBe(false)
  })

  it("stops streaming under a preset and under a custom range", () => {
    const preset = { ...FLEET_AUDIT_CLEARED, dates: chooseAuditPreset("Today") }
    const ranged = {
      ...FLEET_AUDIT_CLEARED,
      dates: chooseAuditRange({ from: "2026-09-01", to: "2026-09-08" }),
    }

    expect(shouldStreamAudit(onPageOne(preset))).toBe(false)
    expect(shouldStreamAudit(onPageOne(ranged))).toBe(false)
  })

  /* Reset puts both back, and page one starts streaming again. */
  it("streams again once both are cleared", () => {
    const filtered = {
      ...FLEET_AUDIT_CLEARED,
      tenant: "42",
      dates: chooseAuditRange({ from: "2026-09-01", to: "2026-09-08" }),
    }

    expect(shouldStreamAudit(onPageOne(filtered))).toBe(false)
    expect(shouldStreamAudit(onPageOne(FLEET_AUDIT_CLEARED))).toBe(true)
    expect(FLEET_AUDIT_CLEARED.tenant).toBe("")
    expect(FLEET_AUDIT_CLEARED.dates).toEqual({
      preset: "All time",
      range: null,
    })
  })
})

describe("what the panel actually wires the row to", () => {
  const source = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/PlatformAuditPanel.tsx"
    ),
    "utf8"
  )

  /*
   * The helpers above are only worth their tests if the panel is the caller.
   * Both the paged read and the stream's suppression go through them, so the
   * query and `filtered` cannot come apart.
   */
  it("feeds the paged read and the filtered flag from the same row", () => {
    expect(source).toContain("...auditFleetQuery(filters)")
    expect(source).toContain("const filtered = auditFleetFiltered(filters)")
  })

  /*
   * The select is a ruled filter, so it has to be able to name any tenant in
   * the estate. The list endpoint's default page is twenty-five; the console's
   * other tenant picker asks for a hundred, and so does this one.
   */
  it("asks for a page of institutions the estate can fit in", () => {
    expect(source).toContain("useInstitutions({ perPage: 100 })")
  })

  /* One date control: the drawer's, and the shared modal behind it. */
  it("reuses the drawn date control rather than drawing a second", () => {
    expect(source).toContain("AUDIT_DATE_PRESETS.map")
    expect(source).toContain("<DateRangeChip")
    expect(source).toContain('target="gaudit"')
  })

  /* An estate-wide log is not "this tenant's". */
  it("gives the picker a scope line that is true of the fleet log", () => {
    expect(RANGE_SCOPES.gaudit).toBe("Applies to the platform audit log")
    expect(RANGE_SCOPES.gaudit).not.toContain("tenant")
  })
})
