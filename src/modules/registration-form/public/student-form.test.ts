import { describe, expect, it } from "vitest"

import type {
  Answer,
  RenderableField,
} from "@/modules/registration-form/components/field-renderer"
import type { CheckContext } from "@/modules/registration-form/public/answer-check"
import {
  REVIEW_DESCRIPTION,
  REVIEW_TITLE,
  allFields,
  answerShown,
  clampStep,
  errorBannerSaid,
  fieldsOn,
  progressStrip,
  reviewSections,
  savedAtSaid,
  stepAfter,
  stepBefore,
  stepHeading,
  stepLabels,
  stepNumberSaid,
  stepRefusals,
} from "@/modules/registration-form/public/student-form"
import type { PublicStep } from "@/modules/registration-form/public/types"

/**
 * THE STUDENT'S WAY THROUGH THE FORM — S9B.3.
 *
 * Every string asserted here is the canvas's (`:245-265`), and the counting
 * follows its own: "Review & submit" is the last STEP, not a phase beside
 * them, so a three-step form has four.
 */

const BRAND = "#7A1F2B"

const CTX: CheckContext = {
  matricPattern: null,
  matricExample: null,
  short: "KASU",
}

const field = (over: Partial<RenderableField> = {}): RenderableField => ({
  id: 1,
  position: 1,
  type: "text",
  label: "Surname",
  help: null,
  required: true,
  locked: null,
  condition: null,
  ...over,
})

const STEPS: PublicStep[] = [
  {
    id: 1,
    position: 1,
    title: "Admission",
    description: "We check these against the registry's list.",
    fields: [
      field({ id: 10, position: 1, label: "Matric number" }),
      field({ id: 11, position: 2, label: "Surname" }),
    ],
  },
  {
    id: 2,
    position: 2,
    title: "Your details",
    description: null,
    fields: [field({ id: 20, position: 1, label: "Phone", type: "phone" })],
  },
]

const answers = (pairs: Array<[number, Answer]> = []) =>
  new Map<number, Answer>(pairs)

describe("the steps a student is shown", () => {
  /** The review is appended, so a two-step form has three labels. */
  it("puts the review after the registrar's own steps", () => {
    expect(stepLabels(STEPS)).toEqual([
      "Admission",
      "Your details",
      REVIEW_TITLE,
    ])
  })

  it("counts the review in the step number line", () => {
    expect(stepNumberSaid(0, STEPS.length)).toBe("STEP 1 OF 3")
    expect(stepNumberSaid(1, STEPS.length)).toBe("STEP 2 OF 3")
    expect(stepNumberSaid(2, STEPS.length)).toBe("STEP 3 OF 3")
  })

  /** And cannot count past the end, whatever step it is handed. */
  it("never numbers a step past the last", () => {
    expect(stepNumberSaid(9, STEPS.length)).toBe("STEP 3 OF 3")
  })

  it("gives the review step its own drawn heading", () => {
    expect(stepHeading(STEPS, 2)).toEqual({
      title: REVIEW_TITLE,
      description: REVIEW_DESCRIPTION,
    })
  })

  it("uses the registrar's title and description for a real step", () => {
    expect(stepHeading(STEPS, 0)).toEqual({
      title: "Admission",
      description: "We check these against the registry's list.",
    })
  })

  /**
   * AN EMPTY DESCRIPTION IS NO DESCRIPTION, not an empty line — the canvas's
   * `stepDescOn: !!steps[step].desc`.
   *
   * AND WHITESPACE IS NOT EMPTY, which is the drawn behaviour rather than a
   * preference: `!!"   "` is true, so the canvas draws that line. Trimming it
   * here would be this file deciding something the canvas decided otherwise,
   * for a string only a registrar who typed spaces into the box can produce.
   */
  it("draws no description where the registrar wrote none", () => {
    expect(stepHeading(STEPS, 1)).toEqual({
      title: "Your details",
      description: null,
    })

    expect(
      stepHeading([{ ...STEPS[1], description: "" }], 0).description
    ).toBeNull()

    expect(
      stepHeading([{ ...STEPS[1], description: "   " }], 0).description
    ).toBe("   ")
  })
})

