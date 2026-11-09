import apiClient from "@/lib/clients/apiClient"

/**
 * ONE INSTITUTION'S FEE CONTRACT, as the drawer's Fees & contract tab works it.
 *
 * WHO AUTHORS A CONTRACT. Qverse's onboarding staff, not the school — B93
 * ruling 9 puts the whole surface on platform permissions, and the API records
 * the same decision: "a school setting its own commission would be a school
 * deciding what it owes." The tenant-host fee endpoints serve these fields
 * read-only for exactly that reason, and they refuse every write to
 * Qverse-owned revenue with "raise a ticket on Support to have it changed."
 * This console is who answers that ticket.
 *
 * `contracts.read` SERVES THE CARD; `contracts.manage` AUTHORS THE DRAFT;
 * `contracts.publish` FREEZES A VERSION. Three grants, because editing a draft
 * and freezing a version an invoice will name for ever are different acts.
 *
 * AMOUNTS ARE MINOR UNITS THROUGHOUT — kobo for NGN — and commission is BASIS
 * POINTS, where ten percent is 1000 and not 10. Both are the API's units and
 * neither is the canvas's: the canvas seeds `commission: 10` for ten percent
 * and writes rule amounts in naira. Formatting is this client's job; a float
 * on the wire is a rounding error waiting to be argued about with a school.
 */

const AUTH = { access_token: true } as const

/** First-match, so POSITION IS DATA and the list order is never re-sorted. */
export type WireFeeRule = {
  position: number
  dimension: string
  value: string
  amountMinor: number
}

/** B95 ruling 1's own shape and spelling — snake_case here and nowhere else. */
export type WireFeeLateTerms = {
  on: boolean
  graceDays: number
  mode: string
  value: number
  capMinor: number
  waivable: boolean
}

/**
 * WHICH STUDENTS A ROW BILLS — the canvas's §0 "Applies to".
 *
 * RAW STORED VALUES, resolved through `WireScopeNames`. The API freezes the
 * ids as the columns hold them rather than resolving names inside the
 * publisher's transaction, so the pane does the lookup and falls back to the
 * raw value when a map has no entry — which is what a deleted programme leaves
 * behind, and what `studentType` always needs since it has no table.
 *
 * Every key is sent unconditionally, nulls included: two snapshots of an
 * unchanged fee set must serialise identically, so a conditional key would
 * make "nothing changed since vN" report a change every time it is asked.
 */
export type WireFeeScope = {
  programId: number | null
  programCategory: string | null
  levelId: number | null
  sessionId: number | null
  studentType: string | null
}

