import { errorMessage, errorStatus } from "@/lib/api-error"
import { formatExact } from "@/modules/portal/data/billing"
import type {
  WireFeeSchedule,
  WireScheduleFee,
  WireScheduleGroup,
} from "@/services/feeScheduleApi"

/**
 * Billing → "Fee schedule · {session}", wire shape to the shape the canvas
 * draws (bundle 68, README:1574-1585; markup IP:1360-1394, state IP:3216-3243).
 *
 * The card is the institution's own prices, one group per programme type:
 * "Fees are set per programme type — a PGD student is never charged a degree
 * fee." The gap it exists to show is a fee nobody has priced, which the
 * charge path refuses as FEE_NOT_CONFIGURED rather than guessing a figure
 * (bundle 67 ruling 12), and which this file renders as the ruled sentence in
 * warn rather than as a ₦0 that would read like a decision somebody took.
 *
 * Every derivation lives here and none of it in the component, so the card's
 * money can be tested without a DOM — the split the Billing card beside it
 * already uses.
 *
 * UNITS. The wire is MINOR units (kobo) both ways; the card draws and the
 * bursar types MAJOR units (₦45,000). `toScheduleRow` divides on the way in
 * and `saveRequest` multiplies on the way out. The two are the only places
 * either happens.
 */

/**
 * The card's title, IP:1363. "2026/2027" in the drawing is fixture — the
 * session is the server's.
 *
 * An institution with no active session gets the stem alone: the separator
 * and a blank after it would state a session nobody is in.
 */
export const FEE_SCHEDULE_TITLE = "Fee schedule"

/** IP:1364, verbatim. */
export const FEE_SCHEDULE_SUB =
  "Fees are set per programme type — a PGD student is never charged a degree fee. A fee left unset refuses to charge rather than guessing."

/** IP:3233, verbatim — the amount cell of a fee nobody has priced. */
export const FEE_UNSET = "not set — refuses to charge"

/** IP:1385 / README:1574-1585 — the control, in both of its two states. */
export const FEE_EDIT = "Edit"
export const FEE_SET = "Set fee"

/** IP:1380-1382 — the inline editor. */
export const FEE_AMOUNT_PLACEHOLDER = "₦ amount"
export const FEE_SAVE = "Save"
export const FEE_CANCEL = "Cancel"

/** IP:1392, verbatim. */
export const FEE_SCHEDULE_FOOTER =
  "Changing a fee never touches invoices already issued — it applies from the next charge. Every change is logged with your name."

/**
 * The permission the read is usually gated on (AuthorizesFee::requireStaff),
 * named to a reader who may not make it — and the FALLBACK only.
 *
 * A bursar refused and shown an EMPTY schedule would read it as an
 * institution that has priced nothing — the one conclusion this card exists
 * to prevent anybody drawing by accident. Nothing is drawn for the refusal,
 * so it takes the portal's own shipped treatment for exactly this case,
 * whole: "Missing permission: {mono}" (Results.tsx:215-218).
 *
 * But GET /fees/schedule refuses for TWO reasons and this is only one of
 * them: requireStaff turns a self-scoped caller away FIRST ("You are not
 * allowed to view this data.", AuthorizesFee.php:43) and only then checks
 * fees.read (:45). An account that holds the permission and is refused for
 * the other reason must not be told it lacks one. So the card says the
 * server's own words wherever it gave any — the house rule this page applies
 * to every other refusal — and falls back to this name only when it did not.
 */
export const FEE_SCHEDULE_PERMISSION = "fees.read"

/**
 * The line a READ that failed owes the bell, when the server gave no words of
 * its own.
 *
 * Shaped on the held queue's shipped sentence for the same case one card down
 * ("That held-payments queue could not be read.", page.tsx:1553-1560), which
 * is the pattern this surface already applies to a ledger it could not load.
 */
export const FEE_SCHEDULE_READ_FAILED = "That fee schedule could not be read."

/** One drawn row: a fee, its price, and when it is charged. */
export type ScheduleFeeRow = {
  id: number
  /** The group this row was drawn in — what a write is made against. */
  typeKey: string
  name: string
  /** "₦45,000", or FEE_UNSET. */
  amount: string
  /** True when nobody has priced it: the warn cell and the "Set fee" control. */
  unset: boolean
  /** Kobo, carried for the editor to seed from. Null when unset. */
  amountMinor: number | null
  currency: string
  /**
   * False for a fee the institution deactivated.
   *
   * The amount stays — the schedule says what it WOULD charge, which is the
   * reader's only explanation for why a charge under that name refuses
   * (FeeScheduleController.php:274-277) — but the row is muted, because drawn
   * in the live colour it asserts a price this institution will not bill.
   */
  isActive: boolean
  /** "On admission" · "Each session" · "Per module" · "On enrolment". */
  when: string
  /** FEE_EDIT, or FEE_SET while the fee has no amount. */
  editLabel: string
}

