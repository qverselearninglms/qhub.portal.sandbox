import {
  ACCOMMODATION,
  MESSAGING,
  moduleViewOpens,
  moduleViewRestores,
  PAYMENTS,
  showsNotEnabled,
  STUDENT_SURFACE_BUILT,
  type ModuleFlagKey,
  type ModuleSurfaceMap,
} from "@/lib/feature-flags/moduleGate"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"
import type { LearnView } from "@/modules/learn/components/LearnShell"

/**
 * The student app's two flag-gated views, and the card each draws when the
 * institution does not have the module.
 *
 * Both are drawn — Payments at `Student App.dc.html:1102-1104` (`isPayOff`),
 * Accommodation at `:1221-1226` (`isAccOff`) — and every string below is
 * theirs, verbatim. Neither card carries a button: a student does not raise
 * the ticket that switches a module on, which is why only the portal's
 * Accommodation card has one.
 *
 * The canvas writes "University of Lagos" into both bodies. That is seed data,
 * not a default (bundle 60 D12 FALLBACK), so the school's own name is read
 * from the tenant record and written in.
 */

/** Which module governs a view, or null for the views no flag gates. */
export function learnViewFlag(view: LearnView): ModuleFlagKey | null {
  if (view === "payments") return PAYMENTS
  if (view === "acc") return ACCOMMODATION
  if (view === "msgs") return MESSAGING

  return null
}

/**
 * Whether the student app may reopen the screen a lapsed session wrote down.
 *
 * Named, not inlined, so the condition can be CALLED by a test rather than
 * grepped for in the page: at this seam `flags` has not arrived yet, and a
 * source-text assertion cannot tell a gate that resolves correctly from one
 * whose input is always `undefined`. See `moduleViewRestores`.
 */
export function learnRestoreOpens(
  view: LearnView,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = STUDENT_SURFACE_BUILT
): boolean {
  return moduleViewRestores(learnViewFlag(view), flags, built)
}

/**
 * Whether this screen answers with the drawn isn't-available card instead of
 * the module — the view branch's own condition, named for the same reason.
 */
export function learnShowsNotEnabled(
  view: LearnView,
  flags: FeatureFlagMap | undefined
): boolean {
  return showsNotEnabled(learnViewFlag(view), flags)
}

/**
 * Whether this screen may draw the MODULE — not the negation of the card.
 *
 * `!learnShowsNotEnabled` is false while the flags read is in flight, so it
 * drew the module before anyone knew whether the school had it. A definite
 * "on" is the condition, and the built surface with it, so this seam and the
 * rail answer the same question. See `portalViewOpens`, which says the same.
 */
export function learnViewOpens(
  view: LearnView,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = STUDENT_SURFACE_BUILT
): boolean {
  return moduleViewOpens(learnViewFlag(view), flags, built)
}

export type LearnModuleNotice = { heading: string; body: string }

/**
 * The card for a view whose module this school does not have, or null when
 * there is no school name to write into it.
 *
 * Null rather than a stand-in word, for the reason `chromeFor` returns null on
 * a host that resolves to no school: a sentence about what THIS institution
 * does is not drawn at all before the institution is known.
 */
export function learnModuleNotice(
  view: LearnView,
  school: string
): LearnModuleNotice | null {
  if (school === "") return null

  if (view === "payments") {
    return {
      heading: "Payments aren't available here yet",
      body: `${school} takes fees outside Qverse for now. Your invoices and receipts are with the bursary.`,
    }
  }

  if (view === "acc") {
    return {
      heading: "Accommodation isn't available here yet",
      body: `${school} hasn't switched on hostel applications in Qverse. For a bed this session, go to the Student Affairs hall office.`,
    }
  }

  /*
   * THE `msgs` CARD IS HELD, DELIBERATELY, and this is the one place to read
   * why rather than a gap somebody closes by writing a sentence.
   *
   * It is drawn, at `Messages Student.dc.html:21`, and the heading is fine:
   * "Messages aren't turned on at {{ subSchool }}". The BODY is the problem —
   * "Notices from your school still reach you by email." — because that is
   * not true of this API. Measured rather than assumed, three ways:
   * AnnouncementController fans out with `'channel' => 'IN_APP'` and nothing
   * else (:278); there is no announcement email template in
   * resources/views/emails (ten files, all transactional — invitations,
   * password resets, fee plans, statements); and a grep of app/ for
   * `'channel' => 'EMAIL'` returns nothing at all, so no notification of any
   * kind is sent by email today.
   *
   * So the drawn body promises a student that notices will reach them by a
   * route that does not exist. Shipping it verbatim ships a false promise;
   * rewriting it is improvising copy. Neither is ours to choose, so the card
   * waits on §5 of
   * qhub_handoff/DESIGN_REQUEST_2026-11-09_messaging_paid_add_on.md.
   *
   * WHAT THE STUDENT GETS MEANWHILE is the OFF behaviour Design actually
   * drew, not a blank where a card should be: `Staff Mobile.dc.html:293` says
   * "Off: the Messages tab is gone", and that is what the gate does — the
   * rail pill is spliced out and both inbox queries stop. Returning null here
   * is an established path, not a new one: the page already renders nothing
   * for a null notice (`learn/page.tsx:1980`), which is how a host with no
   * resolved school behaves. A direct view set is the only way to reach this
   * at all, and it draws nothing rather than a sentence that is untrue.
   */

  return null
}
