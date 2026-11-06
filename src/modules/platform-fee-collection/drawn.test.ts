import { describe, expect, it } from "vitest"

import {
  accessRateRefusal,
  API_COMING_SOON_SUFFIX,
  API_COMING_SOON_TOAST,
  bankFieldBody,
  effectsDrawn,
  GRANT_LABELS,
  GRANT_UNLABELLED,
  grantRefusal,
  grantRefusalOrNull,
  minorFromTypedNaira,
  modeLine,
  PAID_LIST_PLACEHOLDER_NOTE,
  READ_FAILED,
  READ_FAILED_BUTTON,
  READ_LOADING,
  readState,
  SET_BY_NEVER,
  setByLine,
  toggleWaysToPay,
  BANK_FIELDS,
  MODE_PILLS,
  apiPill,
  lastSyncSaid,
  syncAgo,
  apiKeyPlaceholder,
  unitNote,
  API_CONTROLS_WITHOUT_A_CONSOLE_ROUTE,
  API_FIELD_ROWS,
  syncRunLine,
  couldNotMatchHeading,
  COULD_NOT_MATCH_NOTE,
  refusedWhere,
} from "./drawn"
import { MODE_LABELS } from "./types"

/**
 * THE FEE-COLLECTION SCREEN'S COMPOSED COPY, pinned against the canvas.
 *
 * Every sentence below is SPELLED OUT in the assertion rather than imported
 * from the subject: a test that compares the module to itself passes whatever
 * the lift typed, which is the one failure this discipline exists to catch.
 * Each string here was read off `qhub_handoff/b137/Fee Collection.dc.html` at
 * the line named beside it.
 *
 * The punctuation is asserted as well as the words. The pills carry U+00B7 and
 * the refusals carry U+2014, and "SCHOOL COLLECTS - API" would read as a lift
 * that went through a keyboard that has no middle dot.
 */

const KASU = "KASU"

describe("the mode pill (:143)", () => {
  it("says who holds the money, in the canvas's words", () => {
    expect(MODE_PILLS.qverse.text).toBe("QVERSE COLLECTS ONLINE")
    expect(MODE_PILLS.manual.text).toBe("SCHOOL COLLECTS · MANUAL")
    expect(MODE_PILLS.api.text).toBe("SCHOOL COLLECTS · API")
  })

  it("separates with a middle dot and not a hyphen", () => {
    for (const pill of [MODE_PILLS.manual, MODE_PILLS.api]) {
      expect(pill.text).toContain("·")
      expect(pill.text).not.toContain(" - ")
    }
  })

  /**
   * THE TONE IS THE CANVAS'S TOO, and it is the warning that matters: a school
   * holding its own fees is the state an operator has to notice, which is why
   * both school-collected modes are drawn in `--warn` and Qverse's own mode in
   * `--accent`.
   */
  it("warns on both school-collected modes and only on those", () => {
    expect(MODE_PILLS.manual.color).toBe("var(--warn)")
    expect(MODE_PILLS.manual.background).toBe("var(--warn-bg)")
    expect(MODE_PILLS.api.color).toBe("var(--warn)")
    expect(MODE_PILLS.api.background).toBe("var(--warn-bg)")

    expect(MODE_PILLS.qverse.color).toBe("var(--accent)")
    expect(MODE_PILLS.qverse.background).toBe("var(--accent-soft)")
  })
})

describe("the mode line (:145)", () => {
  it("says Qverse collects everything, and remits monthly", () => {
    expect(modeLine("qverse", KASU)).toBe(
      "Qverse collects every fee online through the gateway and remits KASU's share monthly in Settlements."
    )
  })

  it("says a paid list on manual, and names the bursary's own two powers", () => {
    expect(modeLine("manual", KASU)).toBe(
      "Students pay KASU directly. KASU sends Qverse a list of students who have paid, and those invoices are marked paid. The bursary can also record or confirm single payments. The LMS lock and held results still apply until then."
    )
  })

  it("says an API on api, and says nothing about a list", () => {
    expect(modeLine("api", KASU)).toBe(
      "Students pay KASU directly. KASU's payment system reports who has paid through an API, and Qverse marks those invoices paid. The LMS lock and held results still apply until then."
    )
    expect(modeLine("api", KASU)).not.toContain("a list of students")
  })

  /**
   * THE GATE IS NAMED IN BOTH SCHOOL-COLLECTED MODES.
   *
   * COLLECTION_B115's user ruling replaced "no gates": the LMS locks and the
   * results are held until the fee is marked paid, in `manual` and `api`
   * exactly as in `qverse`. A line that dropped that clause would read as
   * though a school collecting its own fees also turns the gates off, which is
   * the opposite of what was ruled.
   */
  it("keeps the lock clause wherever the school holds the money", () => {
    for (const mode of ["manual", "api"] as const) {
      expect(modeLine(mode, KASU)).toContain(
        "The LMS lock and held results still apply until then."
      )
    }
  })

  it("uses the school's own short name throughout", () => {
    expect(modeLine("manual", "UNILAG")).toContain("Students pay UNILAG")
    expect(modeLine("manual", "UNILAG")).not.toContain("KASU")
  })
})

