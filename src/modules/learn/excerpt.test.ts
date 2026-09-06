import { describe, expect, it } from "vitest"

import { EXCERPT_LIMIT, excerpt } from "@/modules/learn/excerpt"

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ")

describe("excerpt", () => {
  it("shows a short body whole, and offers nothing to open", () => {
    // The three announcements a seeded institution has sent are all this
    // short. Opening one would reveal exactly what the row already shows.
    expect(excerpt("For first years only.")).toEqual({
      text: "For first years only.",
      expandable: false,
    })
  })

  it("treats the limit as inclusive", () => {
    const exact = "x".repeat(EXCERPT_LIMIT)

    expect(excerpt(exact)).toEqual({ text: exact, expandable: false })
  })

  it("cuts one character past the limit, and says there is more", () => {
    const long = words(60)

    const { text, expandable } = excerpt(long)

    expect(expandable).toBe(true)
    expect(text.endsWith("…")).toBe(true)
    expect(long.startsWith(text.slice(0, -1))).toBe(true)
  })

  it("cuts at a word boundary, never mid-word", () => {
    const body = `${"a".repeat(100)} ${"b".repeat(60)}`

    // The 'b' run crosses the limit, so the whole word goes rather than
    // showing "bbbb…" and implying the word ends there.
    expect(excerpt(body).text).toBe(`${"a".repeat(100)}…`)
  })

  it("leaves no space stranded before the ellipsis", () => {
    const body = `${"a".repeat(139)} ${"b".repeat(60)}`

    expect(excerpt(body).text).toBe(`${"a".repeat(139)}…`)
  })

  it("cuts at the limit when there is no word boundary to cut at", () => {
    // A URL, or any single word longer than the row. A boundary that does not
    // exist cannot be honoured, and showing nothing is worse.
    const url = `https://example.edu.ng/${"segment".repeat(40)}`

    expect(excerpt(url)).toEqual({
      text: `${url.slice(0, EXCERPT_LIMIT)}…`,
      expandable: true,
    })
  })

  it("has nothing to show and nothing to open for an empty body", () => {
    expect(excerpt("")).toEqual({ text: "", expandable: false })
  })

  it("treats a body of only whitespace as empty, not as an ellipsis", () => {
    // Never an ellipsis over nothing: the row would promise content that the
    // modal could not deliver.
    expect(excerpt("   \n  ")).toEqual({ text: "", expandable: false })
  })

  it("is inert for whitespace the modal collapses too", () => {
    // A double space or a tab reads as something to reveal only if the row is
    // compared against the raw body. The modal is `pre-line` and collapses
    // both, so opening one of these showed the reader the same sentence back.
    expect(excerpt("Alpha.  Beta.")).toEqual({
      text: "Alpha. Beta.",
      expandable: false,
    })
    expect(excerpt("Alpha.\tBeta.").expandable).toBe(false)
  })

  it("never offers an open that would reveal nothing", () => {
    // The invariant, stated directly rather than inferred from which branch
    // ran. Each of these is longer than the limit and has nothing further to
    // show, so each must be inert.
    const trailing = `${"x".repeat(EXCERPT_LIMIT)}\n`
    const alreadyElided = `${"x".repeat(EXCERPT_LIMIT)}…`

    expect(excerpt(trailing)).toEqual({
      text: "x".repeat(EXCERPT_LIMIT),
      expandable: false,
    })
    expect(excerpt(alreadyElided).expandable).toBe(false)

    // But only where the row would have put the ellipsis anyway. A longer
    // body ending in one of its own is still hiding real content.
    expect(excerpt(`${"x".repeat(200)}…`).expandable).toBe(true)
  })

  it("stays expandable when the row can only show one line of several", () => {
    // Nothing is cut, but the row collapses the blank line the modal keeps,
    // so the reader has genuinely not seen the whole thing yet.
    expect(excerpt("Registration closes Friday.\n\nBring your ID.")).toEqual({
      text: "Registration closes Friday. Bring your ID.",
      expandable: true,
    })
  })

  it("shows one line's worth of a short single-paragraph body and stops", () => {
    expect(excerpt("Line one. Line two.").expandable).toBe(false)
  })

  it("counts a long body's newlines like any other whitespace", () => {
    const body = `Registration closes Friday.\n\n${words(60)}`

    expect(excerpt(body).expandable).toBe(true)
    expect(excerpt(body).text).not.toContain("\n")
  })

  it("carries an ellipsis over some of the announcement, never over none", () => {
    // A back-off to the first word boundary that lands at the very start
    // would leave the row showing "…" and nothing else.
    const body = `${"a".repeat(200)} tail`

    expect(excerpt(body).text).toBe(`${"a".repeat(EXCERPT_LIMIT)}…`)
  })
})