describe("the progress strip", () => {
  it("paints the brand up to and including the step in hand", () => {
    const strip = progressStrip(stepLabels(STEPS), 1, 1, BRAND)

    expect(strip.map((row) => row.bar)).toEqual([
      BRAND,
      BRAND,
      "var(--line-strong)",
    ])
  })

  it("inks the current step hardest and the unreached softest", () => {
    const strip = progressStrip(stepLabels(STEPS), 1, 1, BRAND)

    expect(strip.map((row) => row.color)).toEqual([
      "var(--txt2)",
      "var(--txt)",
      "var(--txt4)",
    ])
    expect(strip.map((row) => row.weight)).toEqual([500, 600, 500])
  })

  /**
   * ONLY BACKWARDS, AND ONLY AS FAR AS THEY HAVE BEEN. Forward is not
   * navigation — it would skip the gate the Continue button is. `reached` is
   * the furthest step opened, so a student on step 0 who had got to step 2 can
   * still jump back to it.
   */
  it("lets a student return to a step they have reached, and no further", () => {
    expect(
      progressStrip(stepLabels(STEPS), 0, 2, BRAND).map((row) => row.reachable)
    ).toEqual([true, true, true])

    expect(
      progressStrip(stepLabels(STEPS), 0, 0, BRAND).map((row) => row.reachable)
    ).toEqual([true, false, false])
  })

  /** The current step is always reachable, even if `reached` lags behind it. */
  it("never locks the step the student is on", () => {
    expect(progressStrip(stepLabels(STEPS), 2, 0, BRAND)[2].reachable).toBe(
      true
    )
  })
})

describe("which questions a step asks", () => {
  it("asks the step's own fields, in position order", () => {
    expect(fieldsOn(STEPS, 0, answers()).map((f) => f.id)).toEqual([10, 11])
  })

  it("asks nothing on the review step", () => {
    expect(fieldsOn(STEPS, 2, answers())).toEqual([])
  })

  /**
   * A CONDITION CAN POINT AT AN EARLIER STEP, which is the case that makes
   * `allFields` necessary. `visibleFields` resolves the condition against the
   * index it is given, so a step's own fields alone would leave this question
   * hidden for ever — its source would not be in the index, and an unanswered
   * source shows nothing.
   */
  it("resolves a condition whose source is on another step", () => {
    const steps: PublicStep[] = [
      {
        ...STEPS[0],
        fields: [field({ id: 10, position: 1, type: "yesno" })],
      },
      {
        ...STEPS[1],
        fields: [
          field({
            id: 20,
            position: 1,
            label: "Which hostel?",
            condition: { fieldId: 10, op: "is", value: "Yes" },
          }),
        ],
      },
    ]

    expect(fieldsOn(steps, 1, answers([[10, "Yes"]])).map((f) => f.id)).toEqual(
      [20]
    )
    expect(fieldsOn(steps, 1, answers([[10, "No"]]))).toEqual([])
    expect(fieldsOn(steps, 1, answers())).toEqual([])
  })

  it("flattens every step's fields for that index", () => {
    expect(allFields(STEPS).map((f) => f.id)).toEqual([10, 11, 20])
  })
})