export type ScheduleGroup = {
  type: string
  typeKey: string
  meta: string
  fees: ScheduleFeeRow[]
}

export type ScheduleCard = {
  /** "Fee schedule · 2026/2027", or the stem alone. */
  title: string
  /**
   * The groups, or null while the read is out — which is not an institution
   * with no programme types, and must not be drawn as one.
   */
  groups: ScheduleGroup[] | null
  /** True while the read is in flight (see useDelayed). */
  loading: boolean
  /** True when the reader may not make this read: 403. */
  refused: boolean
  /**
   * What the server said about that refusal, or null when it said nothing.
   *
   * Two different refusals reach this card (AuthorizesFee.php:43 and :45) and
   * only one of them is a missing fees.read; the card states the server's
   * sentence rather than guessing which.
   */
  refusedWords: string | null
  /** True when the read failed for any other reason. */
  failed: boolean
}

/** Which fee is being edited, and the digits typed into it so far. */
export type FeeEditor = {
  feeId: number
  typeKey: string
  /** Whole naira, digits only — the drawn filter (IP:3239). */
  draft: string
} | null

/** The body a save sends, in the endpoint's own units. */
export type FeeSaveRequest = {
  feeTypeId: number
  programCategory: string
  amountMinor: number
}

export function feeScheduleTitle(session: string | null): string {
  const named = (session ?? "").trim()

  return named === "" ? FEE_SCHEDULE_TITLE : `${FEE_SCHEDULE_TITLE} · ${named}`
}

/**
 * One row.
 *
 * `amount` is formatted with the held queue's exact-money formatter rather
 * than a second one written here: it is the same surface's money, it prints a
 * whole-naira fee exactly as the canvas does ("₦45,000"), and it does not
 * round a fee carrying kobo into a price the institution does not charge.
 *
 * `isActive` is carried, not dropped. A deactivated fee is still a row on
 * the schedule and still carries the amount it would charge; what changes is
 * that the row stops being drawn as a live price.
 *
 * `when` falls back to nothing at all rather than to a word. The column is
 * the institution's own answer to when a fee is charged, and a fee recorded
 * before that answer existed has none; writing one in would be this card
 * inventing a charge point for somebody else's fee.
 */
export function toScheduleRow(
  typeKey: string,
  fee: WireScheduleFee
): ScheduleFeeRow {
  const unset = fee.amountMinor === null

  return {
    id: fee.id,
    typeKey,
    name: fee.name,
    amount: unset ? FEE_UNSET : formatExact(fee.amountMinor ?? 0, fee.currency),
    unset,
    amountMinor: fee.amountMinor,
    currency: fee.currency,
    isActive: fee.isActive,
    when: fee.when ?? "",
    editLabel: unset ? FEE_SET : FEE_EDIT,
  }
}

/**
 * One group, in the order the server sent it.
 *
 * The order is the programme-setup wizard's own (FeeType::
 * PROGRAM_CATEGORY_ORDER), and re-sorting it here would put the fee schedule
 * in a different order from the screen that created the programmes.
 */
export function toScheduleGroup(group: WireScheduleGroup): ScheduleGroup {
  return {
    type: group.type,
    typeKey: group.typeKey,
    meta: group.meta,
    fees: group.fees.map((fee) => toScheduleRow(group.typeKey, fee)),
  }
}

/**
 * The card, from the read.
 *
 * Three answers that are not each other, in the order they have to be told
 * apart: a reader who may not make this read, a read that failed, and a read
 * still out. None of them is "this institution has set no fees", and every
 * one of them would look like it if the groups were drawn empty.
 */
export function toScheduleCard(query: {
  isPending: boolean
  isError: boolean
  error: unknown
  data?: WireFeeSchedule
}): ScheduleCard {
  const title = feeScheduleTitle(query.data?.session ?? null)

  if (errorStatus(query.error) === 403) {
    return {
      title,
      groups: null,
      loading: false,
      refused: true,
      refusedWords: refusalWords(query.error),
      failed: false,
    }
  }

  if (query.isError) {
    return {
      title,
      groups: null,
      loading: false,
      refused: false,
      refusedWords: null,
      failed: true,
    }
  }

  if (query.isPending) {
    return {
      title,
      groups: null,
      loading: true,
      refused: false,
      refusedWords: null,
      failed: false,
    }
  }

  return {
    title,
    groups: (query.data?.groups ?? []).map(toScheduleGroup),
    loading: false,
    refused: false,
    refusedWords: null,
    failed: false,
  }
}

/**
 * The words a refusal carried, or null when it carried none.
 *
 * `errorMessage` is the page's one reader of what the API actually said — the
 * typed envelope's message, then the body's top-level `message`, then a bare
 * string `error` (api-error.ts:46-96) — and every other refusal on this page
 * is routed through it. A 403 always reached the server, so nothing here can
 * fall through to a status text.
 */
