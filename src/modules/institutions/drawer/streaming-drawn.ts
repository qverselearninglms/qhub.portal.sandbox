import { dayYearWat } from "@/lib/datetime"

/**
 * THE STREAMING SETTINGS SCREEN'S WORDS AND DERIVATIONS — every string lifted
 * from `qhub_handoff/b163/Streaming Settings.dc.html`, and none authored here.
 *
 * ===================================================================
 * WHICH CANVAS GOVERNS THIS PANE, WHICH WAS RECORDED WRONG
 * ===================================================================
 * `DEFERRED_BACKLOG.md` deferred this whole pane as "blocked on which drawn
 * source applies", reasoning that `dTabStream` is a four-line signpost and the
 * real content lives in `Broadcast Lectures.dc.html` — "which draws the two
 * platform chips inside a LECTURER's schedule dialog". That premise is false
 * three ways:
 *
 *   1. `dTabStream` is four lines because it MOUNTS the real screen:
 *      `Marketing Intelligence.dc.html:3413` is
 *      `<iframe src="{{ dStreamSrc }}" title="Streaming" …>` and `:7767` sets
 *      `dStreamSrc: "Streaming Settings.dc.html?embed=1&theme=" + …`. The pane
 *      names its own body file, which is also why that canvas carries
 *      `full: !embed` and `pad: embed ? … : …`.
 *   2. `Streaming Settings.dc.html` defines the console's own chip copy
 *      directly, at `:95` — in the `<script type="text/x-dc">` block BELOW the
 *      markup. A canvas is a BUNDLE, and the deferral was written off the
 *      markup alone.
 *   3. `Broadcast Lectures.dc.html:304` points the other way: "Ruling R7. Set
 *      per school in the console (institution drawer → Streaming)." Its own
 *      chips sit under "7b · Lecturer — per-lecture choice" (`:306`), are
 *      shown "inside the broadcast panel (1a) only when the school allows
 *      lecturers to choose per lecture", and are a different control — two
 *      1.5px chips in a fixed `1fr 1fr` grid with no radio ring and no
 *      readiness line. A third copy sits at `Institution Portal.dc.html:3450`.
 *
 * So this file is a plain lift, and the pane body was already partly lifted
 * from it in `61edfab`: `grep -rl "Default broadcast platform"` over all 119
 * files in b163 returns exactly one — this canvas.
 *
 * ===================================================================
 * WHY THE COPY IS HERE AND NOT IN THE COMPONENT
 * ===================================================================
 * Six of these are COMPOSED from state — the readiness line, the consent pill,
 * the "Allowed {date} by {who}" meta — so they are rules with words in them,
 * not layout. The canvas composes them the same way, in `renderVals()`. It
 * also makes them assertable without rendering, which is what lets the suite
 * pin them character for character: a string pinned inside JSX is pinned
 * against whatever the lift happened to type.
 */

/* ───────────────────────────── the platform picker ───────────────────────── */

/** `:33` — the card's head and the sentence under it. */
export const PLATFORM_CARD_TITLE = "Default broadcast platform"

export const PLATFORM_CARD_SUB =
  "Used for every new broadcast lecture. Already-scheduled lectures keep the platform they were scheduled on."

/**
 * `P` at `:95` — the two platforms, their names, their sub-lines and their
 * BASE readiness word, in the drawn order.
 *
 * ===================================================================
 * ALL FOUR STRINGS WERE REWRITTEN IN THE FIRST LIFT
 * ===================================================================
 * "Qverse player" had become "Qverse delivery" and "YouTube Live" had become
 * "YouTube on Qverse's channels" — the latter being a string that IS drawn,
 * but at `:49` as the heading of the CONSENT CARD, so it had been moved onto a
 * different control and the picker's own name lost.
 *
 * Both sub-lines were re-authored, and the replacements dropped facts the
 * drawn ones carry: "data saver (up to 360p)", "Qverse pays delivery per GB",
 * "YouTube delivers the video at no cost". Those three are the whole basis on
 * which an operator picks, and the comparison card beside this one exists to
 * expand exactly them.
 */