describe("the effects (:153)", () => {
  const manualInvoice = {
    mode: "manual",
    accessVia: "invoice",
    accessRateMinor: 750000,
  } as const

  it("draws the canvas's four, in its order", () => {
    expect(effectsDrawn(manualInvoice, KASU).map((e) => e.title)).toEqual([
      "Students pay the school",
      "Payments are recorded here",
      "Gates still apply",
      "No remittance statements",
    ])
  })

  it("names the account and rules out card payments", () => {
    expect(effectsDrawn(manualInvoice, KASU)[0]?.said).toBe(
      "The app shows KASU's account and the bursary. No card payments through Qverse."
    )
  })

  it("excepts the access fee once students pay it online", () => {
    expect(
      effectsDrawn({ ...manualInvoice, accessVia: "online" }, KASU)[0]?.said
    ).toBe(
      "The app shows KASU's account and the bursary. No card payments through Qverse, except the access fee."
    )
  })

  it("says the list on manual and the list or API on api", () => {
    expect(effectsDrawn(manualInvoice, KASU)[2]?.said).toBe(
      "The LMS locks and results are held until the list marks the fee paid."
    )
    expect(effectsDrawn({ ...manualInvoice, mode: "api" }, KASU)[2]?.said).toBe(
      "The LMS locks and results are held until the list or API marks the fee paid."
    )
  })

  /**
   * THE INVOICED RATE IS KOBO ON THE WIRE AND NAIRA IN THE SENTENCE.
   *
   * 750000 kobo is ₦7,500 — the column's own default. The failure mode is a
   * factor of a hundred in a sentence a school is invoiced against, and
   * "a number appears" is true either way, so the whole sentence is asserted.
   */
  it("invoices the school at the drawn naira figure", () => {
    expect(effectsDrawn(manualInvoice, KASU)[3]?.said).toBe(
      "Qverse invoices KASU ₦7,500 per registered student each session."
    )
  })

  it("never prints the minor units", () => {
    for (const effect of effectsDrawn(manualInvoice, KASU)) {
      expect(effect.said).not.toContain("750000")
    }
  })

  it("says Qverse keeps the fee instead, once access is paid online", () => {
    expect(
      effectsDrawn({ ...manualInvoice, accessVia: "online" }, KASU)[3]?.said
    ).toBe(
      "Qverse keeps the access fee students pay online; nothing else passes through Qverse."
    )
  })
})

describe("the bank fields (:148)", () => {
  it("draws the three in the canvas's order, with its labels", () => {
    expect(BANK_FIELDS.map((f) => f.label)).toEqual([
      "Bank",
      "Account number",
      "Account name",
    ])
  })

  /**
   * THE READ AND THE WRITE NAME ARE DIFFERENT, which is the whole reason this
   * table exists: the GET answers `bank.accountNumber` and the PUT takes
   * `bankAccountNumber`. A field that sent the read's name would be accepted
   * (every rule is `sometimes`) and change nothing.
   */
  it("knows both names for each field", () => {
    expect(BANK_FIELDS.map((f) => [f.read, f.wire])).toEqual([
      ["name", "bankName"],
      ["accountNumber", "bankAccountNumber"],
      ["accountName", "bankAccountName"],
    ])
  })

  it("gives the account number the mono face and the other two none", () => {
    expect(BANK_FIELDS.map((f) => f.mono)).toEqual([false, true, false])
  })

  it("sends one key, trimmed", () => {
    expect(bankFieldBody("bankName", "  Zenith Bank  ")).toEqual({
      bankName: "Zenith Bank",
    })
  })

  /**
   * AN EMPTIED FIELD CLEARS THE COLUMN. The rules are `nullable` and the
   * columns are too; "" would store a bank whose name is nothing, and
   * `bankIsNamed()` would then have to decide whether that counts.
   */
  it("clears with null rather than with an empty string", () => {
    expect(bankFieldBody("bankAccountName", "   ")).toEqual({
      bankAccountName: null,
    })
  })
})

