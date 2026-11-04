import { describe, expect, it } from "vitest"

import {
  CHOOSE_THE_NEW_OWNER,
  DEPLOYMENT_KICKER,
  FULL_CHANGE_HISTORY,
  GIVE_A_REASON,
  LATEST_CHANGES,
  LATEST_CHANGES_DEPTH,
  NEW_OWNER_OPTION,
  NO_ISSUES_SEVERITY,
  NO_OPEN_INCIDENTS,
  NO_OWNER_LINE,
  OWNER_PILL,
  REASON_PLACEHOLDER,
  SYSTEMS_OVERVIEW_PROVISIONING,
  TRANSFER,
  TRANSFER_OWNERSHIP,
  candidateLabel,
  lastIncidentResolved,
  latestChanges,
  ownerInitials,
  ownerSubLine,
  provisioningFailure,
  transferRefusal,
  type DeploymentChange,
  type DeploymentOwner,
} from "@/modules/institutions/drawer/deployment-owner"

/**
 * The DEPLOYMENT card's derivations — MI:2489-2509, with `changelog.js` as
 * the other half of the drawn source.
 *
 * The card states who is accountable for a school, so each case pins a value
 * an operator would act on: whose name is on it, how they got it, and what
 * went wrong if the build failed.
 */

const owner = (over: Partial<DeploymentOwner> = {}): DeploymentOwner => ({
  name: "t.banda",
  email: "t.banda@qhub.io",
  at: "2026-09-19T08:12:00Z",
  how: "Deployed with the onboarding wizard",
  ...over,
})

describe("the drawn strings", () => {
  it("are the canvas's, character for character", () => {
    expect(DEPLOYMENT_KICKER).toBe("DEPLOYMENT")
    expect(FULL_CHANGE_HISTORY).toBe("Full change history →")
    expect(OWNER_PILL).toBe("OWNER")
    expect(TRANSFER_OWNERSHIP).toBe("Transfer ownership")
    expect(NEW_OWNER_OPTION).toBe("New owner…")
    expect(TRANSFER).toBe("Transfer")
    expect(LATEST_CHANGES).toBe("Latest changes")
    expect(SYSTEMS_OVERVIEW_PROVISIONING).toBe(
      "Systems Overview → Provisioning"
    )
  })

  it("keeps the reason placeholder's own example", () => {
    // MI:2500. The example names a person and a reason, which is what tells
    // an operator the field wants a sentence rather than a word.
    expect(REASON_PLACEHOLDER).toBe(
      "Reason (required), e.g. T. Banda moved to the West Africa team"
    )
  })

  it("keeps the no-owner sentence whole, including its instruction", () => {
    // MI:2507. The second clause is the half that says what to do about it,
    // and a card that dropped it would state a gap and offer no way out.
    expect(NO_OWNER_LINE).toBe(
      "Deployed before owners were recorded. Assign one with Transfer ownership once someone takes it on."
    )
  })
})

describe("the owner's initials", () => {
  it("splits on full stops, which is how this estate names people", () => {
    // Splitting on spaces alone returns "T" for every operator in the estate.
    expect(ownerInitials("t.banda")).toBe("TB")
    expect(ownerInitials("A. Rivera")).toBe("AR")
  })

  it("caps at two, so a three-part name does not overflow the circle", () => {
    expect(ownerInitials("One Two Three Four")).toBe("OT")
  })
})

describe("the owner's sub-line", () => {
  it("is the three drawn clauses in the drawn order", () => {
    const line = ownerSubLine(owner())

    expect(
      line.startsWith(
        "t.banda@qhub.io · Deployed with the onboarding wizard · "
      )
    ).toBe(true)
    // Day-first Lagos, per bundle 63 ruling 8 — not the ISO instant.
    expect(line).toContain("19 Sep 2026")
    expect(line).not.toContain("2026-09-19")
  })

  it("drops an empty clause WITH its separator", () => {
    /*
     * A school whose owner came off the provisioning trail has no stored
     * email. The canvas's own composition would render a leading " · ",
     * which reads as a value that failed to load rather than one that does
     * not exist.
     */
    const line = ownerSubLine(owner({ email: "" }))

    expect(line.startsWith("Deployed with the onboarding wizard")).toBe(true)
    expect(line).not.toContain("·  ·")
    expect(line.startsWith(" · ")).toBe(false)
  })

  it("is just the email when nothing else is known", () => {
    expect(ownerSubLine(owner({ how: "", at: null }))).toBe("t.banda@qhub.io")
  })
})

describe("the candidate option's label", () => {
  it("is `name · email`, so two accounts for one person are told apart", () => {
    expect(
      candidateLabel({ id: 4, name: "t.banda", email: "t.banda@qhub.io" })
    ).toBe("t.banda · t.banda@qhub.io")
  })
})

