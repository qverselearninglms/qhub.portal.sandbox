"use client"

import { useState } from "react"

import {
  CODE_PLACEHOLDER,
  DUE_NOW,
  NOTHING_TO_PAY,
  billsSomething,
  codeButtonLabel,
  codeMessageSaid,
  dueNowTotal,
  feeLines,
} from "./fee-lines"
import type { Quote, QuoteOutcome } from "./quote-client"

/**
 * WHAT THE REVIEW STEP SHOWS ABOUT MONEY — S9B.8, canvas
 * `Registration Form.dc.html:113-128`.
 *
 * ===================================================================
 * THE FIGURES ARE THE SERVER'S; THE WORDS ARE `fee-lines.ts`'S
 * ===================================================================
 * Nothing here decides a sentence or adds up a figure. This draws the card.
 *
 * ===================================================================
 * THREE STATES THE CANVAS DOES NOT DRAW
 * ===================================================================
 * It draws a quote and nothing else, because its own quote is a function call
 * that cannot fail. A real one is asked over a network, of a rate-limited
 * endpoint, and can answer that it could not work the figures out:
 *
 *   - WHILE IT IS BEING FETCHED. Drawn as a plain line rather than a
 *     skeleton, because a student reads this once.
 *   - WHEN THE SERVER COULD NOT SAY (`quotable` false — today only an
 *     institution with no active academic session). The one thing this must
 *     NOT do is draw an empty fee list, which reads as "nothing to pay".
 *   - WHEN THE ASKING FAILED — unreachable, or asked too often. Submitting
 *     still works; the student simply has not been told the figure.
 *
 * All three sentences are mine and are REPORTED. They say the least that is
 * true, and none of them says anything about what is owed.
 */

/** While the figures are being fetched. NOT DRAWN — reported. */
export const FEES_PENDING = "Working out what this costs…"

/** The server could not work them out. NOT DRAWN — reported. */
export const FEES_UNKNOWN =
  "We can't work the fees out just now. The registry will confirm them — submitting still works."

/** The asking failed. NOT DRAWN — reported. */
export const FEES_UNREACHABLE =
  "We couldn't reach the registry to work out the fees. Submitting still works, and they'll be confirmed on your invoice."

/** Asked too often — this route shares the code check's budget. NOT DRAWN. */
export const FEES_TOO_MANY =
  "That's a few tries in a row. Give it a minute and we'll work the fees out again."

const CARD = {
  border: "1px solid var(--line-strong)",
  borderRadius: 14,
  padding: 14,
  marginTop: 14,
  background: "var(--panel)",
} as const

const MUTED = { fontSize: 12, color: "var(--txt3)", marginTop: 2 } as const

export function ReviewFees({
  outcome,
  short,
  code,
  onCode,
  busy,
}: {
  /** Null while the first quote is in flight. */
  outcome: QuoteOutcome | null
  short: string | null
  /** The code the student has typed, which the page owns. */
  code: string
  /** Called with the code to apply, or null to take it off. */
  onCode: (code: string | null) => void
  busy: boolean
}) {
  const quote = outcome !== null && outcome.ok ? outcome.quote : null

  return (
    <>
      <div style={CARD}>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>Fees</div>

        {outcome === null ? (
          <div style={MUTED}>{FEES_PENDING}</div>
        ) : (
          <Figures outcome={outcome} short={short} />
        )}
      </div>

      <CodeBox quote={quote} code={code} onCode={onCode} busy={busy} />
    </>
  )
}

/**
 * §30's quote line, or nothing.
 *
 * THE ORDER IS THE DRAWN ONE — state, then faculty, then level — and each part
 * is dropped when its answer is absent rather than printed empty. The canvas
 * hardcodes "Science, 100 Level" as its sample; those are the APPLICANT's
 * answers here, which is what §30 rules and what makes the sample seed data
 * rather than a spec.
 *
 * NULL RATHER THAN A PARTIAL SENTENCE WHEN NOTHING IS KNOWN. A line reading
 * "From KASU's fee contract v3 · for a:" is worse than no line, and §30 says
 * the card is hidden rather than shown as an empty heading.
 */
function contractLine(quote: Quote, short: string | null) {
  const priced = quote.pricedFor

  if (priced === null) return null

  const parts = [
    priced.state === null || priced.state.trim() === ""
      ? null
      : `${priced.state} indigene`,
    priced.faculty,
    priced.level,
  ].filter((part): part is string => part !== null && part.trim() !== "")

  if (parts.length === 0) return null

  const school = (short ?? "").trim()

  return (
    <div style={{ ...MUTED, marginTop: 8 }}>
      {school === ""
        ? `From this school's fee contract v${String(quote.version)}`
        : `From ${school}'s fee contract v${String(quote.version)}`}
      {` \u00b7 for a ${parts.join(", ")}:`}
    </div>
  )
}

