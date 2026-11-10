import { describe, expect, it } from "vitest"

import {
  featureAccessRows,
  featureAccessSubLine,
  kindOf,
} from "@/modules/portal/data/featureAccess"
import type { FeatureRegistryRecord } from "@/schemas/featureRegistry.schema"

/**
 * The school's own Feature access card — B176 §3.
 *
 * Every string asserted here is the ruling's or the canvas's
 * (`RULINGS_B176.md:14-18`, `Institution Portal.dc.html:2258-2268` and its
 * row builder at `:3774-3777`), so a reworded sentence fails here rather than
 * reaching a school.
 *
 * THE CANVAS'S FIVE ROWS ARE NOT ASSERTED, and that is the point of this
 * file's fixtures. Its `R` array is seed data — the same kind of thing as the
 * "UNILAG" in its sub-line — and one of its keys (`courses`) is not a feature
 * key at all, which is what makes it unmistakably a mock. The card draws the
 * institution's real registry, so these fixtures are registry rows.
 */

const SHORT = "UNILAG"

function row(over: Partial<FeatureRegistryRecord> = {}): FeatureRegistryRecord {
  return {
    key: "payments",
    label: "Fee payments",
    category: "Financial",
    dependencies: [],
    defaultEnabled: true,
    follows: null,
    surfaces: { portal: "shipped", student: "shipped" },
    retired: false,
    supersedes: null,
    addOn: false,
    ...over,
  }
}

describe("which kind a row is", () => {
  it("is live when it carries no mark at all", () => {
    expect(kindOf(row())).toBe("live")
  })

  it("is subscribed for an add-on", () => {
    expect(kindOf(row({ key: "messaging", addOn: true }))).toBe("subscribed")
  })

  it("is pending when EITHER surface is unbuilt", () => {
    expect(
      kindOf(row({ surfaces: { portal: "pending", student: "shipped" } }))
    ).toBe("pending")
    expect(
      kindOf(row({ surfaces: { portal: "shipped", student: "pending" } }))
    ).toBe("pending")
  })

  it("is retired for a module being withdrawn", () => {
    expect(kindOf(row({ retired: true }))).toBe("retired")
  })

  it("is follows for a read-only alias (B177 §1)", () => {
    expect(kindOf(row({ key: "fee_management", follows: "payments" }))).toBe(
      "follows"
    )
  })

  /**
   * THE PRECEDENCE CASE. The canvas hands each of its five rows a kind by
   * hand, so it never decides this; real rows can carry several marks at
   * once. The order is FeatureFlagController's own refusal order — retired,
   * then surfaces, then add-on — rather than one invented here, so the two
   * cannot tell a school different stories about the same row.
   */
  it("prefers retired over pending over subscribed", () => {
    const everything = {
      retired: true,
      addOn: true,
      surfaces: { portal: "pending", student: "pending" } as const,
    }

    expect(kindOf(row(everything))).toBe("retired")
    expect(kindOf(row({ ...everything, retired: false }))).toBe("pending")
    expect(
      kindOf(
        row({
          ...everything,
          retired: false,
          surfaces: { portal: "shipped", student: "shipped" },
        })
      )
    ).toBe("subscribed")
  })

  it("prefers follows over everything, because an alias is not a switch", () => {
    // `follows` means the row reports another key's state and both write
    // paths refuse to move it (B83 #3c, "never toggleable"). Whatever else it
    // carries, it is not something the school can act on.
    expect(kindOf(row({ follows: "payments", retired: true }))).toBe("follows")
  })
})

describe("the sub-line", () => {
  it("says the drawn sentence with the school's short name", () => {
    expect(featureAccessSubLine(SHORT)).toBe(
      "What's switched on for UNILAG. Some modules are set by Qverse and can't be changed here."
    )
  })

  it("drops the first clause when there is no name to put in it", () => {
    // Rather than "What's switched on for ." — the rule chromeFor and
    // drawsHost already apply: draw no identity rather than a broken one.
    expect(featureAccessSubLine("")).toBe(
      "Some modules are set by Qverse and can't be changed here."
    )
  })
})

