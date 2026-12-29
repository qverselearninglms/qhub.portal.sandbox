import { describe, expect, it } from "vitest"

import {
  BEFORE_PUBLISHING,
  LIVE_BADGE,
  NOTHING_TO_FIX,
  NOT_PUBLISHED_YET,
  VERSIONS_NOTE,
  cardIsClean,
  checklistLines,
  embedSnippet,
  linkHeading,
  publishButton,
  publishedAtLine,
  publishedToast,
  versionLine,
} from "@/modules/registration-form/components/publish-tab"
import type {
  RegistrationChecklist,
  RegistrationDraft,
  RegistrationVersionRow,
} from "@/modules/registration-form/types"

const DRAFT = {
  short: "KASU",
  settings: { session: "2026/2027" },
} as unknown as RegistrationDraft

const card = (
  over: Partial<RegistrationChecklist> = {}
): RegistrationChecklist => ({
  blocks: [],
  warns: [],
  informs: [],
  canPublish: true,
  ...over,
})

const row = (
  over: Partial<RegistrationVersionRow> = {}
): RegistrationVersionRow => ({
  version: 3,
  live: true,
  publishedAt: "2026-10-21T14:32:00.000Z",
  publishedBy: 47,
  publishedByName: "Amina Rivera",
  stepCount: 4,
  fieldCount: 12,
  ...over,
})