export type WireContractFee = {
  feeTypeId: number
  appliesTo: WireFeeScope
  /**
   * One of reg/acc/tui, or null. NOT a free string: the API's saving guard
   * refuses anything else, and a family is written once and never re-pointed.
   */
  feeKey: string | null
  name: string
  category: string
  isActive: boolean
  revenueOwner: string
  qverseSplitPct: number | null
  landsWith: string | null
  destination: string
  inContract: boolean
  /** Basis points. Ten percent is 1000. */
  commissionBps: number
  raisedWhen: string | null
  cadence: string | null
  gate: string | null
  dueDays: number | null
  pricingMode: string
  amountMinor: number
  rules: WireFeeRule[]
  late: WireFeeLateTerms
  remitCadence: string
  remitApplies: boolean
  refundPolicy: string
  refundDays: number
  refundHasAWindow: boolean
  invoiceGrouping: string
  allowsWaivers: boolean
  allowsCodes: boolean
  allowsInstalments: boolean

  /**
   * The smallest first payment, in basis points — snapshot FORMAT 3.
   *
   * A CONTRACT TERM whose invoice half shipped first. `invoices.part_min_bps`
   * has been pinning the figure a student was actually told since
   * `2026_12_27_000001`, while the contract's own column was served nowhere
   * and writable through no route — so the pane could not show what the
   * school had agreed, only what a particular debt had been told.
   *
   * Always a number: `FeePartPayment::normaliseBps()` clamps it on the way
   * out as well as in, and defaults an unreadable value to 5000.
   */
  partMinBps: number
  /**
   * BOTH ARE NULL TOGETHER when a fee has no family. Not an empty string —
   * the API serves null precisely so `familyLabel ?? family` falls back
   * instead of printing nothing, which is what a blank label would do.
   */
  family: string | null
  familyLabel: string | null

  /**
   * §5b · EXTRA-YEAR STUDENTS — snapshot FORMAT 4, B174 as renumbered by
   * B175 §2.
   *
   * One of full | unit | flat | none. The API refuses anything else on the way
   * in (`FeeExtraYearPricing::normalise()` throws rather than coercing,
   * because these freeze into an immutable version) and falls back to `full`
   * on the way out for a row written before the column was guarded.
   *
   * `extraYearAmountMinor` is KOBO, like every other amount on this wire. It
   * is kept when the option changes away from the two that read it — the same
   * decision `late.capMinor` records — so a value here does not mean the
   * option in force uses it.
   *
   * `extraYearPerUnitHonoured` is FALSE FOR `unit` ALONE. B175 §3 stores the
   * per-unit option and holds the CHARGE until course approval exists, so a
   * recorded term has to be distinguishable from an enforced one by a pane
   * that cannot see which slices have shipped — the role `remitApplies`
   * plays beside `remitCadence`.
   *
   * THE NOTE IS NOT ON THE WIRE. It is copy, composed from the term and the
   * fee's name, and the frozen shape deliberately carries none: freezing a
   * sentence would pin a wording the next bundle may correct, as B175 §3 has
   * already corrected this one. `feeContractSection5b.extraYearNote()`
   * composes it, as the canvas does.
   */
  extraYear: string
  extraYearAmountMinor: number
  extraYearPerUnitHonoured: boolean
}

export type WireFrozenVersion = {
  id: number
  version: number
  publishedAt: string | null
  publishedBy: string | null
  feesOn: number
  isLive: boolean
  snapshotFormat: number
}

/**
 * The id→name tables a scope row is drawn with, keyed by STRING.
 *
 * Keyed by string because that is what a json object hands back — a map the
 * API keyed by int arrives keyed by string anyway, so a lookup written against
 * a number would miss every time.
 *
 * `studentType` IS DELIBERATELY EMPTY. It is a free dimension the pricing
 * rules carry as a plain string, so the name IS the value. It is served rather
 * than omitted so every dimension is looked up the same way and falls back to
 * the raw value — which for this one is always.
 */
export type WireScopeNames = {
  program: Record<string, string>
  level: Record<string, string>
  session: Record<string, string>
  programCategory: Record<string, string>
  studentType: Record<string, string>
}

export type WireFeeContract = {
  /** 0 when nothing has ever been published, which the pill draws as DRAFT. */
  liveVersion: number
  hasEverPublished: boolean
  draftSavedAt: string | null
  /** Newest first, which is the Versions card's drawn order. */
  versions: WireFrozenVersion[]
  checklist: {
    canPublish: boolean
    items?: unknown[]
    [key: string]: unknown
  }
  /**
   * The LIVE rows — the draft. Built by the API from the same serialiser that
   * freezes a version, so a frozen `snapshot` and this arrive in ONE shape and
   * the pane can diff them field by field.
   */
  live: { format: number; fees: WireContractFee[] }
  /** The header's DRAFT · NOT PUBLISHED. True when nothing is published yet. */
  hasUnpublishedChanges: boolean
  scopes: WireScopeNames
}

