/**
 * WHAT TO CALL A SCHOOL ON THE GO-LIVE CARD — B207 ask 11, both halves.
 *
 * ===================================================================
 * THE DEFECT
 * ===================================================================
 * `institution.shortName` is never null, because the server resolves it:
 * stored short name, else the capitals of the institution's name, else the
 * name cut to twenty characters. That last-resort resolution is why the field
 * cannot be trusted on its own — "Kaduna State University" resolves to KSU
 * and the institution is KASU. No rule reaches one from the other, which is
 * why a human has to say so, and why the API records WHO said it and WHEN.
 *
 * Until `shortNameConfirmed` existed the console could not tell a confirmed
 * name from an invented one, so it printed invented initials in the same
 * voice it uses for a real name — including "Mark KSU live" and the
 * aria-label of the dialog that hands a school's registry over.
 *
 * ===================================================================
 * `=== true`, NOT A TRUTHY CHECK
 * ===================================================================
 * The field is `.optional()` because nothing parses the institution schema at
 * runtime — the read is an unchecked `apiClient.get<Institution>` cast — so a
 * console deployed ahead of the API receives `undefined` here. Both `false`
 * and `undefined` have to mean the same thing, and an explicit `=== true`
 * makes that a decision rather than a coincidence of JavaScript's falsiness.
 *
 * THE FAIL-SAFE DIRECTION IS THE FULL NAME. It is never wrong, only longer.
 * Defaulting the other way would show an operator a name nobody chose,
 * precisely in the states where the console knows least.
 */
export function goLiveSchoolName(institution: {
  name: string
  shortName: string
  shortNameConfirmed?: boolean | null
}): string {
  return institution.shortNameConfirmed === true
    ? institution.shortName
    : institution.name
}
