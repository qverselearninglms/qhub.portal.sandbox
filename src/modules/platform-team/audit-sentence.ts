/**
 * What a fleet audit row SAYS — B144 §G3.
 *
 * §G3 words five actions and a fallback. Two of the five, and the operand the
 * third needs, are not on this table's wire, so this composes the three that
 * are and leaves the others at the sentence they already ship. Each one says
 * below which case it is, because "unchanged" and "blocked" look identical
 * from the screen.
 *
 * §G3's fallback is a SHAPE, not a string: "Recorded `{event}`, with the event
 * name in mono". A composer that returned a string could not carry the mono,
 * so the fallback is returned as its own kind and the row draws it. That is
 * also why the humanising the table used to do is gone: §G3 asks for the
 * machine name itself, not a readable version of it.
 */

/** A row's sentence, in the form the row has to draw it. */
export type AuditSentence =
  /** One sentence, drawn as it stands. */
  | { kind: "said"; text: string }
  /** §G3's fallback: the word, then `event` in mono. */
  | { kind: "recorded"; event: string }

/** §G3's fallback, up to the machine name the row sets in mono. */
export const AUDIT_RECORDED = "Recorded"

/**
 * The actions §G3 words and this table can fill, and the ones it cannot.
 *
 * `institution` is the school the row is about — `tenants.name` on the wire
 * (`PlatformTeamController`, `t.name as institution`), which is the DISPLAY
 * name. §G3 asks for `{short}`, and the estate's shipped convention is that
 * `{short}` falls back to the display name because `tenants.short_name` is
 * nullable and was unwritten for most of this estate's life. So these
 * sentences are always drawing the fallback, never the short name itself,
 * even for a school that has one: the audit reads do not select the column.
 * Adding it is an API change of its own, not a copy decision, and until it
 * lands the fallback is the honest reading rather than a wrong name.
 *
 * A row with NO school keeps the noun phrase it already shipped. §G3's
 * sentences are built around naming one, and "Started provisioning" with
 * nothing after it is a fragment, so the rule is the estate's own: withhold
 * what would be false rather than invent wording. The join is a LEFT join on
 * `target_tenant_id`, so null is reachable in the type even though every
 * provisioning event is logged against a tenant.
 */
export function auditSentence(
  action: string,
  institution: string | null
): AuditSentence {
  const short =
    institution === null || institution.trim() === ""
      ? null
      : institution.trim()

  switch (action) {
    /*
     * The acronym, not "Mfa policy scan" — MI:5240 and MI:5100 both write it
     * as MFA. §G3 does not word this action, so it keeps the sentence the
     * canvas gave it.
     *
     * The drawn row carries the finding as well ("MFA policy scan — 2 admin
     * accounts flagged without MFA"). The count is in the row's new_values,
     * which neither audit read serves, so the clause is still left off rather
     * than written with a number this table does not have.
     */
    case "MFA_POLICY_SCAN":
      return { kind: "said", text: "MFA policy scan" }

    // §G3: "Started provisioning {short}" · "Finished provisioning {short}".
    // These two the table can fill, so they no longer leave the institution
    // to its own column — the ruling asks the sentence to name it.
    case "TENANT_PROVISIONING_STARTED":
      return {
        kind: "said",
        text:
          short === null
            ? "Provisioning started"
            : `Started provisioning ${short}`,
      }
    case "TENANT_PROVISIONED":
      return {
        kind: "said",
        text:
          short === null
            ? "Provisioning completed"
            : `Finished provisioning ${short}`,
      }

    /*
     * NOT WORDED BY §G3, and left as it was. The ruling words three of the
     * four provisioning events and not the failure.
     */
    case "TENANT_PROVISIONING_FAILED":
      return { kind: "said", text: "Provisioning failed" }

    /*
     * §G3 asks for "Invited {email} as {short}'s admin". BLOCKED, and not
     * merely for a missing field: the writer leaves the address out on
     * purpose and says so — "The address it was sent to is not here — the
     * institution record names its primary admin, and SafeFailure::secretsIn
     * holds the address to be one of this path's three secrets"
     * (TenantProvisioningService). §G3's sentence would print into the fleet
     * audit an address that path classifies as a secret, so it is raised
     * rather than built.
     */
    case "TENANT_PRIMARY_ADMIN_INVITED":
      return { kind: "said", text: "Invited the primary admin" }

    /*
     * §G3 asks for "Revoked the invitation to {email}". The address IS
     * recorded — PlatformTeamController writes `newValues: ['email' => ...]`
     * — but `new_values` is not on either audit read's select list, so the
     * wire does not carry it. Exposing the whole column to fill one sentence
     * would publish every other action's payload with it; a targeted field is
     * an API change of its own.
     *
     * "Revoke" is the control's own label on the console People row (D-28),
     * in the drawn active past tense here.
     */
    case "PLATFORM_INVITE_REVOKED":
      return { kind: "said", text: "Revoked a platform invitation" }

    /*
     * §G3 asks for "Stored {secret label} for {short}". There is no secret
     * LABEL anywhere in either repo: the row's `entityId` is the raw setting
     * key (`credo_secret_key` and the rest, D-22), which the row already
     * prints after the sentence, and no key→words map exists to turn it into
     * one. The label set is Design's to supply.
     */
    case "TENANT_SECRET_SET":
      return { kind: "said", text: "Stored a tenant secret" }

    /*
     * §G3's machine-name fallback. The raw action, for the row to set in
     * mono — NOT humanised. This table used to answer
     * TENANT_DATA_EXPORT → "Tenant data export", which reads like a sentence
     * somebody wrote and is in fact a string substitution; §G3 makes the
     * machine name visibly a machine name instead.
     */
    default:
      return { kind: "recorded", event: action }
  }
}

