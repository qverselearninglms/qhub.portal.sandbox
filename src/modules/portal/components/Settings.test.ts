import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  calendarRows,
  healthRefusal,
  HEALTH_UNREADABLE,
  institutionRows,
  integrationRows,
  NOT_RECORDED,
  settingsLevels,
  statusWord,
} from "@/modules/portal/components/Settings"
import type { TenantBranding } from "@/lib/tenant/types"
import type { AcademicCalendarMeta } from "@/modules/timetable/types/timetable.types"
import type { WireIntegrationCheck } from "@/services/portalSettingsApi"
import type { CurriculumLevel } from "@/types/school"

/**
 * Institution settings read the tenant record, the calendar and live health
 * (Q26 · product rule 6 · G24).
 *
 * The screen was three constant tables: one school's legal name, staff domain
 * and struck host; a fixed session and semester; and two integration verdicts
 * written into the source — "HEALTHY" for a bridge nobody had measured and
 * "NOT USED" for a gateway some institutions take Credo payments through. Every
 * institution was shown that record as its own.
 *
 * There is no JSX runner here (vitest.config.ts), so the card's mapping is
 * tested through the pure functions the component renders from, and the wiring
 * by scanning the source that calls them.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const SOURCE = read("src/modules/portal/components/Settings.tsx")

/** The component with its comments removed, so only code is scanned. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
  /(^|[^:"'`])\/\/.*$/gm,
  "$1"
)

const tenant = (over: Partial<TenantBranding> = {}): TenantBranding => ({
  name: "Makerere University",
  slug: "mak",
  logoUrl: null,
  supportEmail: null,
  supportPhone: null,
  staffEmailDomain: "mak.ac.ug",
  linkHost: "mak.qhub.qverselearning.org",
  ...over,
})

const calendar = (
  over: Partial<AcademicCalendarMeta> = {}
): AcademicCalendarMeta => ({
  session: {
    id: 7,
    name: "2026/2027",
    startDate: "2026-08-18",
    endDate: "2027-07-31",
  },
  semesters: [],
  currentSemester: {
    id: 11,
    name: "First Semester",
    startDate: "2026-08-18",
    endDate: "2026-12-19",
    isActive: true,
    registrationStart: "2026-08-18T07:00:00+00:00",
    registrationEnd: "2026-09-04T22:00:00+00:00",
  },
  ...over,
})

const check = (
  over: Partial<WireIntegrationCheck> = {}
): WireIntegrationCheck =>
  ({
    key: "payments",
    label: "Payment gateway",
    status: "OK",
    summary: "Configured.",
    detail: null,
    checkedAt: "2026-09-20T02:00:00+00:00",
    ...over,
  }) as WireIntegrationCheck

const level = (over: Partial<CurriculumLevel> = {}): CurriculumLevel => ({
  id: 1,
  name: "100L",
  numericValue: 100,
  ...over,
})

const valueOf = (rows: Array<{ k: string; v: string }>, label: string) =>
  rows.find((r) => r.k === label)?.v

describe("the seeded record is gone from the source", () => {
  /**
   * The grep this slice exists for. Not on the stripped code but on the whole
   * file: a comment quoting the seeded school would still be a school's name
   * shipped in another school's build, and would still answer a maintainer's
   * own grep.
   */
  it("names no institution anywhere in the file", () => {
    expect(SOURCE.toLowerCase()).not.toContain("unilag")
    expect(SOURCE.toLowerCase()).not.toContain("university of lagos")
  })

  it("carries no hard-coded health verdict and no struck host", () => {
    expect(CODE).not.toContain("HEALTHY")
    expect(CODE).not.toContain("NOT USED")
    expect(CODE).not.toContain("qhub.io")
    // The seeded calendar: a session and a registration date nobody measured.
    expect(CODE).not.toContain("2026/2027")
    expect(CODE).not.toContain("Regulator")
  })

  /**
   * The LMS-bridge row is gone from the card, and the grep is on the whole
   * file rather than the stripped code: a comment still naming it would answer
   * a reader's own grep and invite the row back.
   */
  it("names no LMS bridge anywhere in the file", () => {
    expect(SOURCE.toLowerCase()).not.toContain("moodle")
    expect(SOURCE.toLowerCase()).not.toContain("lms")
  })
})

