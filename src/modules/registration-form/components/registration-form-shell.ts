import type { RegistrationVersionsRead } from "../types"

/**
 * THE BUILDER'S SHELL — S9A.1: the header, the status chip and the seven-tab
 * strip of `Registration Form Builder.dc.html` (markup `:45-63`, view model
 * `:420-431`).
 *
 * ===================================================================
 * THREE DRAWN THINGS HAVE NO DATA BEHIND THEM, AND ARE NOT DRAWN
 * ===================================================================
 * Each is absent rather than guessed, and each has a test asserting the
 * absence so a later slice has to remove it deliberately.
 *
 *   the submissions count     The canvas puts "{N} submissions" in the head
 *                             line (`:427`) and a badge on the Submissions
 *                             tab (`:429`).
 *
 *                             THE REASON RECORDED HERE IS NO LONGER TRUE, and
 *                             the sentence is kept so the correction is
 *                             legible: it read "THERE IS NO STAFF ENDPOINT:
 *                             the word 'submission' does not occur in
 *                             `routes/api/registration_form.php` at all, and
 *                             the read is priced under S9A.10". S9A.10 has
 *                             since shipped — that file now carries
 *                             `GET /submissions`, `GET /submissions/export`
 *                             and `GET /submissions/{submission}`
 *                             (`RegistrationSubmissionsController`), and the
 *                             badge wiring below already has a slot for the
 *                             figure.
 *
 *                             So this is now a DRAWN LIFT NOBODY HAS DONE
 *                             rather than a thing that cannot be computed.
 *                             The test asserting its absence still stands and
 *                             still has to be removed deliberately, which is
 *                             what this note is for.
 *
 *   "CHANGES UNPUBLISHED"     The chip's middle state and the publish
 *   and "Publish v{n+1}"      button's middle label both key off `changed`,
 *                             a draft-vs-live snapshot comparison. Nothing
 *                             serves it: `RegistrationFormPublisher` has no
 *                             equivalent of `FeeContractPublisher`'s private
 *                             `isUnchanged`, and neither the snapshot, the
 *                             checklist nor the forms table carries it.
 *
 * WHY THE SURVIVING LABELS ARE STILL TRUE. "V{n} LIVE" is a fact about the
 * version, not a claim that the draft matches it, so it holds either way. The
 * publish button is the one place the missing fact would have made us lie:
 * "Published" asserts there is nothing to publish, which we cannot know — so
 * the live case keeps "Publish v{n+1}", which is always available (the API's
 * publish always cuts the next version) and claims nothing false.
 */

/** "Loading…" with U+2026, not three full stops (`:46`). */
export const REGISTRATION_LOADING = "Loading…"

/** One tab, as the strip draws it. */
export type RegistrationTabKey =
  | "build"
  | "brand"
  | "settings"
  | "preview"
  | "admits"
  | "publish"
  | "subs"

/**
 * The seven tabs in the canvas's order (`:429`).
 *
 * `badge` marks the two the canvas gives a count (`:427`) — the other five
 * tuples have no third element, so no badge renders for them.
 *
 * BOTH NOW HAVE A COUNT. `subs` carried `badge: false` and a test asserting
 * the absence, because no staff endpoint served one; S9A.10's submissions
 * read is that endpoint, and this is the slice the old docblock said would
 * want it.
 */
export const REGISTRATION_TABS: {
  key: RegistrationTabKey
  label: string
  badge: boolean
}[] = [
  { key: "build", label: "Build", badge: false },
  { key: "brand", label: "Branding", badge: false },
  { key: "settings", label: "Settings", badge: false },
  { key: "preview", label: "Preview", badge: false },
  { key: "admits", label: "Admission list", badge: true },
  { key: "publish", label: "Publish & share", badge: false },
  { key: "subs", label: "Submissions", badge: true },
]

/**
 * THE SIX THE CONSOLE DRAWS — B141 §1.1.
 *
 * "Submissions is not in the console. It's student data, and it belongs to the
 * registry." Every other tab is shared.
 *
 * A SEPARATE LIST RATHER THAN A SHORTER `REGISTRATION_TABS`. That array is the
 * canvas's seven in the canvas's order and its suite asserts members by
 * POSITION — `REGISTRATION_TABS[5]?.label` is "Publish & share" — so removing
 * an entry for one host would renumber the other host's assertions. `subs`
 * also stays in `RegistrationTabKey`: the Screen's `tab` state is only ever
 * set by pressing a rendered row, so an unrendered key is unreachable.
 */
export const CONSOLE_TAB_KEYS: readonly RegistrationTabKey[] = [
  "build",
  "brand",
  "settings",
  "preview",
  "admits",
  "publish",
]

export type RegistrationTabRow = {
  key: RegistrationTabKey
  label: string
  active: boolean
  /** The badge's text, or null where there is no count to draw. */
  count: string | null
  background: string
  boxShadow: string
  color: string
  fontWeight: number
}

