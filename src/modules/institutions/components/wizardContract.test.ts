import { describe, expect, it } from "vitest"

import {
  activeFeeRows,
  CONTRACT_AMOUNT_SECTION,
  CONTRACT_DRAFT_AT_REVIEW,
  CONTRACT_FAMILIES,
  CONTRACT_OWNER_SECTION,
  defaultContractFees,
  ownerLabel,
  raisedWhenLabel,
} from "@/modules/institutions/components/wizardContract"

/**
 * THE WIZARD'S STEP 4 — what it holds and what it hands back (B140 §1, §4).
 *
 * The step collects three facts per fee because §4's Review line names them,
 * and `ContractFeeProvisioner` applies them as it creates the rows. What is
 * worth pinning is therefore what the SERVER will read and what the operator
 * will be shown:
 *
 *  - the three family keys, which are `fee_types.fee_key` values and are how
 *    the seeder finds each row;
 *  - the opening state, which must be switched off AND unpriced, because an
 *    active unpriced fee is the one block a contract can never clear;
 *  - the per-family trigger, which is ruled server-side and is not an answer;
 *  - the naira-to-kobo conversion on the way to the drawn figure.
 */

describe("the three families", () => {
  /*
   * THE KEYS ARE THE SERVER'S. `fee_types.fee_key` holds exactly these three
   * (FeeFamilies::ALL) and `ContractFeeProvisioner` matches on them, so a
   * fourth key or a renamed one is an answer the seeder silently drops —
   * the request's own `array:` allow-list refuses it for the same reason.
   */
  it("are the contract's three, keyed the way fee_key keys them", () => {
    expect(CONTRACT_FAMILIES.map((family) => family.key)).toEqual([
      "reg",
      "acc",
      "tui",
    ])
  })

  /*
   * THE NAMES ARE `FeeFamilies::label()`'s, which the seeder writes into the
   * row's `name` column. The wizard, the seeded row and the drawer therefore
   * say the same word for the same fee.
   */
  it("are named the way the seeded row is named", () => {
    expect(CONTRACT_FAMILIES.map((family) => family.name)).toEqual([
      "Registration fee",
      "Access fee",
      "Tuition fee",
    ])
  })

  /*
   * THE TRIGGER IS NOT AN ANSWER. Each family's is ruled in
   * `ContractFeeProvisioner::families()` — after the form, at LMS account
   * creation, at the start of each session — so step 4 offers no choice and
   * these are held only because §4's Review line names the fact.
   */
  it("carry the trigger each family's ruling fixes", () => {
    expect(CONTRACT_FAMILIES.map((family) => family.raisedWhen)).toEqual([
      "form",
      "account",
      "session",
    ])
  })

  /*
   * THE DEFAULT OWNERS ARE THE CANVAS'S OWN DEFAULT CONTRACT (`Fee Contract
   * Setup.dc.html:304-309`): the school owns registration and tuition, and
   * the access fee is Qverse's revenue. Three the same would have been a
   * guess dressed as a default.
   */
  it("open on the arrangement the canvas's default contract draws", () => {
    expect(CONTRACT_FAMILIES.map((family) => family.defaultOwner)).toEqual([
      "SCHOOL",
      "QVERSE",
      "SCHOOL",
    ])
  })
})

describe("what the step opens on", () => {
  /*
   * THE PAIR IS WHAT DISCRIMINATES, and it is the pair the seeder spells out
   * for itself: `is_active` has column default 1, so a fee that inherited it
   * would be switched on with no price — FEE_HAS_NO_AMOUNT, the one state
   * from which no sequence of clicks publishes a contract.
   */
  it("is every fee switched off and every fee unpriced", () => {
    const opened = defaultContractFees()

    for (const family of CONTRACT_FAMILIES) {
      expect(opened[family.key].isActive).toBe(false)
      expect(opened[family.key].amount).toBeNull()
    }
  })

  /** Null and not zero: unpriced blocks, free merely warns (B96 r4). */
  it("leaves the amount null rather than zero", () => {
    expect(defaultContractFees().acc.amount).not.toBe(0)
  })

  it("matches the per-family owner the families table names", () => {
    const opened = defaultContractFees()

    for (const family of CONTRACT_FAMILIES) {
      expect(opened[family.key].revenueOwner).toBe(family.defaultOwner)
    }
  })

  /** A fresh object each call: one shared default would be edited in place. */
  it("hands back a new object every time", () => {
    const first = defaultContractFees()
    first.acc.isActive = true

    expect(defaultContractFees().acc.isActive).toBe(false)
  })
})

