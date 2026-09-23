import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  createStallWatch,
  overLimitBody,
  STALL_AFTER_MS,
  STALLED_BODY,
} from "@/modules/platform-media/components/UploadMediaDialog"
import {
  UPLOAD_CEILING_BYTES,
  UPLOAD_CEILING_LABEL,
} from "@/modules/platform-media/services/media.service"
import {
  NO_OBJECT_STORAGE,
  uploadWithheld,
} from "@/modules/portal/components/UploadMedia"

/**
 * The portal's upload modal, now that there is an upload behind it.
 *
 * The suite runs without a DOM, so the markup is read rather than rendered —
 * the same way the console's own dialog is pinned. What it is here to catch is
 * a regression to the simulation: a file size invented with `Math.random()`, a
 * bar run by `setInterval`, and a modal that reported a completed upload to a
 * shelf nothing had been sent to.
 */

const source = readFileSync(
  path.resolve(process.cwd(), "src/modules/portal/components/UploadMedia.tsx"),
  "utf8"
)

/** The markup with the explaining comments stripped out. */
const code = source
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/** Where a drawn string sits in the markup, for order assertions. */
const at = (needle: string) => {
  const i = code.indexOf(needle)

  expect(i, `${needle} is not in the modal`).toBeGreaterThan(-1)

  return i
}

describe("the simulation the canvas shipped", () => {
  it("no longer invents the file's size", () => {
    // `(Math.random() * 1.6 + 0.3).toFixed(1)` GB, on a file nobody had
    // chosen yet.
    expect(code).not.toContain("Math.random")
    expect(code).toContain("formatSize(file.size)")
  })

  it("no longer runs the bar off a timer", () => {
    expect(code).not.toContain("setInterval")
    expect(code).toContain("onProgress: (p)")
    expect(code).toContain("setPct(p)")
  })

  it("picks a real file through a real input", () => {
    expect(code).toContain('type="file"')
    expect(code).toContain("e.target.files?.[0] ?? null")
    // The API's own extension list, so the picker never offers a file the
    // upload would refuse (MediaLibraryService).
    expect(code).toContain('".mp4,.mov,.webm,.m4v,.mp3,.m4a,.wav,.aac,.pdf"')
  })

  it("sends the body to the institution's own shelf", () => {
    expect(code).toContain("institutionMediaApi\n      .upload({")
    expect(code).toContain("courseId: course.id")
    expect(code).toContain("levels: [course.levelKey]")
  })
})

describe("the form's own gate", () => {
  it("will not send an upload with no level to target", () => {
    // `levels` is mandatory server-side: an item with no level reaches every
    // student in the institution.
    expect(code).toContain("course.levelKey !== null")
    expect(at("course.levelKey !== null")).toBeLessThan(at("const watch"))
  })

  it("checks the size before spending anybody's bandwidth on a known no", () => {
    expect(code).toContain("if (file.size > UPLOAD_CEILING_BYTES)")
    expect(at("file.size > UPLOAD_CEILING_BYTES")).toBeLessThan(at(".upload({"))
  })
})

