"use client"

/**
 * "Still there? You'll be signed out soon" — the two-minute warning.
 *
 * Design of record: bundle 46, drawn identically in all three canvases —
 * "Marketing Intelligence.dc.html":186-198, "Institution Portal.dc.html":204-216,
 * "Student App.dc.html":160-172. The three blocks are byte-identical, which is
 * why this is one component rather than three: every colour, size, weight,
 * radius and sentence below is lifted from them and nothing here is improvised.
 *
 * README §"Bundle 71" names three properties this must keep:
 *
 *  - **Centred modal, never a toast.** A toast is dismissible furniture; this
 *    is the last thing between somebody and a lost afternoon.
 *  - **Mono countdown**, 2:00 → 0:00 (the hook formats it; see ./policy's
 *    `formatSessionCountdown`).
 *  - **Never steals focus from a typing field mid-keystroke.** Which is why
 *    nothing here autofocuses. It cannot arise anyway — the warning opens only
 *    after 28 minutes without a keystroke — but an autofocus added later would
 *    quietly make it possible again, so the absence is the point.
 *
 * Any pointer, key, wheel or touch anywhere dismisses this, including on the
 * backdrop: the hook listens on `window`, so the press that reaches the
 * backdrop is itself the activity that stands the session back up. It is why
 * the backdrop carries no click handler of its own — one would be a second,
 * differently-behaving way to do what the listener already does.
 *
 * This is the RULING's behaviour ("any activity also dismisses", B71), and it
 * is deliberately MORE than the canvas does. There, a bump only posts to the
 * broadcast channel, which never delivers to the sender, so the tab you are
 * touching keeps counting down while the other tabs stand up — the one place
 * the drawn engine reads as a bug rather than a rule. Here the deadline moves
 * on activity and the dialog recomputes from it, so the tab in front of you
 * dismisses too. Pinned by "same-tab activity dismisses the warning".
 *
 * ONE DRAWN VALUE IS NOT LIFTED: the z-index. See `SESSION_WARNING_Z_INDEX`.
 */

import {
  SESSION_WARNING_SIGN_OUT,
  SESSION_WARNING_STAY,
  SESSION_WARNING_TITLE,
} from "./policy"
import { type SessionTimeoutVals } from "./useSessionTimeout"

/**
 * The drawn font stack for the countdown.
 *
 * The canvas writes `'Geist Mono', monospace`; production spells the same
 * stack with the Next font variable in front of it, as the platform sign-in
 * card and the enrolment walk already do (signin/page.tsx:447,
 * PlatformEnrolment.tsx:48). Same font, loaded the way this app loads it.
 */
const MONO = "var(--font-mono), 'Geist Mono', monospace"

/**
 * Above everything. The one place this component departs from its drawing, and
 * it is the ruling overruling the canvas rather than a preference.
 *
 * The canvas draws the warning at `z-index: 95`, and this repo's whole stacking
 * scale was lifted from the same canvas, so 95 lands it UNDER most of what the
 * console is worked inside: the institution drawer at 100, the provision dialog
 * at 110, the shell at 250, the date-range and escalate modals at 300, support
 * sessions at 380/400, the erasure certificate at 390, notes, export and every
 * confirm at 400. An operator with the drawer open — the console's primary
 * working surface — would get no countdown at all and be signed out at minute
 * 30 with no notice, which is the exact state §71 exists to prevent.
 *
 * So the drawn VALUE and the drawn INTENT contradict each other here, and
 * bundle 46 §71 settles which wins: the warning is a "centred modal, never a
 * toast" that must "never steal focus" — a thing described entirely in terms of
 * being seen and being the last word before a session goes. A layer value is a
 * drawing artefact of a canvas whose preview trigger is an avatar-menu item
 * pressed with nothing else open; "the person sees the countdown" is the rule.
 * Ruling over canvas, per the project's own precedence.
 *
 * The number is therefore not a taste: it is one step above the highest z-index
 * declared anywhere in this app (the combobox popover portaled to the body at
 * 2000, which the institution portal's pickers use). Nothing in the product is
 * meant to cover the last warning before a lost afternoon.
 *
 * The value is not quite the whole fix, either. The console's shell renders
 * inside `.qhub-zoomed` and ConfirmProvider renders its overlay as a SIBLING of
 * that, so whether any z-index inside the shell can reach above a confirm
 * depends on whether `zoom` makes the shell a stacking context — which is a
 * question the engines have answered differently. Measured here in Chrome 152
 * it does not: a descendant at this value does paint above the sibling confirm.
 * But `zoom` created one before it was standardised, and a silent sign-out is
 * not the thing to bet on that staying true. So the console mounts this BESIDE
 * the confirm overlay (see PlatformShell), where only the z-index decides.
 */
export const SESSION_WARNING_Z_INDEX = 2100

export type SessionWarningDialogProps = Pick<
  SessionTimeoutVals,
  "sxWarnOn" | "sxLeft" | "sxBody" | "sxStay" | "sxNow"
> & {
  /**
   * The token/zoom class of the app this interrupts, for a shell that mounts
   * this OUTSIDE its own zoomed root — which the console must, to clear its
   * confirm overlay's stacking context. Without it the card inherits neither
   * the design tokens nor the zoom and comes out unpainted at the wrong scale,
   * exactly as ConfirmProvider documents for the same reason.
   */
  readonly className?: string
}

export function SessionWarningDialog({
  sxWarnOn,
  sxLeft,
  sxBody,
  sxStay,
  sxNow,
  className,
}: SessionWarningDialogProps) {
  if (!sxWarnOn) return null

  return (
    <div
      className={className}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: SESSION_WARNING_Z_INDEX,
        background: "rgba(10,14,20,.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        /*
         * `alertdialog` rather than `dialog`: this interrupts to say something
         * time-limited, which is the role's whole definition. It changes no
         * pixel. `aria-modal` is also what the console's ⌘K shortcut checks for
         * before it moves focus into the search box (PlatformShell:376) — while
         * this is up, that shortcut correctly stands down.
         */
        role="alertdialog"
        aria-modal="true"
        aria-label={SESSION_WARNING_TITLE}
        aria-describedby="qv-sx-warning-body"
        style={{
          width: 420,
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "24px 26px",
          color: "var(--txt)",
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 28,
            fontWeight: 600,
            letterSpacing: "-0.02em",
          }}
        >
          {sxLeft}
        </div>
        <div style={{ fontSize: 16, fontWeight: 600, marginTop: 6 }}>
          {SESSION_WARNING_TITLE}
        </div>
        <div
          id="qv-sx-warning-body"
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "6px 0 18px",
            lineHeight: 1.6,
          }}
        >
          {sxBody}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {/*
            Drawn as bare text, so the UA's button chrome is reset rather than
            left to paint a border and a grey fill over the drawn treatment.
          */}
          <button
            type="button"
            onClick={sxNow}
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              padding: "10px 6px",
              cursor: "pointer",
              background: "none",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {SESSION_WARNING_SIGN_OUT}
          </button>
          <button
            type="button"
            onClick={sxStay}
            style={{
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 18px",
              borderRadius: 10,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {SESSION_WARNING_STAY}
          </button>
        </div>
      </div>
    </div>
  )
}