describe("institutionRows", () => {
  it("reads the institution's own record", () => {
    const rows = institutionRows(tenant())

    expect(valueOf(rows, "Legal name")).toBe("Makerere University")
    // "Official domain" is the D12 staff email-domain rule the wizard writes
    // under that label — not the host, which is the row below it.
    expect(valueOf(rows, "Official domain")).toBe("mak.ac.ug")
    expect(valueOf(rows, "Tenant address")).toBe("mak.qhub.qverselearning.org")
  })

  it("shows the live custom domain as the address once it is primary", () => {
    const rows = institutionRows(tenant({ linkHost: "lms.mak.ac.ug" }))

    expect(valueOf(rows, "Tenant address")).toBe("lms.mak.ac.ug")
  })

  it("dashes a field the record does not carry", () => {
    const rows = institutionRows(
      tenant({ staffEmailDomain: null, linkHost: null })
    )

    expect(valueOf(rows, "Official domain")).toBe(NOT_RECORDED)
    expect(valueOf(rows, "Tenant address")).toBe(NOT_RECORDED)
  })

  it("names no school on a host that resolved to none", () => {
    const rows = institutionRows(null)

    // FOUR since B219 §32 added Primary contact. A host that resolved to no
    // school has no contact to name either.
    expect(rows.map((r) => r.v)).toEqual([
      NOT_RECORDED,
      NOT_RECORDED,
      NOT_RECORDED,
      NOT_RECORDED,
    ])
  })

  /**
   * Regulator alone is withheld now: it is readable only by the platform
   * console, and a row drawn as "—" would say nothing is recorded, which is
   * false for a school that answered the wizard.
   *
   * PRIMARY CONTACT IS NO LONGER WITHHELD — B219 §32 ruled between its two
   * candidate sources in favour of the D8a primary admin.
   */
  it("draws the primary contact and still withholds the row the console owns", () => {
    const labels = institutionRows(tenant()).map((r) => r.k)

    expect(labels).not.toContain("Regulator")
    expect(labels).toContain("Primary contact")
  })

  /**
   * §32's row, in the house "{name} · {email}" form.
   */
  it("names the primary admin and their work email", () => {
    const rows = institutionRows(tenant(), {
      name: "Ada Obi",
      email: "ada@mak.ac.ug",
    })

    expect(valueOf(rows, "Primary contact")).toBe("Ada Obi · ada@mak.ac.ug")
  })

  /*
   * A SCHOOL FIRST BOOTED FROM THE CLI has an invited address and no recorded
   * name. The row reads as the address, never as " · ada@mak.ac.ug" — the
   * empty slot is dropped, not padded.
   */
  it("reads as the address alone when no name is recorded", () => {
    const rows = institutionRows(tenant(), {
      name: null,
      email: "ada@mak.ac.ug",
    })

    expect(valueOf(rows, "Primary contact")).toBe("ada@mak.ac.ug")
    expect(valueOf(rows, "Primary contact")).not.toContain("·")
  })

  /*
   * NULL AND undefined READ THE SAME, and both read "not recorded": null is a
   * school with no administrator at all, undefined is a read still in flight
   * or a reader the server refuses. None of the three has anything truer to
   * say than that the row carries no value.
   */
  it("says nothing is recorded for a school with no administrator", () => {
    expect(valueOf(institutionRows(tenant(), null), "Primary contact")).toBe(
      NOT_RECORDED
    )
    expect(valueOf(institutionRows(tenant()), "Primary contact")).toBe(
      NOT_RECORDED
    )
  })
})