/**
 * The strip's rows — `:430`'s mapper, verbatim in its four active/inactive
 * pairs.
 *
 * A ZERO COUNT STILL DRAWS "0". The canvas's `n: String(t[2] || 0)` renders
 * the literal zero rather than hiding the badge, which is the opposite of the
 * platform-wide "badges are hidden at 0" convention — but this is a count of
 * rows on a tab, not a notification, and the registrar needs to see that an
 * empty admission list IS empty rather than unloaded.
 */
export function registrationTabs(
  active: RegistrationTabKey,
  counts: { admits?: number; subs?: number },
  visible: readonly RegistrationTabKey[] = REGISTRATION_TABS.map((t) => t.key)
): RegistrationTabRow[] {
  /*
   * FILTERED, NOT RE-ORDERED. The canvas's order is `REGISTRATION_TABS`'s and
   * a host chooses only which of them it draws — so a host that listed its
   * keys in another order would still get the drawn order, which is the
   * behaviour a tab strip wants.
   */
  return REGISTRATION_TABS.filter((tab) => visible.includes(tab.key)).map(
    (tab) => {
      const on = tab.key === active
      const count =
        tab.key === "admits"
          ? counts.admits
          : tab.key === "subs"
            ? counts.subs
            : undefined

      return {
        key: tab.key,
        label: tab.label,
        active: on,
        count: tab.badge && count !== undefined ? String(count) : null,
        background: on ? "var(--card)" : "transparent",
        boxShadow: on ? "var(--shadow-nav)" : "none",
        color: on ? "var(--txt)" : "var(--txt3)",
        fontWeight: on ? 600 : 500,
      }
    }
  )
}

export type RegistrationStatusChip = {
  text: string
  color: string
  background: string
}

/**
 * The status chip — two of the canvas's three states (`:420`).
 *
 * Nothing published is `liveVersion === 0`, which is what the versions
 * endpoint answers for a form with no versions.
 */
export function registrationStatusChip(
  liveVersion: number
): RegistrationStatusChip {
  if (liveVersion <= 0) {
    return {
      text: "DRAFT · NOT PUBLISHED",
      color: "var(--txt3)",
      background: "var(--panel)",
    }
  }

  return {
    text: `V${liveVersion} LIVE`,
    color: "var(--accent)",
    background: "var(--accent-soft)",
  }
}

/** The publish button's label — `:428`, minus the state that would lie. */
export function registrationPublishLabel(liveVersion: number): string {
  return liveVersion <= 0 ? "Publish form" : `Publish v${liveVersion + 1}`
}

/**
 * The address as the canvas prints it — no scheme (`:427` shows
 * `{slug}.qhub.qverselearning.org/register`).
 *
 * THE SERVER'S URL, WITH THE SCHEME TRIMMED FOR DISPLAY ONLY. It is never
 * composed here: the server builds it from `Tenant::hostLabel()`, which
 * normalises a slug into a hostname label, so a client joining `slug` to the
 * suffix would be wrong for every institution whose slug needs normalising —
 * `fed_poly` is reachable at `fed-poly`. That docblock asks every surface
 * naming the address to read one implementation.
 */
export function registrationDisplayUrl(publicUrl: string): string {
  return publicUrl.replace(/^https?:\/\//, "")
}

/**
 * The head line under the title (`:425`).
 *
 * "draft saves as you edit" IS KEPT even though this slice ships no editor:
 * it describes how every write tab behaves and it is the sentence's own
 * ending in both states.
 *
 * ===================================================================
 * THE SUBMISSIONS CLAUSE IS DRAWN ONLY ONCE THE COUNT HAS ARRIVED
 * ===================================================================
 * The canvas puts "{N} submissions" between the version and the tail in BOTH
 * states. Undefined is not zero: a sentence reading "0 submissions" while the
 * read is still in flight tells a registrar their intake is empty, which is
 * the one thing this line must never say wrongly. So the clause is absent
 * until the number is known, and the sentence still ends with its own tail.
 *
 * "1 SUBMISSIONS" IS THE CANVAS'S GRAMMAR AND IS LIFTED, for the reason
 * `submissionsExportedToast` gives at length. OPEN WITH DESIGN.
 */
export function registrationHeadLine(
  versions: RegistrationVersionsRead | undefined,
  submissions?: number
): string {
  const tail = "draft saves as you edit"
  const clause =
    submissions === undefined ? "" : `${submissions} submissions · `

  if (versions === undefined || versions.liveVersion <= 0) {
    return `Not published yet · ${clause}${tail}`
  }

  return `Live at ${registrationDisplayUrl(versions.publicUrl)} · v${
    versions.liveVersion
  } · ${clause}${tail}`
}
