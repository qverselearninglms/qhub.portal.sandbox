import { dayYearWat } from "@/lib/datetime"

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

/**
 * THE FORM'S STATE, IN ONE SENTENCE — B143 §2.
 *
 * ===================================================================
 * ONE FUNCTION, BECAUSE TWO WOULD BE TWO ANSWERS
 * ===================================================================
 * §2: "extract it as `registrationFormStatus(read)`. The builder header and
 * the drawer signpost both call it, and nobody composes their own."
 *
 * B141 §1.3 had asked the signpost for its own wording — "Draft" /
 * "Published v{n} · {date}" — against the chip's shipped "DRAFT · NOT
 * PUBLISHED" / "V{n} LIVE". Two sentences for one state is the drift
 * `CollectionIdentity` was extracted to prevent, whose docblock puts it best:
 * the copy in the pane an operator glances at would be the one to go stale.
 * §2 settled it in the shipped wording's favour.
 *
 * ===================================================================
 * THE DATE IS THE SIGNPOST'S ALONE
 * ===================================================================
 * §2: "Date, in the signpost only … The header doesn't show it, because the
 * Versions tab already does. On a draft the second line is omitted."
 *
 * So it is returned beside the chip rather than inside it, and a caller that
 * does not want it simply does not read it. `publishedAt` is the LIVE
 * version's, which is why this takes the rows rather than just the number: the
 * live version is the one flagged `live`, not merely the highest, and the two
 * can only differ if a publish is in flight — but reading the flag is free and
 * means this never has to assume.
 *
 * `dayYearWat` AND NOT `fmtDayYear`, WHICH WOULD HAVE DROPPED THE LINE.
 * §2 asks for "Published {d Mon yyyy}" — a day, no time — and `fmtDayYear` is
 * the formatter for that shape. But it takes a BARE ISO DAY, as a `date`
 * column arrives, and `publishedAt` is a full instant: handed one it answers
 * "" and the line would simply never appear. Not an error, just a sentence
 * that never showed — which is the failure mode worth naming, because nothing
 * on screen would have looked wrong.
 *
 * `dayYearWat` is the instant form of the same thing and reads Lagos, which
 * is this module's rule since both its stamps were corrected off the reader's
 * clock.
 */
export type RegistrationFormStatus = {
  chip: RegistrationStatusChip
  /** "Published 11 Sep 2025", or null on a draft and when unreadable. */
  publishedLine: string | null
}

export function registrationFormStatus(read: {
  liveVersion: number
  rows: ReadonlyArray<{ live: boolean; publishedAt: string | null }>
}): RegistrationFormStatus {
  const chip = registrationStatusChip(read.liveVersion)

  if (read.liveVersion <= 0) {
    return { chip, publishedLine: null }
  }

  const live = read.rows.find((row) => row.live)
  const day = live?.publishedAt == null ? "" : dayYearWat(live.publishedAt)

  return {
    chip,
    publishedLine: day === "" ? null : `Published ${day}`,
  }
}

/**
 * "{n} things to fix before publishing" — B143 §2, singular and plural.
 *
 * NULL WHEN THERE IS NOTHING TO FIX, because §2 says the line is omitted
 * rather than reading "0 things to fix" — which an operator would have to
 * parse to learn that everything is fine.
 *
 * COUNTS BLOCKS ONLY. `canPublish` is "no blocks", so the warns and informs
 * are not things that stop a publish, and a count that included them would
 * send an operator looking for a problem the button does not have.
 */
export function registrationIssueCount(blocks: number): string | null {
  if (blocks <= 0) {
    return null
  }

  return blocks === 1
    ? "1 thing to fix before publishing"
    : `${blocks} things to fix before publishing`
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

/*
 * ===================================================================
 * B209 §5 · THE TWO-FORM SWITCHER
 * ===================================================================
 * `Registration Form Builder.dc.html:531`. Two tabs above the builder, each
 * with a label and a line saying who it is for.
 *
 * ⚠ IT IS NOT A FILTER OVER ONE FORM. The two are separate rows —
 * `unique(kind)` gives exactly one of each per institution — with their own
 * steps, their own fields and their own publish history. Switching re-reads
 * the draft under a different key; it does not re-render the same one.
 */
export type FormKindTab = {
  kind: string
  label: string
  /** The line under the label, saying who the form is for. */
  sub: string
}

export const FORM_KIND_TABS: FormKindTab[] = [
  {
    kind: "register",
    label: "Registration form",
    sub: "Admitted students register for the session",
  },
  {
    kind: "apply",
    label: "Admission application",
    sub: "Applicants apply for a place",
  },
]

/**
 * What switching to a kind resets.
 *
 * ⚠ THE SELECTED STEP AND FIELD MUST GO. They are ids from the form being left
 * behind, and the two forms' ids come from the same table — so a step id from
 * the registration form can genuinely exist on the application, and leaving it
 * set would highlight a row the registrar never chose. The canvas's own
 * handler does the same: `{ kind, tab: "build", sel: …, fsel: null }`.
 *
 * AND THE TAB GOES BACK TO BUILD, because Preview and Publish are about the
 * form you were looking at. Landing on Publish for a form you have not seen
 * invites publishing it.
 */
export function switchingToKind(kind: string): {
  kind: string
  tab: RegistrationTabKey
  stepId: null
  fieldId: null
} {
  return { kind, tab: "build", stepId: null, fieldId: null }
}

/** Whether this tab is the one showing. */
export function kindTabIsOn(tab: FormKindTab, showing: string): boolean {
  return tab.kind === showing
}
