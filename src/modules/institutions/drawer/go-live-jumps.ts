import type { DrawerTab } from "@/modules/institutions/drawer/DrawerMenu"
/*
 * THE LEAF, NOT THE COMPONENTS. Importing these from the cards that render
 * them put this module and `GoLiveChecklistCard` in a cycle — the card needs
 * the table to draw a row's icon — and a cycle here resolves to `undefined`
 * rather than throwing, so row 13's anchor silently vanished and its jump
 * scrolled nowhere.
 */
import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
  SHORT_NAME_ANCHOR,
  GATEWAY_READINESS_ANCHOR,
} from "@/modules/institutions/drawer/go-live-anchors"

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
 * TWO different labels, and B207 ask 2 rules that they go to different places:
 *
 *   "Gateway credentials set and a settlement account verified"
 *       → Payments, at the gateway readiness card
 *   "Manual collection configured"
 *       → Fee collection, top of the tab
 *
 * A self-collecting school names its bursary account in `FeeCollectionPanel`,
 * embedded in the Fee collection tab — verified, since B207 marked that
 * destination `⚠ verify`: the panel holds the bank name and account number
 * that `SchoolCollectionSettings::bankIsNamed()` reads. Sending that school to
 * the gateway card would be a route to a control it does not use.
 *
 * ===================================================================
 * THE BRANCH MATCHES ON THE LABEL, WHICH IS A STOP-GAP
 * ===================================================================
 * B207: "Branch on a field the API gives you. Prefer a variant flag if the
 * payload has one or can carry one cheaply (`detailKind`). Matching on the
 * label string is acceptable only as a stop-gap, in one place, covered by a
 * test."
 *
 * The payload carries no such flag today — `TenantGoLiveChecklist::item()`
 * returns key, label, state and detail — so this is the stop-gap, and it is
 * in ONE place: `MANUAL_COLLECTION` below, asserted against the server's
 * literal. When `detailKind` lands, this branch reads it and the constant
 * goes. Matching on the label is why the string is pinned in the suite: a
 * reworded clause silently routes every self-collecting school back to the
 * gateway card, and nothing else would notice.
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
/** The part of a clause this table needs to route it. */
export type GoLiveClause = {
  key: string
  label: string
}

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

/**
 * The server's label for a school that collects its own fees —
 * `TenantGoLiveChecklist::moneyItem()`, the `schoolCollects()` arm.
 */
const MANUAL_COLLECTION = "Manual collection configured"

/**
 * A rule is either a fixed destination or a function of the clause, for the
 * one row whose destination depends on which variant the server sent.
 */
type JumpRule = GoLiveJump | ((clause: GoLiveClause) => GoLiveJump)

const JUMPS: Readonly<Record<string, JumpRule>> = {
  contract_published: { tab: "contract" },
  short_name_confirmed: {
    tab: "overview",
    anchor: SHORT_NAME_ANCHOR,
    sameTab: true,
  },
  money_can_be_collected: (clause) =>
    clause.label === MANUAL_COLLECTION
      ? { tab: "collect" }
      : { tab: "payments", anchor: GATEWAY_READINESS_ANCHOR },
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

/**
 * Where this clause is fixed, or null for a clause with no target yet.
 *
 * TAKES THE CLAUSE AND NOT ITS KEY, because row 3's destination depends on
 * which of its two labels the server sent.
 */
export function jumpFor(clause: GoLiveClause): GoLiveJump | null {
  const rule = JUMPS[clause.key]

  if (rule === undefined) return null

  return typeof rule === "function" ? rule(clause) : rule
}

/** Where "← Back to checklist" returns to (§3). */
export { GO_LIVE_ANCHOR }