describe("the D16 cards (MI:1839-1850)", () => {
  it("draws the over-limit card in the words D16 drew", () => {
    expect(code).toContain("That file is too large")
    expect(code).toContain("{overLimitBody(file?.name ?? null)}")
    expect(code).toContain("Choose a smaller file")

    expect(overLimitBody("week-6.mp4")).toBe(
      "week-6.mp4 is over the 32 MB request ceiling. Nothing was uploaded. Compress it, or split a long recording — the ceiling rises to 2 GB when chunked upload ships."
    )
  })

  it("draws the stalled card in the words D16 drew", () => {
    expect(code).toContain("The upload has stalled")
    expect(code).toContain("{STALLED_BODY}")
    expect(code).toContain("Retry the upload")
    expect(code).toContain("Close — check the shelf")

    expect(STALLED_BODY).toContain("Nothing has moved for 30 seconds")
    expect(STALLED_BODY).toContain("retrying is safe either way")
  })

  it("imports that copy rather than retyping it", () => {
    // Two upload surfaces saying the same thing in two places is two
    // sentences waiting to drift apart.
    expect(source).toContain(
      'from "@/modules/platform-media/components/UploadMediaDialog"'
    )
    expect(code).not.toContain("request ceiling. Nothing was uploaded")
    expect(code).not.toContain("Nothing has moved for 30 seconds")
  })

  it("drops the rejected file when asked for a smaller one", () => {
    const over = code.slice(
      at("That file is too large"),
      at("Choose a smaller file")
    )

    expect(over).toContain("setFile(null)")
    expect(over).toContain('setPhase("form")')
  })

  it("retries by sending the form again, and offers the shelf instead", () => {
    const stalled = code.slice(at("The upload has stalled"))

    expect(stalled.slice(0, stalled.indexOf("Retry the upload"))).toContain(
      "onClick={go}"
    )
    expect(
      stalled.slice(
        stalled.indexOf("Retry the upload"),
        stalled.indexOf("Close — check the shelf")
      )
    ).toContain("onClick={onClose}")
  })

  it("does not abort the quiet request when it retries", () => {
    // MI:1846's ruling, not an oversight: we cannot tell whether the quiet
    // one landed, and killing a nearly-complete upload to be sure throws
    // away the likelier outcome. Two POSTs may be in flight.
    expect(code).not.toContain("AbortController")
    expect(code).not.toContain(".abort(")
  })
})

describe("the uploading card, as the portal draws it", () => {
  it("keeps the portal canvas's own two lines (IP:1870-1875)", () => {
    expect(code).toContain("Uploading…")
    expect(code).toContain("<div>{pct}%</div>")
    expect(code).toContain("Transcoding starts when the upload lands")
  })

  it("does not borrow the console's line for the same bar", () => {
    // MI:1862's "· real request progress, not a timer" is drawn on the
    // console's dialog; the portal canvas draws the percentage alone.
    expect(code).not.toContain("real request progress")
    expect(code).not.toContain("Transcoding starts automatically")
  })

  it("moves the bar off the transport's own numbers", () => {
    expect(code).toContain(
      "linear-gradient(90deg, var(--accent), var(--series2))"
    )
    expect(code).toContain('transition: "width .18s linear"')
    expect(code).toContain("width: `${pct}%`")
  })
})

describe("the attempt that owns the screen", () => {
  it("ignores an abandoned request's reply", () => {
    // A retry sent while the first request is still out there means two are
    // in flight; the abandoned one must not move a modal that has moved on.
    expect(code).toContain("const mine = ++attempt.current")
    expect(code.match(/attempt\.current !== mine/g)?.length).toBe(3)
  })

  it("leaves the stalled card standing when the quiet request finally fails", () => {
    expect(code).toContain("if (w.stalled()) return")
    expect(at("if (w.stalled()) return")).toBeLessThan(
      at("uploadRefusedAsTooLarge(error)")
    )
  })

  it("sends an over-limit refusal to the card it belongs on, and stops", () => {
    const branch = code.slice(at("if (uploadRefusedAsTooLarge(error))"))

    expect(branch.slice(0, branch.indexOf("}"))).toContain('setPhase("over")')
  })

  it("does not announce an over-limit refusal twice", () => {
    // The card says it. A line in the bell saying it again reads as two
    // problems rather than one — so the branch returns before onRefused.
    expect(at("if (uploadRefusedAsTooLarge(error))")).toBeLessThan(
      at("onRefused?.(error)")
    )

    const branch = code.slice(
      at("if (uploadRefusedAsTooLarge(error))"),
      at("onRefused?.(error)")
    )

    expect(branch).toContain("return")
  })

  it("says why every other refusal was refused", () => {
    // Without this the form simply came back: the same screen as an upload
    // that worked and then vanished. With object storage off — a supported
    // launch state, per MediaLibraryService's own docblock — that silence
    // was every upload the portal made.
    expect(code).toContain("onRefused?.(error)")
    // The form comes back with what was typed still in it, AND the reason is
    // said — not one or the other.
    expect(code).toMatch(/setPhase\("form"\)\s*onRefused\?\.\(error\)/)
  })

  it("keeps a refusal's reason optional to the modal, never to the page", () => {
    // The modal does not own the words; the page does. It takes the error
    // and nothing else, so no sentence is invented here.
    expect(source).toContain("onRefused?: (error: unknown) => void")
  })

  it("stalls silently, because the stalled card is already saying it", () => {
    expect(at("if (w.stalled()) return")).toBeLessThan(at("onRefused?.(error)"))
  })

  it("stops the watch when the modal goes", () => {
    expect(code).toContain("useEffect(() => () => watch.current?.stop(), [])")
  })
})