describe("calendarRows", () => {
  it("reads the session and the period, day first", () => {
    const rows = calendarRows(calendar())

    expect(valueOf(rows, "Session")).toBe("2026/2027")
    // Labelled with the period's own name, whatever the institution's
    // calendar unit calls it.
    expect(valueOf(rows, "First Semester")).toBe("18 Aug — 19 Dec")
    expect(valueOf(rows, "Registration closes")).toBe("4 Sep")
  })

  it("keeps a period named as the institution names it", () => {
    const rows = calendarRows(
      calendar({
        currentSemester: {
          id: 3,
          name: "Module 2",
          startDate: "2026-09-01",
          endDate: "2026-10-30",
          isActive: true,
          registrationStart: null,
          registrationEnd: null,
        },
      })
    )

    expect(valueOf(rows, "Module 2")).toBe("1 Sep — 30 Oct")
    expect(valueOf(rows, "Registration closes")).toBe(NOT_RECORDED)
  })

  it("draws no period row for a session with no current one", () => {
    const rows = calendarRows(calendar({ currentSemester: null }))

    expect(rows.map((r) => r.k)).toEqual(["Session", "Registration closes"])
    expect(valueOf(rows, "Session")).toBe("2026/2027")
    expect(valueOf(rows, "Registration closes")).toBe(NOT_RECORDED)
  })

  /** The read 404s at a school with no academic session yet. */
  it("dashes every row when the calendar could not be read", () => {
    for (const answer of [null, undefined]) {
      const rows = calendarRows(answer)

      expect(rows.map((r) => r.v)).toEqual([NOT_RECORDED, NOT_RECORDED])
    }
  })

  it("refuses half a range", () => {
    const rows = calendarRows(
      calendar({
        currentSemester: {
          id: 4,
          name: "Second Semester",
          startDate: "2027-01-11",
          endDate: null as unknown as string,
          isActive: true,
          registrationStart: null,
          registrationEnd: null,
        },
      })
    )

    expect(valueOf(rows, "Second Semester")).toBe(NOT_RECORDED)
  })
})

describe("integrationRows", () => {
  it("reads the collector's verdict, in the drawer's words", () => {
    expect(statusWord("OK")).toBe("Healthy")
    expect(statusWord("WARN")).toBe("Degraded")
    expect(statusWord("FAIL")).toBe("Failing")
  })

  it("says Not measured when a check has never run", () => {
    const rows = integrationRows([
      check({ status: null, summary: null, checkedAt: null }),
    ])

    expect(valueOf(rows, "Payment gateway")).toBe("Not measured")
  })

  it("says Not measured for a check the endpoint did not answer for", () => {
    const rows = integrationRows([
      check({ key: "database", label: "Database", status: "WARN" }),
    ])

    expect(rows).toHaveLength(1)
    expect(valueOf(rows, "Payment gateway")).toBe("Not measured")
  })

  it("says Not measured before any read has answered", () => {
    expect(integrationRows(undefined).map((r) => r.v)).toEqual(["Not measured"])
  })

  /**
   * A gateway an institution takes Credo payments through reads Healthy, where
   * the seeded card said "NOT USED" for every school on the platform.
   */
  it("never writes a verdict of its own", () => {
    const rows = integrationRows([
      check({ key: "payments", label: "Payment gateway", status: "FAIL" }),
    ])

    expect(valueOf(rows, "Payment gateway")).toBe("Failing")
    expect(rows.find((r) => r.key === "payments")?.tone).toBe("var(--neg)")
  })

  /**
   * The endpoint answers the whole drawer's read. Database and Migrations are
   * the platform's view of the school's schema, and a key the card does not
   * draw is not drawn because the wire carried it — including a key the
   * collector wrote before it was dropped, whose rows outlive that deploy.
   */
  it("draws only the integrations this card draws", () => {
    const rows = integrationRows([
      check({ key: "moodle", label: "Moodle / LMS bridge" }),
      check({ key: "payments", label: "Payment gateway" }),
      check({ key: "database", label: "Database" }),
      check({
        key: "migrations",
        label: "Migrations",
        status: "FAIL",
        summary: "3 migration(s) not applied.",
      }),
    ])

    expect(rows.map((r) => r.key)).toEqual(["payments"])
    expect(JSON.stringify(rows)).not.toContain("Migrations")
    expect(JSON.stringify(rows)).not.toContain("Database")
    expect(JSON.stringify(rows)).not.toContain("Moodle")
    expect(JSON.stringify(rows)).not.toContain("LMS")
  })
})