describe("the ways-to-pay set (:150)", () => {
  it("refuses to uncheck the last one, in the drawn words", () => {
    const change = toggleWaysToPay(["transfer"], "transfer")

    expect(change.refusal).toBe("Keep at least one way to pay.")
    // And nothing is sendable: a caller that read `ways` would PUT an empty
    // set, which is the exact thing the server refuses as
    // COLLECTION_NO_WAY_TO_PAY.
    expect(change.ways).toBeUndefined()
  })

  it("refuses whichever one is last, not transfer in particular", () => {
    expect(toggleWaysToPay(["pos"], "pos").refusal).toBe(
      "Keep at least one way to pay."
    )
  })

  it("unchecks one while others remain", () => {
    expect(toggleWaysToPay(["transfer", "cash", "pos"], "cash").ways).toEqual([
      "transfer",
      "pos",
    ])
  })

  /**
   * AND IT COMPOSES IN THE CANVAS'S ORDER, not the click's.
   *
   * The controller stores its own constant filtered by what arrived, so
   * `["pos", "transfer"]` and `["transfer", "pos"]` are one stored value — and
   * a client that sent the click order would see a diff against the stored row
   * that was only ordering.
   */
  it("checks one back on in transfer, cash, POS order", () => {
    expect(toggleWaysToPay(["pos"], "transfer").ways).toEqual([
      "transfer",
      "pos",
    ])
    expect(toggleWaysToPay(["pos", "transfer"], "cash").ways).toEqual([
      "transfer",
      "cash",
      "pos",
    ])
  })
})

describe("reading the rate field back as kobo (:152)", () => {
  it("takes the plain naira figure a person types", () => {
    expect(minorFromTypedNaira("7500")).toBe(750000)
  })

  /**
   * AND THE FORMATTED FIGURE THE FIELD IS DRAWN WITH, which is what is
   * actually in it: the field opens holding `naira(accessRateMinor)`, so the
   * naira sign and the thousands separators are there before anybody types.
   */
  it("takes the drawn figure, sign and separators and all", () => {
    expect(minorFromTypedNaira("₦7,500")).toBe(750000)
    expect(minorFromTypedNaira("₦1,000,000")).toBe(100_000_000)
  })

  /**
   * THE KOBO FRACTION SURVIVES, which the canvas's own `\D` strip does not.
   *
   * `naira(750050)` draws "₦7,500.50". Stripping every non-digit out of that
   * reads 750050 NAIRA — 75,005,000 kobo, a hundredfold rise in the access fee
   * written by a field nobody meant to edit. This is the exact inverse of the
   * formatter instead.
   */
  it("round-trips a figure with kobo in it", () => {
    expect(minorFromTypedNaira("₦7,500.50")).toBe(750050)
    expect(minorFromTypedNaira("7500.5")).toBe(750050)
    expect(minorFromTypedNaira("7500.05")).toBe(750005)
  })

  it("reads an emptied field as nothing, not as NaN", () => {
    expect(minorFromTypedNaira("")).toBe(0)
    expect(minorFromTypedNaira("₦")).toBe(0)
    expect(minorFromTypedNaira("abc")).toBe(0)
  })

  it("keeps a waived rate at zero", () => {
    // 0 is a real arrangement — the controller permits it in as many words —
    // so it must not be read as "nothing typed, leave it alone".
    expect(minorFromTypedNaira("₦0")).toBe(0)
  })
})

/* ------------------------------------------------ B139 §6a · the open ends */

describe("§6a item 1 · the payment-API mode is not selectable yet", () => {
  /*
   * COMPOSED, NOT RETYPED. §6a's chip reads "School collects · payment API ·
   * coming soon" — the first half is the canvas's label for the stored mode
   * and the suffix is §6a's, so composing them is what keeps the canvas's half
   * the canvas's. A retyped whole would drift the moment the canvas renamed a
   * mode.
   */
  it("adds §6a's suffix to the canvas's own label", () => {
    expect(MODE_LABELS.api + API_COMING_SOON_SUFFIX).toBe(
      "School collects · payment API · coming soon"
    )
    expect(API_COMING_SOON_SUFFIX).toContain("·")
  })

  it("toasts §6a's sentence, character for character", () => {
    expect(API_COMING_SOON_TOAST).toBe(
      "The payment API option opens when Qverse can read a school's system. Use the paid list until then."
    )
  })
})

