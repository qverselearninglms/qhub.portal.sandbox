// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  GRADEBOOK_TITLE,
  Grading,
  NO_TERM_SENTENCE,
} from "@/modules/portal/components/Grading"
import { NO_SCHEME_SENTENCE } from "@/modules/portal/data/gradebook"
import type { GradebookRow } from "@/modules/portal/seed"
import type { WireCourseAggregate } from "@/services/gradebookApi"

/**
 * The gradebook, mounted in a document.
 *
 * The wave-1 close-out named five page surfaces proved without a browser, and
 * this is the fifth. Grading.test.ts renders the component through
 * react-dom/server, which is more than a source regex — the hooks do run — but
 * a static string is still not a screen: no effect fires, no handler is called,
 * and no state change ever reaches the markup. So everything this surface does
 * BETWEEN renders was unproved. That is exactly where its keyboard behaviour
 * lives.
 *
 * What is under test here, therefore, is the part only a mount can reach:
 *   - README 1550-1551's third empty as it reaches a reader — the bare title,
 *     the suppressed term chip and the no-term sentence (W5-GRD-NOTERM);
 *   - README 1419's "buttons are real buttons to a keyboard" on the submit
 *     confirm — the panel swallows Enter and Space, and deliberately does NOT
 *     swallow Escape, whose listener sits on the document (W5-A11Y-2-BUTTONS-
 *     PORTAL beside W5-A11Y-2-ESCAPE-PORTAL);
 *   - README 1418-1419's focus ring, which a stylesheet grants and an inline
 *     `outline: "none"` takes away — so the assertion is over the DOM this
 *     surface actually hands the browser (W5-A11Y-1-PORTAL).
 *
 * The absence assertions in Grading.test.ts stay where they are: a struck
 * string is proved gone by reading, and that file is the one that struck it.
 */

const row = (over: Partial<GradebookRow> = {}): GradebookRow => ({
  enrollmentId: 1,
  gradeId: null,
  studentId: 11,
  courseId: 21,
  semesterId: 31,
  name: "Ada Obi",
  matric: "UNILAG/2023/00001",
  course: "CSC 201",
  caScore: null,
  examScore: null,
  ca: "—",
  exam: "—",
  total: "—",
  grade: "—",
  tone: "none",
  status: "NOT_ENTERED",
  remarks: null,
  enrollmentStatus: "ENROLLED",
  caCap: 30,
  examCap: 70,
  editable: true,
  ...over,
})

const course = (
  over: Partial<WireCourseAggregate> = {}
): WireCourseAggregate => ({
  courseId: 21,
  courseCode: "CSC 201",
  rowCount: 1,
  enrolledCount: 1,
  draftCount: 0,
  departedDraftCount: 0,
  schemeId: 2,
  mixedSchemes: false,
  ...over,
})

const TERM = "2025/2026 · First semester"

/**
 * React only lets act() drive a render when the environment says it may, and
 * globalThis carries no declaration for that flag — so it is reached through a
 * narrow cast rather than by augmenting the global type from a test file.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
  return host
}

/** The gradebook with one fixed answer, at whichever term and course is asked. */
const gradebook = (
  props: {
    rows?: GradebookRow[]
    courses?: WireCourseAggregate[]
    termLabel?: string
    course?: string
  } = {}
) => {
  const rows = props.rows ?? []

  return (
    <Grading
      rows={rows}
      total={rows.length}
      page={1}
      onPage={() => undefined}
      courses={props.courses ?? []}
      caps={[]}
      terms={[]}
      termLabel={props.termLabel ?? TERM}
      termReadOnly={false}
      search=""
      onSearch={() => undefined}
      course={props.course ?? "All"}
      onCourse={() => undefined}
      onTerm={() => undefined}
      onMark={() => undefined}
      onSubmitCourse={() => undefined}
    />
  )
}

/** The innermost element whose own trimmed text is exactly `text`. */
const byText = (text: string): HTMLElement | null =>
  Array.from(host.querySelectorAll<HTMLElement>("*")).findLast(
    (el) => el.textContent?.trim() === text
  ) ?? null

const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull()
  await act(async () => {
    el?.click()
  })
}

const press = async (el: Element, key: string) => {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))
  })
}

/** The term selector: the one control drawn around the chevron. */
const termSelector = (): HTMLElement | null =>
  host
    .querySelector<HTMLElement>('svg path[d="M6 9l6 6 6-6"]')
    ?.closest("button") ?? null