export const BROADCAST_PLATFORMS: Array<{
  key: string
  name: string
  sub: string
  /** The readiness word when nothing gates the platform. */
  ready: string
}> = [
  {
    key: "bunny",
    name: "Qverse player",
    sub: "Our own player via Bunny. Signed-in viewing and data saver (up to 360p). Qverse pays delivery per GB.",
    ready: "READY",
  },
  {
    key: "youtube",
    name: "YouTube Live",
    sub: "Unlisted live events on Qverse's YouTube channels, embedded in the app. YouTube delivers the video at no cost.",
    ready: "READY",
  },
]

export const NEEDS_SCHOOLS_OK = "NEEDS SCHOOL'S OK"

export const READY = "READY"

/**
 * `p[3]` at `:95` — a platform's readiness, which only YouTube can fail.
 *
 * `ytReady` in the canvas is `!!s.yt`, the CONSENT record, not a channel
 * connection: `:104`'s `connect` is "YouTube allowed for {short}". So the
 * predicate is the school's say-so and nothing else.
 */
export function platformReadiness(
  key: string,
  youtubeAllowed: boolean
): string {
  if (key !== "youtube") return READY

  return youtubeAllowed ? READY : NEEDS_SCHOOLS_OK
}

/**
 * `state` at `:100` — the mono line under each option, which the first lift
 * dropped entirely.
 *
 * The DEFAULT prefix is on the chosen option only, so the line answers two
 * questions at once: which platform is in force, and whether the other one
 * could be. Replacing it with a 0.55-opacity disabled state — which is what
 * shipped — answers neither: an operator sees that YouTube cannot be picked
 * and not that the school has still to agree to it.
 */
export function platformState(readiness: string, isDefault: boolean): string {
  return isDefault ? `DEFAULT · ${readiness}` : readiness
}

/** `tone` at `:100` — keyed on the readiness word, as the canvas keys it. */
export function platformTone(readiness: string): string {
  return readiness === READY ? "var(--accent)" : "var(--warn)"
}

/** `:40` — the per-lecture switch and its sub-line. */
export const PER_LECTURE_TITLE = "Lecturers may choose per lecture"

export const PER_LECTURE_SUB =
  'Adds a "Stream on" choice to the schedule dialog. Off: every broadcast uses the default.'

/* ───────────────────────────── the consent card ──────────────────────────── */

/** `:49` — the card head, where the picker's YouTube name had been put. */
export const CONSENT_CARD_TITLE = "YouTube on Qverse's channels"

export function consentCardSub(short: string): string {
  return (
    "Lectures stream as unlisted live events on Qverse's own YouTube channels " +
    `and play inside the app. ${short} doesn't need a Google account — but its ` +
    "lectures will sit on a channel Qverse owns, so the school must allow it first."
  )
}

export const ALLOWED_PILL = "ALLOWED"

export const NOT_ALLOWED_PILL = "NOT ALLOWED YET"

/**
 * `ytState` / `ytTone` / `ytBg` at `:103` — the pill beside the card head,
 * which was dropped.
 *
 * With it gone, consent status was only inferrable from which body variant
 * rendered. B121 §2 names these two words as the card's STATES, so they are a
 * ruling as well as a drawing.
 */
export function consentPill(allowed: boolean): {
  label: string
  color: string
  background: string
} {
  return allowed
    ? {
        label: ALLOWED_PILL,
        color: "var(--accent)",
        background: "var(--accent-soft)",
      }
    : {
        label: NOT_ALLOWED_PILL,
        color: "var(--txt3)",
        background: "var(--panel)",
      }
}

/**
 * `:53` — the drawn PRIMARY action, which shipped as a 12px grey caption.
 *
 * The canvas draws one accent-filled 13px/500 button carrying this whole
 * sentence; the first lift made the sentence a label and put a ghost button
 * reading "Allow" beside it. B121 §2 names the control too — "Button **Allow
 * YouTube for {short}** / **Withdraw**" — so the demotion lost a drawn element
 * and a ruled one at once.
 */
export function allowButton(short: string): string {
  return `Allow YouTube for ${short}`
}

/** `:54` — the caption beside the button, verbatim. */
export function allowCaption(short: string): string {
  return (
    `Record who at ${short} agreed. Videos are unlisted, the YouTube player is ` +
    "shown with YouTube's branding, and students are told the channel is Qverse's."
  )
}

