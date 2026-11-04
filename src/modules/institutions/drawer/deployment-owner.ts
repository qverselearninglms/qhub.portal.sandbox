import { dayWat, dayYearTimeWat, relDayTimeWat } from "@/lib/datetime"

/**
 * The DEPLOYMENT card's words and derivations — MI:2489-2509.
 *
 * Who owns a school's deployment, how they came to own it, the verb that
 * moves it, and the four most recent changes anybody made to the school.
 *
 * Pure, and separate from the card, for the reason every other `*-drawn`
 * module in this drawer is: a sentence assembled in JSX can only be tested
 * by rendering, and these are sentences the canvas wrote and this file must
 * not re-author. `changelog.js` is the other half of the drawn source — the
 * canvas is a BUNDLE, and the `how` sentences and the history row shape are
 * defined there rather than in the markup.
 */

/** MI:2490 — the card's eyebrow and its jump to the Audit tab. */
export const DEPLOYMENT_KICKER = "DEPLOYMENT"

export const FULL_CHANGE_HISTORY = "Full change history →"

/** MI:2494 — the pill beside the owner's name. */
export const OWNER_PILL = "OWNER"

/** MI:2496 — the control that opens the transfer panel. */
export const TRANSFER_OWNERSHIP = "Transfer ownership"

/** MI:2499-2502 — the panel's own four strings. */
export const NEW_OWNER_OPTION = "New owner…"

export const REASON_PLACEHOLDER =
  "Reason (required), e.g. T. Banda moved to the West Africa team"

export const TRANSFER = "Transfer"

export const TRANSFER_CANCEL = "Cancel"

/**
 * MI:7716 — the two refusals, checked in the browser as the canvas checks
 * them and again by the server in the same words.
 */
export const CHOOSE_THE_NEW_OWNER = "Choose the new owner."

export const GIVE_A_REASON = "Give a reason. It stays on the record."

/** MI:2507 — a school deployed before owners were recorded. */
export const NO_OWNER_LINE =
  "Deployed before owners were recorded. Assign one with Transfer ownership once someone takes it on."

/** MI:2508 — the heading over the four most recent changes. */
export const LATEST_CHANGES = "Latest changes"

/** MI:2506 — the underlined pointer inside the provisioning-failure line. */
export const SYSTEMS_OVERVIEW_PROVISIONING = "Systems Overview → Provisioning"

/**
 * The avatar's initials — `dOwnIni`, MI:7711.
 *
 * Split on BOTH spaces and full stops, which is what the canvas does
 * (`name.split(/[ .]+/)`) and what this estate's own naming needs: every
 * operator in it is `t.banda`-shaped, so splitting on spaces alone returns
 * one initial for a two-part name. Capped at two, so a three-part name does
 * not overflow the drawn 38px circle.
 *
 * MOVED HERE from `InstitutionDrawer`, which had it for the header's own
 * owner row (MI:2411). Two copies of a one-expression derivation is how the
 * header and this card come to draw different initials for one person.
 * `InstitutionDrawer` re-exports it, so its callers and its test are
 * unchanged.
 */
export function ownerInitials(name: string): string {
  return name
    .split(/[ .]+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export type DeploymentOwner = {
  name: string
  email: string
  at: string | null
  how: string
}

export type OwnerCandidate = {
  id: number
  name: string
  email: string
}

/** One row of the school's change history, as the API answers it. */
export type DeploymentChange = {
  at: string | null
  by: string
  area: string
  text: string
}

/**
 * The owner's sub-line: `{{ dOwnEmail }} · {{ dOwnHow }} · {{ dOwnAt }}`
 * (MI:2494).
 *
 * EMPTY CLAUSES ARE DROPPED WITH THEIR SEPARATOR. A school whose owner came
 * off the provisioning trail has no stored email, and the canvas's own
 * composition would render " · Deployed with… · " with a leading dot — which
 * reads as a missing value rather than as a value that does not exist. The
 * clauses that are present keep the drawn order and the drawn " · ".
 */
export function ownerSubLine(owner: DeploymentOwner): string {
  return [
    owner.email,
    owner.how,
    owner.at === null ? "" : dayYearTimeWat(owner.at),
  ]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ")
}

/** `{{ o.l }}` — MI:7714 composes each option as `name · email`. */
export function candidateLabel(candidate: OwnerCandidate): string {
  return `${candidate.name} · ${candidate.email}`
}

/**
 * The four most recent changes — `dHistTop`, MI:7717.
 *
 * FOUR AND NOT THREE. The markup's `hint-placeholder-count="3"` is the
 * canvas editor's preview count; the state object slices `all.slice(0, 4)`,
 * and the slice is what the real screen renders.
 */
export const LATEST_CHANGES_DEPTH = 4

export function latestChanges(
  rows: DeploymentChange[],
  now: Date = new Date()
): Array<DeploymentChange & { when: string }> {
  return rows.slice(0, LATEST_CHANGES_DEPTH).map((row) => ({
    ...row,
    when: row.at === null ? "" : relDayTimeWat(row.at, now),
  }))
}

/**
 * The provisioning-failure line — `dRunFail`, MI:7711.
 *
 * Two forms, because a run can fail before it has named a step, and the
 * sentence that names a step in quotes cannot render an empty one. Both end
 * mid-sentence on purpose: the drawn line closes with the underlined
 * `Systems Overview → Provisioning` as a separate element, so the full stop
 * belongs to neither half.
 */
export function provisioningFailure(run: {
  status: string
  step: string | null
  at: string | null
}): string | null {
  if (run.status !== "FAILED") return null

  const day = run.at === null ? "" : dayWat(run.at)

  return run.step === null || run.step.trim() === ""
    ? `Provisioning failed before a step could be named on ${day}. Start again from`
    : `Provisioning failed at “${run.step}” on ${day}. Start again from`
}

/**
 * Whether the transfer may be sent, and why not.
 *
 * The canvas checks the owner first and the reason second (MI:7716), and so
 * does this: an operator who has filled neither should be told to choose a
 * person before being told to justify it.
 */
export function transferRefusal(draft: {
  ownerId: number | null
  reason: string
}): string | null {
  if (draft.ownerId === null) return CHOOSE_THE_NEW_OWNER
  if (draft.reason.trim() === "") return GIVE_A_REASON

  return null
}

/* ── Open issues' healthy row — canvas:9016 ──────────────────────── */

/**
 * The severity chip on the healthy row.
 *
 * `dIssues`' healthy entry is `sev: "NONE"`, drawn through the same chip as
 * P1/P2/P3 in `var(--accent)` on `var(--good-bg)`. It is a row and not an
 * empty state, which is why the card has no authored sentence for the gap.
 */
export const NO_ISSUES_SEVERITY = "NONE"

export const NO_OPEN_INCIDENTS = "No open incidents"

/**
 * "Last incident resolved 11 days ago" — the healthy row's meta.
 *
 * WHOLE DAYS, FLOORED, and never negative: a resolution stamped a few
 * minutes ago is "today" rather than "0 days ago", which is the reading the
 * drawn sentence's own "11 days ago" implies for its singular.
 */
export function lastIncidentResolved(
  at: string,
  now: Date = new Date()
): string {
  const days = Math.floor((now.getTime() - new Date(at).getTime()) / 86_400_000)

  if (days <= 0) return "Last incident resolved today"
  if (days === 1) return "Last incident resolved 1 day ago"

  return `Last incident resolved ${days} days ago`
}
