import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  FEE_AMOUNT_PLACEHOLDER,
  FEE_CANCEL,
  FEE_EDIT,
  FEE_SAVE,
  FEE_SCHEDULE_FOOTER,
  FEE_SCHEDULE_PERMISSION,
  FEE_SCHEDULE_READ_FAILED,
  FEE_SCHEDULE_SUB,
  FEE_SET,
  FEE_UNSET,
  closeEditor,
  feeScheduleTitle,
  feeSetNotice,
  groupLabel,
  openEditor,
  owesReadFailure,
  refusalWords,
  saveRequest,
  toScheduleCard,
  toScheduleGroup,
  typeDraft,
  type FeeEditor,
  type ScheduleCard,
} from "@/modules/portal/data/feeSchedule"
import type {
  WireFeeSchedule,
  WireScheduleFee,
  WireScheduleGroup,
} from "@/services/feeScheduleApi"

const { get, patch } = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, patch },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { feeScheduleApi, feeScheduleKeys } from "@/services/feeScheduleApi"
import {
  FeeSchedule,
  FeeScheduleCard,
} from "@/modules/portal/components/FeeSchedule"

const fee = (over: Partial<WireScheduleFee> = {}): WireScheduleFee => ({
  id: 11,
  name: "Acceptance fee",
  amountMinor: 4_500_000,
  currency: "NGN",
  when: "On admission",
  isActive: true,
  ...over,
})

const group = (over: Partial<WireScheduleGroup> = {}): WireScheduleGroup => ({
  type: "Degree (Undergraduate)",
  typeKey: "DEGREE",
  programmeCount: 24,
  studentCount: 8412,
  meta: "24 programmes · 8,412 students",
  fees: [fee()],
  ...over,
})

const schedule = (over: Partial<WireFeeSchedule> = {}): WireFeeSchedule => ({
  session: "2026/2027",
  sessionId: 7,
  groups: [group()],
  ...over,
})

/** Three types, as the canvas stacks them (IP:3217-3232). */
const THREE = schedule({
  groups: [
    group(),
    group({
      type: "Postgraduate",
      typeKey: "POSTGRADUATE",
      programmeCount: 6,
      studentCount: 640,
      meta: "6 programmes · 640 students",
      fees: [
        fee({ id: 21, name: "Acceptance fee", amountMinor: 6_000_000 }),
        fee({
          id: 22,
          name: "Session fee",
          amountMinor: 26_000_000,
          when: "Each session",
        }),
      ],
    }),
    group({
      type: "Certificate",
      typeKey: "CERTIFICATE",
      programmeCount: 9,
      studentCount: 1120,
      meta: "9 programmes · 1,120 students",
      fees: [
        fee({
          id: 31,
          name: "Course fee",
          amountMinor: null,
          when: "On enrolment",
        }),
      ],
    }),
  ],
})

const answered = (data: WireFeeSchedule) =>
  toScheduleCard({ isPending: false, isError: false, error: null, data })

/** A read refused for the missing permission — the fees.read half of the 403. */
const refusedCard = toScheduleCard({
  isPending: false,
  isError: true,
  error: {
    status: 403,
    message:
      "You are not allowed to perform this action. Missing permission: fees.read.",
    data: {
      message:
        "You are not allowed to perform this action. Missing permission: fees.read.",
    },
  },
})

/** The card alone, given what to draw — to a bursar who may price a fee. */
const drawn = (
  card: ScheduleCard,
  editor: FeeEditor = null,
  canManage = true
) =>
  renderToStaticMarkup(
    createElement(FeeScheduleCard, { card, editor, canManage })
  )

/** The card as the page mounts it, over a read that has already answered. */
const mounted = (data: WireFeeSchedule, canManage = true) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  client.setQueryData(feeScheduleKeys.all, data)

  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(FeeSchedule, { canManage })
    )
  )
}

beforeEach(() => {
  get.mockReset()
  patch.mockReset()
})