describe("§6a item 2 · the paid list has no endpoint yet", () => {
  it("is §6a's note, with the address a list can be sent to", () => {
    expect(PAID_LIST_PLACEHOLDER_NOTE).toBe(
      "Uploading the paid list opens in the next Qverse update. Until then, send the list to support@qverselearning.org."
    )
  })
})

describe("§6a item 3 · the access rate's refusal", () => {
  /*
   * THE CEILING IS THE SERVER'S, which is why this is a function of it. §6a:
   * "The access fee can't be more than {ceiling}. Nothing was saved." — and
   * "the canvas ceiling is ₦10,000; use the server's ceiling."
   */
  it("names the ceiling it is handed, through the one money formatter", () => {
    expect(accessRateRefusal(100_000_000)).toBe(
      "The access fee can't be more than ₦1,000,000. Nothing was saved."
    )
  })

  /*
   * KOBO IN. A refusal built from naira would name a figure a hundred times
   * too small, and "₦10,000" is exactly the canvas figure §6a told the lift
   * not to use — so getting this backwards would look like obedience.
   */
  it("reads its ceiling as kobo and not as naira", () => {
    expect(accessRateRefusal(1_000_000)).toContain("₦10,000.")
    expect(accessRateRefusal(1_000_000)).not.toContain("₦1,000,000")
  })

  it("says nothing was saved, because nothing was", () => {
    expect(accessRateRefusal(100_000_000)).toContain("Nothing was saved.")
  })
})

describe("§6a item 4 · who set the mode, and when", () => {
  it("is §6a's line with the name and the drawn instant", () => {
    expect(setByLine("T. Banda", "11 Sep 2025 · 10:00")).toBe(
      "Set by T. Banda · 11 Sep 2025 · 10:00"
    )
  })

  /**
   * B144 §B7 — "Middle dots throughout, no comma."
   *
   * §6a had written the instant with a comma ("{d Mon yyyy, HH:MM}") and the
   * lift used the estate's shared `dayYearTimeWat` spelling instead, recording
   * the departure as a gap for Design. §B7 closes it in the lift's favour and
   * withdraws the comma by name, so the comma is now a regression rather than
   * a difference of opinion — asserted, because nothing else would catch
   * somebody "correcting" the line back to the canvas.
   */
  it("carries no comma anywhere in the line", () => {
    const said = setByLine("T. Banda", "11 Sep 2025 · 10:00")

    expect(said).not.toContain(",")
    expect(said.match(/·/gu)).toHaveLength(2)
  })

  it("has §6a's other half for a school nobody has chosen for", () => {
    expect(SET_BY_NEVER).toBe("Not set yet · Qverse collects online by default")
  })
})

