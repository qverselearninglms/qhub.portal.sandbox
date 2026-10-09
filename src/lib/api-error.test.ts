import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  envelopeMessage,
  errorCode,
  errorEnvelope,
  errorMessage,
  serverWords,
} from "@/lib/api-error"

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

  it("reads a refusal whose words are a bare string error", () => {
    expect(
      envelopeMessage(
        {
          message: "Not Found",
          status: 404,
          data: { success: false, error: "Feature 'x' not found" },
        },
        "Delete failed"
      )
    ).toBe("Feature 'x' not found")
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

  /**
   * A failure's `.message` read ahead of a fallback.
   *
   * `ApiClientError` extends `Error`, so each of these type-checks, and each
   * shows the HTTP status text ("Conflict", "Server error (500)") whenever the
   * API put its words only in the `{ error: { code, message } }` envelope:
   *
   *   err instanceof Error ? err.message : "…"
   *   err?.message ?? "…"            mutation.error?.message || "…"
   *   (err as { message?: string } | null)?.message
   *   (err as Error | undefined)?.message
   *   {mutation.error?.message}      {(a.error ?? b.error)?.message}
   *
   * Whitespace between the tokens is free, so a read prettier split across
   * lines is still one read.
   */
  const IDIOMS = [
    // `instanceof Error ? x.message`, and any Error subclass (ApiClientError).
    /\binstanceof\s+[\w$.]*Error\s*\)*\s*\?\s*\(*[\w$.?!\s[\]]*?\.\s*message\b/g,
    // An error-named value's message, then `??` or `||`.
    /(?<![\w$])(?:e|err|error|ex|exc|exception|failure|[A-Za-z_$][\w$]*(?:Error|Err))\s*\??\.\s*message\s*(?:\?\?|\|\|)/g,
    // A cast to Error, or to a `{ message }` shape, then `?.message`, or
    // `.message` then `??` or `||`.
    /\bas\s+(?:[\w$.]*Error\b|\{[^()]*?\bmessage\??\s*:)[^()]*?\)\s*(?:\?\.\s*message\b|\.\s*message\s*(?:\?\?|\|\|))/g,
    // A query's or mutation's `.error` read for its message with no fallback
    // at all, as a bare JSX read does: `mutation.error?.message`, and
    // `(a.error ?? b.error)?.message`.
    /\.error\s*\)?\s*\??\.\s*message\b/g,
  ]

  /**
   * Comments on lines of their own, blanked so that a note describing an idiom
   * is not taken for a read of it. Every character but the newlines becomes a
   * space, so offsets, and the line numbers reported, still point at the code.
   */
  const COMMENT = /^[ \t]*(?:\/\/[^\n]*|\{?[ \t]*\/\*[\s\S]*?\*\/)/gm

  function failureReads(text: string) {
    const code = text.replace(COMMENT, (comment) =>
      comment.replace(/[^\n]/g, " ")
    )

    const found = IDIOMS.flatMap((idiom) =>
      [...code.matchAll(idiom)].map((match) => ({
        start: match.index,
        end: match.index + match[0].length,
      }))
    ).sort((a, b) => a.start - b.start)

    // One read, however many of the idioms describe it: `mutation.error?.message
    // ?? "…"` is both an error-named read ahead of a fallback and an `.error`
    // read, and is still one place to fix.
    const merged: { start: number; end: number }[] = []
    for (const read of found) {
      const last = merged[merged.length - 1]
      if (last && read.start < last.end) last.end = Math.max(last.end, read.end)
      else merged.push({ ...read })
    }

    return merged.map(({ start, end }) => ({
      start,
      end,
      line: code.slice(0, start).split("\n").length,
      read: code.slice(start, end).replace(/\s+/g, " "),
    }))
  }

  /**
   * The reads left on purpose, each pinned to its exact code, so a new read
   * in the same file is still caught.
   */
  const LEFT = [
    {
      file: "app/(admission)/(routes)/admission-application-form/terms-and-conditions/document-file/page.tsx",
      code: "error instanceof Error ? error.message : 'Unknown error'",
      why: "Parsing a local file with mammoth: no API call is in the try.",
    },
    {
      file: "lib/auth/backendAuth.ts",
      code: 'error: error instanceof Error ? error.message : "unknown"',
      why: "The token refresh's debug log (logRefreshDebug), never shown.",
    },
    {
      file: "lib/auth/platformAuth.ts",
      code: '(error as { message?: string } | null)?.message ?? "Sign-in failed."',
      why: "Server-side sign-in: the browser gets copy chosen by an error code; this feeds the log and the PASSWORD_NOT_SET/ACCOUNT_INACTIVE split.",
    },
  ]

  function rel(file: string): string {
    return path.relative(SRC, file).split(path.sep).join("/")
  }

  function occurrences(text: string, code: string): number[] {
    const at: number[] = []
    for (let i = text.indexOf(code); i !== -1; i = text.indexOf(code, i + 1)) {
      at.push(i)
    }
    return at
  }

  function isLeft(
    file: string,
    text: string,
    read: { start: number; end: number }
  ): boolean {
    return LEFT.some(
      (left) =>
        left.file === file &&
        occurrences(text, left.code).some(
          (at) => read.start >= at && read.end <= at + left.code.length
        )
    )
  }

  it("reads no failure's .message ahead of its fallback outside the helper", () => {
    // The helper and the client are exempt whole: the helper is the one
    // reader, and the client reads the axios error's words to build
    // ApiClientError in the first place.
    const readers = sources(SRC)
      .filter((file) => !allowed.has(rel(file)))
      .flatMap((file) => {
        const text = readFileSync(file, "utf8")
        return failureReads(text)
          .filter((read) => !isLeft(rel(file), text, read))
          .map((read) => `${rel(file)}:${read.line}  ${read.read}`)
      })

    expect(readers).toEqual([])
  })

  it("leaves only reads that are still there, and still one of the idioms", () => {
    const stale = LEFT.filter(({ file, code }) => {
      const full = path.join(SRC, file)
      if (!existsSync(full)) return true

      const text = readFileSync(full, "utf8")
      const reads = failureReads(text)
      const at = occurrences(text, code)

      return !at.some((start) =>
        reads.some(
          (read) => read.start >= start && read.end <= start + code.length
        )
      )
    }).map(({ file, code }) => `${file}  ${code}`)

    expect(stale).toEqual([])
  })

  it("finds each idiom however it is laid out, and nothing else", () => {
    const reads = [
      'toast.error(err instanceof Error ? err.message : "Could not save.")',
      'toast.error(\n  error instanceof Error\n    ? error.message\n    : "Could not save."\n)',
      'const m = (e instanceof ApiClientError) ? e.message : "Try again."',
      'toast.error(err?.message ?? "Could not save.")',
      'toast.error(error.message || "Could not save.")',
      'toast.error(\n  mutation.error?.message ??\n    "Could not save."\n)',
      'const m = axiosErr?.message || "Try again."',
      '(error as { message?: string } | null)?.message ?? "Sign-in failed."',
      "(\n  error as {\n    message?: string\n  } | null\n)?.message",
      "(error as Error | undefined)?.message",
      '(e as Error).message || "Try again."',
      "<p>{mutation.error?.message}</p>",
      "{(createMutation.error ?? updateMutation.error)?.message}",
      "{query.error\n  ?.message}",
    ]
    const notReads = [
      'parsed.error.issues[0]?.message ?? "Please check your entries."',
      "{errors.name.message}",
      "scheduleForm.formState.errors.lecturer_id?.message ||",
      'toast.success(res.message ?? "Decision submitted")',
      'window.message ?? "Scheduled maintenance."',
      'if ((e as Error).message === "WRITE_SUCCEEDED") {',
      'toast.error(errorMessage(err, "Could not save."))',
      "{form.formState.errors.root.serverError.message}",
      'toast.error(errorMessage(mutation.error, "Could not save."))',
      '// Never: err instanceof Error ? err.message : "…"',
      '  /**\n   * Nor err?.message ?? "…"\n   */',
      "{/* (e as Error | undefined)?.message */}",
    ]

    expect(reads.map((code) => failureReads(code).length)).toEqual(
      reads.map(() => 1)
    )
    expect(notReads.flatMap((code) => failureReads(code))).toEqual([])
  })
})