describe("the gate on a step", () => {
  it("refuses the answers that are not ready", () => {
    const refusals = stepRefusals(STEPS, 0, answers(), null, CTX)

    expect([...refusals.keys()]).toEqual([10, 11])
    expect(refusals.get(10)).toEqual({ code: "REQUIRED" })
  })

  it("passes a step whose answers are all given", () => {
    const refusals = stepRefusals(
      STEPS,
      0,
      answers([
        [10, "KASU/2026/10234"],
        [11, "Okafor"],
      ]),
      null,
      CTX
    )

    expect(refusals.size).toBe(0)
  })

  /** A hidden question is not asked, so it cannot hold the student up. */
  it("ignores a question the conditions have hidden", () => {
    const steps: PublicStep[] = [
      {
        ...STEPS[0],
        fields: [
          field({ id: 10, position: 1, type: "yesno" }),
          field({
            id: 11,
            position: 2,
            condition: { fieldId: 10, op: "is", value: "Yes" },
          }),
        ],
      },
    ]

    expect(stepRefusals(steps, 0, answers([[10, "No"]]), null, CTX).size).toBe(
      0
    )
  })

  /**
   * THE CONSENT BOX IS THE REVIEW STEP'S GATE. It sits outside the steps in
   * the payload, and the canvas counts it as the review step's only checkable
   * field — a student cannot submit without it, so the gate has to be where
   * the box is drawn.
   */
  it("checks the consent box on the review step", () => {
    const consent = field({ id: 99, type: "consent", label: "I agree" })

    expect(stepRefusals(STEPS, 2, answers(), consent, CTX).get(99)).toEqual({
      code: "REQUIRED",
    })

    expect(
      stepRefusals(STEPS, 2, answers([[99, true]]), consent, CTX).size
    ).toBe(0)
  })

  it("has nothing to check on a review step for a form with no consent box", () => {
    expect(stepRefusals(STEPS, 2, answers(), null, CTX).size).toBe(0)
  })

  /* ───────── B224 ask 5 · the second choice programme ───────── */

  /**
   * THE RULING'S OWN SENTENCE: "Refused when it equals the first choice."
   *
   * ⚠ THE DISCRIMINATING PART IS WHICH FIELD CARRIES THE REFUSAL. The two
   * answers are equal symmetrically, so a build that refused both — or refused
   * the first — passes "a match is refused" and still tells the applicant to
   * change the answer the sentence tells them to keep.
   */
  describe("the second choice programme", () => {
    const programmeSteps = (
      first: string,
      second: string,
      secondRequired = false
    ): { steps: PublicStep[]; answers: Map<number, Answer> } => ({
      steps: [
        {
          ...STEPS[0],
          title: "Programme choice",
          fields: [
            field({
              id: 30,
              position: 1,
              type: "programme",
              label: "First choice programme",
              locked: "programme",
              options: ["Microbiology", "Law"],
            }),
            field({
              id: 31,
              position: 2,
              type: "programme",
              label: "Second choice programme",
              required: secondRequired,
              options: ["Microbiology", "Law"],
            }),
          ],
        },
      ],
      answers: answers([
        [30, first],
        [31, second],
      ]),
    })

    it("refuses a second choice that equals the first, and only that field", () => {
      const { steps, answers: given } = programmeSteps(
        "Microbiology",
        "Microbiology"
      )

      const refusals = stepRefusals(steps, 0, given, null, CTX)

      expect([...refusals.keys()]).toEqual([31])
      expect(refusals.get(31)).toEqual({ code: "SECOND_CHOICE_SAME_AS_FIRST" })
    })

    it("accepts a different second choice", () => {
      const { steps, answers: given } = programmeSteps("Microbiology", "Law")

      expect(stepRefusals(steps, 0, given, null, CTX).size).toBe(0)
    })

    /**
     * IT IS OPTIONAL, so an unanswered second choice is not a match with an
     * unanswered first — which would refuse every applicant who has answered
     * neither question yet.
     */
    it("does not refuse two unanswered programme questions as a match", () => {
      const { steps, answers: given } = programmeSteps("", "")

      const refusals = stepRefusals(steps, 0, given, null, CTX)

      /*
       * THE FIRST CHOICE IS REQUIRED, so it is refused — by its own rule, not
       * by this one. What must not happen is the OPTIONAL second choice being
       * refused for matching an empty first choice, which is every applicant
       * who has answered neither question yet.
       */
      expect(refusals.get(30)).toEqual({ code: "REQUIRED" })
      expect(refusals.has(31)).toBe(false)
    })

    it("does not refuse a blank second choice under an answered first", () => {
      const { steps, answers: given } = programmeSteps("Microbiology", "")

      expect(stepRefusals(steps, 0, given, null, CTX).size).toBe(0)
    })

    /**
     * AND A THIRD PICKER A REGISTRAR ADDED IS JUDGED THE SAME WAY. Nothing in
     * the rule is about there being exactly two.
     */
    it("refuses any further programme question that matches the first", () => {
      const steps: PublicStep[] = [
        {
          ...STEPS[0],
          fields: [
            field({
              id: 30,
              position: 1,
              type: "programme",
              locked: "programme",
              label: "First choice programme",
              options: ["Microbiology", "Law"],
            }),
            field({
              id: 31,
              position: 2,
              type: "programme",
              required: false,
              label: "Second choice programme",
              options: ["Microbiology", "Law"],
            }),
            field({
              id: 32,
              position: 3,
              type: "programme",
              required: false,
              label: "Third choice programme",
              options: ["Microbiology", "Law"],
            }),
          ],
        },
      ]

      const given = answers([
        [30, "Law"],
        [31, "Microbiology"],
        [32, "Law"],
      ])

      const refusals = stepRefusals(steps, 0, given, null, CTX)

      expect([...refusals.keys()]).toEqual([32])
    })

    /**
     * A FIELD'S OWN REFUSAL WINS. A required-but-empty picker is REQUIRED
     * before it is anything else.
     */
    it("leaves REQUIRED in place on an empty required second choice", () => {
      const { steps, answers: given } = programmeSteps("Microbiology", "", true)

      expect(stepRefusals(steps, 0, given, null, CTX).get(31)).toEqual({
        code: "REQUIRED",
      })
    })

    /**
     * THE FIRST CHOICE IS SOUGHT ACROSS EVERY STEP. A registrar may move
     * either question, and a refusal that stopped applying because of a drag
     * is worse than none.
     */
    it("finds the first choice on an earlier step", () => {
      const steps: PublicStep[] = [
        {
          ...STEPS[0],
          fields: [
            field({
              id: 30,
              position: 1,
              type: "programme",
              label: "First choice programme",
              locked: "programme",
              options: ["Microbiology", "Law"],
            }),
          ],
        },
        {
          ...STEPS[1],
          fields: [
            field({
              id: 31,
              position: 1,
              type: "programme",
              label: "Second choice programme",
              required: false,
              options: ["Microbiology", "Law"],
            }),
          ],
        },
      ]

      const given = answers([
        [30, "Law"],
        [31, "Law"],
      ])

      expect(stepRefusals(steps, 1, given, null, CTX).get(31)).toEqual({
        code: "SECOND_CHOICE_SAME_AS_FIRST",
      })
    })
  })
})

