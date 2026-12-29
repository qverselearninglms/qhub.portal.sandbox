import { dayYearTimeWat, fmtDayYear } from "@/lib/datetime"

import {
  lockedFieldMissingLine,
  restoreLockedFieldAction,
} from "./locked-fields"
import type {
  RegistrationChecklist,
  RegistrationChecklistEntry,
  RegistrationDraft,
  RegistrationVersionRow,
} from "../types"

/**
 * THE PUBLISH & SHARE TAB — S9A.9, canvas `:282-305`.
 *
 * ===================================================================
 * EVERY CODE THE SERVER EMITS IS DRAWN
 * ===================================================================
 * `RegistrationFormChecklist` emits fourteen codes — eleven blocks, two warns
 * and one inform — and there is a `case` arm for each.
 *
 * THE COUNT IS NOT KEPT HERE ANY MORE, because it was wrong twice: this
 * paragraph said "twelve — ten blocks, one warn, one inform" while the switch
 * had thirteen arms (`FIELD_RANGE_INVERTED` arrived later, as the note below
 * records), and the fourteenth is `CONTRACT_NOT_PUBLISHED`. The guard that
 * actually holds the correspondence is in the other repo, where a code is
 * added: `tests/Feature/EveryChecklistCodeHasADrawnSentenceTest.php` fails the
 * moment the server's list changes and says to come here and write the
 * sentence. A figure in a comment reads as verified and is not.
 *
 * `LATE_WINDOW_ENDS_BEFORE_IT_CLOSES` had no sentence
 * anywhere in the bundle and drew no line; RULINGS_S9A_READINESS §5 asked
 * Design rather than reuse the Settings control's inline note (a different
 * thing) or collapse it into a generic fallback. B111 §1 answered it.
 *
 * AN UNSENTENCED CODE STILL DRAWS NO LINE, and the hole stays named because
 * the next code added will land in it: `cardIsClean()` is computed from the
 * API's three lists and not from the lines this file renders, so a form
 * blocked only by such a code shows an empty card AND a disabled publish
 * button — never "Nothing to fix.". The button is the half that cannot
 * mislead.
 *
 * ===================================================================
 * FIVE CANVAS CHECKS HAVE NO API CODE, AND ARE NOT BUILT
 * ===================================================================
 * The canvas's `issues` array also holds a fee-contract-unpublished warn (no
 * contract version table exists) and four programme-picker entries (the
 * picker is deferred across the stack). The card renders what the API sends
 * and silently omits these; every one is a recorded deferral, so their
 * absence is not a lift defect.
 *
 * The sixth was the min-above-max block, `FIELD_RANGE_INVERTED`. Its API
 * half is shipped now, so the card draws it.
 *
 * ===================================================================
 * NO DRAFT-VS-LIVE SIGNAL
 * ===================================================================
 * The canvas's publish button has three states and the middle one — "No
 * changes since v{n}" — needs a draft-vs-live comparison the server does not
 * have: `RegistrationFormPublisher` has no equivalent of
 * `FeeContractPublisher`'s `isUnchanged`, and neither the snapshot, the
 * checklist nor the forms table carries one. That is an existing deliberate
 * deferral, and `registrationPublishLabel` already states the same reasoning
 * for the header's button. Two states here, for the same reason.
 */

/** The card's heading, and what it says with nothing to fix. */
export const BEFORE_PUBLISHING = "Before publishing"
export const NOTHING_TO_FIX = "✓ Nothing to fix."

export const VERSIONS_HEADING = "Versions"
export const NOT_PUBLISHED_YET = "Not published yet."
export const LIVE_BADGE = "LIVE"

/** Why publishing is safe mid-session. */
export const VERSIONS_NOTE =
  "Publishing never changes a version already live. Students part-way through finish on the version they started; every submission records its version."

export const BUTTON_CODE_HEADING = "Button code for the school's web team"
export const COPY_LABEL = "Copy"
export const COPY_CODE_LABEL = "Copy code"

/**
 * B144 §G10 — what the copy button says when the browser refuses the
 * clipboard.
 *
 * REPLACES A BORROWED SENTENCE. The tab had been using the custom-domain
 * card's "Could not copy — select the line and copy it manually", which this
 * file's own docblock recorded as "the repo's own" and un-ruled. §G10 words it.
 *
 * TWO THINGS TO RAISE RATHER THAN SOLVE HERE:
 *
 *  - ONE HANDLER, TWO BUTTONS. On the registry's host this tab's `copy()`
 *    serves the public address AND the embed snippet, so "the address" is
 *    wrong for the second. B143 §6 removed the snippet from the CONSOLE only.
 *  - THE CUSTOM-DOMAIN CARD KEEPS THE OLD SENTENCE, because §G10 rules the
 *    registration form and that card copies a DNS record, not an address. The
 *    two now differ, which is right per the ruling's scope and worth Design
 *    knowing.
 */
