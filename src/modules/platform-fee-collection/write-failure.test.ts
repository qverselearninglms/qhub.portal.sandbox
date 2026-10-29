import { describe, expect, it } from "vitest"

import { noConnection } from "@/lib/api-error"
import {
  CHANGE_NOT_SAVED,
  GRANT_UNLABELLED,
  NO_CONNECTION,
  WRITE_FAILED,
  writeFailure,
} from "@/modules/platform-fee-collection/drawn"

/**
 * B144 §A1 — the console's write-failure voice.
 *
 * §A1 gives three sentences and one rule about their reach: "Typed refusals
 * keep their own drawn sentences. Only the unexpected falls to these three."
 * `writeFailure` is the four-arm composer that decides which; this suite pins
 * each arm, the order between them, and the exact words.
 *
 * THE ORDER IS WHAT CAN GO WRONG, not the strings. Three of the four arms
 * answer an error that reached the server, and two of those can be true at
 * once: a 403 carries both a grant and a body sentence. Every ordering
 * assertion below hands the composer an error that satisfies MORE than one
 * arm, so a reordered composer fails rather than quietly preferring the wrong
 * one.
 */

/** A refusal the way `apiClient` normalises it: status, plus the body. */
const refusal = (status: number, data: unknown) => ({ status, data })

/** A 403 as the server sends one — a grant AND a sentence of its own. */
const forbidden = (permission: string) =>
  refusal(403, {
    message: "This action is unauthorized.",
    error: { code: "MISSING_PERMISSION", permission },
  })

describe("noConnection", () => {
  it("knows the axios codes for a connection that never opened", () => {
    for (const code of [
      "ERR_NETWORK",
      "ERR_CONNECTION_REFUSED",
      "ERR_INTERNET_DISCONNECTED",
      "ECONNABORTED",
      "ECONNREFUSED",
      "ETIMEDOUT",
    ]) {
      expect(noConnection({ original: { code } })).toBe(true)
    }
  })

  it("reads the message where no code came through", () => {
    expect(noConnection({ message: "Network Error" })).toBe(true)
    expect(noConnection({ message: "timeout of 15000ms exceeded" })).toBe(true)
  })

  it("is false for anything that reached the server", () => {
    /*
     * A STATUS SETTLES IT. A 503 from a load balancer is the server failing,
     * not the connection failing, and it earns §A1's write sentence rather
     * than advice about the operator's wifi.
     */
    expect(noConnection(refusal(503, {}))).toBe(false)
    expect(
      noConnection({ status: 500, original: { code: "ERR_NETWORK" } })
    ).toBe(false)
  })

  it("is false for our own client-side throws", () => {
    /*
     * THESE HAVE NO STATUS EITHER, which is why the code is checked and not
     * just the absence of a status. "Pick a file first" is a sentence someone
     * wrote to be read.
     */
    expect(noConnection(new Error("Pick a file first"))).toBe(false)
    expect(noConnection({ message: "An unexpected error occurred." })).toBe(
      false
    )
  })
})