describe("the rows the card draws", () => {
  it("draws every registry row, not a hand-picked few", () => {
    const rows = featureAccessRows(
      [row({ key: "a", label: "A" }), row({ key: "b", label: "B" })],
      { a: true, b: false },
      SHORT
    )

    expect(rows.map((r) => r.key)).toEqual(["a", "b"])
  })

  it("orders by category then label, the estate's own drawn order", () => {
    const rows = featureAccessRows(
      [
        row({ key: "z", label: "Zebra", category: "Academic" }),
        row({ key: "a", label: "Apple", category: "Financial" }),
        row({ key: "m", label: "Mango", category: "Academic" }),
      ],
      {},
      SHORT
    )

    // Not the endpoint's own orderBy('key'), which would give a, m, z.
    expect(rows.map((r) => r.key)).toEqual(["m", "z", "a"])
  })

  it("reads a key the flag map does not carry as OFF", () => {
    /*
     * B176's closing line accepts fail-closed on a missing or failed flag
     * read, and on this card the alternative is concrete: an add-on drawn as
     * "Included in UNILAG's plan" for a school that has not bought it.
     */
    const [r] = featureAccessRows(
      [row({ key: "messaging", addOn: true })],
      {},
      SHORT
    )

    expect(r.on).toBe(false)
    expect(r.state).toBe("Off")
    expect(r.note).toContain("Not on UNILAG's plan")
  })

  it("draws nothing at all with no registry", () => {
    expect(featureAccessRows(undefined, { payments: true }, SHORT)).toEqual([])
  })
})