describe("the thirty-second no-movement watch the modal arms", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("is the same thirty seconds the card's words promise", () => {
    expect(STALL_AFTER_MS).toBe(30_000)
    expect(code).toContain("createStallWatch(")
  })

  it("calls the upload stalled after thirty silent seconds, not before", () => {
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()
    vi.advanceTimersByTime(29_999)
    expect(stalled).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(stalled).toHaveBeenCalledTimes(1)
  })

  it("watches movement rather than elapsed time", () => {
    // A 32 MB lecture on a slow line takes minutes and is perfectly healthy;
    // what goes wrong is the connection going quiet.
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()

    for (let i = 0; i < 10; i += 1) {
      vi.advanceTimersByTime(20_000)
      watch.bump()
    }

    expect(stalled).not.toHaveBeenCalled()

    vi.advanceTimersByTime(STALL_AFTER_MS)
    expect(stalled).toHaveBeenCalledTimes(1)
  })

  it("stops watching once the request settles", () => {
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()
    watch.stop()
    vi.advanceTimersByTime(STALL_AFTER_MS * 4)

    expect(stalled).not.toHaveBeenCalled()
    expect(watch.stalled()).toBe(false)
  })
})

describe("the ceiling, in one place", () => {
  it("is the number the sentences read", () => {
    expect(UPLOAD_CEILING_BYTES).toBe(32 * 1024 * 1024)
    expect(UPLOAD_CEILING_LABEL).toBe("32 MB")
    expect(overLimitBody(null)).toContain(`${UPLOAD_CEILING_LABEL} request`)
  })

  it("is not written out a fourth time on the portal side", () => {
    expect(code).not.toContain("32 MB")
    expect(code).toContain("UPLOAD_CEILING_BYTES")
  })
})

describe("the page's wiring", () => {
  const page = readFileSync(
    path.resolve(process.cwd(), "src/app/(portal)/portal/page.tsx"),
    "utf8"
  )

  it("offers the control again, now that there is a transport", () => {
    expect(page).toContain("const UPLOAD_AVAILABLE = true")
  })

  it("hands it only to an admin, because the route is admin-only", () => {
    // POST /institution/media carries `role:admin`, exactly as the removal
    // beside it does. A lecturer offered it would press a button the server
    // refuses.
    expect(page).toContain(
      "UPLOAD_AVAILABLE && admin ? () => setUploading(true) : undefined"
    )
  })

  it("gives the modal the course's id and level key, not just its code", () => {
    expect(page).toContain("levelKey: levelKeyForNumericValue(c.level_value)")
    expect(page).toContain("courses={")
    expect(page).toContain("uploadCourses")
  })

  it("stops an uploaded row being counted twice once the shelf refetches", () => {
    expect(page).toContain(
      "...mediaItems.filter((m) => !uploaded.some((u) => u.id === m.id))"
    )
  })

  it("puts a refused upload's reason where the page puts its refusals", () => {
    // `withServerReason` is this page's shipped treatment for a refusal —
    // the server's own sentence, a generic one only when it gave none.
    expect(page).toContain(
      'setBell(withServerReason(e, "That upload could not be saved."))'
    )
    expect(page).toContain("onRefused={(e) =>")
  })
})