describe("the card's own words (IP:1363-1392)", () => {
  it("names the session the SERVER is in, not the drawn one", () => {
    // "2026/2027" at IP:1363 is fixture: the title states whichever session
    // the institution is actually in.
    expect(feeScheduleTitle("2025/2026")).toBe("Fee schedule · 2025/2026")
  })

  it("drops the separator rather than naming a session nobody is in", () => {
    expect(feeScheduleTitle(null)).toBe("Fee schedule")
    expect(feeScheduleTitle("  ")).toBe("Fee schedule")
  })

  it("lifts the subtitle character for character", () => {
    expect(FEE_SCHEDULE_SUB).toBe(
      "Fees are set per programme type — a PGD student is never charged a degree fee. A fee left unset refuses to charge rather than guessing."
    )
  })

  it("lifts the footer character for character", () => {
    expect(FEE_SCHEDULE_FOOTER).toBe(
      "Changing a fee never touches invoices already issued — it applies from the next charge. Every change is logged with your name."
    )
  })

  it("draws the footer's promise on the card, every time", () => {
    // The sentence is the whole of the ruling a bursar can see from here:
    // that setting a price does not re-open a debt somebody already owes.
    expect(drawn(answered(THREE))).toContain(FEE_SCHEDULE_FOOTER)
    expect(drawn(answered(schedule({ groups: [] })))).toContain(
      FEE_SCHEDULE_FOOTER
    )
  })
})

describe("a payload of programme types", () => {
  it("draws one group per type, in the order the server sent them", () => {
    const html = mounted(THREE)

    const degree = html.indexOf("Degree (Undergraduate)")
    const pgd = html.indexOf("Postgraduate")
    const certificate = html.indexOf("Certificate")

    expect(degree).toBeGreaterThan(-1)
    expect(degree).toBeLessThan(pgd)
    expect(pgd).toBeLessThan(certificate)
  })

  it("draws each group's meta beside its name", () => {
    const html = mounted(THREE)

    expect(html).toContain("24 programmes · 8,412 students")
    expect(html).toContain("6 programmes · 640 students")
    expect(html).toContain("9 programmes · 1,120 students")
  })

  it("draws every fee of every group, with when it is charged", () => {
    const html = mounted(THREE)

    expect(html).toContain("Session fee")
    expect(html).toContain("Course fee")
    expect(html).toContain("On admission")
    expect(html).toContain("Each session")
    expect(html).toContain("On enrolment")
  })

  it("carries the group's KEY onto its rows, not its display name", () => {
    // The write is made against "DEGREE"; "Degree (Undergraduate)" is what
    // the card calls it, and the endpoint 422s on it.
    const rows = toScheduleGroup(group()).fees

    expect(rows[0]?.typeKey).toBe("DEGREE")
  })

  it("leaves the column blank for a fee with no charge point recorded", () => {
    const row = toScheduleGroup(group({ fees: [fee({ when: null })] })).fees[0]

    expect(row?.when).toBe("")
  })
})

describe("a fee nobody has priced (README:1577-1578)", () => {
  const unpriced = answered(
    schedule({ groups: [group({ fees: [fee({ amountMinor: null })] })] })
  )

  it("says the ruled sentence, character for character", () => {
    expect(FEE_UNSET).toBe("not set — refuses to charge")
  })

  it("puts it in the amount cell, in warn", () => {
    const cell =
      /<div class="portal-mono" style="([^"]*)">not set — refuses to charge<\/div>/.exec(
        drawn(unpriced)
      )

    expect(cell).not.toBeNull()
    expect(cell?.[1]).toContain("color:var(--warn)")
  })

  it("never guesses a figure for it", () => {
    const html = drawn(unpriced)

    expect(html).not.toContain("₦0")
    expect(html).not.toContain(">₦")
  })

  it("offers 'Set fee' on it and 'Edit' on a fee that has one", () => {
    expect(drawn(unpriced)).toContain(FEE_SET)
    expect(drawn(unpriced)).not.toContain(`>${FEE_EDIT}<`)

    const priced = drawn(answered(schedule()))

    expect(priced).toContain(FEE_EDIT)
    expect(priced).not.toContain(FEE_SET)
  })

  it("offers neither to a reader who may not price a fee (README:1633)", () => {
    // "No dead controls — everything clickable does something real." The
    // read is fees.read and the write is fees.manage; an Edit offered to an
    // account holding only the first is a button that answers 403.
    const readOnly = drawn(unpriced, null, false)

    expect(readOnly).not.toContain(FEE_SET)
    expect(readOnly).not.toContain(FEE_EDIT)
    expect(readOnly).not.toContain("<button")
    // And the schedule itself still reads, which is what they came for.
    expect(readOnly).toContain(FEE_UNSET)
    expect(readOnly).toContain("Acceptance fee")
  })

  it("draws a priced fee in the card's own colour, not warn", () => {
    const cell = /<div class="portal-mono" style="([^"]*)">₦45,000<\/div>/.exec(
      drawn(answered(schedule()))
    )

    expect(cell).not.toBeNull()
    expect(cell?.[1]).toContain("color:var(--txt)")
  })
})

