import { dayYearWat } from "@/lib/datetime"
import type {
  WireFeeContract,
  WireFrozenVersion,
} from "@/modules/institutions/services/feeContract"

/**
 * THE FEES & CONTRACT HEADER'S STATUS PILL, and the Versions rows under it.
 *
 * Lifted from `Fee Contract Setup.dc.html:548` and `:559`. The canvas computes
 * both from local editor state it never persists; production computes them
 * from the contract read, which is why `hasUnpublishedChanges` exists on the
 * wire at all — without it the pane can tell that a version is live and cannot
 * tell whether the draft has moved since.
 *
 * KEPT AS A PURE MODULE rather than inlined in the tab. Three drawn strings
 * turn on the same two facts, and the middle state is the one that is easy to
 * get wrong in a way nobody notices: a pane that drew PUBLISHED while the
 * draft had unpublished changes would tell an operator their edits were live
 * when students are still billed from the older version.
 */

export type FeeContractTone = "draft" | "unpublished" | "published"

export type FeeContractStatus = {
  /** The pill's text, in the canvas's own casing. */
  text: string
  tone: FeeContractTone
}

/**
 * The three states, in the canvas's order of precedence.
 *
 * NOTHING PUBLISHED WINS FIRST. A contract at v0 always reads DRAFT, and it
 * reads DRAFT whatever `hasUnpublishedChanges` says — the API answers true
 * there (everything is unpublished when nothing is published), so testing the
 * flag first would print "V0 LIVE · CHANGES UNPUBLISHED" for a school that has
 * never published anything.
 */
export function feeContractStatus(
  contract: Pick<WireFeeContract, "liveVersion" | "hasUnpublishedChanges">
): FeeContractStatus {
  if (contract.liveVersion === 0) {
    return { text: "DRAFT · NOT PUBLISHED", tone: "draft" }
  }

  if (contract.hasUnpublishedChanges) {
    return {
      text: `V${contract.liveVersion} LIVE · CHANGES UNPUBLISHED`,
      tone: "unpublished",
    }
  }

  return { text: `V${contract.liveVersion} PUBLISHED`, tone: "published" }
}

/**
 * The publish button's label — "Publish contract" at v0, else the next number.
 *
 * The next version is `liveVersion + 1`, which is what the API will write.
 */
export function publishLabel(liveVersion: number): string {
  return liveVersion === 0 ? "Publish contract" : `Publish v${liveVersion + 1}`
}

/**
 * Whether Publish is pressable, and what to say when it is not.
 *
 * TWO SEPARATE REASONS, and the canvas gives each its own sentence: a blocked
 * checklist says "Fix the items marked ✕ first", and an unchanged contract
 * says "Nothing changed since v{N}". The API refuses both as well
 * (PUBLISH_BLOCKED and NOTHING_CHANGED), so this is the pane declining to make
 * a call it knows will be refused — not the only thing standing in the way.
 */
export function publishState(
  contract: Pick<
    WireFeeContract,
    "liveVersion" | "hasUnpublishedChanges" | "checklist"
  >
): { can: boolean; refusal: string | null } {
  if (!contract.checklist.canPublish) {
    return { can: false, refusal: "Fix the items marked ✕ first" }
  }

  if (contract.liveVersion !== 0 && !contract.hasUnpublishedChanges) {
    return {
      can: false,
      refusal: `Nothing changed since v${contract.liveVersion}`,
    }
  }

  return { can: true, refusal: null }
}

export type VersionRow = {
  n: string
  isLive: boolean
  when: string
  sub: string
  /** Copy to draft is offered on any version that is not the live one as it stands. */
  copyOn: boolean
}

/**
 * One Versions row.
 *
 * THE DATE IS FORMATTED FROM THE ISO STRING THE API SENDS, in the canvas's
 * "Published 14 Jan 2026 · A. Rivera" shape. `publishedBy` is already
 * snapshotted server-side — the actor is a central `platform_users` row a
 * tenant table cannot foreign-key — so this never resolves a name itself and
 * cannot print the wrong one after somebody leaves.
 *
 * `publishedAt` CAN BE NULL on the wire, and a row with no date still has to
 * draw: it names the version and says who, which is the part an operator is
 * looking for.
 */
