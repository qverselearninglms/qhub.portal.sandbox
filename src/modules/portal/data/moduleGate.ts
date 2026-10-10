import {
  ACCOMMODATION,
  INSTALLMENTS,
  moduleViewOpens,
  moduleViewRestores,
  PORTAL_SURFACE_BUILT,
  showsNotEnabled,
  type ModuleFlagKey,
  type ModuleSurfaceMap,
} from "@/lib/feature-flags/moduleGate"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"
import type { PortalView } from "@/modules/portal/types"

/**
 * The admin shell's two flag-gated views, and the card each draws when the
 * institution does not have the module.
 *
 * START_HERE §5 step 1: "A disabled module's routes return the 'isn't enabled'
 * state, not a 404." Both cards are drawn — Accommodation at
 * `Institution Portal.dc.html:1501-1506` (`isAccOff`), Instalments at
 * `:1961` (`isInstOff`) — and every string below is theirs, verbatim,
 * curly quotes included. README B75 GATING: "a direct link shows 'isn't
 * enabled' (the portal offers a pre-filled support ticket)".
 *
 * The canvas writes "University of Lagos" into both headings. That is seed
 * data, not a default (bundle 60 D12 FALLBACK), so the school's own name is
 * read from the tenant record and written in.
 */

/** Which module governs a view, or null for the views no flag gates. */
export function portalViewFlag(view: PortalView): ModuleFlagKey | null {
  if (view === "acc") return ACCOMMODATION
  if (view === "inst") return INSTALLMENTS

  return null
}

/**
 * Whether the admin shell may reopen the screen a lapsed session wrote down.
 *
 * A NAMED FUNCTION, not an expression inside `onRestore`, for one reason: the
 * condition at that seam can only be tested if it can be CALLED. Inlined, the
 * best a test could do is scan the page for the text of it, which passes on a
 * reformat and cannot tell a gate that resolves correctly from one read at a
 * moment when its input is always `undefined` — which is the whole of what
 * `moduleViewRestores` exists to get right. Tested here with all three flag
 * states; the page is checked, separately, only for calling this.
 */
export function portalRestoreOpens(
  view: PortalView,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = PORTAL_SURFACE_BUILT
): boolean {
  return moduleViewRestores(portalViewFlag(view), flags, built)
}

/**
 * Whether this screen answers with the drawn isn't-enabled card instead of the
 * module — the view branch's own condition, named for the same reason.
 */
export function portalShowsNotEnabled(
  view: PortalView,
  flags: FeatureFlagMap | undefined
): boolean {
  return showsNotEnabled(portalViewFlag(view), flags)
}

/**
 * Whether this screen may draw the MODULE — the other half of that branch, and
 * not the negation of it.
 *
 * `!portalShowsNotEnabled` is the wrong condition and was the one in the page:
 * it is false while the flags read is in flight ("unknown"), so the module drew
 * before anyone knew whether the institution had it — against the rule
 * `showsNotEnabled` states two functions up, that an unknown flag draws
 * NEITHER the module nor the card. This requires a definite "on", and the built
 * surface with it, so the view seam and the nav rail answer the same question
 * (`moduleViewOpens`: "a pill the rail does not draw must not be openable by
 * whatever else can set the view").
 */
export function portalViewOpens(
  view: PortalView,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = PORTAL_SURFACE_BUILT
): boolean {
  return moduleViewOpens(portalViewFlag(view), flags, built)
}

/**
 * The pre-filled ticket the Accommodation card's button raises
 * (IP:4047 `accAskSupport`).
 *
 * The canvas also sets a NORMAL priority; bundle 30 removed the priority
 * chips, because the platform team sets priority when it picks a ticket up and
 * the endpoint discarded the requester's choice. So the subject and the body
 * carry over and the priority does not.
 */
export type ModuleTicket = { subject: string; body: string }

export type PortalModuleNotice = {
  heading: string
  body: string
  /** The card's own button, on the one card drawn with one. */
  cta: { label: string; ticket: ModuleTicket } | null
}

/**
 * The card for a view whose module this school does not have, or null when
 * there is no school name to write into it.
 *
 * Null rather than a stand-in word: the heading is a sentence ABOUT this
 * institution, and the portal's rule for a host where no school resolved is to
 * draw no identity at all rather than one that is not this one
 * (`chromeFor`, `drawsHost`, `drawsLettermark`). A heading naming the wrong
 * school, or naming none, would be a line Design never drew.
 */
export function portalModuleNotice(
  view: PortalView,
  school: string
): PortalModuleNotice | null {
  if (school === "") return null

  if (view === "acc") {
    return {
      heading: `Accommodation isn't enabled for ${school}`,
      body:
        "Qverse switches modules on when your institution asks for them. " +
        "Raise a support ticket naming “Accommodation & hostels” — halls, " +
        "applications and allocation appear here as soon as it's on.",
      cta: {
        label: "Raise a support ticket",
        ticket: {
          subject: "Enable Accommodation & hostels",
          body: `Please switch on the Accommodation & hostels module for ${school} (it needs Fee payments on).`,
        },
      },
    }
  }

  if (view === "inst") {
    return {
      heading: `Instalment plans aren't enabled for ${school}`,
      body:
        "Qverse switches them on with Fee payments when your institution " +
        "asks. Raise a support ticket naming “Installment plans”.",
      cta: null,
    }
  }

  return null
}
