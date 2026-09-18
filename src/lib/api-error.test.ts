import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { envelopeMessage, errorMessage } from "@/lib/api-error"

/**
 * What `apiClient` rejects with for a refusal whose words are only inside the
 * `{ error: { code, message } }` envelope: no top-level `message` in the body,
 * so the status text lands on `.message`. The same shape `ApiClientError`
 * carries — `.message`, `.status`, `.data` — and no `.response`.
 */
const refused = {
  message: "Conflict",
  status: 409,
  data: {
    error: {
      code: "INFRASTRUCTURE_REFUSED",
      message: "Writes are not enabled for this institution.",
    },
  },
}

describe("envelopeMessage", () => {
  it("reads the refusal inside the envelope, not the status text", () => {
    expect(envelopeMessage(refused, "Nothing was changed.")).toBe(
      "Writes are not enabled for this institution."
    )
  })

  it("is what errorMessage() cannot do for an envelope-only refusal", () => {
    // Pinned so nobody swaps the two back: the shared helper shows the
    // status text for this shape.
    expect(errorMessage(refused, "Nothing was changed.")).toBe("Conflict")
  })

  it("passes a description through exactly as the API wrote it", () => {
    const described = {
      ...refused,
      data: {
        error: {
          code: "INFRASTRUCTURE_REFUSED",
          message: "QueryException · SQLSTATE HY000 · driver error 2006",
        },
      },
    }

    expect(envelopeMessage(described, "Nothing was changed.")).toBe(
      "QueryException · SQLSTATE HY000 · driver error 2006"
    )
  })

  it("falls back to a top-level body message when there is no envelope", () => {
    expect(
      envelopeMessage(
        {
          message: "The given data was invalid.",
          status: 422,
          data: { message: "The bytes field is required." },
        },
        "The ceiling is unchanged."
      )
    ).toBe("The bytes field is required.")
  })

  it("never shows the status text, and falls back when the API said nothing", () => {
    expect(
      envelopeMessage(
        { message: "Conflict", status: 409, data: {} },
        "The gate is unchanged."
      )
    ).toBe("The gate is unchanged.")
    expect(
      envelopeMessage(
        { message: "Server error (500)", status: 500 },
        "Nothing changed."
      )
    ).toBe("Nothing changed.")
    expect(envelopeMessage(null, "Nothing was moved.")).toBe(
      "Nothing was moved."
    )
  })

  it("ignores an empty envelope message", () => {
    expect(
      envelopeMessage(
        { message: "Conflict", status: 409, data: { error: { message: "" } } },
        "The run is unchanged."
      )
    ).toBe("The run is unchanged.")
  })

  it("still reads a genuine axios error passed in by mistake", () => {
    expect(
      envelopeMessage(
        {
          response: {
            data: { error: { message: "Paused 7 days with no credential." } },
          },
        },
        "The run is unchanged."
      )
    ).toBe("Paused 7 days with no credential.")
  })
})

/**
 * One reader of the API's words, and no private copies.
 *
 * Modules kept their own reader of `error.response?.data`, a shape
 * `ApiClientError` does not have: the billing plan dialog always showed its
 * fallback, and the rest showed the status text ("Conflict") or a raw network
 * error whenever the API put its words in the envelope or said nothing. The
 * scan is for the optional-chained error read only — `response.data` on a
 * successful response is how every service returns its data.
 */
describe("reading an API failure", () => {
  const SRC = path.resolve(process.cwd(), "src")
  const allowed = new Set([
    // The helper itself, which tolerates a genuine axios error.
    "lib/api-error.ts",
    // The client that builds ApiClientError from the axios error.
    "lib/clients/apiClient.ts",
  ])

  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return sources(full)
      return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")
        ? [full]
        : []
    })
  }

  it("keeps no private reader of error.response?.data outside the helper", () => {
    const readers = sources(SRC)
      .filter((file) => !allowed.has(path.relative(SRC, file)))
      .filter((file) => readFileSync(file, "utf8").includes("response?.data"))
      .map((file) => path.relative(SRC, file))

    expect(readers).toEqual([])
  })

  it("reads no failure's .message ahead of its fallback outside the helper", () => {
    // ApiClientError.message is the HTTP status text ("Conflict") whenever
    // the API put its words only in the error envelope, so a toast that reads
    // it first shows the status text. Caught by the idiom the console used.
    const idiom = [
      "as { message?: string } | null)?.message",
      "as Error | undefined)?.message",
    ]
    const exempt = new Set([
      ...allowed,
      // Sign-in: its message is never shown — the browser gets copy chosen by
      // the error code. It is for the server log, and to tell a password not
      // yet set from an inactive account, and the login API always sends a
      // top-level message, so .message is the API's own words there.
      "lib/auth/platformAuth.ts",
    ])

    const readers = sources(SRC)
      .filter((file) => !exempt.has(path.relative(SRC, file)))
      .filter((file) => {
        const text = readFileSync(file, "utf8")
        return idiom.some((needle) => text.includes(needle))
      })
      .map((file) => path.relative(SRC, file))

    expect(readers).toEqual([])
  })
})