describe("what each kind says", () => {
  function one(over: Partial<FeatureRegistryRecord>, on: boolean) {
    const rows = featureAccessRows(
      [row(over)],
      { [over.key ?? "payments"]: on },
      SHORT
    )
    return rows[0]
  }

  it("gives a live row a switch and no tag or note", () => {
    const r = one({}, true)

    expect(r.live).toBe(true)
    expect(r.tag).toBe("")
    expect(r.note).toBe("")
  })

  it("says the drawn PAID ADD-ON sentences, both ways round", () => {
    const on = one({ key: "messaging", addOn: true }, true)
    expect(on.tag).toBe("PAID ADD-ON")
    expect(on.note).toBe(
      "Included in UNILAG's plan. Qverse turns it on or off."
    )

    const off = one({ key: "messaging", addOn: true }, false)
    expect(off.tag).toBe("PAID ADD-ON")
    expect(off.note).toBe(
      "Not on UNILAG's plan. Ask Qverse to add it to your subscription."
    )
  })

  it("says the drawn COMING SOON sentence", () => {
    const r = one(
      {
        key: "installments",
        surfaces: { portal: "pending", student: "pending" },
      },
      false
    )

    expect(r.tag).toBe("COMING SOON")
    expect(r.note).toBe("Not available yet. It arrives in a Qverse update.")
  })

  it("composes the REPLACED sentence from the successor's own label", () => {
    /*
     * The canvas hardcodes "Accommodation & hostels". That is the real
     * registry label of the module that supersedes `hostel_management`, so it
     * is composed from `supersedes` rather than written out — B81 #3, one
     * label per flag from one place. The lookup is REVERSE: `supersedes` sits
     * on the successor and names what it replaces.
     */
    const rows = featureAccessRows(
      [
        row({
          key: "hostel_management",
          label: "Hostel management (legacy)",
          category: "Hostel",
          retired: true,
        }),
        row({
          key: "accommodation",
          label: "Accommodation & hostels",
          category: "Hostel",
          supersedes: "hostel_management",
        }),
      ],
      {},
      SHORT
    )

    const legacy = rows.find((r) => r.key === "hostel_management")

    expect(legacy?.tag).toBe("REPLACED")
    expect(legacy?.note).toBe(
      "Replaced by Accommodation & hostels. It can't be switched back on."
    )
  })

  it("draws no REPLACED note when nothing claims to replace it", () => {
    // Half a sentence is worse than none, and this file does not finish it.
    // No catalogue row is in this state today — `accommodation` claims
    // `hostel_management`, the only retired key.
    const r = one({ key: "clearance", retired: true }, false)

    expect(r.tag).toBe("REPLACED")
    expect(r.note).toBe("")
  })

  it("says the drawn FOLLOWS sentences, composed from the followed label", () => {
    /*
     * B177 §1. This row shipped locked with NO tag and no note while the
     * question was open — which invented no words — and the ruling then gave
     * it both. Composed from the followed module's label on the same read,
     * never hardcoded (B81 #3, and §1 says so outright).
     */
    const rows = featureAccessRows(
      [
        row({
          key: "fee_management",
          label: "Fee management (retired — follows Fee payments)",
          category: "Financial",
          follows: "payments",
        }),
        row({ key: "payments", label: "Fee payments", category: "Financial" }),
      ],
      { fee_management: true, payments: true },
      SHORT
    )

    const alias = rows.find((r) => r.key === "fee_management")

    expect(alias?.tag).toBe("FOLLOWS FEE PAYMENTS")
    expect(alias?.note).toBe(
      "Set by Fee payments — it's on or off whenever Fee payments is."
    )
    expect(alias?.live).toBe(false)
    expect(alias?.state).toBe("On")
  })

  it("draws the follows row's SHORT label, not the registry's suffix", () => {
    /*
     * B177 §1: "the module's short label, 'Fee management'. The registry's
     * '(retired — follows Fee payments)' suffix stays operator-side."
     */
    const rows = featureAccessRows(
      [
        row({
          key: "fee_management",
          label: "Fee management (retired — follows Fee payments)",
          follows: "payments",
        }),
        row({ key: "payments", label: "Fee payments" }),
      ],
      {},
      SHORT
    )

    expect(rows.find((r) => r.key === "fee_management")?.label).toBe(
      "Fee management"
    )
  })

  it("leaves every OTHER kind's label alone, suffix and all", () => {
    /*
     * THE DISCRIMINATING CASE for that trim. The canvas KEEPS "(legacy)" on
     * its retired row, so reading §1 as a general rule would quietly rename
     * the module that is being withdrawn — the row whose label matters most.
     */
    const r = one(
      {
        key: "hostel_management",
        label: "Hostel management (legacy)",
        retired: true,
      },
      false
    )

    expect(r.label).toBe("Hostel management (legacy)")
  })

  it("draws no FOLLOWS tag or note when the followed row is not on the read", () => {
    // Half a sentence is worse than none. Reachable only if the registry
    // response omitted the followed key, which it does not today.
    const r = one({ key: "fee_management", follows: "payments" }, true)

    expect(r.tag).toBe("")
    expect(r.note).toBe("")
  })

  it("gives pending-AND-on its own word and its own sentence (B177 §2)", () => {
    /*
     * The state B82 #1 calls drift, and which read "COMING SOON … On" until
     * B177 §2 drew it. SENTENCE case here; the operator console keeps B82
     * #1's "ON · NOT RELEASED".
     */
    const r = one(
      {
        key: "proctoring",
        surfaces: { portal: "pending", student: "pending" },
      },
      true
    )

    expect(r.tag).toBe("COMING SOON")
    expect(r.state).toBe("On · not released")
    expect(r.note).toBe(
      "Switched on, but not released yet. It starts working in a Qverse update."
    )
  })

  it("leaves pending-and-OFF exactly as it was", () => {
    // §2 replaces the COMING SOON note "for that case only", so this is the
    // half that must NOT have moved.
    const r = one(
      {
        key: "installments",
        surfaces: { portal: "pending", student: "pending" },
      },
      false
    )

    expect(r.state).toBe("Off")
    expect(r.note).toBe("Not available yet. It arrives in a Qverse update.")
  })
})

describe("the label's colour", () => {
  it("dims only a locked row that is off", () => {
    /*
     * The canvas's `c: live || on ? "var(--txt)" : "var(--txt2)"`. JS `||`
     * binds tighter than `?:`, so the condition is `(live || on)` — a LIVE
     * row never dims, even switched off. Written the other way round it would
     * dim half the card.
     */
    const liveOff = featureAccessRows([row()], {}, SHORT)[0]
    expect(liveOff.colour).toBe("var(--txt)")

    const lockedOn = featureAccessRows(
      [row({ key: "messaging", addOn: true })],
      { messaging: true },
      SHORT
    )[0]
    expect(lockedOn.colour).toBe("var(--txt)")

    const lockedOff = featureAccessRows(
      [row({ key: "messaging", addOn: true })],
      {},
      SHORT
    )[0]
    expect(lockedOff.colour).toBe("var(--txt2)")
  })
})
