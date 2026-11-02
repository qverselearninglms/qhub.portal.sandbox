import {
  ownerChips,
  TRIGGER_CHIPS,
} from "@/modules/institutions/drawer/feeContractChips"
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"

/**
 * THE WIZARD'S STEP 4 — Fees & contract, as B140 §1 and §4 rule it.
 *
 * ===================================================================
 * WHY THE STEP COLLECTS ANSWERS INSTEAD OF MOUNTING THE BUILDER
 * ===================================================================
 * The canvas draws step 4 as an `<iframe>` of the whole Fee Contract Setup
 * screen "embedded for this tenant" (`Marketing Intelligence.dc.html:4204`).
 * That cannot run where it is drawn: `fee_contracts` and `fee_types` are
 * TENANT tables, and the school's database does not exist until Review's
 * `Provision tenant` builds it. The builder writes on every chip press —
 * `FeeEditor`'s own docblock says so, "EVERY CHIP WRITES IMMEDIATELY" — so
 * there is nothing for it to write to while this step is on screen.
 *
 * What the step CAN do is hold the operator's answers until there is. §4 is
 * what says it should: Review lists "one line per active fee — {Fee} ·
 * {amount} · {owner} · {when raised}", and a Review that reads amounts back
 * before provisioning is only possible if the wizard is holding them. So the
 * three facts §4 names are collected here, carried in the provisioning
 * request beside the step-3 website choices, and applied by
 * `ContractFeeProvisioner` as it creates the rows.
 *
 * ===================================================================
 * WHAT STAYS IN THE BUILDER, AND WHERE IT IS
 * ===================================================================
 * Where the money lands, the commission, the late charge, the pricing ladder
 * and the due date are the full builder's and are NOT drawn into this step.
 * §4 points at where they live in the same breath as the publish state:
 * "Contract: draft — publish it from the drawer after provisioning." The
 * wizard also mounts the real builder itself the instant the run succeeds, so
 * the operator can finish and publish without leaving the flow.
 *
 * ===================================================================
 * NAIRA HERE, NOT KOBO
 * ===================================================================
 * `fee_types.amount` is a decimal naira column and the provisioning request
 * validates it as one, so this module holds naira. That is the opposite of
 * the contract READ, which is minor units throughout — which is why the
 * review line multiplies by 100 before handing the figure to `naira()`,
 * rather than inventing a second formatter that groups digits its own way.
 */

/** The three families, keyed the way `fee_types.fee_key` keys them. */
export type ContractFeeKey = "reg" | "acc" | "tui"

/** One family's answers, as the form holds them. */
export type ContractFeeTerm =
  ProvisionInstitutionPayload["contractFees"][ContractFeeKey]

/** All three, as the form holds them. */
export type ContractFeeTerms = ProvisionInstitutionPayload["contractFees"]

/**
 * THE THREE FAMILIES THE CONTRACT NAMES, in the order the builder draws them.
 *
 * `name` is `FeeFamilies::label()`'s value, which the server seeds the row's
 * name from and which the builder draws — so the wizard, the seeded row and
 * the drawer all say the same word.
 *
 * `raisedWhen` is NOT an answer. Each family's trigger is already ruled in
 * `ContractFeeProvisioner::families()` — Registration after the form, Access
 * at LMS account creation, Tuition at the start of each session — so the step
 * does not offer a choice that is not the operator's to make. It is held here
 * because §4's Review line names it, and a line that read it off a form field
 * would be reading a field nobody filled.
 *
 * `defaultOwner` is the canvas's OWN default contract (`Fee Contract
 * Setup.dc.html:304-309`, quoted in FeeOwnership's head): "a registration fee
 * the school owns, an access fee that is Qverse's own revenue, and a tuition
 * fee the school owns". Picking these rather than one owner for all three
 * means the step opens on the arrangement the canvas drew, not on a guess.
 */
export const CONTRACT_FAMILIES: ReadonlyArray<{
  key: ContractFeeKey
  name: string
  raisedWhen: string
  defaultOwner: ContractFeeTerm["revenueOwner"]
}> = [
  {
    key: "reg",
    name: "Registration fee",
    raisedWhen: "form",
    defaultOwner: "SCHOOL",
  },
  {
    key: "acc",
    name: "Access fee",
    raisedWhen: "account",
    defaultOwner: "QVERSE",
  },
  {
    key: "tui",
    name: "Tuition fee",
    raisedWhen: "session",
    defaultOwner: "SCHOOL",
  },
]

