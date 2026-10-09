import {
  DASH,
  chip,
  claimTone,
  accDateTime,
  accDay,
  offerCountdown,
  priorityName,
  roomTypeLabel,
  statusBadge,
  waitlistPosition,
  type Badge,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type {
  ApplicationDetail,
  ApplicationRow,
  CycleOverview,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * Accommodation → Applications (`acTAp`).
 *
 * Canvas authority: the `<!-- applications -->` block and js:348-362, plus the
 * `app` dialog at js:498-528. Every string is drawn.
 *
 * THE GROUPS ARE THE API'S OWN. `ListApplicationsRequest` validates `group`
 * against exactly `all, claims, closed, SUBMITTED, WAITLISTED, OFFERED, PAID,
 * CHECKED_IN` — which is the eight drawn chips, in the drawn order.
 */

export type AppGroup =
  | "all"
  | "claims"
  | "SUBMITTED"
  | "WAITLISTED"
  | "OFFERED"
  | "PAID"
  | "CHECKED_IN"
  | "closed"

const GROUP_LABELS: readonly [AppGroup, string][] = [
  ["all", "All"],
  ["claims", "Claims to review"],
  ["SUBMITTED", "Submitted"],
  ["WAITLISTED", "Waitlisted"],
  ["OFFERED", "Offer out"],
  ["PAID", "Paid"],
  ["CHECKED_IN", "Checked in"],
  ["closed", "Closed"],
]

/** The statuses the `closed` group collects (js:349). */
const CLOSED_STATUSES = [
  "LAPSED",
  "DECLINED",
  "WITHDRAWN",
  "REVOKED",
  "NOT_OFFERED",
  "SURRENDERED",
  "CHECKED_OUT",
]

/**
 * The eight status chips, with the counts the one overview read serves.
 *
 * THE COUNTS ARE CYCLE-WIDE AND THE CHIPS GO WITHOUT THEM WHEN THEY WOULD
 * DISAGREE WITH THE ROWS. `applications.byStatus` is the whole cycle's tally;
 * no endpoint serves a tally narrowed by the gender chip or the search box. A
 * count beside a filtered table that counts something else is "the kind of
 * wrong number nobody checks", so when either filter is active the chips are
 * drawn in the canvas's OWN no-count variant (`nOn: false`) rather than with a
 * figure that does not match what is on screen. Reported as a design gap.
 */
export function appGroupChips(
  active: AppGroup,
  overview: CycleOverview | undefined,
  narrowed: boolean
): Chip<AppGroup>[] {
  const counts = overview?.applications.byStatus
  const countable = counts !== undefined && !narrowed

  const countOf = (group: AppGroup): number | undefined => {
    if (!countable || counts === undefined) return undefined

    if (group === "all") return Object.values(counts).reduce((t, n) => t + n, 0)
    if (group === "claims") return overview?.applications.claimsToReview ?? 0
    if (group === "closed")
      return CLOSED_STATUSES.reduce((t, s) => t + (counts[s] ?? 0), 0)

    return counts[group] ?? 0
  }

  return GROUP_LABELS.map(([group, label]) =>
    chip(group, label, group === active, countOf(group))
  )
}

export type AppGender = "all" | "F" | "M"

/** The three gender chips, drawn with no counts (acApGChips, js:350). */
export function appGenderChips(active: AppGender): Chip<AppGender>[] {
  return (
    [
      ["all", "Everyone"],
      ["F", "Women"],
      ["M", "Men"],
    ] as const
  ).map(([key, label]) => chip<AppGender>(key, label, key === active))
}

/** `acApNote` (js:362), three variants, verbatim. */
export function applicationsNote(phase: string): string {
  if (phase === "open")
    return "Applications are open — the allocation runs after you close them."
  if (phase === "closed")
    return "Applications are closed. Run the allocation from Overview when claims are reviewed."

  return "Freed beds go to the waitlist in order, automatically."
}

export const APPLICATIONS_EMPTY = "No applications match."

export const APPLICATIONS_SEARCH_PLACEHOLDER = "Search name or matric number"

/** The drawn grid, shared by the header row and every row (one definition). */
export const APPLICATIONS_COLUMNS =
  "minmax(0,1.5fr) 74px minmax(0,1fr) minmax(0,1.2fr) 70px 190px"

export const APPLICATIONS_HEADERS = [
  "APPLICANT",
  "LEVEL",
  "CHOICES",
  "PRIORITY",
  "APPLIED",
  "STATUS",
] as const

/**
 * "MOR A104" — the status column's sub for a row that holds a bed (js:359).
 *
 * The canvas has the bed id to take apart; the API sends only the bed's full
 * LABEL ("Moremi Hall · Room A104 · Bed B") and no code or room number of its
 * own. The hall code comes from the halls read, which this tab already has
 * for the Overview; the room number is the label's middle segment. Returns the
 * canvas's own empty sub when either cannot be resolved, rather than printing
 * part of a label where a code belongs.
 */
export function bedShortLabel(
  label: string,
  halls: readonly HallWithBeds[]
): string {
  const hall = halls.find((h) => label.startsWith(`${h.name} · `))
  const room = /· Room ([^ ·]+)/.exec(label)

  if (hall === undefined || room === null) return ""

  return `${hall.code} ${room[1]}`
}

export type ApplicationTableRow = {
  id: number
  name: string
  matric: string
  level: string
  prefs: string
  claim: string
  claimOn: boolean
  claimBadge: Badge
  when: string
  status: Badge
  sub: string
}

/** The six drawn cells (acApRows, js:355-360). */
export function applicationRows(
  rows: readonly ApplicationRow[],
  options: {
    halls: readonly HallWithBeds[]
    waitlistPositions: Map<number, number>
    now: number
  }
): ApplicationTableRow[] {
  return rows.map((row) => {
    const claimType = row.claim?.type ?? null
    const hasClaim = claimType !== null && claimType !== "none"

    const sub =
      row.status === "OFFERED"
        ? offerCountdown(row.expiresAt, options.now)
        : row.status === "WAITLISTED"
          ? waitlistPosition(
              options.waitlistPositions.get(row.id) ?? null,
              row.gender
            )
          : row.bed !== null
            ? bedShortLabel(row.bed.label, options.halls)
            : ""

    return {
      id: row.id,
      name: row.name,
      matric: row.matric,
      level: `${row.level ?? DASH} · ${row.gender === "F" ? "F" : "M"}`,
      prefs: row.prefs.join(" › ") + (row.anyHall ? " · any" : ""),
      claim: hasClaim ? priorityName(claimType) : "None",
      claimOn: hasClaim,
      claimBadge: claimTone(row.claim?.status),
      when: accDay(row.submittedAt),
      status: statusBadge(row.status),
      sub,
    }
  })
}

// ---- the `app` dialog ------------------------------------------------------

export type AppFact = { k: string; v: string }

export type ClaimPanel = {
  group: string
  status: Badge
  note: string
  /** The filename, in mono accent — the canvas's "📎 {filename}". */
  document: string
  /** "Reason: …", on a rejected claim only. */
  reason: string
  /** PENDING: the drawn Verify / Reject row is shown (but see below). */
  reviewOn: boolean
}

export type ApplicationDialog = {
  title: string
  sub: string
  status: Badge
  facts: AppFact[]
  claim: ClaimPanel | null
  /** "Allocate a bed by hand" — server-gated by `manuallyAllocatable`. */
  manualOn: boolean
  /** "Check in". */
  checkinOn: boolean
  /** The revoke row, OFFERED only. */
  revokeOn: boolean
  history: { when: string; text: string }[]
}

/**
 * The drawn application drawer.
 *
 * `manuallyAllocatable` is the SERVER'S rule and is read rather than
 * recomputed, so the button is not offered where the endpoint would refuse it.
 *
 * TWO DRAWN FACTS THE API SERVES NOTHING FOR, both reported rather than
 * guessed:
 *   - the roommate clause. The canvas writes "{matric} · mutual" or "{matric}
 *     · not mutual — ignored" by looking the other student up and checking
 *     they named this one back. The row carries `roommateMatric` and no
 *     mutuality, and there is no read that would answer it, so the matric is
 *     printed alone.
 *   - the claim's own document. `documentPath` is a bare path with no download
 *     route anywhere in the module, so the filename is drawn as the canvas
 *     draws it — mono accent text — and is not a link to anything.
 */
export function applicationDialog(
  application: ApplicationDetail,
  options: {
    halls: readonly HallWithBeds[]
    waitlistPosition: number | null
    checkInOpen: boolean
    now: number
  }
): ApplicationDialog {
  const hallName = (code: string) =>
    options.halls.find((h) => h.code === code)?.name ?? code

  const choices = application.prefs
    .map((code, i) => `${i + 1}. ${hallName(code)}`)
    .join("  ")

  const bedFact =
    application.bed !== null
      ? application.bed.label +
        (application.status === "OFFERED"
          ? ` · ${offerCountdown(application.expiresAt, options.now)}`
          : "")
      : application.status === "WAITLISTED"
        ? waitlistPosition(options.waitlistPosition, application.gender)
        : DASH

  const facts: AppFact[] = [
    { k: "Hall choices", v: choices === "" ? DASH : choices },
    {
      k: "Room type",
      v:
        application.roomType === "any" || application.roomType === ""
          ? "Any"
          : roomTypeLabel(application.roomType),
    },
    {
      k: "If choices are full",
      v: application.anyHall
        ? "Offer any hall"
        : "Waitlist me for my choices only",
    },
    {
      k: "Roommate request",
      v: application.roommateMatric ?? "None",
    },
    { k: "Submitted", v: accDateTime(application.submittedAt) },
    { k: "Bed", v: bedFact },
    {
      k: "Payment",
      v:
        application.paidReference === null || application.paidReference === ""
          ? DASH
          : `${application.paidReference} · ${application.paidAmount.display}`,
    },
  ]

  const claimRow = application.claim
  const hasClaim =
    claimRow !== null && claimRow.type !== "" && claimRow.type !== "none"

  const document =
    claimRow?.documentPath === null || claimRow?.documentPath === undefined
      ? ""
      : (claimRow.documentPath.split("/").pop() ?? "")

  return {
    title: application.name,
    sub:
      `${application.matric} · ${application.level ?? DASH} · ` +
      `${application.programme ?? DASH} · ` +
      `${application.gender === "F" ? "Female" : "Male"}`,
    status: statusBadge(application.status),
    facts,
    claim:
      !hasClaim || claimRow === null
        ? null
        : {
            group: priorityName(claimRow.type),
            status: claimTone(claimRow.status),
            note: claimRow.note ?? "",
            document,
            reason:
              claimRow.rejectReason === null || claimRow.rejectReason === ""
                ? ""
                : `Reason: ${claimRow.rejectReason}`,
            reviewOn: claimRow.status === "PENDING",
          },
    manualOn: application.manuallyAllocatable,
    checkinOn: application.status === "PAID" && options.checkInOpen,
    revokeOn: application.status === "OFFERED",
    history: (application.history ?? []).map((event) => ({
      when: accDateTime(event.occurredAt),
      text: event.body,
    })),
  }
}

export const CLAIM_REJECT_PLACEHOLDER =
  "Reason, if rejecting (the student reads it)"

export const REVOKE_PLACEHOLDER =
  "Reason for revoking this offer (the student reads it)"

/** The drawn revoke confirm (js:524). The reason is quoted in curly quotes. */
export function revokeConfirm(
  name: string,
  reason: string
): { title: string; body: string; label: string } {
  return {
    title: `Revoke ${name}'s offer?`,
    body:
      "The bed is released to the next on the waitlist and the student is " +
      `told why: “${reason}”.`,
    label: "Revoke offer",
  }
}

export const REVOKE_NOTICE = "Offer revoked — bed released"

/** The API's own floor on every reason field (OfferService::MINIMUM_REASON). */
export const MINIMUM_REASON = 5

export function reasonAccepted(reason: string): boolean {
  return reason.trim().length >= MINIMUM_REASON
}
