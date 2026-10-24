import type {
  WireFeeScope,
  WireScopeNames,
} from "@/modules/institutions/services/feeContract"

/**
 * "APPLIES TO" — a fee row's scope, in words.
 *
 * The API freezes the five scope columns as RAW STORED VALUES and serves the
 * id→name tables separately, so resolving them is this module's job. That
 * division is deliberate on the API's side: resolving names inside the
 * publisher's transaction would need the catalogue in the one place a long
 * transaction holds a lock other publishes are waiting on.
 *
 * WHY THIS MATTERS AT ALL: the canvas's §0 says rows of one fee "share its key
 * and differ only here", so the scope is the only thing that tells two
 * registration rows apart. A row drawn without it reads as a duplicate.
 */

/**
 * One dimension's name, or the raw value when nothing resolves it.
 *
 * FALLS BACK RATHER THAN HIDING. A programme that has since been deleted
 * leaves an id the tables no longer carry, and `studentType` has no table at
 * all — it is a free dimension whose stored string IS its name, which is why
 * the API serves an empty map for it rather than omitting it. Printing the raw
 * value is honest; dropping the dimension would silently widen the row's
 * apparent scope to "all students".
 */
export function scopeName(
  table: Record<string, string> | undefined,
  value: string | number | null
): string | null {
  if (value === null || value === "") return null

  const key = String(value)

  return table?.[key] ?? key
}

/**
 * The scope's parts, in the canvas's drawn order — programme, type, level,
 * session, student type (`scopeLabel`, `Fee Contract Setup.dc.html:371`).
 */
export function scopeParts(
  scope: WireFeeScope,
  scopes: WireScopeNames
): string[] {
  return [
    scopeName(scopes.program, scope.programId),
    scopeName(scopes.programCategory, scope.programCategory),
    scopeName(scopes.level, scope.levelId),
    scopeName(scopes.session, scope.sessionId),
    scopeName(scopes.studentType, scope.studentType),
  ].filter((part): part is string => part !== null)
}

/** What the canvas calls an unscoped row. */
export const ALL_STUDENTS = "all students"

/**
 * The scope as one drawn string.
 *
 * "all students" WHEN NOTHING IS SET, which is the canvas's own wording for a
 * row with no filter. It is not "none" and not blank: a fee with no scope
 * bills everybody, and either of those would read as a fee that bills nobody.
 */
export function scopeLabel(
  scope: WireFeeScope,
  scopes: WireScopeNames
): string {
  const parts = scopeParts(scope, scopes)

  return parts.length === 0 ? ALL_STUDENTS : parts.join(" · ")
}

/**
 * Whether a row is scoped at all.
 *
 * Asked separately from `scopeLabel` because the fee-list row uses it to
 * choose between "Applies to {scope}" and "Standard · {kind}" — comparing the
 * label against the "all students" literal works and ties two call sites to a
 * string, which is how one of them ends up checking the wrong casing.
 */
export function isScoped(scope: WireFeeScope): boolean {
  return (
    scope.programId !== null ||
    scope.programCategory !== null ||
    scope.levelId !== null ||
    scope.sessionId !== null ||
    (scope.studentType !== null && scope.studentType !== "")
  )
}
