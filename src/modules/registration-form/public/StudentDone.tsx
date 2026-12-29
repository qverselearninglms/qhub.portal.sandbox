import {
  type SubmissionReceipt,
  doneBody,
  doneTitle,
  feesAreMissing,
  helpLineSaid,
  statusPill,
  whatHappensNext,
} from "./after-submit"

/**
 * WHAT A STUDENT SEES ONCE THEY HAVE SUBMITTED — S9B.9, canvas
 * `Registration Form.dc.html:140-158`.
 *
 * NO STATE, so no "use client": the receipt arrives as a prop and nothing on
 * this screen moves.
 *
 * THE PAYMENT CARDS ARE INTERACTIVE AND ARRIVE AS A CHILD. They were named
 * here as S9B.8 and S9B.10's work; S9B.10 built them as `PayPanel`, which
 * holds the modal's state and so has to be a client component. Passing it in
 * keeps this screen a pure function of its receipt, and keeps the canvas's
 * ordering: the cards sit between the body and "What happens next"
 * (`:302-305`, then `:154`).
 */
export function StudentDone({
  receipt,
  session,
  kind,
  short,
  email,
  afterSubmitMessage,
  code,
  helpEmail,
  pay,
}: {
  receipt: SubmissionReceipt
  session: string | null

  /**
   * Which of the two forms was submitted — B209 §5.
   *
   * Optional, and absent means "register": that is what every row in
   * production carries, and what a response cached from before the deploy
   * means.
   */
  kind?: string
  short: string | null
  /** The student's own answer on the field locked to "email". */
  email: string | null
  afterSubmitMessage: string | null
  /** The code they typed at Review, for the clause explaining it was not used. */
  code: string | null
  helpEmail: string | null
  /** The payment cards and their modal — `PayPanel`. */
  pay?: React.ReactNode
}) {
  const pill = statusPill(receipt, kind)
  const help = helpLineSaid(helpEmail)
  const body = doneBody(receipt, email, afterSubmitMessage, code, kind)

  /*
   * B209 §5 — THE APPLICATION'S DONE SCREEN DRAWS ONLY WHAT IS TRUE OF IT.
   *
   * Both of these are empty on an application: the pill's two texts and both
   * "What happens next" rows describe a registration, its receipts and an LMS
   * account the applicant does not have. See after-submit.ts for each.
   *
   * ⚠ THE HEADER GOES WITH THE ROWS. A "What happens next" heading over
   * nothing reads as a screen that failed to load, which is why this is
   * checked here and not only inside the helper.
   */
  const next = whatHappensNext(receipt, email, short, kind)

  return (
    <>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "24px 22px",
          marginTop: -12,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {pill === null ? null : (
            <span
              className="register-mono"
              style={{
                fontSize: 10,
                letterSpacing: ".08em",
                padding: "4px 10px",
                borderRadius: 999,
                color: pill.tone,
                background: pill.background,
              }}
            >
              {pill.text}
            </span>
          )}
          <span
            className="register-mono"
            style={{ fontSize: 12, color: "var(--txt3)" }}
          >
            {receipt.reference}
          </span>
        </div>

        <div
          style={{
            fontSize: 21,
            fontWeight: 600,
            letterSpacing: "-0.015em",
            marginTop: 12,
          }}
        >
          {doneTitle(receipt, session, kind)}
        </div>

        {body === "" ? null : (
          <div
            style={{
              fontSize: 13.5,
              color: "var(--txt2)",
              marginTop: 6,
              lineHeight: 1.6,
            }}
          >
            {body}
          </div>
        )}

        {/*
         * THE FEES COULD NOT BE RAISED, AND SAYING SO IS THE HONEST HALF.
         * `feesRaised` false means billing did not happen and the fees are
         * STILL OWED — "NOT that there are none". Drawing nothing here would
         * leave a student reading an empty screen as "nothing to pay".
         *
         * THE SENTENCE IS NOT DRAWN ANYWHERE. The canvas has no notion of a
         * raise that failed, so this states the fact in the plainest terms it
         * can and points at the registry, which is whose problem it is — the
         * raiser refuses when no academic session is active. REPORTED to
         * Design.
         */}
        {feesAreMissing(receipt) ? (
          <div
            style={{
              background: "var(--warn-bg)",
              color: "var(--warn)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12.5,
              lineHeight: 1.5,
              marginTop: 14,
            }}
          >
            Your registration is saved, but its fees have not been worked out
            yet. The registry will be in touch — nothing is owed until they are.
          </div>
        ) : null}

        {pay}

        {next.length > 0 ? (
          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 22 }}>
            What happens next
          </div>
        ) : null}

        {next.map((row) => (
          <div
            key={row.ordinal}
            style={{
              display: "flex",
              gap: 12,
              padding: "9px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 13,
            }}
          >
            <span
              className="register-mono"
              style={{
                fontSize: 11,
                color: "var(--txt3)",
                width: 16,
                paddingTop: 2,
              }}
            >
              {row.ordinal}
            </span>
            <div style={{ flex: 1 }}>
              <div>{row.title}</div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  marginTop: 2,
                  lineHeight: 1.5,
                }}
              >
                {row.detail}
              </div>
            </div>
          </div>
        ))}
      </div>

      {help === null ? null : (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            textAlign: "center",
            marginTop: 18,
          }}
        >
          Need help? <a href={`mailto:${help}`}>{help}</a>
        </div>
      )}
    </>
  )
}