export function versionRow(
  version: WireFrozenVersion,
  hasUnpublishedChanges: boolean
): VersionRow {
  const by = version.publishedBy ?? "somebody no longer on the team"

  /*
   * ON THE LAGOS CLOCK, not the reader's. Console dates are pinned day-first
   * in WAT (bundle 63 ruling 8) and a guard enforces it across every file the
   * console imports. It matters more here than on most surfaces: an operator
   * in another zone reading "Published 14 Jan" for a version frozen at 00:30
   * Lagos time on the 15th is reading a different day from the school, about
   * a document whose whole value is that both sides agree what it says.
   *
   * `dayYearWat` answers "" for an instant it cannot read, which is the same
   * case as no date at all — so both fall to the undated line rather than
   * printing "Published  · A. Rivera".
   */
  const day =
    version.publishedAt === null ? "" : dayYearWat(version.publishedAt)
  const when = day === "" ? `Published · ${by}` : `Published ${day} · ${by}`

  const feesOn = `${version.feesOn} ${version.feesOn === 1 ? "fee" : "fees"} on`

  return {
    n: `v${version.version}`,
    isLive: version.isLive,
    when,
    // The live row says so when the draft has moved past it — the one place
    // the Versions card admits that what is published is not what is on screen.
    sub:
      version.isLive && hasUnpublishedChanges
        ? `${feesOn} · draft has unpublished changes`
        : feesOn,
    copyOn: !version.isLive || hasUnpublishedChanges,
  }
}

/* ───────────────────────── B165 §9 and §11, drawn copy ───────────────────── */

/**
 * The remove confirm — `Fee Contract Setup.dc.html:402`, verbatim.
 *
 * B165 §9 settles the Undo question: "Confirm before remove, no Undo." The
 * drawn mechanism is NOT a dialog — `removeFee()` sets `rmPend` and calls
 * `say()`, which puts this sentence in the bottom-centre toast with a red
 * **Remove** beside it and clears both after 6000ms (`:408`). Two presses,
 * and the second one is in the toast.
 *
 * CURLY DOUBLE QUOTES AROUND THE NAME and a STRAIGHT apostrophe in "can't",
 * which is what the canvas types. It lives here rather than in the component
 * because a raw apostrophe in JSX text is forbidden across these modules —
 * the canvases use straight ones and `&rsquo;` would render the wrong glyph,
 * so the copy is a string and never markup.
 *
 * WHY A TOAST AND NOT `useConfirm()`: the accounts card next door uses the
 * console's confirm DIALOG, because B134 §1 drew one there. B165 §9 draws a
 * toast here, and says it closes after 6 s — which a dialog does not do. Two
 * remove flows on one pane with two mechanisms is Design's to reconcile if
 * they want to; this lifts what is drawn for THIS control.
 */
export function removeFeeConfirm(name: string): string {
  return `Remove “${name}”? This can't be undone.`
}

/** After the second press — `Fee Contract Setup.dc.html:406`, verbatim. */
export function removedFeeNotice(name: string): string {
  return `“${name}” removed`
}

/** The red verb in the toast — `undoL`, `Fee Contract Setup.dc.html:610`. */
export const REMOVE_FEE_CONFIRM_VERB = "Remove"

/** `say()`'s own timeout — `Fee Contract Setup.dc.html:408`. */
export const REMOVE_FEE_CONFIRM_MS = 6000

/**
 * The empty fee list — B165 §11.
 *
 * "Authored, keep it" was the ruling, and it added the second clause the
 * shipped sentence did not have. The canvas draws no empty arm for this list
 * at all (`Fee Contract Setup.dc.html:78-95` is the `sc-for` with no `sc-if`
 * beside it), so the ruling IS the drawing here — which is why this is copy
 * and not a lift from markup.
 */
export const NO_FEES_YET =
  "No fees on this contract yet. Add one with + Add another fee."