export const WITHDRAW = "Withdraw"

/** `ytChannel` at `:106`. One pool for the platform, so this is a constant. */
export const CONSENT_CHANNEL = "Qverse Lectures · shared pool"

/**
 * `ytMeta` at `:106` — "Allowed {date} by {who} · each lecture gets a channel
 * from the pool when it's scheduled".
 *
 * THE DATE IS THE LAGOS DAY, through the estate's own helper. The canvas's
 * `fmt` builds `getDate() + " " + MON + " " + getFullYear()` off a local
 * `Date`, which is the browser's zone; bundle 63 ruling 8 puts every console
 * date on the Lagos clock, and `console-dates.test.ts` enforces it across the
 * whole console.
 *
 * WHO AGREED IS REQUIRED FOR THE SENTENCE TO MEAN ANYTHING, so a missing name
 * drops the clause rather than printing "by " with nothing after it.
 */
export function consentMeta(at: string | null, by: string | null): string {
  const day = at === null ? "" : dayYearWat(at)
  const who = (by ?? "").trim()

  const head = [
    day === "" ? "Allowed" : `Allowed ${day}`,
    who === "" ? "" : `by ${who}`,
  ]
    .filter((part) => part !== "")
    .join(" ")

  return `${head} · each lecture gets a channel from the pool when it's scheduled`
}

/* ──────────────────────── the six YouTube rule rows ──────────────────────── */

/**
 * `ytRules` at `:107-109` — SIX drawn rows, of which THREE SHIP.
 *
 * ===================================================================
 * THE THREE TOGGLES HAVE NOWHERE TO WRITE, AND THAT IS NOT A UI CHOICE
 * ===================================================================
 * The canvas draws three stated constraints with mono value chips and three
 * live switches — DVR, keep-on-YouTube, copy-to-Qverse. The switches are
 * withheld because no column, request key or verb exists for any of them,
 * established at every layer:
 *
 *   - `2026_12_30_000001_a_school_chooses_how_its_broadcasts_reach_students.php`
 *     creates `broadcast_settings` with exactly `default_platform`,
 *     `lecturer_may_choose`, `youtube_allowed`, `youtube_allowed_by` and
 *     `youtube_allowed_at`. No later migration adds to it.
 *   - `BroadcastSettings` casts only those.
 *   - `PlatformTenantBroadcastSettingsController`'s validator accepts exactly
 *     four keys and `asJson()` serves exactly six.
 *   - `grep -rni dvr` over both repos returns ZERO hits.
 *
 * A switch with nothing behind it is the failure this project's discipline
 * exists to prevent: the UI offers it and the backend refuses the key. The
 * three FIXED rows need nothing that does not exist, so they ship — the
 * finding was filed as one blocked item and half of it was buildable.
 */
export const YOUTUBE_FIXED_RULES: Array<{
  title: string
  sub: string
  value: string
}> = [
  {
    title: "Visibility",
    sub: "Every lecture is created Unlisted. Public and Private aren't offered — public exposes it to the world; private needs every student's Google account.",
    value: "UNLISTED",
  },
  {
    title: "Embedding",
    sub: "Embeds only on Qverse domains. Watching on youtube.com works, but doesn't count for attendance.",
    value: "QVERSE ONLY",
  },
  {
    title: "YouTube live chat",
    sub: "Off. Questions use the Qverse queue with votes and moderators, same as the Qverse player.",
    value: "OFF",
  },
]

/**
 * The three drawn rows that are NOT built, kept as data so the gap is
 * enumerable rather than a silence.
 *
 * `{short}` stays as a placeholder: the sentence is only rendered once the
 * columns exist, and interpolating a school into a string nothing draws would
 * invent a half-built surface.
 */
export const YOUTUBE_TOGGLE_RULES_UNBUILT: Array<{
  title: string
  needs: string
}> = [
  {
    title: "Allow rewinding during the live",
    needs: "broadcast_settings.youtube_dvr",
  },
  {
    title: "Keep the recording on YouTube",
    needs: "broadcast_settings.youtube_keep_recording",
  },
  {
    title: "Also copy the recording to the Qverse player",
    needs: "broadcast_settings.youtube_copy_to_qverse",
  },
]