export function refusalWords(error: unknown): string | null {
  const said = errorMessage(error, "")

  return said === "" ? null : said
}

/**
 * Whether the page is owed a bell line about a READ that failed.
 *
 * A read that fails and says nothing draws this card as an institution that
 * has priced nothing — the one conclusion the surface exists to prevent — and
 * unlike the held queue beside it there is no drawn empty sentence here to
 * suppress, so a 500 and a schedule with no groups in it are pixel-identical.
 * The rule beside it is the same one (page.tsx:1541-1561), and README:1633
 * states it: "Refusals name the missing permission; errors say what happens
 * next."
 *
 * A REFUSAL is not a failed read: the card names it on its own face, and
 * saying it twice would put a line in the bell for a state the reader is
 * already looking at. An EMPTY schedule is not one either — it is an answer.
 */
export function owesReadFailure(card: ScheduleCard): boolean {
  return card.failed
}

/**
 * Opening the editor on a row (IP:3240).
 *
 * The draft is seeded from the amount in WHOLE NAIRA, which is what the input
 * accepts, and empty for a fee nobody has priced — "Set fee" starts from
 * nothing rather than from a figure the bursar would have to clear first.
 *
 * A fee carrying kobo seeds at its naira part, because the drawn input is
 * digits only and cannot express the rest; the cell above it still shows the
 * exact figure. Saving therefore writes the whole naira the bursar typed and
 * can see, never a silent re-round of what was there.
 */
export function openEditor(row: ScheduleFeeRow): FeeEditor {
  return {
    feeId: row.id,
    typeKey: row.typeKey,
    draft:
      row.amountMinor === null ? "" : String(Math.trunc(row.amountMinor / 100)),
  }
}

/** The drawn filter, IP:3239: what is typed is digits or it is nothing. */
export function typeDraft(editor: FeeEditor, text: string): FeeEditor {
  if (editor === null) return null

  return { ...editor, draft: text.replace(/[^0-9]/g, "") }
}

/** Cancel (IP:3241): the editor closes and nothing is sent. */
export function closeEditor(): FeeEditor {
  return null
}

/**
 * What Save sends, or null when it sends nothing.
 *
 * MAJOR UNITS IN, MINOR UNITS OUT. The bursar typed naira and the endpoint
 * validates kobo; a draft of "50000" is ₦50,000 and goes out as 5,000,000.
 * Forwarded unmultiplied it would be ₦500.00 — a valid amount, accepted
 * silently, and a hundredth of the fee the institution meant to charge.
 *
 * An empty draft sends nothing, which is the drawn behaviour (IP:3242,
 * `if (!v3) return`) and not a way of clearing a fee: the endpoint clears one
 * with an explicit null and the card draws no control for it, so a blank
 * field is somebody who has not finished typing, never somebody asking for
 * "not set — refuses to charge".
 *
 * A draft of "0" sends nothing for the same reason and by the same drawn
 * line. A free fee and an unpriced one are different states with the same
 * empty-looking input, and this card has no drawn way to tell a reader which
 * one it just wrote.
 */
export function saveRequest(editor: FeeEditor): FeeSaveRequest | null {
  if (editor === null) return null

  const major = parseInt(editor.draft, 10)

  if (!Number.isFinite(major) || major <= 0) return null

  return {
    feeTypeId: editor.feeId,
    programCategory: editor.typeKey,
    amountMinor: major * 100,
  }
}

/**
 * What the bell says once a fee is set — IP:3242-3243, verbatim:
 * "{fee} for {type} set to {amount} — applies from the next charge · logged".
 *
 * Built from the SERVER's answer rather than from the draft that asked for
 * it: the row that came back may be a new one, split off an
 * institution-wide fee so this type carries its own price
 * (FeeScheduleService::copyFor), and the amount it reports is the amount that
 * is now on the books.
 *
 * Null when that answer carries no amount. The sentence is a figure and a
 * promise about it, and there is nothing drawn to say instead.
 */
export function feeSetNotice(
  groupType: string,
  fee: WireScheduleFee
): string | null {
  if (fee.amountMinor === null) return null

  return `${fee.name} for ${groupType} set to ${formatExact(
    fee.amountMinor,
    fee.currency
  )} — applies from the next charge · logged`
}

/**
 * Which group a saved row belongs to, by the key the write was made against.
 *
 * The notice names the group in the words the card draws it in ("Degree
 * (Undergraduate)"), and the answer carries only the key ("DEGREE"); the key
 * is looked up in the groups that are on screen rather than prettified here,
 * so the sentence names the group the bursar was looking at. Falls back to
 * the key itself, which is true, when the card no longer holds it.
 */
export function groupLabel(
  groups: ScheduleGroup[] | null,
  typeKey: string
): string {
  return (
    (groups ?? []).find((group) => group.typeKey === typeKey)?.type ?? typeKey
  )
}