describe("money is minor units on the wire and naira on the card", () => {
  it("renders an answer of 5,000,000 kobo as ₦50,000", () => {
    // The contract W5-B68-BE-2 handed over: `amountMinor` is MINOR units
    // while the control is drawn in MAJOR ones (IP:3229). A card that read
    // the figure as naira would print ₦5,000,000 for a ₦50,000 fee.
    const row = toScheduleGroup(
      group({ fees: [fee({ amountMinor: 5_000_000 })] })
    ).fees[0]

    expect(row?.amount).toBe("₦50,000")
  })

  it("sends a draft of '50000' as 5,000,000 kobo", () => {
    // The same conversion the other way, and the one that is dangerous:
    // forwarded unmultiplied, a bursar's ₦50,000 becomes ₦500.00 — accepted,
    // logged, and a hundredth of the fee they meant to set.
    expect(
      saveRequest({ feeId: 11, typeKey: "DEGREE", draft: "50000" })
    ).toEqual({
      feeTypeId: 11,
      programCategory: "DEGREE",
      amountMinor: 5_000_000,
    })
  })

  it("seeds the editor from the amount in naira, never in kobo", () => {
    expect(openEditor(toScheduleGroup(group()).fees[0]!)).toEqual({
      feeId: 11,
      typeKey: "DEGREE",
      draft: "45000",
    })
  })

  it("starts a fee nobody has priced from an empty field", () => {
    const row = toScheduleGroup(group({ fees: [fee({ amountMinor: null })] }))
      .fees[0]

    expect(openEditor(row!)?.draft).toBe("")
  })

  it("names the money rather than writing ₦ over a fee billed in another", () => {
    const row = toScheduleGroup(
      group({ fees: [fee({ amountMinor: 1_200_00, currency: "USD" })] })
    ).fees[0]

    expect(row?.amount).toBe("$1,200")
  })
})

describe("the inline editor (IP:1380-1382, 3239-3243)", () => {
  const editor: FeeEditor = { feeId: 11, typeKey: "DEGREE", draft: "45000" }

  it("keeps digits and nothing else out of what is typed", () => {
    expect(typeDraft(editor, "4a5,b00 0")?.draft).toBe("45000")
    expect(typeDraft(editor, "₦50,000")?.draft).toBe("50000")
    expect(typeDraft(editor, "abc")?.draft).toBe("")
  })

  it("leaves a closed editor closed", () => {
    expect(typeDraft(null, "45000")).toBeNull()
  })

  it("draws the field, its placeholder and both controls on the open row", () => {
    const html = drawn(answered(schedule()), editor)

    expect(html).toContain(FEE_AMOUNT_PLACEHOLDER)
    expect(html).toContain('value="45000"')
    expect(html).toContain(FEE_SAVE)
    expect(html).toContain(FEE_CANCEL)
    // The row's own control is gone while its editor is open — the canvas
    // draws one or the other, never both (IP:1379-1386).
    expect(html).not.toContain(`>${FEE_EDIT}<`)
  })

  it("opens on one row only", () => {
    const html = drawn(answered(THREE), editor)

    expect(html.match(new RegExp(FEE_SAVE, "g"))).toHaveLength(1)
  })

  it("sends nothing on Cancel", async () => {
    // Cancel closes the editor, and a closed editor has no request in it —
    // which is the whole of what the control does. Nothing reaches the
    // endpoint, so nothing about the fee changes.
    const closed = closeEditor()

    expect(closed).toBeNull()
    expect(saveRequest(closed)).toBeNull()

    await Promise.resolve()

    expect(patch).not.toHaveBeenCalled()
    expect(drawn(answered(schedule()), closed)).not.toContain(FEE_SAVE)
  })

  it("sends nothing for a field nobody has finished (IP:3242)", () => {
    // `if (!v3) return` — an empty field is not a request to clear a fee.
    // The endpoint clears one with an explicit null and no control draws it.
    expect(saveRequest({ ...editor, draft: "" })).toBeNull()
    expect(saveRequest({ ...editor, draft: "0" })).toBeNull()
  })

  it("patches the fee's own route with the group it was edited in", async () => {
    patch.mockResolvedValue({ typeKey: "DEGREE", fee: fee() })

    await feeScheduleApi.setAmount({
      feeTypeId: 11,
      programCategory: "DEGREE",
      amountMinor: 5_000_000,
    })

    expect(patch).toHaveBeenCalledWith(
      "/fees/schedule/11",
      { programCategory: "DEGREE", amountMinor: 5_000_000 },
      { access_token: true }
    )
  })
})