describe("§6a · the three read states", () => {
  it("is §6a's loading line, one ellipsis character and no other copy", () => {
    expect(READ_LOADING).toBe("Loading…")
    expect(READ_LOADING).not.toContain("...")
  })

  /*
   * THE LABELS §6a AND B143 §4 DREW — two plus three. B144 §A2's sixth
   * (`institutions.update`) is asserted on its own below, and the CLOSED SET
   * now belongs to `platform-shared/grants.labelled.test.ts`, which owns §A2's
   * "a test asserts there are no gaps" and checks the table against the 43
   * grants a console route actually gates on.
   *
   * THE COUNT IS DERIVED, NOT WRITTEN. This block asserted a hard-coded five,
   * and §A2's sixth label made it fail — correctly, but the kind of failure
   * where the fix is to retype a number. Counting the entries this test names
   * keeps the two in step.
   */
  it("names the grants §6a and B143 §4 drew labels for", () => {
    const drawnHere = {
      /* §6a */
      "infrastructure.read": "Infrastructure · view",
      "sites.view": "Websites · view",
      /* B143 §4 */
      "regforms.read": "Registration forms · view",
      "regforms.manage": "Registration forms · manage",
      "contracts.read": "Fees & contracts · view",
    } as const

    for (const [grant, label] of Object.entries(drawnHere)) {
      expect(GRANT_LABELS[grant]).toBe(label)
    }

    /*
     * AND NOTHING ELSE SNUCK IN BESIDE THEM. The table may only hold these
     * five plus labels a LATER ruling drew — which today is §A2's one — so a
     * sixth entry nobody ruled still reddens here.
     */
    expect(Object.keys(GRANT_LABELS).length).toBe(
      Object.keys(drawnHere).length + 1
    )
  })

  it("composes §6a's refusal around the drawn label", () => {
    expect(grantRefusal("infrastructure.read")).toBe(
      "Your role can't see this. Ask a platform owner for Infrastructure · view."
    )
    expect(grantRefusal("sites.view")).toBe(
      "Your role can't see this. Ask a platform owner for Websites · view."
    )
  })

  /**
   * B143 §4 — "`grantRefusal()` then composes its existing sentence, and Try
   * again isn't offered."
   *
   * BOTH HALVES. The sentence is the existing composer's, and `readState`
   * returning `retry: false` is what makes the second half true: a 403 is not
   * a failure a button can clear.
   */
  it("composes the same sentence for §4's three, with no retry", () => {
    for (const [grant, label] of [
      ["regforms.read", "Registration forms · view"],
      ["regforms.manage", "Registration forms · manage"],
      ["contracts.read", "Fees & contracts · view"],
    ] as const) {
      const refused = {
        data: { error: { code: "MISSING_PERMISSION", permission: grant } },
      }

      expect(grantRefusal(grant)).toBe(
        `Your role can't see this. Ask a platform owner for ${label}.`
      )

      expect(readState(refused, true)).toEqual({
        text: `Your role can't see this. Ask a platform owner for ${label}.`,
        retry: false,
      })
    }
  })

  /**
   * B144 §A2 — THE WRITE ARM. "Your role can't change this." for a refused
   * press, against "can't see this" for a refused read.
   *
   * §6a drew the read arm only, and a write refused for want of a grant was
   * reaching it — telling an operator they could not SEE a control they could
   * see perfectly well and had just pressed.
   */
  it("says can't CHANGE this for a write, and can't SEE this for a read", () => {
    expect(grantRefusal("contracts.read", "write")).toBe(
      "Your role can't change this. Ask a platform owner for Fees & contracts · view."
    )

    expect(grantRefusal("contracts.read", "read")).toBe(
      "Your role can't see this. Ask a platform owner for Fees & contracts · view."
    )

    /* Read is the default, so §6a's shipped callers are untouched. */
    expect(grantRefusal("contracts.read")).toBe(
      grantRefusal("contracts.read", "read")
    )
  })

  /** §A2's own label for the console's main write grant. */
  it("labels institutions.update", () => {
    expect(GRANT_LABELS["institutions.update"]).toBe("Institutions · edit")
  })

  /**
   * B144 §A2 — AN UNLABELLED GRANT NOW GETS A SENTENCE, which §A2 calls "a
   * bug, but a sentence anyway": a bug because §A2 also rules every console
   * grant must have a label, and 37 do not yet.
   *
   * THIS IS A BEHAVIOUR CHANGE, so both halves are asserted: the composer
   * answers the sentence, and the `OrNull` twin still answers null. The twin
   * exists for `readState` alone, which needs the distinction to decide
   * whether Try again is offered — §6a offers a retry for a read that FAILED
   * and never for one that was REFUSED.
   */
  it("gives an unlabelled grant a sentence, and keeps null for readState", () => {
    expect(grantRefusal("institutions.suspend")).toBe(GRANT_UNLABELLED)
    expect(GRANT_UNLABELLED).toBe(
      "Your role can't do this. Ask a platform owner to check your role."
    )

    expect(grantRefusalOrNull("institutions.suspend")).toBeNull()
    expect(grantRefusalOrNull("contracts.read")).toBe(
      grantRefusal("contracts.read")
    )
  })

  it("still offers Try again for a refusal it cannot name", () => {
    const refused = {
      data: {
        error: {
          code: "MISSING_PERMISSION",
          permission: "institutions.suspend",
        },
      },
    }

    expect(readState(refused, true)).toEqual({ text: READ_FAILED, retry: true })
  })

  it("is §6a's failure line and its button", () => {
    expect(READ_FAILED).toBe("This didn't load. Try again.")
    expect(READ_FAILED_BUTTON).toBe("Try again")
  })
})

