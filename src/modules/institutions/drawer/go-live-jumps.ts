import type { DrawerTab } from "@/modules/institutions/drawer/DrawerMenu"
import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
} from "@/modules/institutions/drawer/GoLiveChecklistCard"
import { SHORT_NAME_ANCHOR } from "@/modules/institutions/drawer/ShortNameCard"
import { GATEWAY_READINESS_ANCHOR } from "@/modules/institutions/drawer/GatewayReadinessCard"

/**
 * B206 §1 — WHERE EACH GO-LIVE ROW IS FIXED.
 *
 * ===================================================================
 * KEYED ON THE API'S CLAUSE KEY, NOT ON POSITION
 * ===================================================================
 * §1: "Build the mapping as one table keyed on the API's clause key. The
 * canvas keys it on position only because it has no clause keys."
 *
 * That is not a tidiness preference, and the canvas's `TG` cannot simply be
 * lifted. `qverse_fees_have_an_account` is spread into the response ONLY for a
 * school that charges a Qverse fee — `TenantGoLiveChecklist` builds `$items`
 * conditionally and then answers `'total' => count($items)` — so the live
 * checklist is TWELVE rows for most schools and thirteen for those. A
 * positional table lifted from a thirteen-row canvas and indexed into a
 * twelve-row response sends every row below the missing one to the wrong tab:
 * bursary opens Academic calendar, website opens Overview, and the last row
 * indexes off the end. It would look perfect on the demo school and be wrong
 * on nearly every real one.
 *
 * The key is already on the wire: `TenantGoLiveChecklist::item()` returns
 * `['key' => …, 'label' => …, 'state' => …, 'detail' => …]`, the controller
 * hands it straight to `response()->json` with no Resource in between, and
 * this card already reads `item.key` for `test_registration_done`.
 *
 * ===================================================================
 * THE ROW'S WORDS ARE THE RESPONSE'S, NOT THIS TABLE'S
 * ===================================================================
 * No `label` here. §2's accessible name interpolates the row title, and the
 * card already renders `item.label` from the response — so taking the title
 * from this table instead would let the two disagree the moment the API
 * rewords a clause.
 *
 * That is not hypothetical on one row. `money_can_be_collected` answers with
 * TWO different labels: "Gateway credentials set and a settlement account
 * verified" normally, and "Manual collection configured" for a school that
 * collects its own fees — where the fix is naming a bursary account, not the
 * gateway card this row points at. §1 names only the first. The second
 * destination is an open ask; until it is answered this row routes to
 * Payments for both, which is right for the common case and wrong for a
 * self-collecting school.
 *
 * ===================================================================
 * A CLAUSE WITH NO ENTRY RENDERS WITHOUT AN ICON
 * ===================================================================
 * §1: "If the API adds a clause, it needs a row in this table before it ships.
 * A clause with no target still renders, but without an icon. Never render a
 * dead icon." `jumpFor` answering null is that rule.
 *
 * `qverse_fees_have_an_account` is deliberately ABSENT rather than pointed at
 * Payments. §1 sends it to a "Qverse fees from this school" card that does not
 * exist in this console — the API half shipped with no caller — so an icon
 * would open a tab where the row cannot be fixed, under a banner promising it
 * can. Iconless until that card lands or design rules otherwise.
 */
export type GoLiveJump = {
  /** The drawer tab the icon opens. */
  tab: DrawerTab
  /**
   * The id to scroll to inside that tab, when the row is fixed at a named card
   * rather than at the top of the tab. Absent means "top of the tab".
   */
  anchor?: string
  /**
   * True where the row is fixed on Overview itself (§4): no tab switch and no
   * return banner — the page scrolls, the card is marked and its input takes
   * focus.
   */
  sameTab?: boolean
}

const JUMPS: Readonly<Record<string, GoLiveJump>> = {
  contract_published: { tab: "contract" },
  short_name_confirmed: {
    tab: "overview",
    anchor: SHORT_NAME_ANCHOR,
    sameTab: true,
  },
  money_can_be_collected: {
    tab: "payments",
    anchor: GATEWAY_READINESS_ANCHOR,
  },
  bursary_contact: { tab: "settlements" },
  session_and_semesters: { tab: "calendar" },
  has_academic_structure: { tab: "programmes" },
  a_programme_is_open: { tab: "programmes" },
  admission_list_imported: { tab: "regform" },
  registration_form_published: { tab: "regform" },
  form_link_on_the_website: { tab: "site" },
  website_published: { tab: "site" },
  test_registration_done: {
    tab: "overview",
    anchor: TEST_REGISTRATION_ANCHOR,
    sameTab: true,
  },
}

/** Where this clause is fixed, or null for a clause with no target yet. */
export function jumpFor(clauseKey: string): GoLiveJump | null {
  return JUMPS[clauseKey] ?? null
}

/** Where "← Back to checklist" returns to (§3). */
export { GO_LIVE_ANCHOR }
