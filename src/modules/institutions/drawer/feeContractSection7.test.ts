import { describe, expect, it } from "vitest"

import {
  CODES_LABEL,
  INSTALMENTS_LABEL,
  INVOICE_GROUPING_OWN,
  NOT_AVAILABLE_SUFFIX,
  ON_THE_BILL_VALUE,
  PAID_IN_FULL_SUB,
  PART_MIN_BPS,
  PART_MIN_NOTE,
  REFUND_CHIPS,
  REFUND_DAYS_MAX,
  SECTION_7_HEADING,
  WAIVERS_SUB,
  codesSub,
  instalmentsSub,
  onTheBillValue,
  partMinChips,
  partMinLabel,
  partMinSelected,
  raisedByTheForm,
  refundDaysShown,
  toggleRows,
} from "./feeContractSection7"

/**
 * §7 · REDUCTIONS, REFUNDS & INSTALMENTS — `Fee Contract Setup.dc.html`
 * `:259-275`, one of the two drawn sections the fee editor did not have.
 *
 * These are the section's rules, each named so it can fail on its own. What
 * the markup does with them is the editor's suite.
 */
const fee = (over: Record<string, unknown> = {}) => ({
  allowsWaivers: true,
  allowsCodes: true,
  allowsInstalments: true,
  revenueOwner: "QVERSE",
  raisedWhen: "session",
  ...over,
})

describe("the three toggle rows, :505-510", () => {
  it("draws them in the canvas's order", () => {
    expect(toggleRows(fee(), "KASU").map((row) => row.key)).toEqual([
      "waivers",
      "codes",
      "instalments",
    ])
  })

  it("keeps the waivers sentence whole", () => {
    expect(WAIVERS_SUB).toBe(
      "The bursary can reduce or clear this fee for a named student, with a " +
        "reason. Recorded as a discount, never a deletion."
    )
  })

  /*
   * THE CODES CLAUSE NAMES THE OTHER SIDE, which is what makes it a warning
   * rather than a truism: a Qverse-owned fee's codes cannot cut the SCHOOL's
   * share, and a school-owned fee's cannot cut QVERSE's. Read the wrong way
   * round it becomes a sentence nobody needed.
   *
   * BOTH ARMS, because that is the whole assertion. Either alone passes
   * against an implementation that ignores the owner.
   */
  it("warns about whose share a code cannot cut", () => {
    expect(codesSub("QVERSE")).toContain("can't cut a school's share")
    expect(codesSub("SCHOOL")).toContain("can't cut Qverse's share")
  })

  /* And it reads the owner case-insensitively, as the wire is UPPERCASE. */
  it("reads the owner however it is cased", () => {
    expect(codesSub("qverse")).toBe(codesSub("QVERSE"))
  })

  it("names the school in the instalment sentence", () => {
    expect(instalmentsSub("KASU")).toBe(
      "Students can split it using KASU's instalment plans " +
        "(Instalments → Plan settings)."
    )
  })

  /*
   * A FORM-RAISED FEE IS PAID IN FULL (B76), so the instalment row is drawn
   * with " · not available", carries the reason, and is INERT rather than
   * merely off — a row an operator could still press would contradict its own
   * explanation.
   */
  it("makes the instalment row inert on a fee the form raises", () => {
    const row = toggleRows(fee({ raisedWhen: "form" }), "KASU")[2]

    expect(row.label).toBe(INSTALMENTS_LABEL + NOT_AVAILABLE_SUFFIX)
    expect(row.sub).toBe(PAID_IN_FULL_SUB)
    expect(row.available).toBe(false)
  })

  /*
   * AND IT IS DRAWN OFF WHATEVER THE COLUMN SAYS. A fee whose trigger was
   * changed to `form` afterwards can still hold `allow_installments` true,
   * and drawing it true would promise instalments on a fee that cannot have
   * them. The pair below is the point: the same stored `true` reads
   * differently by trigger.
   */
  it("draws the instalment row off on a form fee that still allows them", () => {
    expect(
      toggleRows(
        fee({ raisedWhen: "form", allowsInstalments: true }),
        "KASU"
      )[2].on
    ).toBe(false)

    expect(
      toggleRows(
        fee({ raisedWhen: "session", allowsInstalments: true }),
        "KASU"
      )[2].on
    ).toBe(true)
  })

  /* The other two rows are never made unavailable by the trigger. */
  it("leaves waivers and codes alone on a form fee", () => {
    const rows = toggleRows(fee({ raisedWhen: "form" }), "KASU")

    expect(rows[0].available).toBe(true)
    expect(rows[1].available).toBe(true)
  })

  it("reports each switch's own stored state", () => {
    const rows = toggleRows(
      fee({ allowsWaivers: false, allowsCodes: true }),
      "KASU"
    )

    expect(rows[0].on).toBe(false)
    expect(rows[1].on).toBe(true)
  })

  it("knows which trigger means the registration form", () => {
    expect(raisedByTheForm("form")).toBe(true)
    expect(raisedByTheForm("session")).toBe(false)
    expect(raisedByTheForm(null)).toBe(false)
  })
})