export const feeContractPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/fee-contract`

/**
 * Keyed with the tenant in the key, so two institutions cannot answer each
 * other's contract from cache — the rule the primary-admin and fee-revenue
 * reads in this module are keyed on for the same reason.
 */
export const feeContractKey = (tenantId: number) =>
  ["platform-fee-contract", tenantId] as const

/**
 * What a draft write may carry.
 *
 * PARTIAL AND PER-FEE, not a whole-set replace. A single call carrying every
 * row reads tidier and is the wrong shape: it would have to send values back
 * for rows nobody touched, and a value that has been through a display
 * round-trip is not the stored value — an amount returning as what the editor
 * rendered rather than what the column holds loses the fraction, on every
 * save, for every untouched row.
 *
 * The names are the API's INPUT names, which are not the column names and not
 * the wire's read names: `owner` writes `revenueOwner`, `waivers` writes
 * `allowsWaivers`, `trigger` writes `raisedWhen`. Reusing the read shape here
 * would send keys the request classes do not carry, and `sometimes` rules skip
 * silently rather than refusing — so the write would answer 200 and change
 * nothing.
 */
export type FeeDraftWrite = {
  name?: string
  description?: string | null
  category?: string
  /** MAJOR units on the way in — the API's `amount` rule is numeric naira. */
  amount?: number
  sessionId?: number | null
  programId?: number | null
  levelId?: number | null
  studentType?: string
  isMandatory?: boolean
  allowInstallments?: boolean
  defaultDueDate?: string | null
  isRecurring?: boolean
  /** Basis points. */
  commissionBps?: number
  owner?: string
  landsWith?: string | null
  splitPct?: number | null
  waivers?: boolean
  codes?: boolean
  trigger?: string | null

  /**
   * §7's four — `Fee Contract Setup.dc.html:259-275`.
   *
   * THE WRITE NAMES DIFFER FROM THE READ NAMES for two of them, which is this
   * type's own convention a few lines up: `waivers` writes `allowsWaivers`,
   * `trigger` writes `raisedWhen`. These four happen to match, and they are
   * listed anyway rather than left to a reader to assume.
   *
   * ALL FOUR NORMALISE SERVER-SIDE. `FeeType::saving()` is the one authority
   * — `FeeRefunds::normalise()` settles the policy and its window together,
   * `FeePartPayment::normaliseBps()` the basis points,
   * `FeeInvoiceGrouping::normalise()` the grouping — so this surface sends
   * what was pressed and shows what comes back.
   */
  refundPolicy?: string
  refundDays?: number
  invoiceGrouping?: string
  partMinBps?: number

  /**
   * §5b's two — `Fee Contract Setup.dc.html:251-258`.
   *
   * THE WRITE NAMES MATCH THE READ NAMES, and are listed anyway rather than
   * left to a reader to assume — this type's own convention a few lines up.
   *
   * `extraYearAmountMinor` is KOBO on the way in, unlike `amount` above it,
   * which is naira. The drawn input is naira, so the editor multiplies at the
   * edge — exactly as it does for the late cap. Sending naira here would
   * price an extra year at a hundredth of what the bursar typed.
   *
   * BOTH NORMALISE SERVER-SIDE. `FeeType::saving()` is the one authority:
   * `FeeExtraYearPricing::normalise()` REFUSES an unknown option and
   * `normaliseAmountMinor()` floors the figure, so this surface sends what
   * was pressed and shows what comes back.
   */
  extraYear?: string
  extraYearAmountMinor?: number
  cadence?: string | null
  gate?: string | null
  dueDays?: number | null
  /**
   * "Same for everyone" or "Varies by student" — the canvas's §5 toggle.
   *
   * CONSOLE-ONLY. `pricing_mode` is a contract term (§5 is "how much"), so
   * B93 ruling 9 keeps it off the school's surface the way it keeps
   * `commissionBps` and the ownership columns off it — the tenant host's
   * request classes do not carry it and a test on the API asserts they do
   * not.
   *
   * It decides whether a fee's rule ladder is CONSULTED AT ALL: until the API
   * accepted this, nothing wrote the column, so every fee stayed flat and
   * pricing rules never changed what a student was charged.
   */
  pricingMode?: "flat" | "rules"
}

/** Only on create: a family is written once and never re-pointed. */
export type FeeDraftCreate = FeeDraftWrite & { feeKey?: string | null }

export const feeContractService = {
  read: async (tenantId: number): Promise<WireFeeContract> =>
    (
      await apiClient.get<{ data: WireFeeContract }>(
        feeContractPath(tenantId),
        AUTH
      )
    ).data,

  addFee: async (
    tenantId: number,
    body: FeeDraftCreate
  ): Promise<WireContractFee> =>
    (
      await apiClient.post<{ data: WireContractFee }, FeeDraftCreate>(
        `${feeContractPath(tenantId)}/fees`,
        body,
        AUTH
      )
    ).data,

  editFee: async (
    tenantId: number,
    feeTypeId: number,
    body: FeeDraftWrite
  ): Promise<WireContractFee> =>
    (
      await apiClient.patch<{ data: WireContractFee }, FeeDraftWrite>(
        `${feeContractPath(tenantId)}/fees/${feeTypeId}`,
        body,
        AUTH
      )
    ).data,

  /**
   * THE PER-ROW ON/OFF KNOB — `POST .../fees/{fee}/activation`.
   *
   * A VERB OF ITS OWN, not a field on `editFee`. The console's PATCH validates
   * against the TENANT host's `UpdateFeeTypeRequest`, which carries no
   * `isActive` deliberately — that host activates through its own guarded verb,
   * and adding the key to the shared request would let a SCHOOL activate a
   * Qverse-owned fee through `update`, past `refuseWhatQverseOwns()`.
   *
   * ONE ROUTE CARRYING `{ active }`, where the tenant host has `/activate` and
   * `/deactivate` as separate paths: this is a knob, one thing the operator
   * moves, and a knob whose two directions are different URLs is a knob the
   * client has to reassemble.
   *
   * The server refuses an unpriced fee (FEE_ACTIVATION_NOT_PRICED) and that
   * rule is NOT repeated here — "a second copy of it on the client is a second
   * answer that can disagree", as FeesContractTab says of `inContract`.
   */
  setFeeActive: async (
    tenantId: number,
    feeTypeId: number,
    active: boolean
  ): Promise<void> => {
    await apiClient.post<
      { data: { id: number; isActive: boolean } },
      { active: boolean }
    >(
      `${feeContractPath(tenantId)}/fees/${feeTypeId}/activation`,
      { active },
      AUTH
    )
  },

  removeFee: async (tenantId: number, feeTypeId: number): Promise<void> => {
    await apiClient.delete<{ data: { id: number; deleted: boolean } }>(
      `${feeContractPath(tenantId)}/fees/${feeTypeId}`,
      AUTH
    )
  },

  /**
   * The header's "Save draft".
   *
   * It does NOT persist editor state — every row edit is already written by
   * the calls above. What it records is that somebody reviewed the draft at
   * this moment, which is what `draftSavedAt` is read for. No body: the API
   * takes the tenant from the route and the actor from the token.
   */
  saveDraft: async (tenantId: number): Promise<string | null> =>
    (
      await apiClient.post<
        { data: { draftSavedAt: string | null } },
        undefined
      >(`${feeContractPath(tenantId)}/draft`, undefined, AUTH)
    ).data.draftSavedAt,

  /**
   * Freeze the next version. POST to a VERSIONS COLLECTION, not a PUT: a
   * publish creates a new immutable thing and is not idempotent — the second
   * identical call is refused with NOTHING_CHANGED rather than silently doing
   * nothing, which is the opposite of what PUT promises.
   */
  publish: async (tenantId: number): Promise<WireFrozenVersion> =>
    (
      await apiClient.post<{ data: WireFrozenVersion }, undefined>(
        `${feeContractPath(tenantId)}/versions`,
        undefined,
        AUTH
      )
    ).data,
}