/** A category chip's two colours, as a row has to draw them. */
export type AuditCategoryTone = { color: string; background: string }

/**
 * The tone a category chip is DRAWN in, for every surface that draws one.
 *
 * ===================================================================
 * WHY THIS IS SHARED, AND WHY IT WAS WRONG IN TWO PLACES AT ONCE
 * ===================================================================
 * This table existed twice, byte-identical: `PlatformAuditPanel.tsx:1092`
 * (the fleet log) and `AuditTab.tsx:468` (the institution drawer), whose
 * comment read "as the fleet log already draws it". That comment was
 * accurate and it was the bug — the drawer copied the fleet log, and the
 * fleet log had never matched the canvas. Two surfaces agreed with each
 * other and both disagreed with the drawing, which is the failure mode a
 * second copy always produces eventually. One composer, so the next surface
 * that draws a chip cannot inherit a third variant.
 *
 * ===================================================================
 * COUNTED ACROSS THE CANVAS, NOT READ OFF ONE FIXTURE
 * ===================================================================
 * The tones below come from every `cat:`/`tone:`/`bg:` triple in
 * `b170/Marketing Intelligence.dc.html`, tallied, so each is the drawing's
 * settled answer rather than one row's. Instance counts are given because
 * they are the evidence:
 *
 *   Security  --neg      / --neg-bg    ×6   (already shipped correctly)
 *   Data      --accent   / --good-bg   ×5   (shipped --warn/--warn-bg)
 *   Access    --series2  / --warn-bg   ×4   (shipped --accent/--accent-soft)
 *   Sync      --warn     / --warn-bg   ×4   (shipped the neutral default)
 *   Billing   --txt3     / --panel     ×3   (the default — correct already)
 *
 * Three were wrong, and those three cover every row actually present on the
 * sandbox estate, which is why the table read as unchanged after a deploy.
 *
 * ===================================================================
 * PLATFORM IS DELIBERATELY NOT HERE
 * ===================================================================
 * It is the one category the canvas does not answer once: its seven drawn
 * instances carry THREE different pairs — `--txt3`/`--panel` ×3,
 * `--neg`/`--neg-bg` ×2, `--warn`/`--warn-bg` ×2. That could be a severity
 * rule the other categories do not have, or it could be drift; the canvas
 * does not say, and the row text each pair sits beside could not be matched
 * to its chip reliably enough to induce a rule.
 *
 * So Platform falls to the default, which is also its most-drawn pair, and
 * the question goes to Design rather than being settled here by picking the
 * majority and calling it a lift. Guessing a severity rule would invent a
 * treatment; taking the majority silently would hide a real one.
 *
 * BILLING ALSO FALLS TO THE DEFAULT, and that is a match rather than an
 * omission — `--txt3`/`--panel` is exactly what the canvas draws for it. It
 * has no case of its own only because adding one would change nothing.
 */
export function auditCategoryTone(category: string): AuditCategoryTone {
  switch (category) {
    case "Security":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    case "Data":
      return { color: "var(--accent)", background: "var(--good-bg)" }
    case "Access":
      return { color: "var(--series2)", background: "var(--warn-bg)" }
    case "Sync":
      return { color: "var(--warn)", background: "var(--warn-bg)" }
    default:
      return { color: "var(--txt3)", background: "var(--panel)" }
  }
}

/**
 * The event name as B171 §12 says an audit row must show it.
 *
 * ===================================================================
 * RAW VERBS IN CAPITALS ARE NEVER SHOWN
 * ===================================================================
 * B144 §G3 gave the no-sentence fallback as a SHAPE — "Recorded `{event}`,
 * with the event name in mono" — and `{event}` was the machine verb itself,
 * on the reasoning that §G3 "asks for the machine name, not a readable
 * version of it". That shipped `Recorded TENANT_DEPARTMENT_CREATED` down a
 * school's own audit log.
 *
 * B171 §12 settles it: "a row the server doesn't send a sentence for reads
 * 'Recorded {event}', for example 'Recorded login'. The same wording serves
 * the school, since it can see this log too. **Raw verbs in capitals are
 * never shown.**"
 *
 * So the SHAPE is unchanged and its CONTENT is readable: underscores become
 * spaces and the whole thing lowercases, which turns `LOGIN` into "login" —
 * the ruling's own worked example — and `TENANT_DEPARTMENT_CREATED` into
 * "tenant department created".
 *
 * LOWERCASE AND NOT SENTENCE CASE, because the event is the OBJECT of
 * "Recorded" rather than the start of a sentence: "Recorded login", not
 * "Recorded Login". §12's example is written that way and it is the only
 * casing it gives.
 *
 * TOTAL, AND NEVER EMPTY. An action that arrives blank would otherwise render
 * as the bare word "Recorded", which reads as a truncated sentence rather
 * than as a row nobody worded. The em dash is what every other surface in
 * this console draws for a value it does not have.
 */