describe("no object storage behind the shelf (ruling 27, README:1515-1518)", () => {
  it("withholds the control on a configured off, and only on that", () => {
    expect(uploadWithheld(false)).toBe(true)
    expect(uploadWithheld(true)).toBe(false)
  })

  it("leaves the control armed while the API has not said: silence is not 'off'", () => {
    // An API that has not sent the flag is an older API, not an estate with
    // no bucket. Withholding on undefined would take an upload that works
    // away from every institution the moment this prop landed unwired.
    expect(uploadWithheld(undefined)).toBe(false)
  })

  it("says it in the ruling's own characters", () => {
    expect(NO_OBJECT_STORAGE).toBe("no object storage provisioned")
  })

  it("declares that sentence here rather than reaching into the console's module", () => {
    // The console's dialog declares the same characters for its own surfaces.
    // Importing them would tie a portal component to platform-media for a
    // string; both halves pin the ruling instead.
    expect(source).toContain(
      'export const NO_OBJECT_STORAGE = "no object storage provisioned"'
    )

    const fromConsole =
      /import \{[\s\S]*?\} from "@\/modules\/platform-media\/components\/UploadMediaDialog"/.exec(
        source
      )?.[0]

    expect(fromConsole).toBeDefined()
    expect(fromConsole).not.toContain("NO_OBJECT_STORAGE")
  })

  it("unarms the control before a file has even been chosen", () => {
    // Folded into the form's own gate, so the button takes the unarmed
    // treatment it already has for an incomplete form — no second disabled
    // path to drift from the first.
    expect(code).toMatch(/const ready =\s*\n\s*!withheld &&/)
    expect(code).toContain(
      "const withheld = uploadWithheld(mediaStorageConfigured)"
    )
    expect(at("const withheld =")).toBeLessThan(at("const ready ="))
  })

  it("attempts no upload at all while it is withheld", () => {
    // Refused BEFORE the attempt is the whole of this ruling's half: the
    // member is not asked to pick a file and wait for a 503.
    expect(code).toContain("if (withheld) return")
    expect(at("if (withheld) return")).toBeLessThan(at(".upload({"))
    expect(at("if (withheld) return")).toBeLessThan(
      at("file.size > UPLOAD_CEILING_BYTES")
    )
  })

  it("takes the flag as a prop and treats a missing one as armed", () => {
    expect(source).toContain("mediaStorageConfigured?: boolean")
  })

  it("draws the withheld control, rather than removing it", () => {
    const footer = code.slice(at("Cancel"), at('phase === "over"'))

    // The portal's own unarmed treatment — the ground and label this button
    // already takes when the form is not ready — and the drawn geometry it
    // keeps when it is armed.
    expect(footer).toContain(
      'background: ready ? "var(--accent)" : "var(--line-strong)"'
    )
    expect(footer).toContain('color: ready ? "#fff" : "var(--txt4)"')
    expect(footer).toContain('cursor: ready ? "pointer" : "default"')
    expect(footer).toContain('padding: "11px 20px"')
    expect(footer).toContain("borderRadius: 11")
    expect(footer).toContain("Upload")
  })

  it("puts the reason under it as its caption, in the picker's own second-line treatment", () => {
    const caption = code.slice(at("{withheld ? ("), at('phase === "over"'))

    expect(caption).toContain("{NO_OBJECT_STORAGE}")
    expect(caption).toContain('fontSize: 11.5, color: "var(--txt4)"')
    // Under the button, not beside it.
    expect(at("Upload\n              </button>")).toBeLessThan(
      at("{withheld ? (")
    )
  })

  it("keeps the caption off an armed control", () => {
    // Rendered on the flag, never unconditionally: an estate with storage
    // sees exactly what it sees today.
    expect(code).toMatch(/\{withheld \? \([\s\S]*?\) : null\}/)
  })

  it("keeps the after-the-fact refusal as the backstop it always was", () => {
    // The flag arrives with the page and can be stale; a 503 that lands
    // anyway still reaches the page's own refusal treatment. This half adds
    // an up-front refusal, it does not remove the late one.
    expect(code).toContain("onRefused?.(error)")
    expect(code).toMatch(/setPhase\("form"\)\s*onRefused\?\.\(error\)/)

    const settled = code.slice(
      at(".catch((error: unknown)"),
      at("<Modal onClose")
    )

    expect(settled).not.toContain("withheld")
  })
})