/** The submit confirm's scrim and the panel inside it, once it is open. */
const overlay = () => {
  const scrim = host.querySelector<HTMLElement>('[role="presentation"]')
  return { scrim, panel: scrim?.firstElementChild ?? null }
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the gradebook, mounted with a term running", () => {
  it("heads itself with the term and draws the roster it was given", async () => {
    await mount(
      gradebook({ rows: [row()], courses: [course()], course: "CSC 201" })
    )

    expect(byText(`${GRADEBOOK_TITLE} — ${TERM}`)).not.toBeNull()
    expect(termSelector()?.textContent).toBe(TERM)
    expect(byText(TERM)?.className).toBe("portal-mono")
    expect(host.textContent).toContain("Ada Obi")
    expect(host.textContent).toContain("UNILAG/2023/00001")
    expect(host.textContent).toContain(
      "You enter and submit marks; the head of department approves; the registry releases the semester's results — every step is logged, none is automatic."
    )
  })

  it("says in words that a programme with no scheme has no cap", async () => {
    await mount(
      gradebook({
        rows: [row({ caCap: null, examCap: null })],
        courses: [course({ schemeId: null })],
        course: "CSC 201",
      })
    )

    expect(byText(NO_SCHEME_SENTENCE)).not.toBeNull()
  })

  it("keeps both of the term-running empties", async () => {
    await mount(gradebook({ course: "All" }))
    expect(host.textContent).toContain(
      "You hold no course offerings this term."
    )
    expect(host.textContent).not.toContain(NO_TERM_SENTENCE)

    await act(async () => {
      root.render(gradebook({ courses: [course()], course: "CSC 201" }))
    })
    expect(host.textContent).toContain("No rows for this course yet.")
    expect(host.textContent).not.toContain(NO_TERM_SENTENCE)
  })
})

describe("the gradebook, mounted while no term is running", () => {
  it("heads itself bare, drops the empty chip and states the ruling's sentence", async () => {
    await mount(gradebook({ termLabel: "", course: "All" }))

    // README 1550-1551: the title is the word alone, with no dangling em dash.
    expect(byText(GRADEBOOK_TITLE)).not.toBeNull()
    expect(host.textContent).not.toContain(`${GRADEBOOK_TITLE} —`)
    // The selector itself stays — a past term is the way out of this empty —
    // and it is the chip's label inside it that goes, not the control.
    const selector = termSelector()
    expect(selector).not.toBeNull()
    expect(selector?.querySelector(".portal-mono")).toBeNull()
    expect(selector?.textContent).toBe("")

    expect(byText(NO_TERM_SENTENCE)).not.toBeNull()
    expect(NO_TERM_SENTENCE).toBe(
      "No term is running — the gradebook opens with the session."
    )
    // The registry's calendar is not the lecturer's empty timetable.
    expect(host.textContent).not.toContain(
      "You hold no course offerings this term."
    )
  })

  it("wins over the per-course empty as well", async () => {
    await mount(
      gradebook({ termLabel: "", courses: [course()], course: "CSC 201" })
    )

    expect(byText(NO_TERM_SENTENCE)).not.toBeNull()
    expect(host.textContent).not.toContain("No rows for this course yet.")
  })
})

describe("the submit confirm, to a keyboard", () => {
  const open = async () => {
    await mount(
      gradebook({
        rows: [row()],
        courses: [course({ draftCount: 3 })],
        course: "CSC 201",
      })
    )
    await click(byText("Submit CSC 201 for approval"))

    const { panel } = overlay()
    expect(panel).not.toBeNull()
    expect(panel?.textContent).toContain("Submit 3 marks")

    return panel!
  }

  it("opens on the header control, in the drafts the server counted", async () => {
    const panel = await open()

    expect(panel.textContent).toContain(
      "3 draft marks will go to the head of department."
    )
    expect(panel.textContent).toContain(
      "Submitted marks lock until the head of department approves or returns them."
    )
  })

  it("swallows Enter and Space, and lets Escape through to close it", async () => {
    const panel = await open()

    // The document is where useEscape listens, so what reaches it is the
    // measure of what the panel's own handler does and does not stop.
    const seen: string[] = []
    const spy = (e: Event) => seen.push((e as KeyboardEvent).key)
    document.addEventListener("keydown", spy)

    await press(panel, "Enter")
    await press(panel, " ")
    expect(overlay().panel).not.toBeNull()

    await press(panel, "Escape")

    document.removeEventListener("keydown", spy)

    expect(seen).toEqual(["Escape"])
    expect(overlay().panel).toBeNull()
  })

  it("still closes on its backdrop", async () => {
    await open()

    await click(overlay().scrim)

    expect(overlay().panel).toBeNull()
  })
})

describe("the focus ring this surface hands the browser", () => {
  it("defeats it on nothing it renders, dialog included", async () => {
    await mount(
      gradebook({
        rows: [row()],
        courses: [course({ draftCount: 3 })],
        course: "CSC 201",
      })
    )
    await click(byText("Submit CSC 201 for approval"))

    const focusable = Array.from(
      host.querySelectorAll<HTMLElement>(
        "button,a,input,select,textarea,[tabindex]"
      )
    )

    // Not a vacuous pass on either side: the roster, its header controls and
    // the open confirm are all on screen, and the reading below does detect an
    // inline outline where one is set.
    expect(focusable.length).toBeGreaterThan(5)
    const defeated = document.createElement("button")
    defeated.style.outline = "none"
    expect(defeated.style.outline).not.toBe("")

    expect(
      focusable
        .filter((el) => el.style.outline !== "")
        .map((el) => el.outerHTML)
    ).toEqual([])
  })
})
