/**
 * The Payments pane's "Changes" card — MI:3565-3569, sentences from
 * `gateway.js`'s `pgAudit`.
 *
 * FOUR TEMPLATES FOR SEVEN ACTIONS. The canvas writes `config`, `routeOne`,
 * `routeSplit` and `verified`. The services record three more — a settlement
 * account added, one removed, the terms set — plus a held payment marked
 * refunded, and none of those has drawn wording anywhere in the bundle. A row
 * this module cannot word answers null and the card drops it, which is the
 * shape `programme-history.ts` and `readinessRows` both settled: "a row whose
 * action has no template prints nothing rather than erroring". The four
 * missing sentences are requested, not invented.
 *
 * THE ACTOR APPEARS TWICE, AND THAT IS DRAWN. `pgAudit`'s sentences open with
 * the operator's name ("A. Rivera set …") and the drawn row puts `who · when`
 * underneath, where `who` is the same operator — the canvas builds both from
 * one `actor` (`run()` does `log.unshift({ at, who: actor, text: msg })` with
 * `msg` from `pgAudit`). The sentences are the toast text reused as the log
 * text, which is where the repetition comes from. Lifted as drawn and raised,
 * rather than quietly de-duplicated here.
 */

import {
  GATEWAY_LEGACY_NAMES,
  GATEWAY_PROVIDER_NAMES,
} from "@/modules/platform-gateway/drawn"

/** One row of the platform log, as `GET …/payment-changes` answers it. */
export type PaymentChange = {
  id: number
  action: string
  actor: string
  at: string | null
  entityId: string | null
  newValues: Record<string, unknown> | null
  oldValues: Record<string, unknown> | null
}

/**
 * A settlement account, as the settlement read answers it.
 *
 * The log carries an account's ID and never its number — the service records
 * it that way deliberately, because "an audit row is read by everybody holding
 * `audit.read`, which is a wider set than the operators who manage a school".
 * So the card joins against the read it already makes for the accounts card,
 * where the operator's grant for those digits is already checked.
 */
export type ChangeAccount = {
  id: number
  bankName: string | null
  /** Already masked on the wire; the drawn label wants its last four. */
  accountNumberMasked: string | null
  /**
   * WHO ADDED THE ACCOUNT, which the wire does not carry.
   *
   * The settlement read answers `verifiedByName` — who VERIFIED it — and
   * nothing about who added it. The canvas's sentence needs the adder, for
   * the four-eyes point it is making, and words the absent case itself:
   * "(added by another operator)". So this stays optional and that drawn
   * fallback is what ships until the read carries the adder. Raised.
   */
  addedBy?: string | null
}

/**
 * "Zenith ••••4821" — `gateway.js`'s `L4`.
 *
 * Four bullets and a space after the bank, exactly as drawn. An account the
 * card cannot find answers null, because "verified ••••" names nothing and a
 * sentence about money moving to an account the operator cannot identify is
 * worse than no sentence.
 */
export function accountLabel(
  account: ChangeAccount | undefined
): string | null {
  if (account === undefined) return null

  const bank = (account.bankName ?? "").trim()
  const digits = (account.accountNumberMasked ?? "").slice(-4)

  if (digits === "") return null

  return `${bank} ••••${digits}`.trim()
}

/** The provider's drawn name, falling back as `pgAudit` does, to "Global Pay". */
function providerFor(provider: string | null | undefined): string {
  const key = (provider ?? "").trim()

  return (
    GATEWAY_PROVIDER_NAMES[key] ?? GATEWAY_LEGACY_NAMES[key] ?? "Global Pay"
  )
}

const ACTIONS = {
  gatewaySet: "TENANT_GATEWAY_CONFIG_SET",
  routingSet: "TENANT_SETTLEMENT_ROUTING_SET",
  accountVerified: "TENANT_SETTLEMENT_ACCOUNT_VERIFIED",
} as const

/** Which actions this module has words for — the four `pgAudit` writes. */
export const WORDED_ACTIONS: readonly string[] = [
  ACTIONS.gatewaySet,
  ACTIONS.routingSet,
  ACTIONS.accountVerified,
]

/**
 * §pgAudit's sentence for one logged change, or null when it has none.
 *
 * `provider` and `accounts` come from the reads the pane already makes; a
 * sentence that needs one of them and cannot resolve it answers null rather
 * than naming a blank.
 */
export function changeSaid(
  row: PaymentChange,
  context: {
    short: string
    provider?: string | null
    accounts?: readonly ChangeAccount[]
  }
): string | null {
  const { short } = context
  const find = (id: unknown): ChangeAccount | undefined =>
    context.accounts?.find((a) => String(a.id) === String(id))

  if (row.action === ACTIONS.gatewaySet) {
    const key = (row.newValues?.key ?? row.oldValues?.key ?? row.entityId) as
      | string
      | null
      | undefined

    if (key === null || key === undefined || key === "") return null

    /*
     * CLEARED IS READ OFF THE VALUE THE SERVICE WROTE. A removal records
     * `['key' => …, 'value' => '[cleared]']` on `oldValues`, which is the only
     * statement of which of the two happened — the row carries no verb.
     */
    const cleared =
      row.newValues === null ||
      row.newValues.value === "[cleared]" ||
      row.oldValues?.value === "[cleared]"

    return `${row.actor}${cleared ? " removed " : " set "}${providerFor(
      context.provider
    )}'s ${key} for ${short}.`
  }

  if (row.action === ACTIONS.routingSet) {
    const category = (row.newValues?.category ?? row.entityId) as
      | string
      | null
      | undefined
    const routes = row.newValues?.routes

    if (!category || !Array.isArray(routes) || routes.length === 0) return null

    const parts = routes.map((r) => {
      const at = r as { accountId?: unknown; percent?: unknown }

      return {
        pct: Number(at.percent ?? 0),
        label: accountLabel(find(at.accountId)),
      }
    })

    if (parts.some((p) => p.label === null)) return null

    // ONE ACCOUNT AND A SPLIT ARE TWO SENTENCES, as drawn.
    if (parts.length === 1) {
      return `${row.actor} routed ${short}'s ${category} fees to ${parts[0]!.label}.`
    }

    const split = parts.map((p) => `${p.pct}% to ${p.label}`).join(", ")

    return `${row.actor} split ${short}'s ${category} fees: ${split}.`
  }

  if (row.action === ACTIONS.accountVerified) {
    const account = find(row.entityId)
    const label = accountLabel(account)

    if (label === null) return null

    // "another operator" is the canvas's own fallback for an account whose
    // adder is not recorded — the four-eyes rule is the point of the clause,
    // so it says somebody else did rather than dropping the parenthesis.
    const by = (account?.addedBy ?? "").trim()

    return `${row.actor} verified ${label} for ${short} (added by ${
      by === "" ? "another operator" : by
    }).`
  }

  return null
}
