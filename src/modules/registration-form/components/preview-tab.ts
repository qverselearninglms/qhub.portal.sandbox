import type { RegistrationStep } from "../types"

/**
 * THE PREVIEW TAB — S9A.7, RULINGS_S9A_READINESS §3.
 *
 * ===================================================================
 * AN IN-PROCESS RENDER, WHICH IS A MECHANISM SUBSTITUTION
 * ===================================================================
 * The canvas's Preview tab is an IFRAME of the student page, sharing state
 * with the builder through localStorage (`prevSrc =
 * "Registration Form.dc.html?preview=1&school=" + slug`). Production has
 * neither half: no student-form route exists yet, and the one public read
 * serves the LIVE published version only — there is no draft-preview
 * endpoint. So this renders the draft the shell already holds, in process.
 *
 * That is not a lift and is recorded as such. What it buys is that the
 * preview shows the DRAFT, which is what the tab is for; what it costs is
 * listed below.
 *
 * ===================================================================
 * THREE THINGS THE CANVAS DRAWS AND THIS DOES NOT
 * ===================================================================
 * 1. THE REVIEW & SUBMIT STEP. Its content is S9B.7 and S9B.8 — grouped
 *    answers with Edit links, the fees card, the discount box, the consent
 *    tick — and S9B.8 depends on Phases 4 and 5. Ruling §3 accepts the gap
 *    rather than papering over it, so the last stored step draws no
 *    Continue: an absent control, not invented copy for a state the canvas
 *    has no drawing of.
 *
 * 2. "Open in a new tab ↗". Its href is the iframe's src, a page that will
 *    not exist until S9B.1, which is itself RULING R10 (the public address).
 *
 * 3. VALIDATION, PERSISTENCE AND SUBMISSION. The error banner, the "Saved on
 *    this device" line and the submit are the student form's, and the drawn
 *    preview does not persist either (`persist()` returns early when
 *    `preview` is 1).
 *
 * What IS here beyond the fields: the frames, the banner, the progress rail,
 * the step header, and Back/Continue — because conditional visibility cannot
 * be shown without somewhere to type, and a preview that hid every
 * conditional field would misrepresent the form it exists to show.
 */

/** The banner across the top of the previewed form. */
export const PREVIEW_BANNER =
  "Preview of the draft · nothing you enter is submitted or billed"

/** The note beside the device chips. */
export const PREVIEW_NOTE =
  "The draft, exactly as students will see it once published. Nothing typed here is saved or billed."

/** What the student's dropdowns show before a choice is made. */
export const CHOOSE_PROMPT = "Choose…"

/** The file control's own label, and the word that clears it. */
export const CHOOSE_FILE = "Choose file"
export const REMOVE_FILE = "Remove"

/** Swaps the chosen file for another one, keeping the field (canvas `:94`). */
export const REPLACE_FILE = "Replace"

/**
 * Who can read what the student just attached (canvas `:94`).
 *
 * THE SCHOOL'S SHORT NAME, which is what the canvas interpolates (`f.short`).
 * Called with it rather than holding a generic fallback: a line that said
 * "the registry" of no school in particular would be a different promise from
 * the drawn one, and the caller omits the line when it has no name to put in
 * it rather than making one up.
 */
export const registryOnlyLine = (short: string): string =>
  `Only ${short}'s registry can open it.`

/**
 * While the server is scanning what was sent (canvas `:94`, `f.scanOn`).
 *
 * NOT DRAWN BY THE PUBLIC FORM YET, and deliberately unused there: that form
 * holds its files and sends them with the submission, so there is no window
 * between choosing a file and submitting in which a scan could be running.
 * The constant lives here because B204 ruled the words, and the surface that
 * can show them is the one that uploads per field.
 */
export const CHECKING_FILE = "Checking your file…"

export const BACK_LABEL = "Back"
export const CONTINUE_LABEL = "Continue"

/** The required marker and the optional one. */
export const REQUIRED_MARK = "*"
export const OPTIONAL_MARK = "optional"

export type DeviceKey = "phone" | "desktop"

export type DeviceChip = {
  key: DeviceKey
  label: string
  on: boolean
}

/** The two chips, in the canvas's order. */
export function deviceChips(current: DeviceKey): DeviceChip[] {
  return [
    { key: "phone", label: "Phone", on: current === "phone" },
    { key: "desktop", label: "Desktop", on: current === "desktop" },
  ]
}

/** The frame's width and corner, which are the canvas's `devW` and `devR`. */
export function deviceFrame(current: DeviceKey): {
  width: string
  radius: number
} {
  return current === "phone"
    ? { width: "390px", radius: 28 }
    : { width: "100%", radius: 14 }
}

/**
 * The steps the preview walks, which are the STORED ones.
 *
 * THE REVIEW STEP IS DROPPED HERE rather than at each use. The snapshot
 * appends it to `steps` with the literal id "review" and `editable: false`,
 * and it is the one this tab does not draw.
 */
export function previewSteps(
  steps: RegistrationStep[]
): (RegistrationStep & { id: number })[] {
  return [...steps]
    .sort((a, b) => a.position - b.position)
    .filter(
      (step): step is RegistrationStep & { id: number } =>
        typeof step.id === "number"
    )
}

/**
 * The "STEP 1 OF 4" line.
 *
 * THE DENOMINATOR IS THE STORED COUNT, and the canvas's is one higher
 * because it counts the review step. Saying "OF 5" while only four can be
 * reached would promise a step this tab does not draw — so the count follows
 * what the preview actually walks, and goes back to the canvas's when the
 * review step lands.
 */
export function stepNumberLine(index: number, total: number): string {
  return `STEP ${index + 1} OF ${total}`
}

/** Whether Back is drawn — the canvas's `step > 0`. */
export function showsBack(index: number): boolean {
  return index > 0
}

/**
 * Whether Continue is drawn.
 *
 * NOT ON THE LAST STORED STEP, because the step it would move to is the
 * review step and that is not built. The canvas always draws it, so this is
 * the visible edge of ruling §3's accepted gap.
 */
export function showsContinue(index: number, total: number): boolean {
  return index < total - 1
}

/** Where Back and Continue land, clamped to the steps that exist. */
export function stepAfter(index: number, total: number): number {
  return Math.min(index + 1, Math.max(total - 1, 0))
}

export function stepBefore(index: number): number {
  return Math.max(index - 1, 0)
}

/**
 * The index to show, given one the form may no longer have.
 *
 * A STEP CAN BE REMOVED WHILE THE PREVIEW IS OPEN — the Build tab and this
 * one read the same draft — so an index held in state can point past the
 * end. Clamped rather than left to render nothing.
 */
export function clampStep(index: number, total: number): number {
  if (total === 0) {
    return 0
  }

  return Math.min(Math.max(index, 0), total - 1)
}
