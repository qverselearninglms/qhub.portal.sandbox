/**
 * The estate list's OWNER cell — MI:705, drawn and until now unbuilt.
 *
 * The canvas gives the institutions table eight columns and OWNER is the
 * second of them, between INSTITUTION and REGION. The console shipped seven:
 * the column was dropped silently, so the table looked complete and nothing
 * said a column was missing. The drawer has carried the same fact all along,
 * on its header row and its DEPLOYMENT card.
 *
 * ===================================================================
 * WHY IT WAS DROPPED, AND WHAT CHANGED
 * ===================================================================
 * The owner is not a column on `tenants`. It is either a stored
 * `deployment_owner_id` or, failing that, the actor on the earliest
 * `TENANT_PROVISIONED` audit row — so `TenantDeploymentOwnerService::describe()`
 * costs up to three queries per school, and `TenantController::present()`
 * gated the whole `deployedBy` object behind the one-school read. Its own
 * comment said so: "this costs a query per row: on an estate of 200 schools
 * that is 200 audit lookups to draw a line the list does not have."
 *
 * The list now gets `ownerName` instead — one string, resolved for the whole
 * page in two queries by `namesFor()`. The other three facts in `deployedBy`
 * (the email, the instant, the "how" sentence) are the DEPLOYMENT card's
 * sub-line and still belong to the detail read.
 *
 * ===================================================================
 * NULL IS "NOT RECORDED" AND 'System' IS A RECORDED ANSWER
 * ===================================================================
 * They are different facts and the canvas draws them differently. A school
 * provisioned by an unattended run has an owner, and that owner is `System`,
 * which gets the accent treatment like any other name. A school with neither
 * a stored owner nor a provisioning row has nobody recorded, and that reads
 * in the muted tone with an em dash where the initials would be.
 */

/** What the canvas writes when no owner is recorded (`own`, MI:5574). */
export const OWNER_NOT_RECORDED = "Not recorded"

/** The em dash the avatar carries in place of initials for that case. */
export const OWNER_NO_INITIALS = "—"

export type OwnerCell = {
  /** The name, or the drawn "Not recorded". */
  name: string
  /** Up to two initials, or the em dash. */
  initials: string
  /** The avatar's fill. */
  background: string
  /** The initials' colour. */
  initialsColor: string
  /** The name's colour. */
  nameColor: string
}

/**
 * The cell, composed exactly as `MI:5574` composes it.
 *
 * ```
 * own:    o ? o.name : "Not recorded"
 * ownIni: o ? o.name.split(/[ .]+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2) : "—"
 * ownBg:  o ? "var(--accent-soft)" : "var(--panel)"
 * ownC:   o ? "var(--accent)"      : "var(--txt4)"
 * ownTxt: o ? "var(--txt2)"        : "var(--txt4)"
 * ```
 *
 * THE SPLIT IS ON SPACES **AND** FULL STOPS, which is the canvas's own
 * `/[ .]+/` and is load-bearing for this estate's naming: platform usernames
 * read "A. Rivera", and splitting on whitespace alone would take "A." as one
 * word and render "AR" as "A.". The same expression leaves a single-word name
 * like "System" at one initial rather than padding it.
 *
 * A BLANK NAME IS NOT A NAME. The server answers null for a school with
 * nobody recorded, but an empty or whitespace string would otherwise compose
 * an avatar with no initials beside an empty cell — indistinguishable from a
 * rendering fault. It is folded into the not-recorded case, which is the
 * honest reading of a name nobody can print.
 */
export function ownerCell(name: string | null | undefined): OwnerCell {
  const owner = (name ?? "").trim()

  if (owner === "") {
    return {
      name: OWNER_NOT_RECORDED,
      initials: OWNER_NO_INITIALS,
      background: "var(--panel)",
      initialsColor: "var(--txt4)",
      nameColor: "var(--txt4)",
    }
  }

  return {
    name: owner,
    /*
     * NO `.toUpperCase()`, AND THAT IS DELIBERATE RATHER THAN AN OMISSION.
     *
     * The canvas's expression ends at `.slice(0, 2)`. I wrote the uppercase
     * in and took it out again: its demo owners are "A. Rivera" and
     * "T. Banda", so capital initials are what the drawing SHOWS without the
     * expression ever asking for them — and this estate's platform usernames
     * are lowercase ("a.rivera", "clintonemeka05"), so uppercasing would make
     * every real avatar differ from the drawing's own rule.
     *
     * Which is right is a visual decision and not this lift's to take. Raised
     * with Design; until then the canvas's expression is the answer.
     */
    initials: owner
      .split(/[ .]+/)
      .filter(Boolean)
      .map((word) => word[0])
      .join("")
      .slice(0, 2),
    background: "var(--accent-soft)",
    initialsColor: "var(--accent)",
    nameColor: "var(--txt2)",
  }
}