describe("the drawn vocabularies", () => {
  it("names the owner the way the builder's chips name it", () => {
    expect(ownerLabel("QVERSE", "UNILAG")).toBe("Qverse revenue")
    expect(ownerLabel("SCHOOL", "UNILAG")).toBe(
      "UNILAG's — collected on its behalf"
    )
    expect(ownerLabel("SPLIT", "UNILAG")).toBe(
      "Split between Qverse and UNILAG"
    )
  })

  /*
   * THE COLUMN'S ALPHABET, NOT THE CANVAS'S. `revenue_owner` stores
   * `SCHOOL`; the canvas draws `school`. A lowercase value is one the API
   * refuses, so it must not resolve to a label that makes it look accepted.
   */
  it("does not resolve the canvas's lowercase spelling", () => {
    expect(ownerLabel("school", "UNILAG")).toBe("school")
  })

  it("names each ruled trigger the way the builder's chips name it", () => {
    expect(raisedWhenLabel("form")).toBe("After the registration form")
    expect(raisedWhenLabel("account")).toBe("At LMS account creation")
    expect(raisedWhenLabel("session")).toBe("At the start of each session")
  })
})

describe("B140 §4's review lines", () => {
  it("lists only the fees that are switched on, in the builder's order", () => {
    const terms = defaultContractFees()
    terms.tui = {
      isActive: true,
      amount: 180000,
      revenueOwner: "SCHOOL",
      splitPct: null,
    }
    terms.reg = {
      isActive: true,
      amount: 7500,
      revenueOwner: "SCHOOL",
      splitPct: null,
    }

    expect(activeFeeRows(terms, "UNILAG").map((row) => row.k)).toEqual([
      "Registration fee",
      "Tuition fee",
    ])
  })

  it("is nothing at all when no fee is switched on", () => {
    expect(activeFeeRows(defaultContractFees(), "UNILAG")).toEqual([])
    expect(activeFeeRows(undefined, "UNILAG")).toEqual([])
  })

  /*
   * NAIRA IN, KOBO TO THE FORMATTER — the conversion a missing ×100 or a
   * doubled one both break visibly. `fee_types.amount` is a decimal naira
   * column; `naira()` takes minor units, because the contract READ is minor
   * units throughout.
   */
  it("draws the figure through the one money formatter", () => {
    const terms = defaultContractFees()
    terms.acc = {
      isActive: true,
      amount: 25000.5,
      revenueOwner: "QVERSE",
      splitPct: null,
    }

    expect(activeFeeRows(terms, "UNILAG")[0].v).toBe(
      "₦25,000.50 · Qverse revenue · At LMS account creation"
    )
  })
})

describe("the drawn strings", () => {
  /*
   * A REAL EM DASH. The canvas is HTML and its copy carries entities; a lift
   * that pasted the escaped form would draw "&mdash;" on the screen, and a
   * straightened hyphen is a different character from the drawn one.
   */
  it("is §4's publish state, character for character", () => {
    expect(CONTRACT_DRAFT_AT_REVIEW).toBe(
      "Contract: draft — publish it from the drawer after provisioning"
    )
    expect(CONTRACT_DRAFT_AT_REVIEW).toContain("—")
    expect(CONTRACT_DRAFT_AT_REVIEW).not.toContain("&")
  })

  /** The builder's own §1 and §5 headings, as FeeEditor draws them. */
  it("reuses the builder's section headings", () => {
    expect(CONTRACT_OWNER_SECTION).toBe("1 · WHOSE MONEY")
    expect(CONTRACT_AMOUNT_SECTION).toBe("5 · HOW MUCH")
  })
})