describe("Latest changes", () => {
  const change = (n: number): DeploymentChange => ({
    at: `2026-09-${String(10 + n).padStart(2, "0")}T08:12:00Z`,
    by: `op${n}`,
    area: "Payments",
    text: `Change ${n}`,
  })

  it("takes FOUR, which is what the state object slices", () => {
    /*
     * The markup's `hint-placeholder-count="3"` is the canvas editor's
     * preview count; `dHistTop` is `all.slice(0, 4)` (MI:7717), and the
     * slice is what the real screen renders.
     */
    expect(LATEST_CHANGES_DEPTH).toBe(4)

    const rows = latestChanges([1, 2, 3, 4, 5, 6].map(change))

    expect(rows).toHaveLength(4)
    expect(rows.map((r) => r.by)).toEqual(["op1", "op2", "op3", "op4"])
  })

  it("keeps every other field of the row it was given", () => {
    const [row] = latestChanges([change(1)])

    expect(row.by).toBe("op1")
    expect(row.area).toBe("Payments")
    expect(row.text).toBe("Change 1")
  })

  it("stamps a row with no time as empty, not as the epoch", () => {
    const [row] = latestChanges([{ ...change(1), at: null }])

    expect(row.when).toBe("")
    expect(row.when).not.toContain("1970")
  })

  it("answers an empty list rather than throwing", () => {
    expect(latestChanges([])).toEqual([])
  })
})

describe("the provisioning-failure line", () => {
  it("is silent for a run that did not fail", () => {
    // Every school in the estate renders this card; almost none failed.
    expect(
      provisioningFailure({
        status: "SUCCEEDED",
        step: "Creating the database",
        at: "2026-09-19T08:12:00Z",
      })
    ).toBeNull()
  })

  it("names the step in the drawn curly quotes", () => {
    const line = provisioningFailure({
      status: "FAILED",
      step: "Creating the database",
      at: "2026-09-19T08:12:00Z",
    })

    expect(line).toBe(
      "Provisioning failed at “Creating the database” on 19 Sep. Start again from"
    )
  })

  it("uses the other drawn sentence when no step was reached", () => {
    /*
     * The quoted form cannot render an empty step — "failed at “”" reads as
     * a rendering fault — so the canvas draws a second sentence for it.
     */
    expect(
      provisioningFailure({
        status: "FAILED",
        step: null,
        at: "2026-09-19T08:12:00Z",
      })
    ).toBe(
      "Provisioning failed before a step could be named on 19 Sep. Start again from"
    )

    expect(
      provisioningFailure({
        status: "FAILED",
        step: "   ",
        at: "2026-09-19T08:12:00Z",
      })
    ).toBe(
      "Provisioning failed before a step could be named on 19 Sep. Start again from"
    )
  })

  it("ends mid-sentence, because the pointer completes it", () => {
    /*
     * The drawn line closes with the underlined "Systems Overview →
     * Provisioning" as a separate element. A full stop here would put one in
     * the middle of the sentence on screen.
     */
    const line = provisioningFailure({
      status: "FAILED",
      step: "Creating the database",
      at: "2026-09-19T08:12:00Z",
    })

    expect(line?.endsWith("Start again from")).toBe(true)
  })
})

describe("the transfer's own refusals", () => {
  it("asks for the person before it asks for the reason", () => {
    // MI:7716 checks them in this order, and an operator who has filled
    // neither should be told to pick somebody before justifying it.
    expect(transferRefusal({ ownerId: null, reason: "" })).toBe(
      CHOOSE_THE_NEW_OWNER
    )
  })

  it("refuses a reason of nothing but spaces", () => {
    /*
     * The drawn guard is `!(tr.why || "").trim()`. Without the trim this
     * writes a blank reason onto a permanent record — and the refusal copy
     * promises the reason stays on it.
     */
    expect(transferRefusal({ ownerId: 4, reason: "   " })).toBe(GIVE_A_REASON)
    expect(GIVE_A_REASON).toBe("Give a reason. It stays on the record.")
  })

  it("passes a complete draft", () => {
    expect(
      transferRefusal({ ownerId: 4, reason: "T. Banda took the account on." })
    ).toBeNull()
  })
})

describe("Open issues' healthy row", () => {
  it("uses the canvas's own chip word and headline", () => {
    // canvas:9016 — a ROW, not an empty state, which is why the card has no
    // authored sentence for the gap.
    expect(NO_ISSUES_SEVERITY).toBe("NONE")
    expect(NO_OPEN_INCIDENTS).toBe("No open incidents")
  })

  it("counts whole days, in the drawn sentence", () => {
    const now = new Date("2026-09-30T12:00:00Z")

    expect(lastIncidentResolved("2026-09-19T12:00:00Z", now)).toBe(
      "Last incident resolved 11 days ago"
    )
  })

  it("says 'today' rather than '0 days ago'", () => {
    /*
     * The drawn sentence's "11 days ago" implies whole days; a resolution
     * stamped twenty minutes ago is today, and "0 days ago" reads as a
     * rendering fault.
     */
    const now = new Date("2026-09-30T12:00:00Z")

    expect(lastIncidentResolved("2026-09-30T11:40:00Z", now)).toBe(
      "Last incident resolved today"
    )
  })

  it("keeps the singular singular", () => {
    const now = new Date("2026-09-30T12:00:00Z")

    expect(lastIncidentResolved("2026-09-29T11:00:00Z", now)).toBe(
      "Last incident resolved 1 day ago"
    )
  })

  it("never counts backwards from a stamp in the future", () => {
    // Clock skew between the API's host and the reader's browser is enough.
    const now = new Date("2026-09-30T12:00:00Z")

    expect(lastIncidentResolved("2026-10-02T12:00:00Z", now)).toBe(
      "Last incident resolved today"
    )
  })
})