/**
 * The timetable's save-error box, when the API gave no words.
 *
 * It used to show the HTTP status text ("Server error (500)"), and then stood
 * in with the sibling pages' undesigned "An error occurred". UX-01 settled it
 * on the portal's ruled save-failure line, so the box now reuses a shipped
 * string instead of standing in with one. The box's own two lines, and which
 * failure gets which, are tested next to the dialog in
 * src/modules/timetable/components/ScheduleFormDialog.test.ts; what this file
 * still cares about is only that the box never shows the status text.
 */
describe("the timetable save-error box", () => {
  const dialog = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/timetable/components/ScheduleFormDialog.tsx"
    ),
    "utf8"
  )

  it("falls back to the ruled save-failure line, never the status text", () => {
    expect(dialog).toMatch(/\berrorMessage\(error, SAVE_FAILED_LINE\)/)
    expect(dialog).toMatch(
      /SAVE_FAILED_LINE = "That could not be saved just now — try again\."/
    )
    expect(dialog).not.toContain('"An error occurred"')
  })

  it("still names a double booking, which the API refuses with a 409", () => {
    expect(dialog).toMatch(/\.status === 409\) return DOUBLE_BOOKING_LINE/)
    expect(dialog).toMatch(
      /DOUBLE_BOOKING_LINE =\s*"This venue or lecturer is already booked for that day and time\."/
    )
  })
})

