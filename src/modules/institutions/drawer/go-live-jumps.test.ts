import { describe, expect, it } from "vitest"

import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
} from "@/modules/institutions/drawer/GoLiveChecklistCard"
import { SHORT_NAME_ANCHOR } from "@/modules/institutions/drawer/ShortNameCard"
import { GATEWAY_READINESS_ANCHOR } from "@/modules/institutions/drawer/GatewayReadinessCard"
import {
  jumpFor,
  type GoLiveClause,
} from "@/modules/institutions/drawer/go-live-jumps"
import { tabLabel } from "@/modules/institutions/drawer/DrawerMenu"

/**
 * B206 §1's jump table.
 *
 * THE CLAUSE KEYS ARE THE SERVER'S, copied from `TenantGoLiveChecklist::$order`
 * — the authority on both membership and order. They are pinned here rather
 * than derived from the table under test, because a test that reads its keys
 * from the thing it is testing agrees with every mistake that thing makes.
 */
const SERVER_ORDER: GoLiveClause[] = [
  { key: "contract_published", label: "Contract published" },
  { key: "short_name_confirmed", label: "Short name confirmed" },
  {
    key: "money_can_be_collected",
    label: "Gateway credentials set and a settlement account verified",
  },
  {
    key: "qverse_fees_have_an_account",
    label: "Qverse fees have a Qverse account",
  },
  { key: "bursary_contact", label: "Bursary contact added" },
  { key: "session_and_semesters", label: "Session and semesters set" },
  { key: "has_academic_structure", label: "Faculties and departments set up" },
  { key: "a_programme_is_open", label: "At least one programme Open" },
  { key: "admission_list_imported", label: "Admission list imported" },
  { key: "registration_form_published", label: "Registration form published" },
  {
    key: "form_link_on_the_website",
    label: "The form's link is on the school's website",
  },
  { key: "website_published", label: "Website published" },
  { key: "test_registration_done", label: "Test registration done end to end" },
]

/** A clause by key, for the cases where the label is not what is under test. */
const clause = (key: string): GoLiveClause => {
  const found = SERVER_ORDER.find((c) => c.key === key)
  if (!found) throw new Error(`no such clause: ${key}`)
  return found
}

/**
 * The one clause §1 cannot route yet: it names a "Qverse fees from this school"
 * card that does not exist in this console. §1 — "Never render a dead icon."
 */
const UNROUTED = "qverse_fees_have_an_account"