export const COPY_REFUSED =
  "Couldn't copy — select the address and copy it yourself."
/**
 * What stands in for "Open the live form ↗" until S9B.1 (B111 §6).
 *
 * RULING-SOURCED, NOT DRAWN: the canvas still draws the anchor and its
 * "Shows v{N}" note, because the page it points at does not exist yet. §6
 * replaces the affordance with a plain statement rather than a disabled link
 * — "a dead link is worse than none" — and says both return as drawn once
 * S9B.1 ships, along with the note.
 */
export const LIVE_LINK_PENDING =
  "The live link works once the form is published."

export const LINK_COPIED = "Link copied"
export const CODE_COPIED = "Button code copied"

/** The link block's heading, which names the school. */
export function linkHeading(short: string): string {
  return `Link for ${short}'s website`
}

export type ChecklistLine = {
  code: string
  text: string
  /** The glyph in the left column. */
  mark: "✕" | "!" | "i"
  /** The CSS variable the glyph is painted with. */
  tone: string
  /**
   * An inline action the line carries, or null — B110 §3's "Restore {label}"
   * on `LOCKED_FIELD_MISSING`, which is the only line that has one.
   *
   * THE OPERAND RIDES WITH IT. The caller needs the key to call the verb, and
   * taking it off `context` a second time at the render site would be a
   * second place that has to know which operand this line carries.
   */
  action: { label: string; lockedField: string } | null
}

/** The quotes the canvas writes around a name. */
function quoted(label: unknown): string {
  return `“${typeof label === "string" ? label : ""}”`
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : ""
}

/**
 * A count the server sent as a number, for a sentence that prints it.
 *
 * SEPARATE FROM `textOf` BECAUSE THE TYPES DIFFER: these contexts carry
 * `min`/`max` as JSON numbers, and `textOf` is a string guard that would
 * return "" for every one of them.
 */
function countOf(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : "?"
}

/**
 * One entry's sentence, or null when none is drawn for its code.
 *
 * `short` COMES FROM THE DRAFT and not from the entry, except for `NO_LOGO`,
 * which carries its own — the server puts it in that entry's context because
 * the inform is composed around it.
 */
