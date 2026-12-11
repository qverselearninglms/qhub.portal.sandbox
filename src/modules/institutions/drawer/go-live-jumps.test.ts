import { describe, expect, it } from "vitest"

import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
} from "@/modules/institutions/drawer/GoLiveChecklistCard"
import { SHORT_NAME_ANCHOR } from "@/modules/institutions/drawer/ShortNameCard"
import { GATEWAY_READINESS_ANCHOR } from "@/modules/institutions/drawer/GatewayReadinessCard"
import { jumpFor } from "@/modules/institutions/drawer/go-live-jumps"
import { tabLabel } from "@/modules/institutions/drawer/DrawerMenu"

/**
 * B206 §1's jump table.
 *
 * THE CLAUSE KEYS ARE THE SERVER'S, copied from `TenantGoLiveChecklist::$order`
 * — the authority on both membership and order. They are pinned here rather
 * than derived from the table under test, because a test that reads its keys
 * from the thing it is testing agrees with every mistake that thing makes.
 */
const SERVER_ORDER = [
  "contract_published",
  "short_name_confirmed",
  "money_can_be_collected",
  "qverse_fees_have_an_account",
  "bursary_contact",
  "session_and_semesters",
  "has_academic_structure",
  "a_programme_is_open",
  "admission_list_imported",
  "registration_form_published",
  "form_link_on_the_website",
  "website_published",
  "test_registration_done",
] as const

/**
 * The one clause §1 cannot route yet: it names a "Qverse fees from this school"
 * card that does not exist in this console. §1 — "Never render a dead icon."
 */
const UNROUTED = "qverse_fees_have_an_account"

describe("B206 §1 · the go-live jump table", () => {
  it("routes every server clause except the one with no card to land on", () => {
    const routed = SERVER_ORDER.filter((k) => jumpFor(k) !== null)
    const unrouted = SERVER_ORDER.filter((k) => jumpFor(k) === null)

    // Both sides asserted. Checking only the routed set would pass a table
    // that routed everything, including the dead one.
    expect(routed).toHaveLength(SERVER_ORDER.length - 1)
    expect(unrouted).toEqual([UNROUTED])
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
      expect(jumpFor(key)?.tab, key).toBe(tab)
    }
  })

  it("gives the two same-tab rows an anchor, because they do not switch tab", () => {
    // §4: rows 2 and 13 are fixed on Overview — they scroll, mark and focus.
    expect(jumpFor("short_name_confirmed")).toEqual({
      tab: "overview",
      anchor: SHORT_NAME_ANCHOR,
      sameTab: true,
    })
    expect(jumpFor("test_registration_done")).toEqual({
      tab: "overview",
      anchor: TEST_REGISTRATION_ANCHOR,
      sameTab: true,
    })
  })

  it("scrolls row 3 to the gateway card rather than the top of Payments", () => {
    expect(jumpFor("money_can_be_collected")?.anchor).toBe(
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
      expect(jumpFor(key)?.anchor, key).toBeUndefined()
    }
  })

  it("answers null for a clause the server has not shipped yet", () => {
    // §1: "If the API adds a clause, it needs a row in this table before it
    // ships. A clause with no target still renders, but without an icon."
    expect(jumpFor("a_clause_nobody_has_written")).toBeNull()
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
    for (const key of SERVER_ORDER) {
      const jump = jumpFor(key)
      if (!jump) continue
      expect(tabLabel(jump.tab), key).not.toBe(jump.tab)
    }
  })
})