describe("checklistLines", () => {
  it("draws a step with nothing to answer", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "STEP_ASKS_NOTHING",
              context: { stepId: 1, title: "Education" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )
    ).toEqual([
      {
        code: "STEP_ASKS_NOTHING",
        text: "“Education” has nothing to answer — add a field or remove the step.",
        mark: "✕",
        tone: "var(--neg)",
        /* Only LOCKED_FIELD_MISSING carries one (B110 §3). */
        action: null,
      },
    ])
  })

  /**
   * THE ONE LINE WITH AN ACTION, and the operand rides with it so the render
   * site does not read `context` a second time.
   */
  it("carries a restore action on the missing-field line", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "LOCKED_FIELD_MISSING",
              context: { lockedField: "matric" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )
    ).toEqual([
      {
        code: "LOCKED_FIELD_MISSING",
        text: "Matric number is missing — every KASU form must ask it.",
        mark: "✕",
        tone: "var(--neg)",
        action: { label: "Restore Matric number", lockedField: "matric" },
      },
    ])
  })

  /**
   * THE ACTION IS GATED ON THE CODE AS WELL AS THE OPERAND, and this is what
   * makes that guard more than decoration.
   *
   * TODAY `LOCKED_FIELD_MISSING` IS THE ONLY CODE CARRYING `lockedField` —
   * checked against the checklist, which emits it in exactly one place — so
   * the operand alone would reach the same answer and deleting the code check
   * reddens nothing. The day another code carries one, the guard is what
   * stops a Restore button appearing on somebody else's line. This fixture is
   * that day, written now.
   */
  it("offers no action on another code that happens to carry the operand", () => {
    const lines = checklistLines(
      card({
        blocks: [
          {
            code: "STEP_ASKS_NOTHING",
            context: { stepId: 1, title: "Education", lockedField: "matric" },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines[0]?.code).toBe("STEP_ASKS_NOTHING")
    expect(lines[0]?.action).toBeNull()
  })

  /**
   * AND NOT FOR A KEY IT CANNOT NAME — the sentence falls back to the unnamed
   * one, and B110 §4 hides the action rather than offering a button that
   * cannot say what it restores.
   */
  it("carries no action where the line cannot name the field", () => {
    const lines = checklistLines(
      card({
        blocks: [
          {
            code: "LOCKED_FIELD_MISSING",
            context: { lockedField: "guardian" },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines[0]?.text).toBe(
      "A required field is missing — every KASU form must ask it."
    )
    expect(lines[0]?.action).toBeNull()
  })

  /**
   * B224 ask 4.2 — THE SENTENCE, ITS MARK AND ITS TONE.
   *
   * ⚠ ALL THREE, BECAUSE THE FAILURE MODE IS SILENT. The card has no fallback
   * arm: a code `sentenceFor()` does not know renders as NOTHING, so a block
   * with no sentence is an empty row above a publish button that is still
   * disabled for a reason nobody can read. Asserting only `canPublish` would
   * pass against exactly that.
   */
  /**
   * B209's GROUP AND GRID BLOCKS — ALL FOUR, AND THE BOUNDS THEY PRINT.
   *
   * ⚠ THE LAST ONE IS THE POINT. `min` and `max` arrive as JSON numbers, and
   * the module's own string guard returns "" for a number — so an arm written
   * with it draws "asks for at least  but allows at most ", which this case
   * would catch and a case asserting only `canPublish` would not.
   */
  it("draws every group and grid block, bounds included", () => {
    const lines = checklistLines(
      card({
        blocks: [
          {
            code: "GROUP_ASKS_NOTHING",
            context: { fieldId: 4, label: "Next of kin" },
          },
          {
            code: "GROUP_DROPDOWN_NEEDS_TWO_OPTIONS",
            context: { fieldId: 4, label: "Next of kin", subFieldId: 9 },
          },
          {
            code: "GROUP_MINIMUM_ABOVE_MAXIMUM",
            context: { fieldId: 4, label: "Next of kin", min: 3, max: 2 },
          },
          {
            code: "RESULTS_HAS_NO_EXAM",
            context: { fieldId: 7, label: "O-level results" },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines.map((l) => l.text)).toEqual([
      "“Next of kin” has no questions inside it — add at least one.",
      "A dropdown inside “Next of kin” needs at least two options.",
      "“Next of kin” asks for at least 3 but allows at most 2.",
      "“O-level results” has no exam to choose — tick at least one.",
    ])
    expect(lines.every((l) => l.tone === "var(--neg)")).toBe(true)
  })

  it("draws the session block as a block, with its ruled sentence", () => {
    const lines = checklistLines(
      card({
        blocks: [{ code: "SESSION_NOT_CHOSEN", context: {} }],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines.map((l) => l.text)).toEqual([
      "Choose the session this form is for.",
    ])
    expect(lines[0]?.tone).toBe("var(--neg)")
  })

  it("draws the five fixed block sentences", () => {
    const lines = checklistLines(
      card({
        blocks: [
          { code: "STEP_HAS_NO_TITLE", context: { stepId: 1 } },
          { code: "FIELD_HAS_NO_QUESTION", context: { fieldId: 9 } },
          { code: "CLOSES_BEFORE_IT_OPENS", context: {} },
          {
            code: "MATRIC_PATTERN_INCOMPLETE",
            context: { matricPattern: "X" },
          },
          { code: "BRAND_COLOUR_INVALID", context: { color: "reddish" } },
        ],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines.map((l) => l.text)).toEqual([
      "A step has no title.",
      "A field has no question text.",
      /* The canvas composes this from the Settings error plus a full stop,
         which is why it ends in one where that control's note does not. */
      "Closing date must be after the opening date.",
      "The matric format needs YYYY and NNN… placeholders.",
      "Brand colour isn't a valid hex colour.",
    ])
  })

  /**
   * B110 §5 SPLITS THIS ONE ON `optionsPinned`, because faculty, level and
   * programme type take their options from the fee contract — "add another
   * option" would send the registrar to a control that refuses the edit.
   */
  it("tells an ordinary dropdown to add options", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "FIELD_NEEDS_TWO_OPTIONS",
              context: { label: "Mode", optionCount: 1, optionsPinned: false },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )[0]?.text
    ).toBe("“Mode” needs at least two options.")
  })

  it("sends a pinned dropdown to the fee contract instead", () => {
    const text = checklistLines(
      card({
        blocks: [
          {
            code: "FIELD_NEEDS_TWO_OPTIONS",
            context: { label: "Faculty", optionCount: 1, optionsPinned: true },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )[0]?.text

    /*
     * THE DESTINATION IS PROGRAMMES, NOT FEES & CONTRACT.
     *
     * B110 §5 said Fees & contract, which was true of the canvas — its
     * `regform.js` DIMS "must match Fee Contract Setup's DIMS". Production
     * reversed the direction: Fees & contract READS this catalogue and refuses
     * a rule when it is empty, and no write path there adds a faculty. So the
     * sentence pointed backwards along the dependency at a surface that cannot
     * perform the instruction. RULINGS_B144 §198 re-signposted the catalogue
     * ("B127 §8's destination becomes 'Programmes → Faculties & departments'")
     * and the go-live clause ships that wording; §5 was missed in that pass.
     *
     * This case is now only reachable for an UNPINNED field's count, since a
     * pinned one blocks at zero alone — see the test below.
     */
    expect(text).toBe(
      "“Faculty” takes its options from Programmes, and only 1 is offered there. Add another in Programmes → Faculties & departments."
    )
  })

  /**
   * ZERO SAYS THE CATALOGUE IS EMPTY, AND SAYS WHERE TO FILL IT.
   *
   * "only 0 are offered there. Add another" was grammatical and useless: there
   * is nothing to add ANOTHER of. And zero is now the only count at which a
   * pinned field blocks at all — one faculty is a complete catalogue for a
   * one-faculty school, which Design's own GST walkthrough says must publish
   * ("add one faculty and one department" … "the form shows V1 LIVE"), so the
   * API lowered the pinned minimum to one.
   *
   * The wording is the go-live checklist's own, which ships today for the same
   * empty catalogue.
   */
  it("says the catalogue is empty rather than asking for another", () => {
    const plural = checklistLines(
      card({
        blocks: [
          {
            code: "FIELD_NEEDS_TWO_OPTIONS",
            context: { label: "Faculty", optionCount: 0, optionsPinned: true },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )[0]?.text

    expect(plural).toBe(
      "“Faculty” takes its options from Programmes, and none are set up yet. Add them in Programmes → Faculties & departments."
    )
  })

  it("names the field a deleted source stranded", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "CONDITION_SOURCE_DELETED",
              context: { fieldId: 9, label: "Hall" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )[0]?.text
    ).toBe("“Hall” depends on a field that was deleted.")
  })

  it("warns about a condition with no answer picked", () => {
    const lines = checklistLines(
      card({
        warns: [
          {
            code: "CONDITION_HAS_NO_VALUE",
            context: { fieldId: 9, label: "Hall" },
          },
        ],
      }),
      DRAFT
    )

    expect(lines[0]?.text).toBe(
      "“Hall”: pick the answer it depends on, or it never shows."
    )
    /* The severity is the LIST, not a field on the entry. */
    expect(lines[0]?.mark).toBe("!")
    expect(lines[0]?.tone).toBe("var(--warn)")
  })

  /**
   * B139's fee-contract warn — Registration Form Builder.dc.html:569.
   *
   * MARK AND TONE ARE ASSERTED WITH THE TEXT, not just the text: `sentenceFor`
   * never sees which of the three lists an entry came from, so a text-only
   * assertion passes even when the entry is fixtured into the wrong one. The
   * level is the whole difference between "you may publish over this" and "you
   * may not".
   */
  it("warns that an unpublished fee contract would quote the standard fees", () => {
    const lines = checklistLines(
      card({ warns: [{ code: "CONTRACT_NOT_PUBLISHED", context: {} }] }),
      DRAFT
    )

    expect(lines[0]?.text).toBe(
      "KASU's fee contract isn't published — students would see the standard fees. Publish it in Fees & contract."
    )
    expect(lines[0]?.mark).toBe("!")
    expect(lines[0]?.tone).toBe("var(--warn)")
  })

  /*
   * The canvas's own apostrophes are straight (U+0027) and its dash is an em
   * dash (U+2014) with a space either side. A lift through an editor that
   * curls quotes, or one that typed a hyphen, is a different string from the
   * one Design drew — and it reads correctly on screen, so nothing else
   * catches it.
   */
  it("carries the canvas's own punctuation", () => {
    const text =
      checklistLines(
        card({ warns: [{ code: "CONTRACT_NOT_PUBLISHED", context: {} }] }),
        DRAFT
      )[0]?.text ?? ""

    expect(text).toContain("KASU's")
    expect(text).not.toContain("\u2019")
    expect(text).toContain(" — ")
    expect(text).not.toContain(" - ")
    expect(text).toContain("Fees & contract.")
    expect(text).not.toContain("&amp;")
  })

  it("informs about a missing logo, using the entry's own short name", () => {
    const lines = checklistLines(
      card({ informs: [{ code: "NO_LOGO", context: { short: "FUTA" } }] }),
      DRAFT
    )

    expect(lines[0]?.text).toBe(
      "No logo — the short name “FUTA” is shown instead."
    )
    expect(lines[0]?.mark).toBe("i")
    expect(lines[0]?.tone).toBe("var(--txt3)")
  })

  it("names a missing locked field from the client's map", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "LOCKED_FIELD_MISSING",
              context: { lockedField: "matric" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )[0]?.text
    ).toBe("Matric number is missing — every KASU form must ask it.")
  })

  it("keeps the API's order, blocks then warns then informs", () => {
    const lines = checklistLines(
      card({
        blocks: [{ code: "STEP_HAS_NO_TITLE", context: {} }],
        warns: [{ code: "CONDITION_HAS_NO_VALUE", context: { label: "Hall" } }],
        informs: [{ code: "NO_LOGO", context: { short: "KASU" } }],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines.map((l) => l.mark)).toEqual(["✕", "!", "i"])
  })

  /**
   * B110 §2's BLOCK, the layer that stops a form publishing with a pair no
   * answer can satisfy. The inspector's inline note and the submit
   * validator's unbounded reading are the other two.
   */
  it("names the field whose bounds cannot be met", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "FIELD_RANGE_INVERTED",
              context: { fieldId: 11, label: "Guardian's phone" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      ).map((line) => line.text)
    ).toEqual([
      "“Guardian's phone” has a minimum above its maximum — no answer can pass. Lower the minimum or raise the maximum.",
    ])
  })

  /**
   * THE TWELFTH CODE, NOW DRAWN (B111 §1). It is the first sentence on this
   * card to spend a date, so it is also the only place the house date helper
   * is read — see the case's own comment for why not the module's.
   */
  it("names both dates in the late-window block", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "LATE_WINDOW_ENDS_BEFORE_IT_CLOSES",
              context: { closesOn: "2026-11-15", lateUntil: "2026-11-01" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      ).map((line) => line.text)
    ).toEqual([
      "Late registrations end on 1 Nov 2026, before the form closes on 15 Nov 2026. Move the late date after the closing date, or turn late registrations off.",
    ])
  })

  /**
   * THE DATES ARE READ FROM THE STRING, NOT THROUGH A TIMESTAMP. A bare
   * `2026-11-01` parsed with `new Date()` is UTC midnight, which renders as
   * 31 October anywhere west of Greenwich — the defect the module's two local
   * month arrays carry. This assertion fails if this line is ever rewritten
   * onto one of them.
   */
  it("prints the day that was sent, not the day before it", () => {
    const lines = checklistLines(
      card({
        blocks: [
          {
            code: "LATE_WINDOW_ENDS_BEFORE_IT_CLOSES",
            context: { closesOn: "2026-01-01", lateUntil: "2026-03-01" },
          },
        ],
        canPublish: false,
      }),
      DRAFT
    )

    expect(lines[0]?.text).toContain("1 Mar 2026")
    expect(lines[0]?.text).toContain("1 Jan 2026")
    expect(lines[0]?.text).not.toContain("29 Feb")
    expect(lines[0]?.text).not.toContain("31 Dec")
  })

  /** A block that reaches the card without its dates draws nothing. */
  it("draws no late-window line when an operand is missing", () => {
    expect(
      checklistLines(
        card({
          blocks: [{ code: "LATE_WINDOW_ENDS_BEFORE_IT_CLOSES", context: {} }],
          canPublish: false,
        }),
        DRAFT
      )
    ).toEqual([])
  })

  /**
   * THE HOLE IS STILL NAMED, because the next code added to the checklist
   * lands in it. This was LATE_WINDOW's test until B111 §1 worded it.
   */
  it("draws no line for a code with no sentence", () => {
    expect(
      checklistLines(
        card({
          blocks: [
            {
              code: "SOMETHING_NEW",
              context: { closesOn: "2026-11-15", lateUntil: "2026-11-01" },
            },
          ],
          canPublish: false,
        }),
        DRAFT
      )
    ).toEqual([])
  })

  it("draws no line for a code added before its sentence", () => {
    expect(
      checklistLines(
        card({
          blocks: [{ code: "SOMETHING_NEW", context: {} }],
          canPublish: false,
        }),
        DRAFT
      )
    ).toEqual([])
  })

  it("draws nothing at all for a clean card", () => {
    expect(checklistLines(card(), DRAFT)).toEqual([])
  })

  it("draws nothing with no checklist yet", () => {
    expect(checklistLines(undefined, DRAFT)).toEqual([])
  })
})

describe("cardIsClean", () => {
  it("is clean with all three lists empty", () => {
    expect(cardIsClean(card())).toBe(true)
  })

  /**
   * COMPUTED FROM THE API'S LISTS, NOT FROM THE RENDERED LINES. This is the
   * assertion that keeps the unsentenced code honest: it renders no line, and
   * a card deciding cleanliness from its own lines would then claim there was
   * nothing to fix while the publish button refuses.
   */
  it("is not clean when the only block has no drawn sentence", () => {
    const only = card({
      blocks: [{ code: "SOMETHING_NEW", context: {} }],
      canPublish: false,
    })

    expect(checklistLines(only, DRAFT)).toEqual([])
    expect(cardIsClean(only)).toBe(false)
  })

  it("is not clean for a warn or an inform alone", () => {
    /* Neither gates publishing, but neither is "nothing to fix". */
    expect(cardIsClean(card({ warns: [{ code: "X" }] }))).toBe(false)
    expect(cardIsClean(card({ informs: [{ code: "NO_LOGO" }] }))).toBe(false)
  })

  it("is not clean before the checklist has loaded", () => {
    expect(cardIsClean(undefined)).toBe(false)
  })
})

describe("publishButton", () => {
  it("refuses while the server says it cannot publish", () => {
    expect(publishButton(card({ canPublish: false }), 2)).toEqual({
      label: "Fix the items marked ✕ to publish",
      enabled: false,
    })
  })

  it("offers the next version once it can", () => {
    expect(publishButton(card(), 2)).toEqual({
      label: "Publish v3",
      enabled: true,
    })
  })

  it("offers v1 when nothing is published", () => {
    expect(publishButton(card(), 0)).toEqual({
      label: "Publish v1",
      enabled: true,
    })
  })

  it("reads canPublish and not the emptiness of the lists", () => {
    /* `canPublish` is the server's own line (`blocks === []`); a warn or an
     * inform does not gate it. */
    expect(
      publishButton(card({ informs: [{ code: "NO_LOGO" }] }), 1).enabled
    ).toBe(true)
  })

  it("refuses before the checklist has loaded", () => {
    expect(publishButton(undefined, 1).enabled).toBe(false)
  })
})

describe("versionLine", () => {
  /**
   * `stepCount - 1` BY RULING §8. The server's count includes the appended
   * Review & submit step, so drawn as served a three-step form reads "4
   * steps" while its own strip shows three.
   */
  it("counts the steps a registrar counts", () => {
    expect(versionLine(row({ stepCount: 4 })).line).toContain("3 steps")
  })

  it("never counts below zero", () => {
    /* A snapshot with no steps at all would otherwise read "-1 steps". */
    expect(versionLine(row({ stepCount: 0 })).line).toContain("0 steps")
  })

  it("says step and field in the singular where that is right", () => {
    expect(versionLine(row({ stepCount: 2, fieldCount: 1 })).line).toContain(
      "1 step · 1 field"
    )
  })

  it("names the publisher", () => {
    expect(versionLine(row()).line).toBe(
      "3 steps · 12 fields · by Amina Rivera"
    )
  })

  it("falls back to the id for a row written before the name column", () => {
    expect(
      versionLine(row({ publishedByName: null, publishedBy: 47 })).line
    ).toBe("3 steps · 12 fields · by #47")
  })

  it("treats a blank name as absent", () => {
    expect(versionLine(row({ publishedByName: "   " })).line).toContain(
      "by #47"
    )
  })

  it("says nothing about who when nobody is recorded", () => {
    /* Null with no id means nobody — not "by #null". */
    expect(
      versionLine(row({ publishedByName: null, publishedBy: null })).line
    ).toBe("3 steps · 12 fields")
  })

  it("labels and flags the row", () => {
    expect(versionLine(row({ version: 7, live: false }))).toMatchObject({
      label: "v7",
      live: false,
    })
  })
})

describe("publishedAtLine", () => {
  /**
   * THE STAMP IS IN LAGOS, AND THESE TESTS USED TO ASSERT OTHERWISE.
   *
   * They built the instant with `new Date(2026, 9, 21, 14, 32)` — the test
   * RUNNER's zone — and expected "14:32" back, which only held because the
   * formatter read the runner's clock too. Both sides moved together, so the
   * pair agreed about a time neither had any business choosing: on a machine
   * in Lagos it passed, and on one six hours behind it passed while showing a
   * registrar the wrong hour.
   *
   * The instants are now explicit UTC, and the expectations are WAT (UTC+1).
   */
  it("stamps the canvas's own format, in Lagos", () => {
    expect(publishedAtLine("2026-10-21T13:32:00Z")).toBe("21 Oct 2026 · 14:32")
  })

  it("pads the clock", () => {
    expect(publishedAtLine("2026-01-05T08:07:00Z")).toBe("5 Jan 2026 · 09:07")
  })

  /**
   * AND IT IS THE SCHOOL'S DAY, NOT THE READER'S. 23:30 UTC is already the
   * next day in Lagos, which is the case that tells the two formatters apart:
   * the local-zone version this replaced would have printed 21 Oct west of
   * Greenwich.
   */
  it("rolls to the school's own day", () => {
    expect(publishedAtLine("2026-10-21T23:30:00Z")).toBe("22 Oct 2026 · 00:30")
  })

  it("says nothing for a missing or unreadable stamp", () => {
    expect(publishedAtLine(null)).toBe("")
    expect(publishedAtLine("")).toBe("")
    expect(publishedAtLine("not a date")).toBe("")
  })
})

describe("the link and the snippet", () => {
  it("names the school in the link's heading", () => {
    expect(linkHeading("KASU")).toBe("Link for KASU's website")
  })

  /**
   * THE DISPLAYED BLOCK IS WHAT IS COPIED. The canvas shows a styled anchor
   * and its Copy button copies a different, unstyled one — a copy button that
   * copies something other than what is on screen is the one behaviour it
   * cannot have. Raised with Design as a canvas bug.
   */
  it("carries the brand colour, the address and the session", () => {
    const snippet = embedSnippet(
      "https://kasu.qhub.qverselearning.org/register",
      "#7A1F2B",
      "2026/2027"
    )

    expect(snippet).toContain(
      'href="https://kasu.qhub.qverselearning.org/register"'
    )
    expect(snippet).toContain("background:#7A1F2B")
    expect(snippet).toContain(">Register for 2026/2027</a>")
  })

  it("is a single anchor and nothing else", () => {
    const snippet = embedSnippet(
      "https://a.test/register",
      "#1D5FBF",
      "2027/2028"
    )

    expect(snippet.startsWith("<a href=")).toBe(true)
    expect(snippet.endsWith("</a>")).toBe(true)
    expect(snippet).not.toContain("<script")
  })

  it("reports a publish against the address without its scheme", () => {
    expect(
      publishedToast(3, "https://kasu.qhub.qverselearning.org/register")
    ).toBe("v3 is live at kasu.qhub.qverselearning.org/register")
  })
})

describe("the card's fixed copy", () => {
  it("heads the card and says when there is nothing to fix", () => {
    expect(BEFORE_PUBLISHING).toBe("Before publishing")
    expect(NOTHING_TO_FIX).toBe("✓ Nothing to fix.")
  })

  it("explains that publishing never disturbs a live version", () => {
    expect(VERSIONS_NOTE).toContain("never changes a version already live")
    expect(VERSIONS_NOTE).toContain("every submission records its version")
  })

  it("has an empty state and a badge", () => {
    expect(NOT_PUBLISHED_YET).toBe("Not published yet.")
    expect(LIVE_BADGE).toBe("LIVE")
  })
})