function sentenceFor(
  entry: RegistrationChecklistEntry,
  draft: RegistrationDraft | undefined
): string | null {
  const context = entry.context ?? {}
  const short = draft?.short ?? ""

  switch (entry.code) {
    case "LOCKED_FIELD_MISSING":
      /* B110 §4, and the one line whose name comes from the client's map
         because there is no row left to read a label off. */
      return lockedFieldMissingLine(context.lockedField, short)

    case "STEP_ASKS_NOTHING":
      return `${quoted(context.title)} has nothing to answer — add a field or remove the step.`

    case "STEP_HAS_NO_TITLE":
      return "A step has no title."

    case "FIELD_NEEDS_TWO_OPTIONS": {
      const label = quoted(context.label)

      if (context.optionsPinned !== true) {
        return `${label} needs at least two options.`
      }

      /*
       * B110 §5 splits this on `optionsPinned`, and it was right to: a pinned
       * field's options are the school's own catalogue, so "add another
       * option" would send the registrar to a control that refuses the edit.
       *
       * ITS DESTINATION WAS WRONG, THOUGH, AND IS NOW RULED ELSEWHERE. §5
       * points at Fees & contract, which was true of the canvas — `regform.js`
       * says its DIMS "must match Fee Contract Setup's DIMS". Production
       * reversed the direction: Fees & contract READS the same catalogue
       * (`FeeDimensions` goes to `AdmissionListDimensions::forInstitution()`)
       * and refuses a rule when it is empty. No write path there adds a
       * faculty or a programme, so the sentence pointed backwards along the
       * dependency at a surface that cannot perform the instruction.
       *
       * RULINGS_B144 §198 already re-signposted this catalogue — "B127 §8's
       * destination becomes 'Programmes → Faculties & departments'" — and the
       * go-live checklist ships that sentence today ("No faculties or
       * departments yet — add them in Programmes → Faculties & departments").
       * §5 was simply missed in that pass, so the destination here is lifted
       * from the ruling rather than chosen.
       *
       * AND THE COUNT CASE CHANGED UNDER IT. A pinned field now blocks only at
       * ZERO — one option is a complete catalogue for a one-faculty school,
       * which Design's own GST walkthrough says must publish — so "only 1 is
       * offered, add another" is no longer a state this can be in, and "add
       * another" would be wrong advice about an empty one. The zero clause is
       * the go-live sentence's own wording.
       */
      const offered =
        typeof context.optionCount === "number" ? context.optionCount : 0

      if (offered === 0) {
        return `${label} takes its options from Programmes, and none are set up yet. Add them in Programmes → Faculties & departments.`
      }

      return `${label} takes its options from Programmes, and only ${offered} ${
        offered === 1 ? "is" : "are"
      } offered there. Add another in Programmes → Faculties & departments.`
    }

    case "FIELD_HAS_NO_QUESTION":
      return "A field has no question text."

    /*
     * ===================================================================
     * B209'S FOUR GROUP AND GRID BLOCKS — DRAWN SINCE THE TYPES SHIPPED,
     * UNDRAWN HERE UNTIL NOW
     * ===================================================================
     * All four were already emitted by the server and had no arm, which this
     * card renders as NOTHING: four ways to meet a publish button that is
     * disabled above an empty checklist, with no sentence saying why. Found
     * by `EveryChecklistCodeHasADrawnSentenceTest`, which exists for exactly
     * this and had never been run under a filter that included it.
     *
     * EACH SENTENCE IS LIFTED from the canvas as the server's own constant
     * docblocks record it, byte for byte — the curly quotes, the em dash and
     * the terminal full stop included.
     *
     * THE GROUP'S NAME, NOT THE SUB-QUESTION'S, in the dropdown one. That is
     * the server's deliberate choice and the reason it is its own code rather
     * than the generic two-options block: the registrar is looking at the
     * group's card, and `subFieldId` rides along for a caller that wants to
     * jump to the row, not for the sentence.
     */
    case "GROUP_ASKS_NOTHING":
      return `${quoted(context.label)} has no questions inside it — add at least one.`

    case "GROUP_DROPDOWN_NEEDS_TWO_OPTIONS":
      return `A dropdown inside ${quoted(context.label)} needs at least two options.`

    case "GROUP_MINIMUM_ABOVE_MAXIMUM":
      /* ⚠ THE TWO BOUNDS ARE PRINTED, so they take `countOf` rather than
         `textOf`: the server sends them as JSON numbers, and `textOf` would
         return "" for every one of them — a sentence reading "asks for at
         least  but allows at most ", which is worse than silence because it
         looks like a rendering bug rather than a form problem. */
      return `${quoted(context.label)} asks for at least ${countOf(context.min)} but allows at most ${countOf(context.max)}.`

    case "RESULTS_HAS_NO_EXAM":
      return `${quoted(context.label)} has no exam to choose — tick at least one.`

    case "CONDITION_SOURCE_DELETED":
      return `${quoted(context.label)} depends on a field that was deleted.`

    case "CONDITION_HAS_NO_VALUE":
      return `${quoted(context.label)}: pick the answer it depends on, or it never shows.`

    case "CONTRACT_NOT_PUBLISHED":
      /* Registration Form Builder.dc.html:569, lifted byte for byte: straight
         apostrophes in both "'s" and "isn't", an em dash with a space either
         side, a literal ampersand (the canvas's is a JS string, not markup)
         and a terminal full stop. No middle dot anywhere in it.

         THE SHORT NAME IS INTERPOLATED RATHER THAN GUARDED, which is a choice
         and not a copy of the neighbour above. An absent `short` renders a
         leading apostrophe — visibly wrong — where returning null renders
         NOTHING, and nothing is the worse failure here: this card drops
         sentence-less entries, `canPublish` keys off blocks alone, and a
         warn-only card with no lines draws an enabled "Publish" button over
         an empty panel. A broken line is read and reported; silence is
         published through. `short` comes off the draft, so its absence means
         a malformed draft rather than a missing operand.

         The server sends no context: the drawn sentence's only operand is the
         short name, which this function already holds. */
      return `${short}'s fee contract isn't published — students would see the standard fees. Publish it in Fees & contract.`

    /*
     * B224 ask 4.2's own sentence, lifted not composed.
     *
     * ⚠ IT MATCHES THE CONTROL'S PROMPT ON PURPOSE. Settings › Session draws
     * "Choose a session" while none is set, so a registrar who reads this
     * block can see which control it is about; a sentence that named the
     * setting differently would send them looking for it.
     *
     * ONLY AN APPLICATION CAN EMIT IT. The server gates on the form's kind,
     * because `admission_applications.session_id` is the column it protects —
     * a registration form with no resolvable session degrades to an empty
     * start-term list instead, which B223 §4 already treats as honest.
     */
    case "SESSION_NOT_CHOSEN":
      return "Choose the session this form is for."

    case "CLOSES_BEFORE_IT_OPENS":
      /* The canvas composes this one from the Settings control's own error
         plus a full stop (`dErr + "."`), which is why it ends in one where
         that note does not. */
      return "Closing date must be after the opening date."

    case "MATRIC_PATTERN_INCOMPLETE":
      return "The matric format needs YYYY and NNN… placeholders."

    case "BRAND_COLOUR_INVALID":
      return "Brand colour isn't a valid hex colour."

    case "NO_LOGO":
      return `No logo — the short name ${quoted(textOf(context.short) || short)} is shown instead.`

    case "FIELD_RANGE_INVERTED":
      /*
       * THE THIRD LAYER OF B110 §2, and the one that blocks. The inspector
       * draws its own note under the pair while it is being typed — the
       * write succeeds, because a half-typed pair is a normal state — and
       * this is what stops the form being published with one.
       */
      return `${quoted(context.label)} has a minimum above its maximum — no answer can pass. Lower the minimum or raise the maximum.`

    case "LATE_WINDOW_ENDS_BEFORE_IT_CLOSES": {
      /*
       * THE FIRST DATE THIS CARD PRINTS, and B111 §1 asks for it "as the
       * checklist formats every other date" — which has no referent, because
       * no other sentence here spends a date. `CLOSES_BEFORE_IT_OPENS` is
       * served `opensOn` and `closesOn` and names neither.
       *
       * SO IT TAKES THE HOUSE HELPER rather than this module's own. When this
       * was written the module had two local `MONTHS` arrays, here and in
       * admission-list.ts, reading their operand through `new Date(iso)` and
       * local-zone getters — which for a bare `2026-11-01` lands on UTC
       * midnight and renders the previous day west of Greenwich. BOTH ARE NOW
       * GONE and their stamps delegate to `dayYearTimeWat`, so the module has
       * one clock. `fmtDayYear` does arithmetic on the string's own parts,
       * which is what a date with no time needs. Raised with Design as a
       * choice rather than a lookup.
       */
      const late = fmtDayYear(textOf(context.lateUntil))
      const closes = fmtDayYear(textOf(context.closesOn))

      return late === "" || closes === ""
        ? null
        : `Late registrations end on ${late}, before the form closes on ${closes}. Move the late date after the closing date, or turn late registrations off.`
    }

    default:
      /*
       * ANY CODE ADDED TO THE CHECKLIST BEFORE ITS SENTENCE IS DRAWN lands
       * here. Returning null rather than a generic line is the ruling: a
       * fallback would hide the next missing sentence instead of surfacing it.
       */
      return null
  }
}