describe("B206 §1 · the go-live jump table", () => {
  it("routes every server clause except the one with no card to land on", () => {
    const routed = SERVER_ORDER.filter((c) => jumpFor(c) !== null)
    const unrouted = SERVER_ORDER.filter((c) => jumpFor(c) === null)

    // Both sides asserted. Checking only the routed set would pass a table
    // that routed everything, including the dead one.
    expect(routed).toHaveLength(SERVER_ORDER.length - 1)
    expect(unrouted.map((c) => c.key)).toEqual([UNROUTED])
  })

  it("sends each row to the tab §1 names", () => {
    const expected: Record<string, string> = {
      contract_published: "contract",
      short_name_confirmed: "overview",
      money_can_be_collected: "payments",
      bursary_contact: "settlements",
      session_and_semesters: "calendar",
      has_academic_structure: "programmes",
      a_programme_is_open: "programmes",
      admission_list_imported: "regform",
      registration_form_published: "regform",
      form_link_on_the_website: "site",
      website_published: "site",
      test_registration_done: "overview",
    }

    for (const [key, tab] of Object.entries(expected)) {
      expect(jumpFor(clause(key))?.tab, key).toBe(tab)
    }
  })

  it("gives the two same-tab rows an anchor, because they do not switch tab", () => {
    // §4: rows 2 and 13 are fixed on Overview — they scroll, mark and focus.
    expect(jumpFor(clause("short_name_confirmed"))).toEqual({
      tab: "overview",
      anchor: SHORT_NAME_ANCHOR,
      sameTab: true,
    })
    expect(jumpFor(clause("test_registration_done"))).toEqual({
      tab: "overview",
      anchor: TEST_REGISTRATION_ANCHOR,
      sameTab: true,
    })
  })

  it("scrolls the gateway variant of row 3 to the gateway card", () => {
    expect(jumpFor(clause("money_can_be_collected"))?.anchor).toBe(
      GATEWAY_READINESS_ANCHOR
    )
  })

  it("leaves the tab-top rows without an anchor", () => {
    // §1 lands these at "top of the tab". An anchor here would be a scroll
    // nobody asked for, and a silent dependency on an id that may not exist.
    for (const key of [
      "contract_published",
      "bursary_contact",
      "session_and_semesters",
      "has_academic_structure",
      "a_programme_is_open",
      "admission_list_imported",
      "registration_form_published",
      "form_link_on_the_website",
      "website_published",
    ]) {
      expect(jumpFor(clause(key))?.anchor, key).toBeUndefined()
    }
  })

  it("sends a self-collecting school to Fee collection, not the gateway", () => {
    /*
     * B207 ask 2. The server answers `money_can_be_collected` with a second
     * label when `SchoolCollectionSettings::schoolCollects()`, and the fix is
     * naming a bursary account in the Fee collection tab's embedded panel —
     * not the gateway card, which that school does not use.
     */
    const manual: GoLiveClause = {
      key: "money_can_be_collected",
      label: "Manual collection configured",
    }

    expect(jumpFor(manual)).toEqual({ tab: "collect" })
    expect(tabLabel("collect")).toBe("Fee collection")
  })

  it("pins the manual label, because the branch matches on it", () => {
    /*
     * The branch is a stop-gap on the label string until the payload carries a
     * variant flag (B207 ask 2 sanctions exactly this, "in one place, covered
     * by a test"). THIS is that test: reword the clause server-side without
     * updating the branch and every self-collecting school is routed back to
     * the gateway card, silently. Nothing else in the suite would notice.
     *
     * The literal is `TenantGoLiveChecklist::moneyItem()`'s `schoolCollects()`
     * arm.
     */
    const reworded: GoLiveClause = {
      key: "money_can_be_collected",
      label: "Manual collection set up",
    }

    expect(jumpFor(reworded)).not.toEqual({ tab: "collect" })
  })

  it("answers null for a clause the server has not shipped yet", () => {
    // §1: "If the API adds a clause, it needs a row in this table before it
    // ships. A clause with no target still renders, but without an icon."
    expect(
      jumpFor({ key: "a_clause_nobody_has_written", label: "Who knows" })
    ).toBeNull()
  })

  it("holds anchors that are distinct, so two rows cannot land on one card", () => {
    const anchors = [
      GO_LIVE_ANCHOR,
      SHORT_NAME_ANCHOR,
      TEST_REGISTRATION_ANCHOR,
      GATEWAY_READINESS_ANCHOR,
    ]
    expect(new Set(anchors).size).toBe(anchors.length)
  })
})

describe("B206 §2/§3 · the Area name the icon and banner say", () => {
  it("reads the menu's own label, so the three places cannot drift apart", () => {
    // §1's table spells these to match the drawer menu character for
    // character. Asserted against the real menu, not a copy.
    expect(tabLabel("contract")).toBe("Fees & contract")
    expect(tabLabel("payments")).toBe("Payments")
    expect(tabLabel("settlements")).toBe("Settlements")
    expect(tabLabel("calendar")).toBe("Academic calendar")
    expect(tabLabel("programmes")).toBe("Programmes")
    expect(tabLabel("regform")).toBe("Registration form")
    expect(tabLabel("site")).toBe("Website")
  })

  it("names every tab the jump table can reach", () => {
    // A tab in the table with no menu row would render "Go to undefined".
    for (const c of SERVER_ORDER) {
      const jump = jumpFor(c)

      if (!jump) continue
      expect(tabLabel(jump.tab), c.key).not.toBe(jump.tab)
    }
  })
})