describe("which read state a query is in", () => {
  const refusal = (permission: string) => ({
    status: 403,
    data: { error: { code: "MISSING_PERMISSION", permission } },
  })

  it("is loading before the answer arrives", () => {
    expect(readState(null, false)).toEqual({
      text: "Loading…",
      retry: false,
    })
  })

  /*
   * THE REFUSAL IS CHECKED FIRST, AND IT OFFERS NO RETRY. A 403 is not fixed
   * by asking again — the operator needs a platform owner, not a button — so
   * the order of these two branches is the behaviour, not a detail.
   */
  it("names the grant and offers no retry when one is missing", () => {
    expect(readState(refusal("sites.view"), true)).toEqual({
      text: "Your role can't see this. Ask a platform owner for Websites · view.",
      retry: false,
    })
  })

  it("falls through to the retry for a grant with no drawn label", () => {
    expect(readState(refusal("institutions.create"), true)).toEqual({
      text: "This didn't load. Try again.",
      retry: true,
    })
  })

  it("offers the retry for any other failure", () => {
    expect(
      readState({ status: 500, data: { message: "Server Error" } }, true)
    ).toEqual({ text: "This didn't load. Try again.", retry: true })
  })
})

/* ───────── the payment-API card's copy and derivations — :71-101 ───────── */

describe("the payment-API status pill, :187", () => {
  it("names each of the three states in the drawn words", () => {
    expect(apiPill("connected").text).toBe("CONNECTED")
    expect(apiPill("failing").text).toBe("FAILING")
    expect(apiPill("untested").text).toBe("NOT TESTED")
  })

  /*
   * THE UNTESTED TONE IS THE ONE THAT MATTERS. A connection nobody has tested
   * is not a failing one, and drawing it in neg would have an operator
   * chasing a fault that has not happened.
   */
  it("does not draw an untested connection as a failing one", () => {
    expect(apiPill("untested").color).toBe("var(--txt3)")
    expect(apiPill("untested").color).not.toBe(apiPill("failing").color)
    expect(apiPill("connected").color).toBe("var(--accent)")
    expect(apiPill("failing").color).toBe("var(--neg)")
  })

  /* And an unknown word is untested rather than confidently anything. */
  it("treats a status it does not know as untested", () => {
    expect(apiPill("").text).toBe("NOT TESTED")
    expect(apiPill("retrying").text).toBe("NOT TESTED")
  })
})

describe("the last-sync line, :188 over ago() at :173", () => {
  const NOW = new Date("2026-11-05T12:00:00+01:00")

  it("says never when nothing has synced", () => {
    expect(lastSyncSaid(null, NOW)).toBe("Last sync never")
  })

  it("says just now under a minute, and counts the minutes under an hour", () => {
    expect(syncAgo("2026-11-05T11:59:40+01:00", NOW)).toBe("just now")
    expect(syncAgo("2026-11-05T11:35:00+01:00", NOW)).toBe("25 min ago")
    expect(syncAgo("2026-11-05T11:01:00+01:00", NOW)).toBe("59 min ago")
  })

  /*
   * AND FALLS BACK TO THE DATE PAST AN HOUR, through the Lagos-day helper
   * every console date goes through. "61 min ago" is not a sentence anyone
   * reads, and a relative line read off the reader's own clock is what
   * `console-dates.test.ts` exists to stop.
   */
  it("falls back to the date past an hour", () => {
    const said = syncAgo("2026-11-05T10:00:00+01:00", NOW)

    expect(said).not.toContain("min ago")
    expect(said).toContain("2026")
  })

  /* An unparseable instant is never, not NaN. */
  it("says never rather than printing a NaN", () => {
    expect(syncAgo("not a date", NOW)).toBe("never")
    expect(syncAgo("", NOW)).toBe("never")
  })
})

describe("the API key field, :190", () => {
  /*
   * WHETHER, NEVER WHAT — B152 §2. There is no route that returns the value,
   * so the placeholder says the key is set instead of showing anything.
   */
  it("says a stored key is stored, and never shows it", () => {
    expect(apiKeyPlaceholder(true, "KASU")).toBe(
      "Set · stored encrypted · never shown"
    )
  })

  it("asks for the school's own key when there is none", () => {
    expect(apiKeyPlaceholder(false, "KASU")).toBe("Paste the key KASU gave you")
  })
})