describe("writeFailure — B144 §A1's four arms", () => {
  it("says §A1's words for a write the server failed", () => {
    expect(writeFailure(refusal(500, {}))).toBe(
      "Something went wrong on our side — nothing changed. Try again."
    )
    expect(writeFailure(refusal(500, {}))).toBe(WRITE_FAILED)
  })

  it("says §A1's words for a dropped connection", () => {
    expect(writeFailure({ original: { code: "ERR_NETWORK" } })).toBe(
      "Couldn't reach Qverse. Check your connection and try again."
    )
    expect(writeFailure({ message: "Network Error" })).toBe(NO_CONNECTION)
  })

  it("keeps a typed refusal's own sentence", () => {
    expect(
      writeFailure(
        refusal(422, {
          error: {
            code: "NO_NEGOTIATED_RATE",
            message:
              "No per-student rate is agreed for KASU. Set the negotiated rate on its subscription first.",
          },
        })
      )
    ).toBe(
      "No per-student rate is agreed for KASU. Set the negotiated rate on its subscription first."
    )
  })

  it("names the grant for a refused press, in §A2's write words", () => {
    expect(writeFailure(forbidden("institutions.update"))).toBe(
      "Your role can't change this. Ask a platform owner for Institutions · edit."
    )
  })

  it("prefers the grant over the 403's own sentence", () => {
    /*
     * BOTH ARMS MATCH THIS ERROR. The body says "This action is
     * unauthorized.", which tells an operator nothing to do; §A2's sentence
     * says which grant to ask a platform owner for. Checking the grant first
     * is the only reason the operator gets the useful one.
     */
    const said = writeFailure(forbidden("institutions.update"))

    expect(said).toContain("Institutions · edit")
    expect(said).not.toContain("This action is unauthorized")
  })

  it("prefers a dropped connection over the error's own message", () => {
    /*
     * ALSO TWO ARMS. axios puts "Network Error" on `.message`, and showing
     * that verbatim is what several console sites did. §A1 words it.
     */
    expect(
      writeFailure({
        message: "Network Error",
        original: { code: "ERR_NETWORK" },
      })
    ).toBe(NO_CONNECTION)
  })

  it("gives an unlabelled grant §A2's sentence, not §A1's", () => {
    /*
     * `institutions.suspend` is one of the 37 grants a console route gates on
     * that §A2 has not yet worded — see `grants.labelled.test.ts`. It is
     * still a permission refusal, so it must not read as a server fault.
     */
    const said = writeFailure(forbidden("institutions.suspend"))

    expect(said).toBe(GRANT_UNLABELLED)
    expect(said).not.toBe(WRITE_FAILED)
  })

  it("shows an operator no HTML error page", () => {
    /*
     * A 502 FROM A PROXY ANSWERS HTML, and `apiClient` puts the whole body on
     * `.message` — which is how "<!DOCTYPE html><html>…" used to arrive in a
     * toast. It has no envelope and no body message, so it falls to §A1's
     * sentence.
     */
    expect(
      writeFailure({
        status: 502,
        data: "<!DOCTYPE html><html><body>502 Bad Gateway</body></html>",
        message: "<!DOCTYPE html><html><body>502 Bad Gateway</body></html>",
      })
    ).toBe(WRITE_FAILED)
  })

  it("shows an operator no HTTP status text", () => {
    /*
     * WHERE A BODY HAS NO MESSAGE, `apiClient` puts the status text on
     * `.message` ("Conflict"). `envelopeMessage` is explicit that it never
     * reads that, and §A1 is why: "Conflict" is not a sentence.
     */
    expect(writeFailure({ status: 409, data: {}, message: "Conflict" })).toBe(
      WRITE_FAILED
    )
  })

  it("takes a surface's own drawn fallback where it has one", () => {
    /*
     * THE FEE SCREEN IS THE ONE CALLER THAT PASSES ONE — `act()`'s "That
     * change didn't save.", re-worded by §B7 and not withdrawn. Asserted
     * against the words rather than the constant, so re-pointing the constant
     * cannot carry the test with it.
     */
    expect(writeFailure(refusal(500, {}), CHANGE_NOT_SAVED)).toBe(
      "That change didn't save."
    )
  })

  it("lets no drawn fallback defeat the arms in front of it", () => {
    /*
     * A DRAWN LAST RESORT IS STILL A LAST RESORT. If passing one skipped the
     * earlier arms, the fee screen would report a dropped connection and a
     * grant refusal as a change that didn't save — the two things §A1 and §A2
     * exist to tell apart.
     */
    expect(
      writeFailure({ original: { code: "ERR_NETWORK" } }, CHANGE_NOT_SAVED)
    ).toBe(NO_CONNECTION)
    expect(
      writeFailure(forbidden("institutions.update"), CHANGE_NOT_SAVED)
    ).toBe(
      "Your role can't change this. Ask a platform owner for Institutions · edit."
    )
    expect(
      writeFailure(
        refusal(422, {
          error: { code: "X", message: "Keep at least one way to pay." },
        }),
        CHANGE_NOT_SAVED
      )
    ).toBe("Keep at least one way to pay.")
  })

  it("falls to §A1's sentence for a client-side throw with no words to show", () => {
    expect(writeFailure(new Error("Pick a file first"))).toBe(WRITE_FAILED)
    expect(writeFailure(null)).toBe(WRITE_FAILED)
    expect(writeFailure(undefined)).toBe(WRITE_FAILED)
  })
})