describe("healthRefusal", () => {
  it("is silent while the read is fine", () => {
    expect(healthRefusal(null, false)).toBe("")
  })

  /** Product rule 2: a refusal names the permission it is missing. */
  it("names the missing permission in the server's own words", () => {
    const refused = {
      status: 403,
      message: "Forbidden",
      data: {
        message:
          "You are not allowed to perform this action. Missing permission: settings.manage.",
        error: {
          code: "MISSING_PERMISSION",
          permission: "settings.manage",
          permissions: ["settings.manage"],
        },
      },
    }

    expect(healthRefusal(refused, true)).toContain("settings.manage")
  })

  it("says the read failed when the server said nothing", () => {
    expect(healthRefusal({ status: 500 }, true)).toBe(HEALTH_UNREADABLE)
  })
})

describe("settingsLevels", () => {
  it("reads the institution's own level registry, years in order", () => {
    expect(
      settingsLevels([
        level({ id: 3, name: "300L", numericValue: 300 }),
        level({ id: 1, name: "100L", numericValue: 100 }),
        level({ id: 2, name: "200L", numericValue: 200 }),
      ])
    ).toEqual(["100L", "200L", "300L"])
  })

  it("puts a level that is not a year of study after the years", () => {
    expect(
      settingsLevels([
        level({ id: 9, name: "Postgraduate", numericValue: 0 }),
        level({ id: 2, name: "200L", numericValue: 200 }),
        level({ id: 1, name: "100L", numericValue: 100 }),
      ])
    ).toEqual(["100L", "200L", "Postgraduate"])
  })

  it("draws one chip per name, and none for an unnamed level", () => {
    expect(
      settingsLevels([
        level({ id: 1, name: "100L", numericValue: 100 }),
        level({ id: 2, name: "100L", numericValue: 100 }),
        level({ id: 3, name: "   ", numericValue: 400 }),
      ])
    ).toEqual(["100L"])
  })

  it("is empty until the registry answers", () => {
    expect(settingsLevels(undefined)).toEqual([])
    expect(settingsLevels([])).toEqual([])
  })
})

