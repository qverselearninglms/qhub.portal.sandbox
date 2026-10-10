import {
  checkInWindow,
  longDate,
  sessionName,
} from "@/modules/learn/data/accommodationCycle"
import type { WireMyCycleRead, WireMyHall } from "@/services/myAccommodationApi"

/**
 * "Before applying" — `acIntroOn` / `acIntro`, the state a student who has
 * never applied (or who withdrew) sees while applications are open.
 *
 * Canvas: `Student App.dc.html`:1249-1269 for the structure, and
 * `accommodation.js`:671 for the select and :674-683 for the model.
 *
 * Every string below is the canvas's own, down to the em dash in the title and
 * the "isn't" in the ineligible line. Nothing is composed, shortened or
 * improved here, and a value `GET /me/cycle` or `GET /me/halls` does not serve
 * is WITHHELD rather than stood in for — the two checks and the one hall figure
 * that produces are in the slice report with the drawn copy each one needs.
 *
 * THE SELECT IS NOT HERE. `out.acIntroOn = !formOn && reapply && ph === "open"`
 * (js:671) reads the local draft flag and the student's own application, both
 * of which belong to the states that own them; `applyIntro` answers null only
 * for the one input it can judge by itself, a null cycle.
 */

/** "Apply for a bed — 2026/2027" (js:674). The em dash is the canvas's. */
export const INTRO_TITLE_PREFIX = "Apply for a bed — "

/** The literal heading over the four steps (template:1257). */
export const HOW_IT_WORKS = "How it works"

/** The right-hand card's two literals (template:1262-1263). */
export const HALLS_OPEN_TITLE = "Halls open to you"
export const HALLS_OPEN_SUB =
  "Fees are per session, paid when you accept an offer"

/** The start control's label (template:1259). */
export const START_LABEL = "Start application"

/**
 * The eligibility check's two endings, appended to the student's own level
 * (js:676). "300L is eligible this cycle" / "300L isn't eligible this cycle".
 */
export const ELIGIBLE_SUFFIX = " is eligible this cycle"
export const INELIGIBLE_SUFFIX = " isn't eligible this cycle"

/**
 * The second check (js:677), AND THE ONLY GENDER THE CANVAS HAS WORDS FOR.
 *
 * `/me/cycle` serves `student.gender` as "F" or "M" (controller:214), and the
 * canvas draws this line in its women's form only — here, in `acCycleLine`'s
 * trailing clause, and in the form's "any women's hall". There is no male
 * string anywhere in the canvas to lift, so this check is drawn for "F" and
 * withheld for everything else. Pluralising it on this side would be writing
 * the copy.
 */
export const GENDER_CHECK_F = "Women's halls — read from your student record"

/**
 * The first three how-it-works steps, which are literals (js:681).
 *
 * "three" agrees with `Application::MAX_PREFERENCES`, so the sentence and the
 * cap the submit validator enforces cannot disagree.
 */
export const INTRO_STEPS: readonly string[] = [
  "Rank up to three halls",
  "Claim a priority group if one applies",
  "Name a roommate if you both want to share",
]

/** One line of the check list: the mark, its colour, and the sentence. */
export type IntroCheck = {
  /** "✓" or "✕" (js:678). */
  mark: string
  /** `var(--accent)` or `var(--neg)` (js:678). */
  tone: string
  text: string
}

/** One row of the "Halls open to you" catalogue (template:1265). */
export type IntroHallRow = {
  /** The served hall id, for React's key — not drawn. */
  id: number
  name: string
  /** "Standard · 4 per room" — the server's `roomTypeLabel`. */
  meta: string
  /** "₦120,000", or null for a room type this cycle has not priced. */
  fee: string | null
}

export type ApplyIntroModel = {
  /** Null when the cycle carries no session name — see `sessionName`. */
  title: string | null
  /** Null unless all three of its dates are served. */
  sub: string | null
  checks: IntroCheck[]
  steps: string[]
  /** `startOk` (js:683) — the cycle's own verdict on this student's level. */
  startOk: boolean
  /** `btn(eligible).bg` / `.color` (accommodation.js:287). */
  startBg: string
  startColor: string
  halls: IntroHallRow[]
}

