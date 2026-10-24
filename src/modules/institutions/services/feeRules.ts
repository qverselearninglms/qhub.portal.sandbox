import apiClient from "@/lib/clients/apiClient"

import { feeContractPath } from "@/modules/institutions/services/feeContract"

/**
 * ONE FEE'S RULE LADDER, from the console.
 *
 * A fee's price can vary by student, and the ladder is what varies it: rules
 * are checked top to bottom and THE FIRST MATCH SETS THE PRICE. So the order
 * is data, not presentation — two ladders holding the same rules in a
 * different order charge different prices.
 *
 * ===================================================================
 * TWO UNITS FOR "THE PRICE" IN ONE EDITOR. READ THIS BEFORE WIRING A FIELD.
 * ===================================================================
 * A rule's amount is written as `amountMinor` — KOBO, an integer.
 * A fee's own amount is written as `amount` — NAIRA, possibly fractional.
 *
 * Same card, same operator, same mental model, two different units going out.
 * It is not a wire inconsistency to tidy up: the two fields have different
 * validation on the API (`amountMinor` is `integer|min:0`, `amount` is
 * `numeric|min:0`) and different columns behind them. Sending naira to
 * `amountMinor` prices a cohort at a hundredth of the intended rate and
 * nothing refuses it, because 15000 is a perfectly valid integer.
 *
 * ===================================================================
 * WHY THIS IS A SEPARATE READ FROM THE CONTRACT CARD
 * ===================================================================
 * The card already serves every rule's dimension, value and amount — but its
 * rule projection carries NO id, because it is the FROZEN contract shape and
 * two snapshots of an unchanged fee set must serialise identically. So nothing
 * there can address a rule. This read adds the ids and the per-dimension value
 * vocabulary; it adds no new commercial fact, which is why it sits behind
 * `contracts.read` while the writes need `contracts.manage`.
 */

const AUTH = { access_token: true } as const

export type WireRule = {
  id: number
  /** 1-based and contiguous. The server renumbers after a remove or a move. */
  position: number
  dimension: string
  /** The drawn name — "State of origin", not "state". */
  dimensionLabel: string
  value: string
  /** KOBO. See the unit note above. */
  amountMinor: number
}

/**
 * A dimension a rule may be written on, with the values it may take.
 *
 * `allowed` EMPTY IS A REAL ANSWER, not a loading state: this school has
 * nothing to key a rule on, so no rule on it could match anybody. A freshly
 * provisioned school has no levels, no programmes and no faculties — only
 * `state` can carry a rule until its academic structure is set up — so the
 * editor must draw that state rather than offer an empty select.
 *
 * `derived` is true only for `state`, whose buckets are computed per student
 * from the school's own indigene state. Its two fixed buckets ship; the
 * indigene one is composed, not chosen.
 */
export type WireRuleDimension = {
  dimension: string
  label: string
  allowed: string[]
  derived: boolean
}

export type WireLadder = {
  feeTypeId: number
  /** "flat" or "rules". A ladder on a flat fee is listed and charges nothing. */
  pricingMode: string
  rules: WireRule[]
  /**
   * Every rate this fee can charge — the rules' amounts together with the flat
   * one, which is what a student matching no rule pays. Reports ONLY the flat
   * amount while pricingMode is "flat", because that is then the only rate the
   * fee charges however many rules are listed.
   */
  everyRateMinor: number[]
  dimensions: WireRuleDimension[]
}

/** What `remove` and `move-up` answer: the whole ladder, because both renumber. */
export type WireLadderAfterReorder = Omit<WireLadder, "dimensions"> & {
  removed?: boolean
}

/** A rule write. Any of the three; `amountMinor` is KOBO. */
export type RuleWrite = {
  dimension?: string
  value?: string
  amountMinor?: number
}

export const feeRulesPath = (tenantId: number, feeTypeId: number) =>
  `${feeContractPath(tenantId)}/fees/${feeTypeId}/rules`

/** Keyed under the fee as well as the tenant: one ladder per fee. */
export const feeRulesKey = (tenantId: number, feeTypeId: number) =>
  ["platform-fee-rules", tenantId, feeTypeId] as const

export const feeRulesService = {
  read: async (tenantId: number, feeTypeId: number): Promise<WireLadder> =>
    (
      await apiClient.get<{ data: WireLadder }>(
        feeRulesPath(tenantId, feeTypeId),
        AUTH
      )
    ).data,

  /**
   * Add a rule. The body carries ONLY a dimension.
   *
   * The server seeds the value from the school's own catalogue and the amount
   * from the fee's own rate, so adding a rule changes nothing anybody pays
   * until it is edited. Sending a value or an amount here would be ignored —
   * the create request validates `dimension` and nothing else.
   */
  add: async (
    tenantId: number,
    feeTypeId: number,
    dimension: string
  ): Promise<WireRule> =>
    (
      await apiClient.post<{ data: WireRule }, { dimension: string }>(
        feeRulesPath(tenantId, feeTypeId),
        { dimension },
        AUTH
      )
    ).data,

  /**
   * Change a rule's dimension, value or rate.
   *
   * CHANGING THE DIMENSION RESETS THE VALUE server-side, to the school's first
   * value for the new dimension — a value carried across dimensions is from
   * the wrong vocabulary and would match nobody. So the answer is read back
   * rather than assumed.
   */
  edit: async (
    tenantId: number,
    feeTypeId: number,
    ruleId: number,
    body: RuleWrite
  ): Promise<WireRule> =>
    (
      await apiClient.patch<{ data: WireRule }, RuleWrite>(
        `${feeRulesPath(tenantId, feeTypeId)}/${ruleId}`,
        body,
        AUTH
      )
    ).data,

  /** Remove a rule. Answers the WHOLE ladder, because the server renumbers. */
  remove: async (
    tenantId: number,
    feeTypeId: number,
    ruleId: number
  ): Promise<WireLadderAfterReorder> =>
    (
      await apiClient.delete<{ data: WireLadderAfterReorder }>(
        `${feeRulesPath(tenantId, feeTypeId)}/${ruleId}`,
        AUTH
      )
    ).data,

  /**
   * Move a rule one place up. Answers the WHOLE ladder.
   *
   * UP ONLY, here and on the API: every reordering is reachable by moving the
   * row that should be higher, and a second verb would be a second way to
   * produce one state. A rule already first is refused with
   * FEE_RULE_ALREADY_FIRST, so the control is hidden on row 1 rather than left
   * to fail.
   */
  moveUp: async (
    tenantId: number,
    feeTypeId: number,
    ruleId: number
  ): Promise<WireLadderAfterReorder> =>
    (
      await apiClient.post<{ data: WireLadderAfterReorder }, undefined>(
        `${feeRulesPath(tenantId, feeTypeId)}/${ruleId}/move-up`,
        undefined,
        AUTH
      )
    ).data,
}