export function recordedEvent(action: string | null | undefined): string {
  return readableName(action)
}

/**
 * A machine name as a reader's words — the one humaniser, used for the verb
 * and for the entity beside it.
 *
 * TWO SHAPES REACH THIS, which is why it is not a `replace(/_/g, " ")`.
 * Actions arrive SCREAMING_SNAKE (`TENANT_DEPARTMENT_CREATED`, `LOGIN`) and
 * entity types arrive PascalCase (`FeeType`, `Setting`, `Student`). B172 §1
 * gives one rule for both — "in sentence case, with underscores turned to
 * spaces" — and its worked example is "Recorded create · fee type", so
 * `FeeType` has to become "fee type" and not "feetype".
 *
 * Splitting on the lower→upper boundary as well as on underscores handles
 * both, and does nothing to a name that is already one word or already
 * snake: `LOGIN` has no such boundary and stays "login".
 */
export function readableName(value: string | null | undefined): string {
  const readable = (value ?? "")
    .replace(/_/g, " ")
    // `FeeType` → `Fee Type`, leaving `FEE_TYPE` and `LOGIN` untouched.
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()

  return readable === "" ? "—" : readable
}

/**
 * The institution audit table's ACTION cell — B172 §1, in full.
 *
 * "Recorded {event}", then " · {entity}" where the row names one. For
 * example "Recorded create · fee type".
 *
 * NO `entityId`, and that is the half worth stating: §1 says "Database ids
 * aren't shown to a registrar. The fleet log keeps its own §G3 suffix for
 * Qverse staff." So this composer is the SCHOOL-FACING one and the fleet
 * panel keeps its own — two readers, two suffixes, one verb rule.
 *
 * NO MONO EITHER, on this surface: "On this per-institution log the school
 * reads it too, so no mono and no capitals." The cell draws in the body face,
 * which is also what the canvas writes for it.
 *
 * ===================================================================
 * B183 ITEM 13 — THE SUFFIX DROPS WHEN IT ONLY REPEATS THE VERB
 * ===================================================================
 * "Ruled as copy, so it is ours, not an engineering rule: drop ` · {entity}`
 * when the entity names the same thing as the verb. SUPPORT_SESSION reads
 * **"Recorded support session"**."
 *
 * IMPLEMENTED AS STRICT EQUALITY OF THE READABLE FORMS, not as containment,
 * and the choice is load-bearing rather than stylistic. The two readings of
 * "names the same thing" are not close in blast radius, measured over the
 * audit call sites in the API rather than guessed:
 *
 *   214 literal (action, entityType) pairs resolve in `app/`. Under EQUALITY
 *   exactly ONE collides — `SUPPORT_SESSION` / `SupportSession`, the pair the
 *   ruling names. Under CONTAINMENT a further 64 fire, among them
 *   `PAYMENT_VERIFY` / `Payment` and `PLATFORM_ROLE_UPDATED` / `PlatformRole`.
 *
 * Containment is arguably the better copy and is NOT what shipped, because it
 * also strips the entity from rows where it is not redundant at all — a
 * `TENANT_ROLES_VIEWED` on `Role` and a `TENANT_COURSES_IMPORTED` on `Course`
 * lose the only word saying what was viewed or imported. Widening this to
 * containment is a copy decision and belongs to Design, so it is asked rather
 * than assumed; the equality rule is the one whose blast radius can be bounded
 * and pinned by a test.
 *
 * COMPARED AGAINST `recordedEvent(action)`, NOT against the raw action, so the
 * guard tracks the words the line actually renders. If the verb's humanising
 * ever stops being `readableName`, the comparison follows the rendered verb
 * instead of silently going stale against the wire value.
 *
 * A COUPLING TO CARRY: `DEFERRED_BACKLOG.md` §1 holds the bare
 * `SUPPORT_SESSION` writer as a deliberate two-repo deferral, and one of its
 * options is to emit a variant instead. `SUPPORT_SESSION_WRITE_BLOCKED` is a
 * PREFIX of this pair, not an equality, so the day that writer changes this
 * rule has no row left to fire on. The test below pins the variant keeping its
 * suffix, so that change reddens here visibly rather than quietly neutering
 * the rule.
 */
export function auditActionLine(
  action: string | null | undefined,
  entityType?: string | null
): string {
  const line = recordedLine(action)
  const entity = (entityType ?? "").trim()

  if (entity === "" || readableName(entity) === recordedEvent(action)) {
    return line
  }

  return `${line} · ${readableName(entity)}`
}

/** The whole fallback line, for a surface that draws it as one string. */
export function recordedLine(action: string | null | undefined): string {
  return `${AUDIT_RECORDED} ${recordedEvent(action)}`
}