/**
 * The card's lines, in the API's own order, dropping any code with no drawn
 * sentence.
 *
 * THE SEVERITY IS THE LIST, NOT A FIELD. The API carries no `severity` — an
 * entry is `{ code, context }` and which of `blocks` / `warns` / `informs` it
 * sits in is the whole of it.
 */
export function checklistLines(
  checklist: RegistrationChecklist | undefined,
  draft: RegistrationDraft | undefined
): ChecklistLine[] {
  const groups: [
    RegistrationChecklistEntry[],
    ChecklistLine["mark"],
    string,
  ][] = [
    [checklist?.blocks ?? [], "✕", "var(--neg)"],
    [checklist?.warns ?? [], "!", "var(--warn)"],
    [checklist?.informs ?? [], "i", "var(--txt3)"],
  ]

  return groups.flatMap(([entries, mark, tone]) =>
    entries.flatMap((entry) => {
      const text = sentenceFor(entry, draft)

      if (text === null) {
        return []
      }

      /*
       * ONE LINE CARRIES AN ACTION (B110 §3), and it is hidden for a key the
       * client's map does not name — the label interpolates that name, so an
       * action that cannot say what it restores is not offered.
       */
      const lockedField = textOf(
        (entry.context as Record<string, unknown> | undefined)?.lockedField
      )
      const label =
        entry.code === "LOCKED_FIELD_MISSING"
          ? restoreLockedFieldAction(lockedField)
          : null

      return [
        {
          code: entry.code,
          text,
          mark,
          tone,
          action: label === null ? null : { label, lockedField },
        },
      ]
    })
  )
}