/* ─────────────────────── what changes for students ───────────────────────── */

/** `:75` — the comparison card's head, and its two column labels at `:76`. */
export const COMPARISON_TITLE = "What changes for students"

export const COMPARISON_COLUMNS = ["QVERSE PLAYER", "YOUTUBE"]

/**
 * `cmp` at `:110` — eight labelled comparisons, every one a STATIC drawn fact.
 *
 * This whole card — the entire right-hand column of the drawn screen — was
 * dropped, and nothing on screen said it was missing. It is the thing that
 * lets an operator justify the platform choice to a school, and it reads no
 * state at all, so there was never a field in the way of it.
 *
 * The TONE is the canvas's own third value and is not decorative: accent marks
 * where YouTube is better or equal on cost and data, warn marks the four
 * trade-offs a school is accepting, and txt2 marks the three that are the
 * same either way. A card that rendered these in one colour would lose the
 * reason it exists.
 */
export const STUDENT_COMPARISON: Array<{
  key: string
  qverse: string
  youtube: string
  tone: string
}> = [
  {
    key: "Delivery cost to Qverse",
    qverse: "Per GB delivered",
    youtube: "None",
    tone: "var(--accent)",
  },
  {
    key: "Branding",
    qverse: "None — Qverse only",
    youtube: "YouTube logo and controls",
    tone: "var(--warn)",
  },
  {
    key: "Leaving the app",
    qverse: "Not possible",
    youtube: "Students can tap through to YouTube",
    tone: "var(--warn)",
  },
  {
    key: "Who can watch",
    qverse: "Signed-in students only",
    youtube: "Anyone with the link (unlisted)",
    tone: "var(--warn)",
  },
  {
    key: "Data saver",
    qverse: "Yes — 240p lowest",
    youtube: "Yes — YouTube picks",
    tone: "var(--accent)",
  },
  {
    key: "Attendance",
    qverse: "Player heartbeats",
    youtube: "Same — inside the Qverse app only",
    tone: "var(--txt2)",
  },
  {
    key: "Questions",
    qverse: "Qverse queue",
    youtube: "Qverse queue (YouTube chat off)",
    tone: "var(--txt2)",
  },
  {
    key: "Recording",
    qverse: "Ready ~20 min after",
    youtube: "Ready when YouTube finishes processing",
    tone: "var(--txt2)",
  },
]

/* ──────────────────────────────── the pane ───────────────────────────────── */

/**
 * `:26` — the purpose line, which bounds the whole screen.
 *
 * NOT under a 15px "Live streaming" head, which is what shipped. "Live
 * streaming" is drawn at `:25` as the STANDALONE page's 24px title, inside
 * `<sc-if value="{{ full }}">` — and `full` is `!embed`, so it is precisely
 * the element the `embed=1` view hides. The drawer mounts `embed=1`
 * (`MI:7767`), and `MI:3412` gives the pane its own head, which
 * `DrawerPaneHeader` already draws: "Streaming", with "Which platform carries
 * this school's broadcast lectures."
 */
export function paneSub(short: string): string {
  return (
    `How broadcast lectures (classes above 800 students) reach ${short}'s ` +
    "students. Seated classes under 800 are unaffected — they always use the " +
    "video room."
  )
}

/**
 * The drawn card: an 18px radius and the card shadow, and NO border.
 *
 * The shipped constant was `1px solid var(--line-strong)` with no radius and
 * no shadow — three of four properties inverted on every card in the pane.
 * The canvas draws `background:var(--card); border-radius:18px;
 * box-shadow:var(--shadow-card)` on all four (`:32`, `:48`, `:67`, `:74`).
 *
 * THIS IS THE PANE'S OWN CONSTANT AND MUST NOT BE SHARED. The drawn radius
 * differs per pane — dTabPay is 20px, the Academic Calendar canvas is 18px —
 * so a drawer-wide card constant would be wrong for one of them. The audit
 * filed this as one finding about a constant the two tabs shared; they no
 * longer share anything, and that is deliberate.
 */
export const STREAMING_CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
} as const