describe("the smallest first payment, :266", () => {
  /*
   * THE FOUR CHIPS ARE `FeePartPayment::DRAWN_BPS`, already a server
   * constant — so the drawn set and the one the API documents cannot drift.
   */
  it("offers the four drawn percentages", () => {
    expect([...PART_MIN_BPS]).toEqual([2500, 4000, 5000, 7500])
    expect(partMinChips().map((chip) => chip.label)).toEqual([
      "25%",
      "40%",
      "50%",
      "75%",
    ])
  })

  it("labels basis points as a percentage", () => {
    expect(partMinLabel(2500)).toBe("25%")
    expect(partMinLabel(7500)).toBe("75%")
  })

  it("lights the stored figure, and falls back to the default", () => {
    expect(partMinSelected(4000)).toBe("4000")
    expect(partMinSelected(null)).toBe("5000")
  })

  /*
   * A FIGURE NO CHIP REPRESENTS LIGHTS NOTHING, rather than lighting the
   * nearest. `FeePartPayment` clamps to 1000…10000, so 3000 is a value the
   * column can legitimately hold and the drawn set does not cover — and
   * lighting 2500 for it would tell an operator the contract says something
   * it does not.
   */
  it("lights nothing for a figure outside the four", () => {
    expect(partMinSelected(3000)).toBeNull()
    expect(partMinSelected(10000)).toBeNull()
  })

  /* The note names the column, which this surface's reader wants. */
  it("names the column it stores into", () => {
    expect(PART_MIN_NOTE).toBe("of the fee — stored as part_min_bps")
  })
})

describe("refunds, :267-270", () => {
  it("offers the three policies in the drawn words", () => {
    expect(REFUND_CHIPS).toEqual([
      { value: "none", label: "Non-refundable" },
      { value: "until", label: "Full refund" },
      { value: "prorata", label: "Pro-rata" },
    ])
  })

  /*
   * THE WINDOW IS DRAWN FOR EVERY POLICY BUT `none` — `refundDaysOn:
   * f.refund !== "none"`, which is the canvas's rule and not the served
   * `refundHasAWindow`.
   *
   * THE TWO DIFFER ON AN UNKNOWN POLICY. `FeeRefunds::hasAWindow()` is
   * `isKnown($policy) && $policy !== NONE`, so it says false for one; this
   * says true. A row holding an unknown policy is a row whose window an
   * operator needs to see, so the canvas's reading is the safer one — and
   * `FeeType::saving()` normalises the unknown policy away on the next write.
   */
  it("hides the window only for a non-refundable fee", () => {
    expect(refundDaysShown("none")).toBe(false)
    expect(refundDaysShown("until")).toBe(true)
    expect(refundDaysShown("prorata")).toBe(true)
    expect(refundDaysShown("something-else")).toBe(true)
  })

  it("caps the window where the model caps it", () => {
    expect(REFUND_DAYS_MAX).toBe(365)
  })
})

describe("what the student is billed on, :273-274", () => {
  it("states the consequence rather than offering a choice", () => {
    expect(onTheBillValue(INVOICE_GROUPING_OWN)).toBe(ON_THE_BILL_VALUE)
    expect(ON_THE_BILL_VALUE).toBe("on its own invoice — one invoice per fee")
  })

  /*
   * AND A GROUPING THIS RELEASE CANNOT NAME IS PRINTED RAW, which is the
   * stance `feeContractScope` takes on a deleted programme: a value the
   * client cannot describe is shown as the server sent it, so an operator can
   * quote it, rather than being described by a sentence that may be wrong
   * about it.
   */
  it("prints a grouping it does not know rather than describing it", () => {
    expect(onTheBillValue("together")).toBe("together")
  })
})

describe("the section's heading", () => {
  /*
   * THE AMPERSAND IS A REAL "&". The canvas's markup carries `&amp;` because
   * it is HTML; the string the section draws is the character, and a lift
   * that copied the entity would print "REFUNDS &amp; INSTALMENTS" on screen.
   */
  it("spells the drawn heading, with an ampersand and not an entity", () => {
    expect(SECTION_7_HEADING).toBe("7 · REDUCTIONS, REFUNDS & INSTALMENTS")
    expect(SECTION_7_HEADING).not.toContain("&amp;")
  })

  it("keeps the codes label", () => {
    expect(CODES_LABEL).toBe("Discount codes")
  })
})