/**
 * Whether the card says "Nothing to fix.".
 *
 * COMPUTED FROM THE API'S LISTS AND NOT FROM THE RENDERED LINES. A code with
 * no drawn sentence renders nothing, and a card that then claimed there was
 * nothing to fix would be asserting the opposite of what the publish button
 * is about to refuse.
 */
export function cardIsClean(
  checklist: RegistrationChecklist | undefined
): boolean {
  if (checklist === undefined) {
    return false
  }

  return (
    checklist.blocks.length === 0 &&
    checklist.warns.length === 0 &&
    checklist.informs.length === 0
  )
}

export type PublishButton = {
  label: string
  enabled: boolean
}

/**
 * The publish button, in two states.
 *
 * The canvas's third — "No changes since v{n}" — needs a comparison the
 * server does not have, and is a recorded deferral. `canPublish` is the
 * server's own line: `blocks === []`.
 */
export function publishButton(
  checklist: RegistrationChecklist | undefined,
  liveVersion: number
): PublishButton {
  if (checklist?.canPublish !== true) {
    return { label: "Fix the items marked ✕ to publish", enabled: false }
  }

  return {
    label: liveVersion <= 0 ? "Publish v1" : `Publish v${liveVersion + 1}`,
    enabled: true,
  }
}

/** What the toast says once a version is live. */
export function publishedToast(version: number, publicUrl: string): string {
  return `v${version} is live at ${publicUrl.replace(/^https?:\/\//, "")}`
}

export type VersionLine = {
  label: string
  line: string
  when: string
  live: boolean
}

/** The canvas's own stamp — `D Mon YYYY · HH:MM`, in the reader's zone. */
export function publishedAtLine(iso: string | null): string {
  if (iso === null || iso === "") {
    return ""
  }

  return dayYearTimeWat(iso)
}

/**
 * One version row.
 *
 * `stepCount - 1` BY RULING (§8). The server's count INCLUDES the appended
 * Review & submit step, which is correct about the snapshot it describes;
 * drawn as served, a three-step form would read "4 steps" while its own strip
 * shows three. The Preview tab's "STEP n OF m" made the same subtraction.
 *
 * THE PUBLISHER'S NAME, FALLING BACK TO THE ID. §7 serves `publishedByName`
 * beside `publishedBy`, snapshotted at publish time. A row written before
 * that column existed has the id and no name, and `#47` is at least true;
 * neither means nobody published it.
 */
export function versionLine(row: RegistrationVersionRow): VersionLine {
  const steps = Math.max(row.stepCount - 1, 0)
  const who =
    (row.publishedByName ?? "").trim() !== ""
      ? (row.publishedByName ?? "")
      : row.publishedBy === null
        ? null
        : `#${row.publishedBy}`

  const counts = `${steps} ${steps === 1 ? "step" : "steps"} · ${row.fieldCount} ${
    row.fieldCount === 1 ? "field" : "fields"
  }`

  return {
    label: `v${row.version}`,
    line: who === null ? counts : `${counts} · by ${who}`,
    when: publishedAtLine(row.publishedAt),
    live: row.live,
  }
}

/**
 * The embed snippet the school's web team pastes.
 *
 * THE DISPLAYED BLOCK IS THE CONTRACT. The canvas shows a styled anchor
 * (`:546`) and its Copy button copies a DIFFERENT, unstyled one (`:547`) —
 * they differ, and the brand colour only appears in the displayed one. A copy
 * button that copies something other than what is on screen is the one
 * behaviour it cannot have, so this composes the styled block and copies
 * exactly that. Raised with Design as a canvas bug rather than guessed at
 * silently.
 *
 * THE ADDRESS IS THE SERVER'S. It is built from `Tenant::hostLabel()`, whose
 * docblock asks every surface naming the address to read that one
 * implementation — a client joining `slug` to the suffix is wrong for every
 * institution whose slug needs normalising.
 */
export function embedSnippet(
  publicUrl: string,
  colour: string,
  session: string
): string {
  return (
    `<a href="${publicUrl}" style="background:${colour};color:#fff;` +
    `padding:12px 20px;border-radius:8px;text-decoration:none;` +
    `font-weight:600">Register for ${session}</a>`
  )
}