describe("what the bell says once a fee is set (IP:3242-3243)", () => {
  it("is the drawn sentence, built from the server's answer", () => {
    expect(
      feeSetNotice("Degree (Undergraduate)", fee({ amountMinor: 4_500_000 }))
    ).toBe(
      "Acceptance fee for Degree (Undergraduate) set to ₦45,000 — applies from the next charge · logged"
    )
  })

  it("withholds the sentence when the answer carries no amount", () => {
    expect(
      feeSetNotice("Degree (Undergraduate)", fee({ amountMinor: null }))
    ).toBeNull()
  })

  it("names the group in the words the card draws it in", () => {
    const groups = answered(THREE).groups

    expect(groupLabel(groups, "POSTGRADUATE")).toBe("Postgraduate")
  })

  it("falls back to the key rather than to a group it cannot see", () => {
    expect(groupLabel(answered(THREE).groups, "SECONDARY_SCHOOL")).toBe(
      "SECONDARY_SCHOOL"
    )
  })
})

describe("a read this account may not make", () => {
  const refused = refusedCard

  it("names the permission it takes", () => {
    const html = drawn(refused)

    expect(html).toContain("Missing permission:")
    expect(html).toContain(FEE_SCHEDULE_PERMISSION)
  })

  it("never draws it as an institution that has priced nothing", () => {
    // The failure this card cannot afford: a bursar told by omission that
    // every fee is unset, on the one surface that explains why a charge
    // refuses.
    expect(refused.groups).toBeNull()
    expect(drawn(refused)).not.toContain(FEE_UNSET)
  })

  it("keeps the card's title and its footer, which are still true", () => {
    const html = drawn(refused)

    expect(html).toContain("Fee schedule")
    expect(html).toContain(FEE_SCHEDULE_FOOTER)
  })

  it("tells a failed read apart from an empty one and from one still out", () => {
    const failed = toScheduleCard({
      isPending: false,
      isError: true,
      error: { status: 500, message: "Server error (500)" },
    })
    const pending = toScheduleCard({
      isPending: true,
      isError: false,
      error: null,
    })

    expect(failed).toMatchObject({
      groups: null,
      failed: true,
      refused: false,
    })
    expect(pending).toMatchObject({
      groups: null,
      loading: true,
      failed: false,
    })
    expect(answered(schedule({ groups: [] })).groups).toEqual([])
  })
})

describe("one fee id, drawn in more than one group", () => {
  /**
   * The case the server produces on every tenant alive today: a fee keyed to
   * NO programme type is the institution's fee for everybody, so
   * FeeScheduleController::feesFor() lets it fall through into every group
   * (:287) and stamps each copy with the same `id` (:319-320) —
   * FeeScheduleReadTest pins exactly that for DEGREE, POSTGRADUATE and
   * CERTIFICATE.
   *
   * The canvas keys its editor on `f.id` because its own fixture ids are
   * unique per group ("dg-acc" · "pgd-acc", IP:3217-3227). The server's are
   * not, so the card keys on the fee AND the group.
   */
  const SHARED = schedule({
    groups: [
      group({ fees: [fee({ id: 11 })] }),
      group({
        type: "Postgraduate",
        typeKey: "POSTGRADUATE",
        meta: "6 programmes · 640 students",
        fees: [fee({ id: 11 })],
      }),
    ],
  })

  const onDegree: FeeEditor = { feeId: 11, typeKey: "DEGREE", draft: "45000" }

  it("opens the editor on the group it was opened in, and on no other", () => {
    const html = drawn(answered(SHARED), onDegree)

    // One field, one Save, one Cancel — not one per group carrying the fee.
    expect(html.match(/<input/g)).toHaveLength(1)
    expect(html.match(new RegExp(`>${FEE_SAVE}<`, "g"))).toHaveLength(1)
    expect(html.match(new RegExp(`>${FEE_CANCEL}<`, "g"))).toHaveLength(1)
  })

  it("leaves the other group's copy of the same fee reading, not writable", () => {
    // Keyed on the id alone, BOTH rows open: a bursar types into the copy
    // drawn under Postgraduate and Save writes DEGREE, because the request
    // carries the group the Edit was first pressed in
    // (saveRequest → programCategory).
    const html = drawn(answered(SHARED), onDegree)

    expect(html.match(new RegExp(`>${FEE_EDIT}<`, "g"))).toHaveLength(1)
  })

  it("still writes against the group the editor was opened in", () => {
    expect(saveRequest(onDegree)?.programCategory).toBe("DEGREE")
    expect(
      saveRequest({ ...onDegree, typeKey: "POSTGRADUATE" })?.programCategory
    ).toBe("POSTGRADUATE")
  })
})