describe("the banner above a step that is not ready", () => {
  it("counts in words for one and in figures for more", () => {
    expect(errorBannerSaid(1)).toBe(
      "One answer needs fixing before you continue."
    )
    expect(errorBannerSaid(3)).toBe(
      "3 answers need fixing before you continue."
    )
  })

  it("says nothing when the step is ready", () => {
    expect(errorBannerSaid(0)).toBeNull()
    expect(errorBannerSaid(-1)).toBeNull()
  })
})

describe("the review listing", () => {
  it("lists each step's questions with the answers given", () => {
    expect(
      reviewSections(
        STEPS,
        answers([
          [10, "KASU/2026/10234"],
          [11, "Okafor"],
          [20, "08031234567"],
        ])
      )
    ).toEqual([
      {
        step: 0,
        title: "Admission",
        rows: [
          { label: "Matric number", value: "KASU/2026/10234" },
          { label: "Surname", value: "Okafor" },
        ],
      },
      {
        step: 1,
        title: "Your details",
        rows: [{ label: "Phone", value: "08031234567" }],
      },
    ])
  })

  /** Each section carries its own index, so Edit can go back to that step. */
  it("names the step each section came from", () => {
    expect(reviewSections(STEPS, answers()).map((s) => s.step)).toEqual([0, 1])
  })

  /** A text block asks nothing, so there is nothing to check against it. */
  it("leaves text blocks out", () => {
    const steps: PublicStep[] = [
      {
        ...STEPS[0],
        fields: [
          field({ id: 10, position: 1, type: "note", label: "Read this" }),
          field({ id: 11, position: 2, label: "Surname" }),
        ],
      },
    ]

    expect(reviewSections(steps, answers([[11, "Okafor"]]))[0].rows).toEqual([
      { label: "Surname", value: "Okafor" },
    ])
  })
})

describe("one answer as the review shows it", () => {
  it("shows a dash for a question that was left alone", () => {
    for (const value of [undefined, null, "", "   ", []] as Answer[]) {
      expect(answerShown(field(), value)).toBe("—")
    }
  })

  it("joins several choices with commas", () => {
    expect(answerShown(field({ type: "checks" }), ["A", "B"])).toBe("A, B")
  })

  it("says whether a consent box was agreed", () => {
    const consent = field({ type: "consent" })

    expect(answerShown(consent, true)).toBe("Agreed")
    expect(answerShown(consent, false)).toBe("Not agreed")
    expect(answerShown(consent, undefined)).toBe("Not agreed")
  })

  /**
   * A DATE IS SHOWN AS THE DAY IT WAS PICKED. Through the house formatter,
   * which reads the ISO string's parts rather than constructing an instant —
   * so a student west of UTC is not shown the day before their birthday.
   */
  it("shows a date as a day, with no arithmetic on it", () => {
    expect(answerShown(field({ type: "date" }), "2006-03-14")).toBe(
      "14 Mar 2006"
    )
  })

  it("shows anything else as it was typed", () => {
    expect(answerShown(field(), "  Okafor  ")).toBe("  Okafor  ")
  })
})

describe("moving between steps", () => {
  it("goes forward to the review and stops there", () => {
    expect(stepAfter(0, STEPS.length)).toBe(1)
    expect(stepAfter(1, STEPS.length)).toBe(2)
    expect(stepAfter(2, STEPS.length)).toBe(2)
  })

  it("goes back to the first step and stops there", () => {
    expect(stepBefore(1)).toBe(0)
    expect(stepBefore(0)).toBe(0)
  })

  /**
   * A STEP INDEX RESTORED FROM THE DEVICE IS NOT TRUSTED. It was written by an
   * earlier version of the form, which may have had more steps — or by nothing
   * at all, since localStorage holds whatever anybody put there.
   */
  it("clamps a restored step to one that exists", () => {
    expect(clampStep(9, STEPS.length)).toBe(2)
    expect(clampStep(-3, STEPS.length)).toBe(0)
    expect(clampStep(1.7, STEPS.length)).toBe(1)
    expect(clampStep(Number.NaN, STEPS.length)).toBe(0)
    expect(clampStep(Number.POSITIVE_INFINITY, STEPS.length)).toBe(0)
  })
})

describe("the saved-on-this-device line", () => {
  it("pads both the hour and the minute to two digits", () => {
    const at = new Date(2026, 9, 22, 9, 5)

    expect(savedAtSaid(at)).toBe("Saved on this device · 09:05")
  })

  it("reads the device's own clock", () => {
    const at = new Date(2026, 9, 22, 14, 30)

    expect(savedAtSaid(at)).toBe("Saved on this device · 14:30")
  })
})