/**
 * The intro's model, from the two reads it is drawn out of.
 *
 * Null for `read.cycle === null`, which is an institution whose registry has
 * made no cycle — a state the API serves deliberately (controller:145-147) and
 * for which the canvas draws no card at all.
 */
export function applyIntro(
  read: WireMyCycleRead,
  halls: WireMyHall[]
): ApplyIntroModel | null {
  const cycle = read.cycle

  if (cycle === null) return null

  const session = sessionName(cycle)
  const title = session === null ? null : `${INTRO_TITLE_PREFIX}${session}`

  return {
    title,
    sub: introSub(cycle),
    checks: introChecks(read),
    steps: introSteps(cycle),
    startOk: cycle.levelEligible,
    startBg: cycle.levelEligible ? "var(--accent)" : "var(--panel)",
    startColor: cycle.levelEligible ? "#fff" : "var(--txt4)",
    halls: halls.map((hall) => ({
      id: hall.id,
      name: hall.name,
      meta: hall.roomTypeLabel,
      // The server's own `display` and not a figure re-formatted here: the
      // applicant catalogue is the one `/me` read that serves money as
      // `{ minor, display }` (catalogue test:377-383), so the drawn "₦120,000"
      // is served, not composed. Null fee, no figure — see the slice report.
      fee: hall.fee === null ? null : hall.fee.display,
    })),
  }
}

/**
 * "Applications close 17 Oct 2026 · allocation runs 19 Oct 2026 · check-in 26
 * Oct – 1 Nov 2026" (js:675).
 *
 * ALL THREE DATES OR NONE OF THE LINE, which is the rule the resident card
 * already ships (`residentHeader`): a sub-line reading "Applications close  ·
 * allocation runs 19 Oct 2026" tells a student something false about a date the
 * registry simply has not set.
 */
function introSub(cycle: {
  appCloseAt: string | null
  allocDate: string | null
  checkinFrom: string | null
  checkinTo: string | null
}): string | null {
  const close = longDate(cycle.appCloseAt)
  const alloc = longDate(cycle.allocDate)
  const window = checkInWindow(cycle.checkinFrom, cycle.checkinTo)

  if (close === null || alloc === null || window === null) return null

  return `Applications close ${close} · allocation runs ${alloc} · check-in ${window}`
}

/**
 * The check list (js:676-678), WITH THE TWO IT CANNOT DRAW LEFT OUT.
 *
 * The canvas draws three rows and hardcodes the last two to `true`. Only the
 * first is a served fact:
 *
 *   · eligibility is `cycle.levelEligible` against `student.level`, and both
 *     are served — drawn, in whichever of its two wordings applies. Withheld
 *     only when the level itself is null, because the sentence opens with it.
 *   · the gender row has drawn copy for "F" alone — see `GENDER_CHECK_F`.
 *   · "No outstanding fees blocking registration" has no served fact and no
 *     specified predicate. Drawing it with the canvas's hardcoded ✓ would tell
 *     a student with arrears that nothing is blocking their registration, so it
 *     is reported and not drawn.
 */
function introChecks(read: WireMyCycleRead): IntroCheck[] {
  const checks: IntroCheck[] = []
  const level = read.student.level

  if (read.cycle !== null && level !== null) {
    const ok = read.cycle.levelEligible

    checks.push({
      mark: ok ? "✓" : "✕",
      tone: ok ? "var(--accent)" : "var(--neg)",
      text: `${level}${ok ? ELIGIBLE_SUFFIX : INELIGIBLE_SUFFIX}`,
    })
  }

  if (read.student.gender === "F") {
    checks.push({
      mark: "✓",
      tone: "var(--accent)",
      text: GENDER_CHECK_F,
    })
  }

  return checks
}

/**
 * The four steps (js:681): three literals, and a fourth that quotes the
 * allocation date and the offer window.
 *
 * The fourth is dropped when the allocation date is not served, because "Get an
 * offer on  — pay within 72 hours to keep it" is the hole. `offerHours` is a
 * plain integer on every cycle, so it is never the missing half.
 */
function introSteps(cycle: {
  allocDate: string | null
  offerHours: number
}): string[] {
  const alloc = longDate(cycle.allocDate)

  if (alloc === null) return [...INTRO_STEPS]

  return [
    ...INTRO_STEPS,
    `Get an offer on ${alloc} — pay within ${cycle.offerHours} hours to keep it`,
  ]
}
