import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The custom domain card is the one card on the Infrastructure tab whose
 * content is not a control but a sentence somebody forwards to a university's
 * IT department. Its wording is therefore the feature: an operator reading
 * "Nothing for QHub to do until they have" goes looking for the retry that
 * does not exist, and a forwarded sentence missing "in your DNS panel" is a
 * sentence a registrar has to interpret.
 *
 * These pin the four drawn states word for word against the draft
 * (MI:2813-2851), the badge tone per state (MI:2899-2900), the amber elapsed
 * wait from day one (MI:2826, cdWaitColor is unconditional), and the absence
 * of the undrawn "last lookup resolved to …" line.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { CustomDomainCard } from "@/modules/institutions/drawer/CustomDomainCard"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"

type Domain = NonNullable<Infrastructure["customDomain"]>

function domain(over: Partial<Domain> = {}): Domain {
  return {
    host: "lms.mak.ac.ug",
    state: "PENDING",
    cname: "lms.mak.ac.ug   CNAME   edge.qverselearning.org",
    cnameTarget: "edge.qverselearning.org",
    waitingDays: 9,
    worthChasing: true,
    pointedAt: null,
    checkedAt: "2026-09-19T06:00:00Z",
    resolvedTo: null,
    certExpiresAt: null,
    daysUntilExpiry: null,
    lastError: null,
    ...over,
  }
}

function markup(over: Partial<Domain> = {}): string {
  return renderToStaticMarkup(
    createElement(CustomDomainCard, {
      domain: domain(over),
      onRetry: () => {},
      retrying: false,
    })
  )
}

/**
 * The rendered text as a person reads it.
 *
 * The server renderer separates adjacent text children with an empty comment
 * and escapes the apostrophes and quotation marks; neither is visible on
 * screen, and asserting around them would pin the renderer instead of the
 * copy.
 */
function reads(over: Partial<Domain> = {}): string {
  return markup(over)
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
}

/** The state badge: its words and the tone it is drawn in. */
function badge(over: Partial<Domain> = {}) {
  const found = markup(over).match(
    /<span class="qhub-mono" style="margin-left:auto;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/
  )

  if (!found) throw new Error("no state badge rendered")

  const [, color, background, text] = found

  return { text, color, background }
}

describe("the waiting-on-their-IT state", () => {
  it("says there is nothing to retry, and hands over the record", () => {
    expect(reads()).toContain(
      "Waiting on the university's IT department to create one DNS record. Nothing for QHub to do or retry — hand them this and watch for it:"
    )
  })

  it("no longer implies QHub is merely idle until they act", () => {
    expect(reads()).not.toContain("Nothing for QHub to do until they have")
  })

  it("forwards a sentence that names the DNS panel and the target", () => {
    expect(reads()).toContain(
      "Forwardable version: “Please add a CNAME record pointing lms.mak.ac.ug to edge.qverselearning.org — one entry in your DNS panel; nothing else changes.”"
    )
    expect(reads()).not.toContain("— one entry, nothing else changes")
  })

  it("labels the copy control with what gets copied", () => {
    expect(reads()).toContain("Copy CNAME")
    expect(reads()).toContain("lms.mak.ac.ug   CNAME   edge.qverselearning.org")
  })

  it("draws the elapsed wait in amber from the first day", () => {
    const dayOne = markup({ waitingDays: 1, worthChasing: false })

    expect(dayOne).toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--warn)">Waiting 1 day</div>'
    )
    expect(dayOne).not.toContain("var(--txt3)")
    expect(markup({ waitingDays: 9, worthChasing: true })).toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--warn)">Waiting 9 days</div>'
    )
  })

  it("keeps the registry line beside the wait", () => {
    expect(reads()).toContain(
      "· a week of silence means somebody should telephone the registry"
    )
  })

  it("does not report what the last lookup resolved to — it is undrawn", () => {
    const wrongServer = reads({ resolvedTo: "203.0.113.10" })

    expect(wrongServer).not.toContain("Last lookup resolved to")
    expect(wrongServer).not.toContain("203.0.113.10")
  })

  it("renders nothing at all when no hostname has been recorded", () => {
    expect(
      renderToStaticMarkup(
        createElement(CustomDomainCard, {
          domain: null,
          onRetry: () => {},
          retrying: false,
        })
      )
    ).toBe("")
  })
})

describe("the pointed-and-securing state", () => {
  it("says the wait is on the certificate and on nobody", () => {
    expect(reads({ state: "SECURING" })).toContain(
      "DNS resolves to us — that is the proof of ownership. Issuing the certificate for exactly this hostname; seconds to a minute, nothing required of anybody."
    )
  })

  it("drops the older, wordier ending", () => {
    expect(reads({ state: "SECURING" })).not.toContain(
      "and nothing is required of anybody"
    )
  })

  it("reads the same once DNS has been seen but issuance has not begun", () => {
    expect(reads({ state: "POINTED" })).toContain(
      "seconds to a minute, nothing required of anybody."
    )
  })
})

describe("the issuance-failed state", () => {
  it("separates the reassurance with a semicolon, as drawn", () => {
    expect(reads({ state: "FAILED" })).toContain(
      "The institution is provisioned and healthy throughout — only its public address is not ready. This is not a failed onboarding; nothing needs rebuilding."
    )
    expect(reads({ state: "FAILED" })).not.toContain(
      "This is not a failed onboarding, and nothing needs rebuilding"
    )
  })

  it("repeats the copyable record under its own label", () => {
    const failed = reads({
      state: "FAILED",
      lastError:
        "The record currently points at an IP address instead of the CNAME.",
    })

    expect(failed).toContain(
      "The record currently points at an IP address instead of the CNAME."
    )
    expect(failed).toContain("Copy CNAME")
    expect(failed).toContain("Retry issuance")
  })
})

describe("the state badge", () => {
  it("is warm only while somebody outside the company still has to act", () => {
    expect(badge({ state: "PENDING" })).toEqual({
      text: "WAITING ON THEIR IT",
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
  })

  it("turns to the accent once the record resolves to us", () => {
    expect(badge({ state: "POINTED" })).toEqual({
      text: "POINTED · SECURING",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
    expect(badge({ state: "SECURING" })).toEqual({
      text: "POINTED · SECURING",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("stays on the accent when the hostname is serving", () => {
    expect(badge({ state: "LIVE" })).toEqual({
      text: "LIVE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("is negative only when issuance failed", () => {
    expect(badge({ state: "FAILED" })).toEqual({
      text: "ISSUANCE FAILED",
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })
})

describe("the card's apostrophes", () => {
  it("stay straight in every state", () => {
    for (const state of [
      "PENDING",
      "POINTED",
      "SECURING",
      "LIVE",
      "FAILED",
    ] as const) {
      expect(markup({ state })).not.toContain("’")
    }
  })
})
