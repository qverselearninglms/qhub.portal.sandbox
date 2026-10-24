import {
  BURSARY_CATEGORY_LABELS,
  BURSARY_TICKET_CATEGORIES,
  TICKET_CATEGORIES,
} from "@/modules/tickets/types"

/**
 * WHAT A BURSARY OFFICER RAISES, AND HOW IT IS LABELLED — B126 §7.
 *
 * "Bursary sees and raises tickets in categories Billing · Payments ·
 * Instalments · Other. ✓ Drawn: the bursary's New ticket form shows category
 * chips, and the subject is prefixed '[Category]'."
 *
 * Pure, and separate from the dialog, so the prefixing rule can be asserted
 * without mounting a form — the rule has edges (a subject already prefixed, a
 * category whose label differs from its value) and a render test is the wrong
 * place to find them.
 */

export type BursaryCategory = (typeof BURSARY_TICKET_CATEGORIES)[number]

/** The chips, in B126's order, each with the word it shows. */
export function bursaryChips(): Array<{
  value: BursaryCategory
  label: string
}> {
  return BURSARY_TICKET_CATEGORIES.map((value) => ({
    value,
    label: BURSARY_CATEGORY_LABELS[value],
  }))
}

/**
 * Whether this reader gets chips or the full select.
 *
 * The bursary's four are a SUBSET of what support accepts, and the narrowing
 * is for them alone: an administrator raising a ticket about an integration
 * still needs INTEGRATION, which is not on the bursary's list. So the chips
 * replace the select rather than the category field, and only for a bursary.
 */
export function raisesWithChips(role: string | null): boolean {
  return role === "bursary"
}

/**
 * The subject, prefixed with its category — B126 §7's "[Category]".
 *
 * THE LABEL, NOT THE STORED VALUE: "[Other]" and not "[GENERAL]", because the
 * prefix is read by a human in a queue beside tickets from every other school
 * and GENERAL is a word this product does not otherwise say out loud.
 *
 * IDEMPOTENT. A subject that already carries its prefix is left alone, so a
 * draft edited twice — or a retry after a failed submit, which this form does
 * by keeping its values — does not accumulate "[Billing] [Billing] …". Tested,
 * because "submit, fail, submit again" is the ordinary path through a form
 * whose first attempt was refused.
 *
 * The prefix is matched case-sensitively on the exact label and only at the
 * START: a subject that merely MENTIONS a category ("[Billing] query about
 * instalments") keeps its own words.
 */
export function prefixedSubject(
  subject: string,
  category: BursaryCategory
): string {
  const label = BURSARY_CATEGORY_LABELS[category]
  const prefix = `[${label}]`
  const trimmed = subject.trim()

  if (trimmed.startsWith(prefix)) {
    return trimmed
  }

  /*
   * A subject carrying a DIFFERENT category's prefix is re-prefixed rather
   * than stacked — the officer changed the chip after typing, and the old
   * prefix is now wrong. Checked against every label, not just this one,
   * because the wrong prefix is worse than none: it files the ticket under a
   * category the body contradicts.
   */
  for (const other of BURSARY_TICKET_CATEGORIES) {
    const stale = `[${BURSARY_CATEGORY_LABELS[other]}]`

    if (trimmed.startsWith(stale)) {
      return `${prefix} ${trimmed.slice(stale.length).trim()}`
    }
  }

  return trimmed === "" ? prefix : `${prefix} ${trimmed}`
}

/**
 * The category a bursary form starts on.
 *
 * BILLING, which B126 lists first and is the bursary's own rail landing — not
 * GENERAL, which is where the shared form starts and would make "Other" the
 * default for the one role whose tickets are never other.
 */
export const BURSARY_DEFAULT_CATEGORY: BursaryCategory = "BILLING"

/** Pinned so the subset cannot silently drift from what support accepts. */
export function everyChipIsAcceptedBySupport(): boolean {
  return bursaryChips().every(({ value }) =>
    (TICKET_CATEGORIES as readonly string[]).includes(value)
  )
}
