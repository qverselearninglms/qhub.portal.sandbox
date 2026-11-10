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
  school: string,
  short: string = school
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
   * Messaging, drawn at `Messages Student.dc.html:21`. Heading and body are
   * that card's, verbatim.
   *
   * THIS CARD WAS HELD FOR ONE DAY AND THE REASON IS WORTH KEEPING. The body
   * used to read "Notices from your school still reach you by email", which
   * is not true of this API — announcements fan out IN_APP only, there is no
   * announcement email template, and nothing anywhere sends an EMAIL-channel
   * notification. Shipping it would have promised a student delivery by a
   * route that does not exist, so it was escalated rather than shipped or
   * rewritten. B176 §5 withdrew the line ("It promised a mail path that
   * doesn't exist") and drew the replacement below.
   *
   * `short` and not `school`: the canvas writes {{ subSchool }}, which it maps
   * "University of Lagos" -> "UNILAG". The sentence reads mid-clause, and the
   * Payments and Accommodation cards above use the full name because their
   * canvases write the full name.
   *
   * No CTA, like the other two: a student does not raise the ticket that
   * switches a module on, and here they could not buy it either. The card is
   * the direct-view fallback (B176 §5); the hidden rail pill is the primary
   * OFF state.
   */
  if (view === "msgs") {
    return {
      heading: `Messages aren't turned on at ${short}`,
      body: `Your lecturers and school offices can't message you here. For anything urgent, contact ${short}'s registry.`,
    }
  }

  return null
}