/** `Fee Contract Setup.dc.html:144-252`'s §1 heading, as FeeEditor draws it. */
export const CONTRACT_OWNER_SECTION = "1 · WHOSE MONEY"

/** The same canvas's §5 heading. */
export const CONTRACT_AMOUNT_SECTION = "5 · HOW MUCH"

/**
 * B140 §4's publish state, for the only one of its two cases this step can be
 * in.
 *
 * §4 names a pair — "Contract: published v1" or "Contract: draft — publish it
 * from the drawer after provisioning" — and the first is unreachable at
 * Review by construction: publishing writes to a tenant table, and Review is
 * the step BEFORE the tenant exists. §4 says as much itself in the sentence
 * after: "Provisioning doesn't need a published contract; go-live does." So
 * the draft half ships and the published half is not written as a constant
 * nothing can select.
 */
export const CONTRACT_DRAFT_AT_REVIEW =
  "Contract: draft — publish it from the drawer after provisioning"

/**
 * What the step opens on: every fee switched off and unpriced, on the
 * arrangement the canvas's default contract draws.
 *
 * SWITCHED OFF IS THE SEEDER'S OWN DEFAULT and not a neutral choice: an
 * active fee with no amount is FEE_HAS_NO_AMOUNT, the one state from which a
 * contract can never be published. A step that opened with the three switched
 * on would hand that state to anyone who walked past it.
 */
export function defaultContractFees(): ContractFeeTerms {
  return {
    // `splitPct` starts null on all three, not at a number: none of them is
    // SPLIT by default, and a figure sitting on a Qverse- or school-owned fee
    // is the state the API clears as meaningless. The lifted control shows 0
    // for a null, exactly as the drawer's does (`FeeEditor.tsx:160`).
    reg: {
      isActive: false,
      amount: null,
      revenueOwner: "SCHOOL",
      splitPct: null,
    },
    acc: {
      isActive: false,
      amount: null,
      revenueOwner: "QVERSE",
      splitPct: null,
    },
    tui: {
      isActive: false,
      amount: null,
      revenueOwner: "SCHOOL",
      splitPct: null,
    },
  }
}

/**
 * The owner's drawn label for a family, with the school named the way the
 * builder names it.
 *
 * `ownerChips` is the builder's own vocabulary — the canvas's words against
 * the COLUMN's values — so a label composed here cannot drift from the chips
 * the drawer draws for the same fee.
 */
export function ownerLabel(owner: string, short: string): string {
  return ownerChips(short).find((chip) => chip.value === owner)?.label ?? owner
}

/** The trigger's drawn label, from the builder's §3 chips. */
export function raisedWhenLabel(raisedWhen: string): string {
  return (
    TRIGGER_CHIPS.find((chip) => chip.value === raisedWhen)?.label ?? raisedWhen
  )
}

/**
 * B140 §4's review lines: one per ACTIVE fee, and none for a fee nobody
 * switched on.
 *
 * `{Fee}` is the row's label, where every other Review row puts its subject,
 * and the remaining three facts are the value — so the line reads as §4
 * writes it while keeping the drawn two-column row.
 *
 * An active fee always has an amount: the schema refuses the pair, and so
 * does the request. The `?? 0` is what that guarantee looks like at a type
 * boundary rather than a case this can be in — `naira(0)` would draw "₦0",
 * which is a figure, so it cannot be mistaken for a missing one.
 */
export function activeFeeRows(
  terms: ContractFeeTerms | undefined,
  short: string
): Array<{ k: string; v: string }> {
  if (terms === undefined) return []

  return CONTRACT_FAMILIES.filter((family) => terms[family.key]?.isActive).map(
    (family) => {
      const term = terms[family.key]

      return {
        k: family.name,
        v: [
          naira(Math.round((term.amount ?? 0) * 100)),
          ownerLabel(term.revenueOwner, short),
          raisedWhenLabel(family.raisedWhen),
        ].join(" · "),
      }
    }
  )
}