function Figures({
  outcome,
  short,
}: {
  outcome: QuoteOutcome
  short: string | null
}) {
  if (!outcome.ok) {
    /*
     * A REFUSAL IS NOT DRAWN HERE. The window closing is the whole form's
     * problem, not the fee card's, and the page's own banner says so — a
     * second sentence about it under "Fees" would be the same news twice.
     */
    return outcome.kind === "refused" ? null : (
      <div style={{ ...MUTED, color: "var(--warn)" }}>
        {outcome.kind === "too-many" ? FEES_TOO_MANY : FEES_UNREACHABLE}
      </div>
    )
  }

  const quote = outcome.quote

  if (!quote.quotable) {
    /*
     * NOT AN EMPTY LIST. `quotable` false means the server could not work the
     * figures out, which is not "nothing to pay" — drawing no fees here would
     * tell a student they owe nothing.
     */
    return <div style={{ ...MUTED, color: "var(--warn)" }}>{FEES_UNKNOWN}</div>
  }

  return (
    <>
      {billsSomething(quote) ? (
        <>
          {/*
           * WHAT THESE FIGURES WERE PRICED FOR — B219 §30.
           *
           * The quote is the APPLICANT's, priced from their own answers, and
           * this line says which answers: "From KASU's fee contract v3 · for a
           * Kaduna indigene, Science, 100 Level:".
           *
           * HIDDEN UNTIL THOSE ANSWERS EXIST, which §30 says in as many words
           * — "It isn't shown as an empty heading." A form that asks no
           * faculty question, or an applicant who has not reached those
           * questions, gets no line rather than one with gaps in it.
           *
           * NOT DRAWN WITH THE ASSUMED DISCLAIMER. When the figures come from
           * the standard contract there is no contract VERSION of this
           * school's to cite, and the warn line below already says why.
           */}
          {quote.assumed ? null : contractLine(quote, short)}

          <div style={MUTED}>Raised as soon as you submit</div>

          {feeLines(quote, short).map((line, index) => (
            <div
              key={`${line.name}-${String(index)}`}
              style={{
                display: "flex",
                gap: 10,
                padding: "8px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 13,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div>{line.name}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    marginTop: 1,
                  }}
                >
                  {line.sub}
                </div>
              </div>
              <span className="register-mono">{line.amount}</span>
            </div>
          ))}

          <div
            style={{
              display: "flex",
              paddingTop: 8,
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            <span style={{ flex: 1 }}>{DUE_NOW}</span>
            <span className="register-mono">{dueNowTotal(quote)}</span>
          </div>
        </>
      ) : (
        <div style={{ fontSize: 12.5, color: "var(--txt2)", marginTop: 4 }}>
          {NOTHING_TO_PAY}
        </div>
      )}

      {/*
       * WHOSE FIGURES THESE ARE. A school is quoted from the standard
       * contract until its bursary publishes its own terms, and the student
       * is told rather than shown figures that may move.
       */}
      {quote.assumed ? (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--warn)",
            marginTop: 8,
          }}
        >
          Fees shown from the standard contract
          {(short ?? "").trim() === ""
            ? " — this school's contract isn't published yet."
            : ` — ${short}'s contract isn't published yet.`}
        </div>
      ) : null}
    </>
  )
}

/**
 * The code box (`:127-128`).
 *
 * APPLY SENDS, REMOVE CLEARS, and both re-quote — the figure is the server's,
 * so there is nothing to recompute here when a code goes on or comes off.
 *
 * TYPED IN CAPITALS BY THE CONTROL, which is the drawn `text-transform:
 * uppercase`; the value is upper-cased on the way out too, so what is sent
 * matches what is shown.
 */
function CodeBox({
  quote,
  code,
  onCode,
  busy,
}: {
  quote: Quote | null
  code: string
  onCode: (code: string | null) => void
  busy: boolean
}) {
  const [typed, setTyped] = useState(code)

  const applied = quote?.code.usable === true
  const message = quote === null ? null : codeMessageSaid(quote, code)

  return (
    <>
      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 14,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={CODE_PLACEHOLDER}
          aria-label={CODE_PLACEHOLDER}
          disabled={applied}
          style={{
            flex: 1,
            minWidth: 180,
            background: "#fff",
            border: "1px solid var(--line-strong)",
            borderRadius: 11,
            padding: "10px 12px",
            fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, monospace",
            fontSize: 13,
            textTransform: "uppercase",
            color: "var(--txt)",
            /*
             * NO `outline: "none"`, THOUGH THE CANVAS DRAWS ONE. An inline
             * outline beats a stylesheet outright — by cascade origin, not
             * specificity — so it would leave this control with NO focus
             * state at all, and the sheet could say nothing about it. Bundle
             * 65 ruling #8 is product-wide and carries no exception list:
             * "Focus: 2px accent outline, 2px offset". The ring comes from
             * registration-form-tokens.css, as it does in all four other
             * shells.
             */
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (applied) {
              setTyped("")
              onCode(null)

              return
            }

            onCode(typed.trim().toUpperCase())
          }}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            border: "1px solid var(--line-strong)",
            borderRadius: 11,
            padding: "10px 15px",
            cursor: "pointer",
            background: "none",
            fontFamily: "inherit",
          }}
        >
          {codeButtonLabel(applied)}
        </button>
      </div>

      {message === null ? null : (
        <div
          style={{
            fontSize: 12,
            color: message.good ? "var(--good)" : "var(--neg)",
            marginTop: 6,
          }}
        >
          {message.said}
        </div>
      )}
    </>
  )
}