describe("the page behind the screen", () => {
  const PAGE = read("src/app/(portal)/portal/page.tsx")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /** The settings branch alone; the rest of the page is other screens. */
  const BRANCH = PAGE.slice(
    PAGE.indexOf("{settingsOpen && ("),
    PAGE.indexOf('{view === "msgs"')
  )

  it("renders the settings screen from reads, not from the seed", () => {
    expect(BRANCH).not.toBe("")
    expect(BRANCH).toContain("tenant={tenant}")
    expect(BRANCH).toContain("settingsLevels(levelsQuery.data?.data)")
    expect(BRANCH).toContain("calendar={calendarQuery.data}")
    expect(BRANCH).toContain("checks={integrationsQuery.data}")
    expect(BRANCH).not.toContain("LEVELS")
  })

  it("asks for both reads only on the screen that shows them", () => {
    expect(PAGE).toContain('const settingsOpen = view === "settings" && admin')
    expect(PAGE).toContain("academicCalendarQueryOptions.current()")
    expect(PAGE).toContain("portalSettingsQueryOptions.integrations()")
    // Each of the two, behind a session and behind that one gate.
    expect(PAGE.match(/enabled: role !== null && settingsOpen,/g)).toHaveLength(
      2
    )
  })

  it("asks for the feature catalogue behind the permission as well", () => {
    /*
     * The THIRD Settings read, and the only one with a permission in its
     * gate. The screen opens for six roles in the admin shell while
     * `GET /portal-settings/registry` refuses without `features.manage`,
     * which only super_admin and admin hold — so asking unconditionally
     * would 403 for four of them on every open. Written as its own
     * expression rather than the shared literal above, which is pinned at
     * exactly two.
     */
    expect(PAGE).toContain("portalSettingsQueryOptions.registry()")
    expect(PAGE).toContain(
      "enabled: role !== null && settingsOpen && mayManageFeatures,"
    )
    expect(PAGE).toContain('perms.includes("features.manage")')
  })

  /*
   * B219 §32 — WHERE THE PRIMARY CONTACT COMES FROM, AND WHO MAY ASK.
   *
   * NOT /tenant/public. The other three identity rows resolve from the public
   * branding payload, which is unauthenticated so a sign-in page can draw the
   * right institution before any session exists. A named staff member's work
   * email is not what that endpoint is for, and §32 rules the row's contents,
   * not its channel.
   */
  it("asks the admin-only API for the primary contact, not the public payload", () => {
    expect(PAGE).toContain("portalSettingsQueryOptions.primaryContact()")
    expect(SOURCE).not.toContain("tenant?.primaryContact")
  })

  /*
   * BEHIND THE ADMIN GATE as well as the screen. Six roles open the Settings
   * view in the admin shell; this is the only one of the reads that carries a
   * person's work email, so five of them would 403 on every open.
   */
  it("asks for the primary contact only behind settings.manage", () => {
    expect(PAGE).toContain(
      "enabled: role !== null && settingsOpen && mayManageSettings,"
    )
    expect(PAGE).toContain('perms.includes("settings.manage")')
    expect(BRANCH).toContain("primaryContact={primaryContactQuery.data}")
  })

  it("withholds the switch handler from a reader who may not write", () => {
    // Product rule 1: a control the server would refuse is not drawn at all.
    // `onSwitchFeature` undefined is what makes the card read-only, and the
    // card falls back to the plain On/Off word for every row.
    expect(PAGE).toContain("onSwitchFeature={")
    expect(PAGE).toContain("mayManageFeatures")
    expect(PAGE).toContain(": undefined")
  })
})

describe("the Feature access card keeps the canvas's own metrics", () => {
  /*
   * B176 §3's card sits beside four shipped siblings whose numbers differ
   * from it, and the canvas drew it that way knowing they were there. The
   * tempting change is to "tidy" it into the column — card padding to 20px,
   * rows to 9px with a bottom border, the mono tag to the 999px pill every
   * other portal chip uses. That is a visual decision, and CLAUDE.md puts it
   * out of this repo's hands.
   *
   * So the drawn numbers are pinned as text. Every one of these differs from
   * the sibling value, which is why each is worth a line.
   */
  it("uses 18px 22px, where the sibling Card uses 20px 22px", () => {
    expect(CODE).toContain('padding: "18px 22px"')
    expect(CODE).toContain('padding: "20px 22px"')
  })

  it("rules its rows from the TOP at 11px, where sibling rows use 9px and a bottom rule", () => {
    // border-top on every row also means a rule between the sub-line and the
    // first row, which no sibling card draws. That is the canvas's too.
    expect(CODE).toContain('padding: "11px 0"')
    expect(CODE).toContain('borderTop: "1px solid var(--line)"')
  })

  it("keeps the squared mono tag, not the 999px pill", () => {
    expect(CODE).toContain('letterSpacing: ".06em"')
    expect(CODE).toContain("borderRadius: 6,")
    // The pill is still in the file, on the Integrations status chip — so
    // this card having both shapes in one component is deliberate.
    expect(CODE).toContain("borderRadius: 999,")
  })

  it("draws the toggle at the canvas's 36x20 with a 16px knob", () => {
    // The portal's only other toggle (accommodation/parts.tsx) is 34x18 with
    // a 14px dot and uses aria-pressed; this one is the canvas's role=switch.
    expect(CODE).toContain('role="switch"')
    expect(CODE).toContain("width: 36,")
    expect(CODE).toContain("height: 20,")
    expect(CODE).toContain("left: r.on ? 18 : 2,")
  })

  it("puts mono through the portal's class, not an inline font-family", () => {
    // The one deliberate divergence from the canvas's inline style: that
    // class is how the whole portal does mono.
    expect(CODE).toContain('className="portal-mono"')
    expect(CODE).not.toContain("Geist Mono")
  })
})
