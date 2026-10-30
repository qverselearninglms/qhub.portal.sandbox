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