describe("what each amount unit means, :195", () => {
  /*
   * THE UNSET BRANCH IS THE IMPORTANT ONE. `api_unit` is nullable with no
   * default, deliberately, and the sentence names the consequence: a wrong
   * unit multiplies or divides every payment by 100.
   */
  it("says the unit is required, and why", () => {
    expect(unitNote(null)).toContain("Required. There's no default")
    expect(unitNote(null)).toContain(
      "multiplies or divides every payment by 100"
    )
  })

  it("reads an example in each unit", () => {
    expect(unitNote("naira")).toBe("1500.00 is read as ₦1,500.00.")
    expect(unitNote("kobo")).toBe("150000 is read as ₦1,500.00.")
  })

  /*
   * AND IT NAMES NO CONTROL THIS CONSOLE HAS NOT GOT. The drawn note ends
   * "Test connection shows the first rows converted, so you can check them."
   * — and Test connection exists only on the school's host, so the clause
   * would point at a button that is not on this screen. Withheld, and raised,
   * rather than re-worded.
   */
  it("does not point the operator at a control the console lacks", () => {
    for (const unit of [null, "naira", "kobo"]) {
      expect(unitNote(unit)).not.toContain("Test connection")
    }

    expect(API_CONTROLS_WITHOUT_A_CONSOLE_ROUTE.map((x) => x.label)).toEqual([
      "Test connection",
      "Sync now",
      "Dismiss",
    ])
  })
})

describe("the field map's five rows, :200", () => {
  /*
   * THE LABELS ARE THE CANVAS'S AND THE KEYS ARE THE SERVER'S. The canvas
   * writes `matric / fee / amount / ref / paidAt`; `SchoolApiFields` names
   * them `matric_no / fee_code / amount_minor / reference / paid_at`, and
   * those are what the map is keyed by and what the PUT validates. A row
   * keyed the canvas's way would write a key the server drops.
   */
  it("uses the drawn labels over the wire's own keys", () => {
    expect(API_FIELD_ROWS).toEqual([
      { key: "matric_no", label: "Matric number" },
      { key: "fee_code", label: "Fee code" },
      { key: "amount_minor", label: "Amount" },
      { key: "reference", label: "Reference" },
      { key: "paid_at", label: "Paid on" },
    ])
  })
})

describe("a sync run's line, :202", () => {
  it("says nothing was found when a run read no rows", () => {
    expect(syncRunLine({ rows: 0, matched: 0, unreadable: 0 })).toBe(
      "No new payments"
    )
  })

  it("counts what matched, and appends what did not", () => {
    expect(syncRunLine({ rows: 4, matched: 4, unreadable: 0 })).toBe(
      "4 matched"
    )
    expect(syncRunLine({ rows: 6, matched: 4, unreadable: 2 })).toBe(
      "4 matched · 2 couldn't match"
    )
  })

  /*
   * THE CLAUSE IS APPENDED ONLY WHEN THERE IS SOMETHING TO SAY — the canvas's
   * `(s.unmatched ? … : "")`. "4 matched · 0 couldn't match" reads as a
   * problem that did not happen.
   */
  it("says nothing about rows that all matched", () => {
    expect(syncRunLine({ rows: 4, matched: 4, unreadable: 0 })).not.toContain(
      "couldn't match"
    )
  })
})

describe("the couldn't-match card, :96-101", () => {
  it("counts the rows in its heading, and keeps the drawn sentence", () => {
    expect(couldNotMatchHeading(2)).toBe("Couldn't match · 2")
    expect(COULD_NOT_MATCH_NOTE).toBe(
      "These invoices stay unpaid until fixed at source and sent again."
    )
  })

  /*
   * WHERE A ROW CAME FROM IS THE SOURCE'S ANSWER, not an inference from the
   * number. An upload names the line in the bursary's own file; a pull has no
   * line to name, and a client guessing from `line` would call line 0 an API
   * row — or worse, send a bursary to line 0 of their spreadsheet.
   */
  it("names an upload's line and an API pull's absence of one", () => {
    expect(refusedWhere({ where: "line", line: 2 })).toBe("Line 2")
    expect(refusedWhere({ where: "api", line: 0 })).toBe("From the API")
  })

  /* And the source wins even when a pulled row carries a number. */
  it("trusts the source over the number it came with", () => {
    expect(refusedWhere({ where: "api", line: 7 })).toBe("From the API")
  })
})