describe("errorMessage", () => {
  it("reads the envelope, then the body, and never the status text", () => {
    expect(errorMessage(refused, "Nothing was changed.")).toBe(
      "Writes are not enabled for this institution."
    )
    expect(
      errorMessage(
        {
          message: "Unprocessable Content",
          status: 422,
          data: { message: "The name field is required." },
        },
        "Try again."
      )
    ).toBe("The name field is required.")
    expect(
      errorMessage({ message: "Conflict", status: 409, data: {} }, "Try again.")
    ).toBe("Try again.")
    expect(
      errorMessage({ message: "Server error (500)", status: 500 }, "Try again.")
    ).toBe("Try again.")
  })

  it("never shows a string body, such as a proxy's HTML error page", () => {
    // apiClient puts a string body on `.message` whole, with its status.
    const page = "<html><body><h1>502 Bad Gateway</h1></body></html>"

    expect(
      errorMessage({ message: page, status: 502, data: page }, "Try again.")
    ).toBe("Try again.")
  })

  it("reads a refusal whose words are a bare string error", () => {
    // FeatureFlagController's dependency refusal, and the feature-registry
    // form requests' "Validation failed", carry no message and no envelope.
    expect(
      errorMessage(
        {
          message: "Bad Request",
          status: 400,
          data: {
            success: false,
            error: "Dependency validation failed",
            fieldErrors: { attendance: ["Requires timetable."] },
          },
        },
        "Failed to save settings."
      )
    ).toBe("Dependency validation failed")
    expect(
      errorMessage(
        { message: "Bad Request", status: 400, data: { error: "" } },
        "Failed to save settings."
      )
    ).toBe("Failed to save settings.")
  })

  it("lets an error that never reached the server speak for itself", () => {
    // Our own thrown error, and the network's, have no status.
    expect(errorMessage(new Error("Pick a file first."), "Try again.")).toBe(
      "Pick a file first."
    )
    expect(errorMessage({ message: "Network Error" }, "Try again.")).toBe(
      "Network Error"
    )
    expect(
      errorMessage({ message: "An unexpected error occurred." }, "Try again.")
    ).toBe("Try again.")
    expect(errorMessage(null, "Try again.")).toBe("Try again.")
  })

  it("still reads a genuine axios error passed in by mistake", () => {
    expect(
      errorMessage(
        { response: { data: { message: "The slug has already been taken." } } },
        "Try again."
      )
    ).toBe("The slug has already been taken.")
  })
})

describe("errorCode and errorEnvelope", () => {
  it("read the typed envelope", () => {
    expect(errorCode(refused)).toBe("INFRASTRUCTURE_REFUSED")
    expect(errorEnvelope(refused)).toEqual(refused.data.error)
  })

  it("take a bare string error for no envelope at all", () => {
    const bare = {
      message: "Not Found",
      status: 404,
      data: { success: false, error: "Feature 'x' not found" },
    }

    expect(errorCode(bare)).toBeNull()
    expect(errorEnvelope(bare)).toBeNull()
  })
})

describe("serverWords", () => {
  /*
   * The same precedence as `errorMessage` with the caller's sentence taken
   * away — for a surface whose canvas draws no failure state and which must
   * therefore not write one. `errorMessage` is this plus a fallback, so the
   * two cannot drift.
   */
  it("reads the refusal's own words, wherever it carried them", () => {
    expect(serverWords(refused)).toBe(
      "Writes are not enabled for this institution."
    )

    expect(
      serverWords({
        message: "Unprocessable Content",
        status: 422,
        data: { message: "Pick at least one eligible level." },
      })
    ).toBe("Pick at least one eligible level.")

    expect(
      serverWords({
        message: "Not Found",
        status: 404,
        data: { success: false, error: "Feature 'x' not found" },
      })
    ).toBe("Feature 'x' not found")
  })

  it("answers null for a refusal that carried none, where errorMessage invents", () => {
    // The status text is not words: `apiClient` puts "Conflict" on `.message`
    // when the body had no message, and showing that to a member is worse
    // than showing nothing.
    const wordless = { message: "Conflict", status: 409, data: {} }

    expect(serverWords(wordless)).toBeNull()
    expect(errorMessage(wordless, "Design drew this one.")).toBe(
      "Design drew this one."
    )
  })

  it("still lets an error that never reached the server speak", () => {
    // One of our own, or the network's — no status, so there is nothing else
    // it could be.
    expect(serverWords(new Error("Network Error"))).toBe("Network Error")
    expect(serverWords(new Error("An unexpected error occurred."))).toBeNull()
  })

  it("is what errorMessage is built on, so the two cannot disagree", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/api-error.ts"),
      "utf8"
    )

    expect(source).toContain("return serverWords(error) ?? fallback")
  })
})