describe("a read that failed (README:1633)", () => {
  const failed = toScheduleCard({
    isPending: false,
    isError: true,
    error: { status: 500, message: "Server error (500)" },
  })

  it("owes the page a line, because the card draws nothing to say it", () => {
    // Unlike the held queue beside it this card has no drawn empty sentence
    // to suppress, so a 500 and an institution that has priced nothing are
    // the same picture. "Refusals name the missing permission; errors say
    // what happens next."
    expect(owesReadFailure(failed)).toBe(true)
    expect(FEE_SCHEDULE_READ_FAILED).toBe(
      "That fee schedule could not be read."
    )
  })

  it("is told apart from an institution that has simply priced nothing", () => {
    const empty = answered(schedule({ groups: [] }))

    expect(empty.groups).toEqual([])
    expect(owesReadFailure(empty)).toBe(false)
    // The two draw the same rows — none — so the difference has to reach the
    // page some other way, and this is it.
    expect(drawn(failed)).not.toContain(FEE_UNSET)
  })

  it("owes nothing for a refusal or for a read still out", () => {
    // A refusal names itself on the card's own face; saying it again in the
    // bell would be a line about a state the reader is looking at.
    const pending = toScheduleCard({
      isPending: true,
      isError: false,
      error: null,
    })

    expect(owesReadFailure(refusedCard)).toBe(false)
    expect(owesReadFailure(pending)).toBe(false)
  })

  it("owes it once per failed read, not once per render", () => {
    // The effect depends on `card.failed` alone: the error object is a new
    // identity on every retry and would queue a line each time.
    const again = toScheduleCard({
      isPending: false,
      isError: true,
      error: { status: 500, message: "Server error (500)" },
    })

    expect(owesReadFailure(failed)).toBe(owesReadFailure(again))
    expect(failed.failed).toBe(true)
  })
})

describe("a deactivated fee is not drawn as a live price", () => {
  // The backend lists it deliberately: "hiding it would take the reader's
  // only explanation for why a charge under that name refuses"
  // (FeeScheduleController.php:274-277). Drawn in the live colour, the row
  // says the opposite — that ₦45,000 is what this institution charges.
  const off = answered(
    schedule({ groups: [group({ fees: [fee({ isActive: false })] })] })
  )

  const monoCell = (html: string) =>
    /<div class="portal-mono" style="([^"]*)">₦45,000<\/div>/.exec(html)?.[1] ??
    null

  it("carries the flag onto the row rather than dropping it", () => {
    expect(toScheduleGroup(group()).fees[0]?.isActive).toBe(true)
    expect(
      toScheduleGroup(group({ fees: [fee({ isActive: false })] })).fees[0]
        ?.isActive
    ).toBe(false)
  })

  it("keeps the exact amount it would charge", () => {
    expect(drawn(off)).toContain("₦45,000")
  })

  it("draws that amount at a different colour from the same live one", () => {
    const live = monoCell(drawn(answered(schedule())))
    const muted = monoCell(drawn(off))

    expect(live).toContain("color:var(--txt)")
    expect(muted).toContain("color:var(--txt4)")
    expect(muted).not.toBe(live)
  })
})

describe("the two refusals this endpoint gives", () => {
  it("says the server's own words rather than guessing the cause", () => {
    // requireStaff turns a SELF-SCOPED caller away first
    // (AuthorizesFee.php:43) and only then checks fees.read (:45). An
    // account that holds the permission must not be told it lacks one.
    const selfScoped = toScheduleCard({
      isPending: false,
      isError: true,
      error: {
        status: 403,
        message: "You are not allowed to view this data.",
        data: { message: "You are not allowed to view this data." },
      },
    })

    expect(selfScoped.refusedWords).toBe(
      "You are not allowed to view this data."
    )

    const html = drawn(selfScoped)

    expect(html).toContain("You are not allowed to view this data.")
    expect(html).not.toContain("Missing permission:")
  })

  it("carries the permission's own refusal through unchanged", () => {
    expect(refusedCard.refusedWords).toBe(
      "You are not allowed to perform this action. Missing permission: fees.read."
    )
  })

  it("falls back to the lifted treatment when the server gave no words", () => {
    const bare = toScheduleCard({
      isPending: false,
      isError: true,
      error: { status: 403, message: "Forbidden" },
    })

    expect(bare.refusedWords).toBeNull()
    expect(refusalWords({ status: 403, message: "Forbidden" })).toBeNull()

    const html = drawn(bare)

    expect(html).toContain("Missing permission:")
    expect(html).toContain(FEE_SCHEDULE_PERMISSION)
  })
})
