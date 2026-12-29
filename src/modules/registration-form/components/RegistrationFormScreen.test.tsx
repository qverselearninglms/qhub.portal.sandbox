// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE BUILDER'S SHELL MOUNTED — S9A.1.
 *
 * The strings and the derivations are asserted without a DOM in
 * registration-form-shell.test.ts. What only a mount shows is what the screen
 * waits on, what it does when a read fails, and that pressing a tab moves the
 * strip rather than the page.
 */
const mocks = vi.hoisted(() => ({
  draft: vi.fn(),
  versions: vi.fn(),
  admits: vi.fn(),
  addStep: vi.fn(),
  updateStep: vi.fn(),
  reorderSteps: vi.fn(),
  removeStep: vi.fn(),
  addField: vi.fn(),
  reorderFields: vi.fn(),
  updateField: vi.fn(),
  duplicateField: vi.fn(),
  removeField: vi.fn(),
  moveFieldToStep: vi.fn(),
  updateSettings: vi.fn(),
  updateBranding: vi.fn(),
  uploadLogo: vi.fn(),
  publishVersion: vi.fn(),
  restoreLockedField: vi.fn(),
  admissionList: vi.fn(),
  admissionUploads: vi.fn(),
  checkAdmissionList: vi.fn(),
  importAdmissionList: vi.fn(),
  submissions: vi.fn(),
  submission: vi.fn(),
  exportSubmissions: vi.fn(),
  completeEnrolment: vi.fn(),
}))

vi.mock("@/modules/registration-form/hooks/use-registration-form", () => ({
  useRegistrationFormDraft: () => mocks.draft(),
  useRegistrationFormVersions: () => mocks.versions(),
  useAdmissionListCount: () => mocks.admits(),
  useAddStep: () => mocks.addStep(),
  useUpdateStep: () => mocks.updateStep(),
  useReorderSteps: () => mocks.reorderSteps(),
  useRemoveStep: () => mocks.removeStep(),
  useAddField: () => mocks.addField(),
  useReorderFields: () => mocks.reorderFields(),
  useUpdateField: () => mocks.updateField(),
  useDuplicateField: () => mocks.duplicateField(),
  useRemoveField: () => mocks.removeField(),
  useMoveFieldToStep: () => mocks.moveFieldToStep(),
  useUpdateSettings: () => mocks.updateSettings(),
  useUpdateBranding: () => mocks.updateBranding(),
  useUploadLogo: () => mocks.uploadLogo(),
  usePublishVersion: () => mocks.publishVersion(),
  useRestoreLockedField: () => mocks.restoreLockedField(),
  useAdmissionList: (filter: string, search: string) =>
    mocks.admissionList(filter, search),
  useAdmissionUploads: () => mocks.admissionUploads(),
  useCheckAdmissionList: () => mocks.checkAdmissionList(),
  useImportAdmissionList: () => mocks.importAdmissionList(),
  useSubmissions: (filter: string, search: string) =>
    mocks.submissions(filter, search),
  useSubmission: (id: number | null) => mocks.submission(id),
  useExportSubmissions: () => mocks.exportSubmissions(),
  useCompleteEnrolment: () => mocks.completeEnrolment(),
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { AdmissionListTab } from "@/modules/registration-form/components/AdmissionListTab"
import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"
import { COPY_REFUSED } from "@/modules/registration-form/components/publish-tab"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let enrolmentCompleted: ReturnType<typeof vi.fn>

/** The dialog, if one is open (B113.1). */
const dialog = () =>
  host.querySelector('[role="alertdialog"]') as HTMLElement | null

/**
 * Press a button inside the confirm dialog.
 *
 * SCOPED TO THE DIALOG, not the page, because "Delete" and "Remove" also
 * name the buttons that OPEN it — a page-wide lookup would find the opener
 * and the test would pass by re-opening what it meant to answer.
 */
const answer = async (verb: string) => {
  const open = dialog()

  if (open === null) {
    throw new Error(`No dialog is open, so "${verb}" cannot be pressed.`)
  }

  const button = Array.from(open.querySelectorAll("button")).find(
    (each) => each.textContent?.trim() === verb
  )

  if (button === undefined) {
    throw new Error(`The dialog has no "${verb}" button.`)
  }

  await act(async () => button.click())
}
let added: ReturnType<typeof vi.fn>
let updated: ReturnType<typeof vi.fn>
let reordered: ReturnType<typeof vi.fn>
let removed: ReturnType<typeof vi.fn>
let fieldAdded: ReturnType<typeof vi.fn>
let fieldsReordered: ReturnType<typeof vi.fn>
let fieldUpdated: ReturnType<typeof vi.fn>
let fieldDuplicated: ReturnType<typeof vi.fn>
let fieldRemoved: ReturnType<typeof vi.fn>
let fieldMovedToStep: ReturnType<typeof vi.fn>
let settingsSaved: ReturnType<typeof vi.fn>
let brandingSaved: ReturnType<typeof vi.fn>
let logoUploaded: ReturnType<typeof vi.fn>
let lockedFieldRestored: ReturnType<typeof vi.fn>
let published: ReturnType<typeof vi.fn>
let checked: ReturnType<typeof vi.fn>
let imported: ReturnType<typeof vi.fn>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  /*
   * A DRAFT WITH REAL STEPS, including the appended review step — the
   * serializer puts it in every payload, so a fixture without it would let the
   * strip's split pass for the wrong reason. The checklist is the object the
   * API actually sends, not the flat array the first version of these tests
   * invented.
   */
  mocks.draft.mockReturnValue({
    data: {
      draft: {
        slug: "kasu",
        steps: [
          {
            id: 1,
            position: 1,
            title: "About you",
            description: null,
            editable: true,
            fields: [],
          },
          {
            id: 2,
            position: 2,
            title: "Education",
            description: null,
            editable: true,
            fields: [],
          },
          {
            id: "review",
            position: 3,
            title: "Review & submit",
            description: null,
            editable: false,
            fields: [],
          },
        ],
      },
      /* A served palette, with the flags each assertion turns on. */
      palette: [
        {
          type: "text",
          addable: true,
          takesOptions: false,
          takesPlaceholder: true,
          takesLengthBounds: true,
          takesNumberBounds: false,
          takesFileRules: false,
          takesRequired: true,
          takesCondition: true,
          canBeConditionSource: false,
        },
        {
          type: "select",
          addable: true,
          takesOptions: true,
          takesPlaceholder: false,
          takesLengthBounds: false,
          takesNumberBounds: false,
          takesFileRules: false,
          takesRequired: true,
          takesCondition: true,
          canBeConditionSource: true,
        },
        {
          type: "consent",
          addable: false,
          takesOptions: false,
          takesPlaceholder: false,
          takesLengthBounds: false,
          takesNumberBounds: false,
          takesFileRules: false,
          takesRequired: true,
          takesCondition: false,
          canBeConditionSource: false,
        },
      ],
      lockedFields: [],
      checklist: { blocks: [], warns: [], informs: [], canPublish: true },
    },
    isPending: false,
    isError: false,
  })
  added = vi.fn()
  updated = vi.fn()
  reordered = vi.fn()
  removed = vi.fn()
  mocks.addStep.mockReturnValue({ mutate: added })
  mocks.updateStep.mockReturnValue({ mutate: updated })
  mocks.reorderSteps.mockReturnValue({ mutate: reordered })
  mocks.removeStep.mockReturnValue({ mutate: removed })
  fieldAdded = vi.fn()
  mocks.addField.mockReturnValue({ mutate: fieldAdded })
  fieldsReordered = vi.fn()
  mocks.reorderFields.mockReturnValue({ mutate: fieldsReordered })
  fieldUpdated = vi.fn()
  mocks.updateField.mockReturnValue({ mutate: fieldUpdated })
  fieldDuplicated = vi.fn()
  mocks.duplicateField.mockReturnValue({ mutate: fieldDuplicated })
  fieldRemoved = vi.fn()
  mocks.removeField.mockReturnValue({ mutate: fieldRemoved })
  fieldMovedToStep = vi.fn()
  mocks.moveFieldToStep.mockReturnValue({ mutate: fieldMovedToStep })
  settingsSaved = vi.fn()
  mocks.updateSettings.mockReturnValue({ mutate: settingsSaved })
  brandingSaved = vi.fn()
  mocks.updateBranding.mockReturnValue({ mutate: brandingSaved })
  logoUploaded = vi.fn()
  mocks.uploadLogo.mockReturnValue({ mutate: logoUploaded })
  published = vi.fn()
  mocks.publishVersion.mockReturnValue({ mutate: published, isPending: false })
  lockedFieldRestored = vi.fn()
  mocks.restoreLockedField.mockReturnValue({
    mutate: lockedFieldRestored,
    isPending: false,
  })
  checked = vi.fn()
  mocks.checkAdmissionList.mockReturnValue({
    mutate: checked,
    isPending: false,
  })
  imported = vi.fn()
  mocks.importAdmissionList.mockReturnValue({
    mutate: imported,
    isPending: false,
  })
  mocks.admissionList.mockReturnValue({
    data: {
      students: [],
      total: 0,
      registered: 0,
      matching: 0,
      fields: {},
      limit: 60,
    },
    isPending: false,
    isError: false,
  })
  mocks.admissionUploads.mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
  })
  mocks.versions.mockReturnValue({ data: undefined })
  mocks.admits.mockReturnValue({ data: undefined })
  mocks.submissions.mockReturnValue({ data: undefined })
  mocks.submission.mockReturnValue({ data: undefined })
  mocks.exportSubmissions.mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  })
  enrolmentCompleted = vi.fn()
  mocks.completeEnrolment.mockReturnValue({
    mutate: enrolmentCompleted,
    isPending: false,
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<RegistrationFormScreen />)
  })
}

/**
 * THE SEVEN TAB BUTTONS, and not the step rows.
 *
 * Both use `aria-pressed` — the strip's rows are pressable too — so this
 * selects by the seven known labels. Matching on the attribute alone returned
 * ten buttons once S9A.2a drew the step strip, which is how a helper that
 * looked right stopped meaning what its name said.
 */
const TAB_LABELS = [
  "Build",
  "Branding",
  "Settings",
  "Preview",
  "Admission list",
  "Publish & share",
  "Submissions",
]

const tabs = () =>
  Array.from(host.querySelectorAll("button")).filter(
    (b) =>
      b.getAttribute("aria-pressed") !== null &&
      TAB_LABELS.includes((b.textContent ?? "").replace(/\d+$/, "").trim())
  )

async function press(label: string) {
  const button = tabs().find((b) => b.textContent?.startsWith(label))

  expect(button, `no tab labelled "${label}"`).toBeTruthy()

  await act(async () => button?.click())
}

describe("what the screen waits on", () => {
  /** The canvas's own one-flag gate, and its ellipsis. */
  it("shows the canvas's loading line while the draft is pending", async () => {
    mocks.draft.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    })
    await open()

    expect(host.textContent).toContain("Loading…")
    expect(tabs()).toHaveLength(0)
  })

  /**
   * THE CANVAS HAS NO ERROR STATE because it reads localStorage, which does
   * not fail. A screen stuck on "Loading…" for ever is the worse answer.
   */
  it("says so when the draft read fails, rather than loading for ever", async () => {
    mocks.draft.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    })
    await open()

    expect(host.textContent).toContain(
      "This form could not be loaded. Reload the page to try again."
    )
    expect(host.textContent).not.toContain("Loading…")
  })

  /**
   * IT WAITS ON THE DRAFT AND NOTHING ELSE. The version and count reads feed
   * a chip and a badge; the header is more useful without them than the
   * screen is without a form.
   */
  it("draws the strip before the version and count reads land", async () => {
    await open()

    expect(tabs()).toHaveLength(7)
    expect(host.textContent).toContain("Not published yet")
  })
})

describe("the strip", () => {
  it("draws the seven tabs in order, with Build pressed", async () => {
    await open()

    expect(tabs().map((b) => b.textContent)).toEqual([
      "Build",
      "Branding",
      "Settings",
      "Preview",
      "Admission list",
      "Publish & share",
      "Submissions",
    ])
    expect(tabs()[0]?.getAttribute("aria-pressed")).toBe("true")
  })

  it("moves the pressed tab", async () => {
    await open()
    await press("Settings")

    const pressed = tabs().filter(
      (b) => b.getAttribute("aria-pressed") === "true"
    )

    expect(pressed).toHaveLength(1)
    expect(pressed[0]?.textContent).toBe("Settings")
  })

  /** The two header buttons are the canvas's own shortcuts into two tabs. */
  it("sends the Preview button to the Preview tab", async () => {
    await open()

    const button = Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-pressed") === null && b.textContent === "Preview"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(
      tabs().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent
    ).toBe("Preview")
  })

  it("sends the publish button to the Publish & share tab", async () => {
    await open()

    const button = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "Publish form"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(
      tabs().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent
    ).toBe("Publish & share")
  })

  it("badges the admission list once its count lands", async () => {
    mocks.admits.mockReturnValue({ data: 92 })
    await open()

    expect(
      tabs().find((b) => b.textContent?.startsWith("Admission list"))
        ?.textContent
    ).toBe("Admission list92")
  })

  /**
   * S9A.10 SHIPPED THE ENDPOINT the old absence test was waiting on. The
   * badge is the whole intake's count, which is what the unfiltered read's
   * own summary carries.
   */
  it("badges Submissions once its count lands", async () => {
    mocks.admits.mockReturnValue({ data: 92 })
    mocks.submissions.mockReturnValue({
      data: {
        rows: [],
        summary: {
          submitted: 14,
          complete: 0,
          awaiting: 14,
          outstandingMinor: 0,
          collectedMinor: 0,
        },
        counts: { all: 14, wait: 14, done: 0 },
      },
    })
    await open()

    expect(
      tabs().find((b) => b.textContent?.startsWith("Submissions"))?.textContent
    ).toBe("Submissions14")
  })
})

describe("the header", () => {
  it("says a form is not published yet", async () => {
    await open()

    expect(host.textContent).toContain("DRAFT · NOT PUBLISHED")
    expect(host.textContent).toContain(
      "Not published yet · draft saves as you edit"
    )
  })

  it("names the live version and the address", async () => {
    mocks.versions.mockReturnValue({
      data: {
        liveVersion: 3,
        publicUrl: "https://kasu.qhub.qverselearning.org/register",
      },
    })
    await open()

    expect(host.textContent).toContain("V3 LIVE")
    expect(host.textContent).toContain(
      "Live at kasu.qhub.qverselearning.org/register · v3"
    )
    expect(host.textContent).toContain("Publish v4")
  })

  /**
   * THE HOST B93 §8 DROPPED must not reappear. The server emitted it until
   * this phase and the previous canvas printed it, so this is worth pinning
   * at the mount too.
   */
  it("never prints the dropped apply host", async () => {
    mocks.versions.mockReturnValue({
      data: {
        liveVersion: 1,
        publicUrl: "https://kasu.qhub.qverselearning.org/register",
      },
    })
    await open()

    expect(host.textContent).not.toContain("apply.qverselearning.org")
  })

  /**
   * THE EMBEDDED BREADCRUMB AND 24px TITLE ARE NOT LIFTED. They are the
   * console-embedded screen's chrome; this is a portal screen, and the
   * breadcrumb would name a path the registrar never sees.
   */
  it("draws no console breadcrumb", async () => {
    await open()

    expect(host.textContent).not.toContain("Institutions")
    expect(host.textContent).not.toContain("›")
  })
})

describe("the admission list tab", () => {
  const FIELDS = {
    matric_number: "Matric number",
    jamb_number: "JAMB number",
    surname: "Surname",
    first_name: "First name",
    faculty: "Faculty",
    level: "Level",
    programme_type: "Programme type",
    department: "Department",
  }

  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const named = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    ) as HTMLButtonElement | undefined

  const withList = (
    over: Record<string, unknown> = {},
    settings: Record<string, unknown> = {}
  ) => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          slug: "kasu",
          short: "KASU",
          settings: {
            ...held.data.draft.settings,
            matricPattern: "KASU/YYYY/NNNNN",
            matricExample: "KASU/2026/10234",
            admissionCheck: true,
            ...settings,
          },
          steps: [
            {
              id: 1,
              position: 1,
              title: "Programme",
              description: null,
              editable: true,
              fields: [
                {
                  id: 41,
                  position: 1,
                  type: "select",
                  label: "Faculty",
                  help: null,
                  required: true,
                  locked: "faculty",
                  lockedBadge: "LOCKED · USED FOR FEES",
                  lockedReason: null,
                  optionsPinned: true,
                  condition: null,
                  options: ["Science", "Arts"],
                },
                {
                  id: 42,
                  position: 2,
                  type: "select",
                  label: "Level",
                  help: null,
                  required: true,
                  locked: "level",
                  lockedBadge: "LOCKED · USED FOR FEES",
                  lockedReason: null,
                  optionsPinned: true,
                  condition: null,
                  options: ["100 Level", "200 Level"],
                },
                {
                  id: 43,
                  position: 3,
                  type: "select",
                  label: "Programme type",
                  help: null,
                  required: true,
                  locked: "ptype",
                  lockedBadge: "LOCKED · USED FOR FEES",
                  lockedReason: null,
                  optionsPinned: true,
                  condition: null,
                  options: ["Degree", "Certificate"],
                },
              ],
            },
          ],
        },
      },
    })

    mocks.admissionList.mockReturnValue({
      data: {
        students: [],
        total: 0,
        registered: 0,
        matching: 0,
        fields: FIELDS,
        limit: 60,
        ...over,
      },
      isPending: false,
      isError: false,
    })
  }

  const openAdmits = async () => {
    await open()

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Admission list"
    ) as HTMLButtonElement

    await act(async () => tab.click())
  }

  const choose = async (file: File) => {
    const picker = host.querySelector("input[type='file']") as HTMLInputElement

    Object.defineProperty(picker, "files", {
      value: [file],
      configurable: true,
    })

    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true }))
    )
  }

  const aCheck = (over: Record<string, unknown> = {}) => ({
    file: {
      name: "roll.csv",
      rowsInSheet: 3,
      columns: [],
      columnsUnmatched: [],
    },
    counts: { newStudents: 2, updates: 1, skipped: 0 },
    rows: [],
    ...over,
  })

  it("draws the upload card with the drawn copy", async () => {
    withList()
    await openAdmits()

    expect(host.textContent).toContain("Upload the registry's admission list")
    expect(host.textContent).toContain(
      "A CSV with one row per admitted student."
    )
    expect(named("Choose file")).toBeTruthy()
    expect(named("Download template")).toBeTruthy()
    /* The mode picker is drawn in the check card, so nothing about importing
       is offered before there is something to import. */
    expect(host.textContent).not.toContain("How to import")
    expect(named("Add & update")).toBeUndefined()
  })

  /** B112 §5: the label widened rather than the picker narrowing. */
  it("offers all four formats under a label that names none of them", async () => {
    withList()
    await openAdmits()

    expect(named("Choose file")).toBeTruthy()
    expect(named("Choose CSV")).toBeUndefined()
    expect(
      (host.querySelector("input[type='file']") as HTMLInputElement).accept
    ).toBe(".csv,.txt,.xlsx,.xls")
  })

  it("names the columns from the server's own headings", async () => {
    withList()
    await openAdmits()

    expect(host.textContent).toContain(
      "Columns: Matric number (required), JAMB number, Surname, First name, Faculty, Level, Programme type, Department. Headings can be in any order."
    )
  })

  it("offers no template until the headings have arrived", async () => {
    /* No drawn sentence says the template is unavailable, so the control is
     * disabled rather than captioned with something invented. */
    withList({ fields: {} })
    await openAdmits()

    expect(named("Download template")?.disabled).toBe(true)
    expect(host.textContent).not.toContain("Columns:")
  })

  it("explains each import mode and switches between them", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain("How to import")
    expect(host.textContent).toContain(
      "Adds new matric numbers and updates existing ones. Nobody is removed."
    )

    await act(async () => named("Replace the list")?.click())

    expect(host.textContent).toContain(
      "except anyone who has already registered, who is always kept"
    )
  })

  it("checks a chosen file without importing it", async () => {
    withList()
    await openAdmits()

    const file = new File(["x"], "roll.csv", { type: "text/csv" })

    await choose(file)

    expect(checked).toHaveBeenCalledWith({ file }, expect.anything())
    expect(imported).not.toHaveBeenCalled()
  })

  it("draws a refused file's own sentence on the card", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { error: { code: "ADMISSION_LIST_NO_MATRIC_COLUMN" } },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain(
      "No matric number column found. The first row must be headings — download the template to see them."
    )
    /* On the card, as the canvas draws it — not also shouted as a toast. */
    expect(toast.error).not.toHaveBeenCalled()
    expect(host.textContent).not.toContain("Check before importing")
  })

  /**
   * AN UNREADABLE FILE NOW HAS ITS OWN SENTENCE (B112 §7), so it draws on the
   * card like the other two and the generic toast stays out of it. The
   * middle assertion keeps the withdrawn CSV-gate sentence from returning.
   */
  it("draws the re-cut sentence for a file it could not read", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { error: { code: "ROLL_FILE_UNREADABLE" } },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain(
      "That file couldn't be read. Upload a CSV or an Excel workbook (.csv, .txt, .xlsx or .xls)."
    )
    expect(host.textContent).not.toContain("Upload a .csv file")
    expect(toast.error).not.toHaveBeenCalled()
  })

  /**
   * THE SAME SENTENCE, BEFORE ANY UPLOAD. §7 words two cases, and this is the
   * other one: a file that walked past the picker's `accept` filter. It never
   * reaches the parser — Laravel's `mimes:` rule refuses it in an untyped 422
   * — so it is caught here instead, and nothing is sent.
   */
  it("refuses an extension the server does not read, without uploading it", async () => {
    withList()
    await openAdmits()

    await choose(new File(["x"], "roll.pdf", { type: "application/pdf" }))

    expect(host.textContent).toContain(
      "That file couldn't be read. Upload a CSV or an Excel workbook (.csv, .txt, .xlsx or .xls)."
    )
    expect(checked).not.toHaveBeenCalled()
    expect(host.textContent).not.toContain("Check before importing")
  })

  /**
   * THE SIZE IS CAUGHT BEFORE THE UPLOAD (B113 §9). The server refuses an
   * oversize file with a typed code now, but only after receiving all of it.
   */
  it("refuses an oversize file without uploading it", async () => {
    withList()
    await openAdmits()

    const big = new File(["x"], "huge.csv", { type: "text/csv" })

    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 })

    await choose(big)

    expect(host.textContent).toContain(
      "That file is over 10 MB. Split the list or remove empty columns, then upload it again."
    )
    expect(checked).not.toHaveBeenCalled()
  })

  /**
   * AN OVERSIZE FILE OF THE WRONG KIND EARNS THE SIZE SENTENCE, because that
   * is the order the canvas and the server both check in. The gate shipped
   * the other way round and told a registrar their 12 MB PDF "couldn't be
   * read" — true of the extension, and the wrong thing to act on.
   *
   * THIS FIXTURE FAILS BOTH CHECKS, which is what makes it discriminate: a
   * file that failed only one would earn the same sentence whichever order
   * the gates ran in.
   */
  it("blames the size, not the format, when a file fails both", async () => {
    withList()
    await openAdmits()

    const big = new File(["x"], "roll.pdf", { type: "application/pdf" })

    Object.defineProperty(big, "size", { value: 12 * 1024 * 1024 })

    await choose(big)

    expect(host.textContent).toContain(
      "That file is over 10 MB. Split the list or remove empty columns, then upload it again."
    )
    expect(host.textContent).not.toContain("That file couldn't be read")
    expect(checked).not.toHaveBeenCalled()
  })

  it("sends a file inside the cap", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    await openAdmits()

    const fine = new File(["x"], "roll.csv", { type: "text/csv" })

    Object.defineProperty(fine, "size", { value: 10 * 1024 * 1024 })

    await choose(fine)

    expect(checked).toHaveBeenCalled()
    expect(host.textContent).not.toContain("That file is over")
  })

  it("sends a workbook the picker allows", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    await openAdmits()

    const file = new File(["x"], "roll.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })

    await choose(file)

    expect(checked).toHaveBeenCalledWith({ file }, expect.anything())
    expect(host.textContent).toContain("Check before importing")
  })

  /**
   * THE GENERIC LINE STILL HAS A PATH, and it has to keep one: all three
   * whole-file refusals are worded now, so only a code this client has never
   * seen reaches it. That is the case worth pinning, because it is what the
   * next server-side refusal arrives as.
   */
  it("falls back to the generic line for a refusal it does not know", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { error: { code: "ADMISSION_LIST_SOMETHING_NEW" } },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    /*
     * ONE ARGUMENT — B144 §A5(b). The second line used to carry the server's
     * own sentence. The headline is not §A5's, because reading a chosen file
     * to check it is not a write (see `refusedBy`).
     */
    expect(toast.error).toHaveBeenCalledWith("That file was not read.")
  })

  it("clears a drawn refusal when the next file is chosen", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { error: { code: "ROLL_SHEET_EMPTY" } },
        })
    )
    await openAdmits()

    await choose(new File(["x"], "empty.csv", { type: "text/csv" }))

    expect(host.textContent).toContain("The file is empty.")

    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).not.toContain("The file is empty.")
    expect(host.textContent).toContain("Check before importing")
  })

  it("draws the check card's counts and skipped rows", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(
          aCheck({
            counts: { newStudents: 1, updates: 0, skipped: 1 },
            rows: [
              {
                row: 3,
                matric: "",
                values: {},
                action: "SKIP",
                skipped: [{ code: "MATRIC_MISSING" }],
                warnings: [],
              },
            ],
          })
        )
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain("Check before importing")
    expect(host.textContent).toContain("roll.csv · 3 rows")
    expect(host.textContent).toContain("new students")
    expect(host.textContent).toContain("row 3")
    expect(host.textContent).toContain("no matric number")
    expect(named("Import 1 student")).toBeTruthy()
  })

  /**
   * A ROW SKIPPED ONLY FOR AN UNWORDED REASON IS STILL LISTED AND STILL
   * COUNTED — the registrar sees the row and the count, and the reason column
   * is empty because no sentence is drawn for it.
   *
   * THE FIXTURE IS A CODE NOBODY HAS WORDED, not VALUE_TOO_LONG, which B112
   * §4 now words. Two of §9's three are still unworded, but both are about to
   * be, so neither is a durable stand-in either.
   */
  it("lists a row whose only reason has no drawn sentence", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(
          aCheck({
            counts: { newStudents: 0, updates: 0, skipped: 1 },
            rows: [
              {
                row: 4,
                matric: "KASU/2026/10301",
                values: {},
                action: "SKIP",
                skipped: [{ code: "SOMETHING_NEW" }],
                warnings: [],
              },
            ],
          })
        )
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain("row 4")
    expect(host.textContent).toContain("KASU/2026/10301")
    /* Counted, so the import is still refused. */
    expect(named("Nothing to import")).toBeTruthy()
    expect(named("Nothing to import")?.disabled).toBe(true)
  })

  /**
   * B112 §4 ON THE CARD. The sentence names the column by the heading the
   * server serves, and the limit by the width the check actually ran against
   * — not by the canvas's own table, which is wrong for four of the six
   * columns it lists and omits the two this fixture uses.
   */
  it("words an over-long cell with its column and the server's limit", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(
          aCheck({
            counts: { newStudents: 0, updates: 0, skipped: 1 },
            rows: [
              {
                row: 4,
                matric: "KASU/2026/10301",
                values: {},
                action: "SKIP",
                skipped: [
                  {
                    code: "VALUE_TOO_LONG",
                    field: "programme_type",
                    limit: 40,
                    length: 63,
                  },
                ],
                warnings: [],
              },
            ],
          })
        )
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain(
      "Programme type is too long — keep it to 40 characters"
    )
    /* The registrar never sees the column's key. */
    expect(host.textContent).not.toContain("programme_type")
  })

  /**
   * B112 §2 AND §3 ON THE CARD, with the two operands that come from
   * different places: the lists ride the reason, the school's short name
   * rides the draft.
   */
  it("names the school's own levels and programme types", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(
          aCheck({
            counts: { newStudents: 0, updates: 0, skipped: 2 },
            rows: [
              {
                row: 4,
                matric: "KASU/2026/10301",
                values: {},
                action: "SKIP",
                skipped: [
                  {
                    code: "LEVEL_UNKNOWN",
                    value: "300L",
                    allowed: ["Year 1", "Year 2", "Year 3", "Year 4"],
                  },
                ],
                warnings: [],
              },
              {
                row: 5,
                matric: "KASU/2026/10302",
                values: {},
                action: "SKIP",
                skipped: [
                  {
                    code: "PROGRAMME_TYPE_UNKNOWN",
                    value: "Diploma",
                    allowed: ["DEGREE", "SECONDARY_SCHOOL"],
                  },
                ],
                warnings: [],
              },
            ],
          })
        )
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain(
      "Level “300L” isn't one of KASU's levels: Year 1, Year 2, Year 3 or Year 4"
    )
    expect(host.textContent).toContain(
      "Programme type “Diploma” isn't one KASU offers: Degree or Secondary school"
    )
    /* The withdrawn range, and the raw enum key, both stay gone. */
    expect(host.textContent).not.toContain("100 Level–500 Level")
    expect(host.textContent).not.toContain("SECONDARY_SCHOOL")
  })

  it("imports the checked file in the chosen mode and reports the counts", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    imported.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.({
          upload: {
            file: { name: "roll.csv" },
            mode: "REPLACE",
            uploadedBy: "Amina Rivera",
            uploadedAt: "2026-10-21T13:32:00Z",
            counts: {
              rowsInSheet: 3,
              added: 2,
              updated: 1,
              removed: 4,
              skipped: 0,
            },
          },
          rows: [],
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { success: ReturnType<typeof vi.fn> }
    }

    toast.success.mockClear()
    await openAdmits()

    const file = new File(["x"], "roll.csv", { type: "text/csv" })

    await choose(file)

    await act(async () => named("Replace the list")?.click())
    await act(async () => named("Import 3 students")?.click())

    /* THE FILE IS SENT AGAIN: the check writes nothing and keeps nothing, so
       there is no server-side handle to import by. */
    expect(imported).toHaveBeenCalledWith(
      { file, mode: "REPLACE" },
      expect.anything()
    )
    expect(toast.success).toHaveBeenCalledWith(
      "2 added · 1 updated · 4 removed"
    )
  })

  it("cancels a check without importing", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(host.textContent).toContain("Check before importing")

    await act(async () => named("Cancel")?.click())

    expect(host.textContent).not.toContain("Check before importing")
    expect(imported).not.toHaveBeenCalled()
  })

  it("draws the list's column headings and its empty state", async () => {
    withList()
    await openAdmits()

    const heads = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent?.trim() === "MATRICNAMEPROGRAMMESTATUS"
    )

    /* All four, in the drawn order — asserting MATRIC and PROGRAMME alone
       passes just as well when STATUS has been dropped. */
    expect(heads).toBeTruthy()
    expect(host.textContent).toContain("No students match.")
  })

  /**
   * A SKIPPED ROW AND A WARNED ROW ARE TONED APART — the first refuses the
   * import, the second does not. The fixture carries ONE OF EACH, because a
   * file of skips alone cannot show that the tone is read from the row rather
   * than fixed.
   */
  it("tones a skipped row apart from a warned one", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(
          aCheck({
            counts: { newStudents: 1, updates: 0, skipped: 1 },
            rows: [
              {
                row: 2,
                matric: "",
                values: {},
                action: "SKIP",
                skipped: [{ code: "MATRIC_MISSING" }],
                warnings: [],
              },
              {
                row: 3,
                matric: "KASU/2026/10302",
                values: {},
                action: "ADD",
                skipped: [],
                warnings: [{ code: "NAME_MISSING" }],
              },
            ],
          })
        )
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    const toneOf = (words: string) =>
      Array.from(host.querySelectorAll("span")).find((span) =>
        span.textContent?.includes(words)
      )?.style.color

    expect(toneOf("no matric number")).toBe("var(--neg)")
    expect(toneOf("the student types it")).toBe("var(--warn)")
  })

  it("draws a student row and its status", async () => {
    withList({
      students: [
        {
          matricNumber: "KASU/2026/10301",
          jambNumber: null,
          surname: "Okeke",
          firstName: "Ada",
          faculty: "Science",
          level: "100 Level",
          /* The stored key, as the column holds it — see studentLine. */
          programmeType: "SECONDARY_SCHOOL",
          department: null,
          registeredSubmissionRef: "KASU-0041",
          registered: true,
        },
      ],
      total: 1,
      registered: 1,
      matching: 1,
    })
    await openAdmits()

    expect(host.textContent).toContain("Ada Okeke")
    expect(host.textContent).toContain("Science · 100 Level · Secondary school")
    expect(host.textContent).not.toContain("SECONDARY_SCHOOL")
    expect(host.textContent).toContain("REGISTERED")
  })

  it("counts each filter chip from the served totals", async () => {
    withList({ total: 10, registered: 4, matching: 10 })
    await openAdmits()

    expect(named("All · 10")).toBeTruthy()
    expect(named("Registered · 4")).toBeTruthy()
    /* Not served directly — the remainder of the two that are. */
    expect(named("Not yet registered · 6")).toBeTruthy()
  })

  it("asks the API for the chosen filter", async () => {
    withList({ total: 10, registered: 4, matching: 10 })
    await openAdmits()

    await act(async () => named("Registered · 4")?.click())

    expect(mocks.admissionList).toHaveBeenCalledWith("registered", "")
  })

  it("asks the API for a typed search", async () => {
    withList()
    await openAdmits()

    const box = byLabel("Search the admission list") as HTMLInputElement

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      setter?.call(box, "Okeke")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(mocks.admissionList).toHaveBeenCalledWith("all", "Okeke")
  })

  /** RULINGS §11: the note names `matching`, not `total`. */
  it("says how many the filter matched when the page is capped", async () => {
    withList({
      students: Array.from({ length: 60 }, (_, at) => ({
        matricNumber: `KASU/2026/1${String(at).padStart(4, "0")}`,
        jambNumber: null,
        surname: "Okeke",
        firstName: "Ada",
        faculty: null,
        level: null,
        programmeType: null,
        department: null,
        registeredSubmissionRef: null,
        registered: false,
      })),
      total: 4182,
      registered: 0,
      matching: 70,
    })
    await openAdmits()

    expect(host.textContent).toContain(
      "Showing 60 of 70 — search to find a student."
    )
    /* Against `total` the note would have read "60 of 4,182". */
    expect(host.textContent).not.toContain("of 4182")
  })

  it("warns when the admission check is switched off", async () => {
    withList({}, { admissionCheck: false })
    await openAdmits()

    expect(host.textContent).toContain(
      "The admission check is off in Settings — anyone with a valid-format matric number can register."
    )
  })

  /**
   * THE WARNING IS NOT DRAWN UNTIL THE SETTING IS KNOWN. `admissionCheck` is
   * a required boolean on the wire, so it is absent only when the draft itself
   * is — and a card telling a registrar their check is off, drawn because
   * nothing has loaded yet, would be a false alarm on a real risk.
   */
  it("says nothing about the check before the draft is known", async () => {
    withList()
    await act(async () => {
      root.render(<AdmissionListTab draft={undefined} mayWrite />)
    })

    expect(host.textContent).toContain("Upload the registry's admission list")
    expect(host.textContent).not.toContain("The admission check is off")
  })

  it("says nothing about the check when it is on", async () => {
    withList({}, { admissionCheck: true })
    await openAdmits()

    expect(host.textContent).not.toContain("The admission check is off")
  })

  /** B112 §6 — the card used to draw a heading over nothing. */
  it("says the history is empty before anything is imported", async () => {
    withList()
    mocks.admissionUploads.mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
    })
    await openAdmits()

    expect(host.textContent).toContain("Upload history")
    expect(host.textContent).toContain(
      "No lists uploaded yet. Each import is listed here with who uploaded it and what changed."
    )
  })

  it("draws the history card's rows", async () => {
    withList()
    mocks.admissionUploads.mockReturnValue({
      data: [
        {
          file: { name: "roll.csv" },
          mode: "REPLACE",
          uploadedBy: "Amina Rivera",
          uploadedAt: "2026-10-21T13:32:00Z",
          counts: {
            rowsInSheet: 3,
            added: 2,
            updated: 1,
            removed: 0,
            skipped: 0,
          },
        },
      ],
      isPending: false,
      isError: false,
    })
    await openAdmits()

    expect(host.textContent).toContain("Upload history")
    expect(host.textContent).toContain("roll.csv · replaced the list")
    expect(host.textContent).toContain(
      /* B144 §C2(c) — the uploader first, and named. */
      "Uploaded by Amina Rivera · 21 Oct 2026 · 14:32 · 2 added, 1 updated"
    )
  })

  /**
   * THE CHECK CARD OUTLIVES THE PERMISSION. A reader never opens one — no file
   * can be chosen — so the mode chips' own write gate is only ever reached
   * this way: the card is on screen when the permission read comes back
   * without `admissions.manage`, and the screen re-renders around it.
   */
  it("disables the mode chips when the permission drops mid-check", async () => {
    withList()
    checked.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
        opts.onSuccess?.(aCheck())
    )
    await openAdmits()

    await choose(new File(["x"], "roll.csv", { type: "text/csv" }))

    expect(named("Add & update")?.disabled).toBe(false)

    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    expect(host.textContent).toContain("Check before importing")
    expect(named("Add & update")?.disabled).toBe(true)
    expect(named("Import 3 students")?.disabled).toBe(true)
  })

  it("gives a reader the writes disabled and the reads intact", async () => {
    withList({ total: 2, registered: 1, matching: 2 })
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Admission list"
    ) as HTMLButtonElement

    await act(async () => tab.click())

    expect(named("Choose file")?.disabled).toBe(true)
    /* Reading is not writing: the template and the filters stay live. */
    expect(named("Download template")?.disabled).toBe(false)
    expect(named("All · 2")?.disabled).toBe(false)
  })
})

describe("the publish & share tab", () => {
  const PUBLIC_URL = "https://kasu.qhub.qverselearning.org/register"

  const withPublish = (
    checklist: Record<string, unknown>,
    rows: Record<string, unknown>[] = [],
    liveVersion = 0
  ) => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          short: "KASU",
          brand: {
            color: "#7A1F2B",
            logo: null,
            logoUrl: null,
            title: "Registration 2026/2027",
            welcome: "",
            helpEmail: "registry@kasu.edu.ng",
          },
          settings: { session: "2026/2027" },
        },
        checklist,
      },
    })

    mocks.versions.mockReturnValue({
      data: { liveVersion, publicUrl: PUBLIC_URL, rows },
      isPending: false,
      isError: false,
    })
  }

  const clean = {
    blocks: [],
    warns: [],
    informs: [],
    canPublish: true,
  }

  const openPublish = async () => {
    await open()

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Publish & share"
    ) as HTMLButtonElement

    await act(async () => tab.click())
  }

  /**
   * SCOPED TO A CARD, and that is not tidiness.
   *
   * The HEADER already carries a publish button, and `registrationPublishLabel`
   * gives it the SAME words as this card's — "Publish v3" on a form live at
   * v2 — while it only switches to this tab. A page-wide lookup finds the
   * header's first, clicks it, and asserts nothing about the card. The same
   * collision makes a page-wide "LIVE" count see the header's status chip.
   *
   * (The duplicate label is the shell's own and pre-dates this tab; noted for
   * Design rather than changed here.)
   */
  const card = (heading: string) => {
    const title = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent?.trim() === heading
    )

    return (title?.parentElement ?? host) as HTMLElement
  }

  const inCard = (heading: string, text: string) =>
    Array.from(card(heading).querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    ) as HTMLButtonElement | undefined

  const named = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    ) as HTMLButtonElement | undefined

  const clipboard = () => {
    const written: string[] = []

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          written.push(text)

          return Promise.resolve()
        },
      },
    })

    return written
  }

  it("draws the three cards", async () => {
    withPublish(clean)
    await openPublish()

    expect(host.textContent).toContain("Link for KASU's website")
    expect(host.textContent).toContain("Button code for the school's web team")
    expect(host.textContent).toContain("Versions")
    expect(host.textContent).toContain("Before publishing")
  })

  it("shows the address without its scheme and copies it with one", async () => {
    withPublish(clean)
    const written = clipboard()

    await openPublish()

    /*
     * THE SCHEME IS TRIMMED FOR DISPLAY AND KEPT FOR THE CLIPBOARD, and the
     * host alone is a substring of BOTH — so the negative is what
     * discriminates. Scoped to the link card, because the snippet in the same
     * tab legitimately contains the full address.
     */
    /* The address LINE, not the card: the snippet in the same card carries
       the full address with its scheme, and legitimately so. */
    const line = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent === "kasu.qhub.qverselearning.org/register"
    )

    expect(line).toBeTruthy()
    expect(line?.textContent).not.toContain("https://")

    const { toast } = (await import("sonner")) as unknown as {
      toast: { success: ReturnType<typeof vi.fn> }
    }

    toast.success.mockClear()

    await act(async () => named("Copy")?.click())
    await act(async () => Promise.resolve())

    /* The clipboard gets the address WITH its scheme — a pasted link without
       one is relative. */
    expect(written).toEqual([PUBLIC_URL])
    expect(toast.success).toHaveBeenCalledWith("Link copied")
  })

  it("copies exactly the snippet it displays", async () => {
    withPublish(clean)
    const written = clipboard()

    await openPublish()

    /*
     * THE CANVAS DISPLAYS ONE STRING AND COPIES ANOTHER — only the displayed
     * one carries the brand colour. A copy button that copies something other
     * than what is on screen is the one behaviour it cannot have.
     */
    expect(host.textContent).toContain("background:#7A1F2B")
    expect(host.textContent).toContain("Register for 2026/2027")

    await act(async () => named("Copy code")?.click())
    await act(async () => Promise.resolve())

    expect(written).toHaveLength(1)
    expect(written[0]).toContain("background:#7A1F2B")
    expect(written[0]).toContain(PUBLIC_URL)

    const { toast } = (await import("sonner")) as unknown as {
      toast: { success: ReturnType<typeof vi.fn> }
    }

    expect(toast.success).toHaveBeenCalledWith("Button code copied")
  })

  it("falls back to the default colour in the snippet while the brand's is unusable", async () => {
    /*
     * THE FIXTURE'S COLOUR HAS TO BE UNUSABLE. With a valid hex, the raw
     * value and `previewColour`'s answer are the same string, so the snippet
     * cannot show which one it used.
     */
    withPublish(clean)
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          brand: { ...held.data.draft.brand, color: "cornflowerblue" },
        },
      },
    })
    await openPublish()

    expect(host.textContent).toContain("background:#1D5FBF")
    expect(host.textContent).not.toContain("background:cornflowerblue")
  })

  it("says so when the clipboard refuses, rather than doing nothing", async () => {
    withPublish(clean)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error("denied")),
      },
    })

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openPublish()

    await act(async () => named("Copy")?.click())
    await act(async () => Promise.resolve())

    /*
     * B144 §G10's sentence, asserted through the constant rather than a
     * literal so the two cannot drift. The borrowed custom-domain sentence it
     * replaces is still correct on that card, which copies a DNS record.
     */
    expect(toast.error).toHaveBeenCalledWith(COPY_REFUSED)
  })

  it("says nothing is published yet with no versions", async () => {
    withPublish(clean)
    await openPublish()

    expect(host.textContent).toContain("Not published yet.")
    expect(host.textContent).not.toContain("LIVE")
  })

  it("draws a version row with its counts, publisher and badge", async () => {
    withPublish(
      clean,
      [
        {
          version: 2,
          live: true,
          publishedAt: "2026-10-21T13:32:00Z",
          publishedBy: 47,
          publishedByName: "Amina Rivera",
          stepCount: 4,
          fieldCount: 12,
        },
        {
          version: 1,
          live: false,
          publishedAt: new Date(2026, 9, 1, 9, 5).toISOString(),
          publishedBy: 47,
          publishedByName: "Amina Rivera",
          stepCount: 3,
          fieldCount: 9,
        },
      ],
      2
    )
    await openPublish()

    /* stepCount - 1 by ruling: the server counts the appended review step. */
    expect(host.textContent).toContain("3 steps · 12 fields · by Amina Rivera")
    expect(host.textContent).toContain("21 Oct 2026 · 14:32")
    expect(host.textContent).toContain("v2")
    expect(host.textContent).toContain("v1")
    /* One badge, on the live row only — counted inside the card, because the
       header's status chip also says LIVE. */
    expect(card("Versions").textContent?.match(/LIVE/g)).toHaveLength(1)
  })

  /**
   * B111 §6: a statement where the dead link was. The ruling's reason is the
   * assertion's second half — no anchor is drawn, because "a dead link is
   * worse than none" and the page does not exist until S9B.1.
   */
  it("says the live link waits on publishing, without drawing one", async () => {
    withPublish(clean)
    await openPublish()

    expect(host.textContent).toContain(
      "The live link works once the form is published."
    )
    expect(host.textContent).not.toContain("Open the live form")
    /*
     * NO ANCHOR ANYWHERE POINTS AT THE FORM. Scanning the whole tab rather
     * than one card, because `card()` falls back to the whole host when a
     * heading does not match — a card query with the wrong heading would
     * pass this for the wrong reason.
     */
    expect(
      Array.from(host.querySelectorAll("a"))
        .map((each) => each.getAttribute("href") ?? "")
        .filter((href) => href.includes("/register"))
    ).toEqual([])
  })

  /**
   * B110 §3's ACTION, end to end. The line told a registrar the form could
   * not be published and gave them nothing to press until the verb shipped.
   */
  it("offers a restore on the missing-field line and calls the verb", async () => {
    withPublish({
      blocks: [
        { code: "LOCKED_FIELD_MISSING", context: { lockedField: "matric" } },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).toContain(
      "Matric number is missing — every KASU form must ask it."
    )

    const restore = named("Restore Matric number")

    expect(restore).toBeTruthy()

    await act(async () => restore?.click())

    expect(lockedFieldRestored).toHaveBeenCalledWith(
      "matric",
      expect.anything()
    )
  })

  /**
   * BOTH REFUSALS ARE WORDED (B110 §3, B113.2 §2). The action's only success
   * feedback is the line disappearing, so a refusal that said nothing would
   * read as a no-op — which is why the fallback is a sentence rather than
   * silence.
   */
  it("says why a restore was refused", async () => {
    withPublish({
      blocks: [
        { code: "LOCKED_FIELD_MISSING", context: { lockedField: "matric" } },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    for (const [code, said] of [
      ["LOCKED_FIELD_ALREADY_PRESENT", "Matric number is already on the form."],
      [
        "LOCKED_FIELD_NOT_SEEDED",
        "This version doesn't include “Matric number”, so it can't be restored. Start a new draft from the latest version to get it back.",
      ],
      ["SOMETHING_NEW", "That change didn't save. Try again."],
    ] as const) {
      lockedFieldRestored.mockImplementation(
        (_key: string, opts: { onError?: (e: unknown) => void }) =>
          opts.onError?.({ status: 422, data: { error: { code } } })
      )

      toast.error.mockClear()
      await openPublish()

      await act(async () => named("Restore Matric number")?.click())

      expect(toast.error).toHaveBeenCalledWith(said)
    }
  })

  /** B111 §3's mid-sentence form, on the line that interpolates it. */
  it("offers the consent box's restore in the drawn wording", async () => {
    withPublish({
      blocks: [
        { code: "LOCKED_FIELD_MISSING", context: { lockedField: "consent" } },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).toContain(
      "The consent box is missing — every KASU form must ask it."
    )
    expect(named("Restore the consent box")).toBeTruthy()
    expect(named("Restore The consent box")).toBeUndefined()

    /*
     * AND IT SENDS "consent", NOT THE OTHER TEST'S KEY. The matric test above
     * cannot prove the key is read from the line: a mutation hardcoding
     * "matric" passes it. A second key is what discriminates.
     */
    await act(async () => named("Restore the consent box")?.click())

    expect(lockedFieldRestored).toHaveBeenCalledWith(
      "consent",
      expect.anything()
    )
  })

  /**
   * NO ACTION WHERE THE LINE CANNOT NAME THE FIELD (B110 §4), because the
   * label is the name — and none for a reader either, who may not write.
   */
  it("offers no restore it cannot label, and none to a reader", async () => {
    withPublish({
      blocks: [
        { code: "LOCKED_FIELD_MISSING", context: { lockedField: "guardian" } },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).toContain(
      "A required field is missing — every KASU form must ask it."
    )
    expect(
      Array.from(host.querySelectorAll("button")).filter((b) =>
        b.textContent?.startsWith("Restore")
      )
    ).toEqual([])

    withPublish({
      blocks: [
        { code: "LOCKED_FIELD_MISSING", context: { lockedField: "matric" } },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })

    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Publish & share"
    ) as HTMLButtonElement

    await act(async () => tab.click())

    expect(named("Restore Matric number")?.disabled).toBe(true)
  })

  it("says nothing to fix on a clean card", async () => {
    withPublish(clean)
    await openPublish()

    expect(host.textContent).toContain("✓ Nothing to fix.")
  })

  it("draws a line per issue with its own mark", async () => {
    withPublish({
      blocks: [{ code: "STEP_HAS_NO_TITLE", context: { stepId: 1 } }],
      warns: [
        {
          code: "CONDITION_HAS_NO_VALUE",
          context: { fieldId: 9, label: "Hall" },
        },
      ],
      informs: [{ code: "NO_LOGO", context: { short: "KASU" } }],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).not.toContain("Nothing to fix")
    expect(host.textContent).toContain("A step has no title.")
    expect(host.textContent).toContain(
      "“Hall”: pick the answer it depends on, or it never shows."
    )
    expect(host.textContent).toContain(
      "No logo — the short name “KASU” is shown instead."
    )

    /*
     * THE MARK IS ITS OWN ELEMENT, and textContent cannot tell it from the
     * sentence — swapping the two spans leaves the page's text identical, so
     * only reading the glyph's own node can fail.
     */
    const marks = Array.from(
      card("Before publishing").querySelectorAll("span")
    ).filter((n) => n.style.width === "12px")

    expect(marks.map((n) => n.textContent)).toEqual(["✕", "!", "i"])
    /* The glyph AND its colour: the tone is the severity made visible, and a
       mark drawn in the default colour says nothing. */
    expect(marks.map((n) => n.style.color)).toEqual([
      "var(--neg)",
      "var(--warn)",
      "var(--txt3)",
    ])
  })

  it("says so when a publish is refused", async () => {
    withPublish(clean, [], 1)
    published.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { error: { code: "PUBLISH_BLOCKED" } },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openPublish()

    await act(async () => inCard("Before publishing", "Publish v2")?.click())

    expect(toast.error).toHaveBeenCalledWith(
      "That change didn't save. Try again."
    )
  })

  /** The hole ruling §5 left, now filled by B111 §1. */
  it("draws the late-window block with both its dates", async () => {
    withPublish({
      blocks: [
        {
          code: "LATE_WINDOW_ENDS_BEFORE_IT_CLOSES",
          context: { closesOn: "2026-11-15", lateUntil: "2026-11-01" },
        },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).toContain(
      "Late registrations end on 1 Nov 2026, before the form closes on 15 Nov 2026."
    )
    expect(host.textContent).not.toContain("Nothing to fix")
    expect(host.textContent).not.toContain("LATE_WINDOW")
  })

  /**
   * THE HOLE IS STILL ASSERTED, with a code that has no sentence rather than
   * one that now does. THREE NEGATIVES CANNOT CARRY THIS TEST ALONE — the
   * version of it that fixtured LATE_WINDOW kept passing after the sentence
   * shipped, so it had stopped discriminating without failing. The positive
   * assertion is the card's own refusal line, which only appears when the
   * card knows it is not clean.
   */
  it("shows no line for an unsentenced block, and does not call the card clean", async () => {
    withPublish({
      blocks: [
        {
          code: "SOMETHING_NEW",
          context: { closesOn: "2026-11-15", lateUntil: "2026-11-01" },
        },
      ],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    expect(host.textContent).not.toContain("Nothing to fix")
    expect(host.textContent).not.toContain("SOMETHING_NEW")
    /* No sentence leaked from the code that DOES have one. */
    expect(host.textContent).not.toContain("Late registrations end on")
    expect(
      inCard("Before publishing", "Fix the items marked ✕ to publish")
    ).toBeTruthy()
  })

  it("refuses to publish while the server says it cannot", async () => {
    withPublish({
      blocks: [{ code: "STEP_HAS_NO_TITLE", context: {} }],
      warns: [],
      informs: [],
      canPublish: false,
    })
    await openPublish()

    const button = inCard(
      "Before publishing",
      "Fix the items marked ✕ to publish"
    ) as HTMLButtonElement

    expect(button.disabled).toBe(true)

    await act(async () => button.click())

    expect(published).not.toHaveBeenCalled()
  })

  it("publishes the next version and says where it is live", async () => {
    withPublish(clean, [], 2)
    published.mockImplementation(
      (
        _vars: unknown,
        opts: { onSuccess?: (row: { version: number }) => void }
      ) => opts.onSuccess?.({ version: 3 })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { success: ReturnType<typeof vi.fn> }
    }

    toast.success.mockClear()
    await openPublish()

    const button = inCard(
      "Before publishing",
      "Publish v3"
    ) as HTMLButtonElement

    expect(button.disabled).toBe(false)

    await act(async () => button.click())

    expect(published).toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith(
      "v3 is live at kasu.qhub.qverselearning.org/register"
    )
  })

  it("offers v1 when nothing is published", async () => {
    withPublish(clean, [], 0)
    await openPublish()

    expect(inCard("Before publishing", "Publish v1")).toBeTruthy()
  })

  it("offers no Copy to draft and no live-form link", async () => {
    /*
     * BOTH OMITTED, not hidden behind a flag. Copy to draft has no verb and
     * three undrawn refusals; the live-form link's destination does not exist
     * until S9B.1 (RULING R10).
     */
    withPublish(clean, [
      {
        version: 1,
        live: true,
        publishedAt: new Date(2026, 9, 1, 9, 5).toISOString(),
        publishedBy: 47,
        publishedByName: "Amina Rivera",
        stepCount: 3,
        fieldCount: 9,
      },
    ])
    await openPublish()

    expect(named("Copy to draft")).toBeUndefined()
    expect(host.textContent).not.toContain("Open the live form")

    /*
     * AND THE WAITING LINE IS GONE (B113 §7, "Until a version is
     * published"). This test already built the published state and rendered
     * the sentence anyway — it asserted only the anchor's absence, so the
     * ungated line sat under a working address saying the form was not
     * published yet. The pair with the unpublished test below is the gate.
     */
    expect(host.textContent).not.toContain(
      "The live link works once the form is published."
    )
  })

  it("gives a reader the publish button disabled", async () => {
    withPublish(clean, [], 1)
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Publish & share"
    ) as HTMLButtonElement

    await act(async () => tab.click())

    expect(
      (inCard("Before publishing", "Publish v2") as HTMLButtonElement).disabled
    ).toBe(true)
    /* The link and the snippet are still copyable — reading is not writing. */
    expect(named("Copy")?.disabled).toBe(false)
  })
})

describe("the preview tab", () => {
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const field = (id: number, over: Record<string, unknown> = {}) => ({
    id,
    position: id,
    type: "text",
    label: `Field ${id}`,
    help: null,
    required: false,
    locked: null,
    condition: null,
    ...over,
  })

  const withForm = (
    steps: Record<string, unknown>[],
    brandOver: Record<string, unknown> = {},
    /* Each open programme's faculty and type — B167 §4. */
    programmeFacets: Record<string, unknown> = {}
  ) => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          programmeFacets,
          short: "KASU",
          school: "Kaduna State University",
          brand: {
            color: "#7A1F2B",
            logo: null,
            logoUrl: null,
            title: "Registration 2026/2027",
            welcome: "It takes about ten minutes.",
            helpEmail: "registry@kasu.edu.ng",
            ...brandOver,
          },
          footer: { notice: "Powered by Qverse Technologies" },
          steps: [
            ...steps,
            {
              id: "review",
              position: 99,
              title: "Review & submit",
              description: null,
              editable: false,
              fields: [],
            },
          ],
        },
      },
    })
  }

  const aStep = (
    id: number,
    position: number,
    fields: Record<string, unknown>[]
  ) => ({
    id,
    position,
    title: `Step ${id}`,
    description: null,
    editable: true,
    fields,
  })

  const openPreview = async () => {
    await open()

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Preview"
    ) as HTMLButtonElement

    await act(async () => tab.click())
  }

  const named = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    ) as HTMLButtonElement | undefined

  it("frames the draft and promises nothing is submitted", async () => {
    withForm([aStep(1, 1, [field(11)])])
    await openPreview()

    expect(host.textContent).toContain(
      "Preview of the draft · nothing you enter is submitted or billed"
    )
    expect(host.textContent).toContain("STEP 1 OF 1")
    expect(host.textContent).toContain("Kaduna State University")
    expect(host.textContent).toContain("Registration 2026/2027")
  })

  it("switches between the phone and desktop frames", async () => {
    withForm([aStep(1, 1, [field(11)])])
    await openPreview()

    expect(named("Phone")?.getAttribute("aria-pressed")).toBe("true")
    expect(named("Desktop")?.getAttribute("aria-pressed")).toBe("false")

    await act(async () => named("Desktop")?.click())

    expect(named("Desktop")?.getAttribute("aria-pressed")).toBe("true")
  })

  it("draws the right control for each type", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { type: "text", label: "Surname" }),
        field(12, { type: "textarea", label: "Address" }),
        field(13, { type: "date", label: "Date of birth" }),
        field(14, { type: "select", label: "Faculty", options: ["Science"] }),
        field(15, { type: "yesno", label: "Hostel?" }),
        field(16, { type: "checks", label: "Documents", options: ["A", "B"] }),
        field(17, { type: "email", label: "Email" }),
        field(18, { type: "phone", label: "Phone" }),
        field(19, { type: "number", label: "Age" }),
      ]),
    ])
    await openPreview()

    expect((byLabel("Surname") as HTMLInputElement).type).toBe("text")
    expect(byLabel("Address")?.tagName).toBe("TEXTAREA")
    expect((byLabel("Date of birth") as HTMLInputElement).type).toBe("date")
    expect(byLabel("Faculty")?.tagName).toBe("SELECT")
    expect((byLabel("Email") as HTMLInputElement).type).toBe("email")
    /* `tel`, which is the input type — `phone` is not one. */
    expect((byLabel("Phone") as HTMLInputElement).type).toBe("tel")
    expect((byLabel("Age") as HTMLInputElement).type).toBe("number")

    /* Yes/No is two radios, and the checkboxes are a column of boxes. */
    expect(host.querySelectorAll("[role='radio']")).toHaveLength(2)
    expect(host.querySelectorAll("[role='checkbox']")).toHaveLength(2)
  })

  it("offers a dropdown its prompt and its options", async () => {
    withForm([
      aStep(1, 1, [
        field(11, {
          type: "select",
          label: "Faculty",
          options: ["Science", "Arts"],
        }),
      ]),
    ])
    await openPreview()

    const select = byLabel("Faculty") as HTMLSelectElement

    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      "Choose…",
      "Science",
      "Arts",
    ])
  })

  it("offers a state field the whole state list, which the wire omits", async () => {
    withForm([aStep(1, 1, [field(11, { type: "state", label: "State" })])])
    await openPreview()

    const select = byLabel("State") as HTMLSelectElement

    /* 38 states plus the prompt. */
    expect(select.options).toHaveLength(39)
    expect(Array.from(select.options).map((o) => o.value)).toContain("Kaduna")
  })

  it("draws a text block as prose with no label above it", async () => {
    withForm([
      aStep(1, 1, [
        field(11, {
          type: "note",
          label: "Not on the list?",
          help: "Contact the office.",
        }),
      ]),
    ])
    await openPreview()

    expect(host.textContent).toContain("Not on the list?")
    expect(host.textContent).toContain("Contact the office.")
    /* No control for it, and no required/optional marker. */
    expect(byLabel("Not on the list?")).toBeNull()
    expect(host.textContent).not.toContain("optional")
  })

  it("marks a required question and an optional one", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { label: "Surname", required: true }),
        field(12, { label: "Other names", required: false }),
      ]),
    ])
    await openPreview()

    expect(host.textContent).toContain("*")
    expect(host.textContent).toContain("optional")
  })

  it("names a file field's accepted types and cap", async () => {
    withForm([
      aStep(1, 1, [
        field(11, {
          type: "file",
          label: "Photo",
          accept: ["PDF", "JPG"],
          maxMB: 2,
        }),
      ]),
    ])
    await openPreview()

    expect(host.textContent).toContain("Choose file")
    expect(host.textContent).toContain("PDF, JPG · up to 2 MB")
  })

  /**
   * THE REASON THE PREVIEW TAKES ANSWERS AT ALL. A look-only render would hide
   * every conditional field, because an unanswered source satisfies nothing —
   * so the registrar could never see the field they just configured.
   */
  it("reveals a conditional field once its source is answered", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { type: "yesno", label: "Hostel?" }),
        field(12, {
          label: "Which hall?",
          condition: { fieldId: 11, op: "is", value: "Yes" },
        }),
      ]),
    ])
    await openPreview()

    expect(byLabel("Which hall?")).toBeNull()

    const yes = Array.from(host.querySelectorAll("[role='radio']")).find(
      (b) => b.textContent?.trim() === "Yes"
    ) as HTMLButtonElement

    await act(async () => yes.click())

    expect(byLabel("Which hall?")).not.toBeNull()
  })

  it("hides it again when the source answers something else", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { type: "yesno", label: "Hostel?" }),
        field(12, {
          label: "Which hall?",
          condition: { fieldId: 11, op: "is", value: "Yes" },
        }),
      ]),
    ])
    await openPreview()

    const radio = (word: string) =>
      Array.from(host.querySelectorAll("[role='radio']")).find(
        (b) => b.textContent?.trim() === word
      ) as HTMLButtonElement

    await act(async () => radio("Yes").click())
    expect(byLabel("Which hall?")).not.toBeNull()

    await act(async () => radio("No").click())
    expect(byLabel("Which hall?")).toBeNull()
  })

  it("resolves a condition whose source sits on an earlier step", async () => {
    withForm([
      aStep(1, 1, [field(11, { type: "yesno", label: "Hostel?" })]),
      aStep(2, 2, [
        field(21, {
          label: "Which hall?",
          condition: { fieldId: 11, op: "is", value: "Yes" },
        }),
      ]),
    ])
    await openPreview()

    const yes = Array.from(host.querySelectorAll("[role='radio']")).find(
      (b) => b.textContent?.trim() === "Yes"
    ) as HTMLButtonElement

    await act(async () => yes.click())
    await act(async () => named("Continue")?.click())

    expect(host.textContent).toContain("STEP 2 OF 2")
    expect(byLabel("Which hall?")).not.toBeNull()
  })

  /**
   * THE NEGATIVE OF THE CROSS-STEP CASE, and the one that discriminates.
   * Resolving a condition against the STEP alone makes an earlier-step source
   * unknown — and an unknown source fails OPEN, so the dependant would appear
   * unconditionally. Asserting that it appears once answered passes either
   * way; only asserting that it is HIDDEN while unanswered can fail.
   */
  it("hides a cross-step dependant while its source is unanswered", async () => {
    withForm([
      aStep(1, 1, [field(11, { type: "yesno", label: "Hostel?" })]),
      aStep(2, 2, [
        field(21, {
          label: "Which hall?",
          condition: { fieldId: 11, op: "is", value: "Yes" },
        }),
      ]),
    ])
    await openPreview()

    await act(async () => named("Continue")?.click())

    expect(host.textContent).toContain("STEP 2 OF 2")
    expect(byLabel("Which hall?")).toBeNull()
  })

  it("marks the chosen radio", async () => {
    withForm([aStep(1, 1, [field(11, { type: "yesno", label: "Hostel?" })])])
    await openPreview()

    const radio = (word: string) =>
      Array.from(host.querySelectorAll("[role='radio']")).find(
        (b) => b.textContent?.trim() === word
      ) as HTMLButtonElement

    expect(radio("Yes").getAttribute("aria-checked")).toBe("false")

    await act(async () => radio("Yes").click())

    expect(radio("Yes").getAttribute("aria-checked")).toBe("true")
    /* And exactly one of the two, because a radio is a single choice. */
    expect(radio("No").getAttribute("aria-checked")).toBe("false")
  })

  it("adds to a checkbox list rather than replacing it", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { type: "checks", label: "Documents", options: ["A", "B"] }),
      ]),
    ])
    await openPreview()

    /*
     * THE TICK LANDS IN textContent, so an exact match stops finding the box
     * the moment it is ticked — which is the half of this test that matters.
     */
    const box = (word: string) =>
      Array.from(host.querySelectorAll("[role='checkbox']")).find(
        (b) => b.textContent?.replace("✓", "").trim() === word
      ) as HTMLButtonElement

    await act(async () => box("A").click())
    await act(async () => box("B").click())

    /* BOTH ticked. A control that replaced the list would leave one. */
    expect(box("A").getAttribute("aria-checked")).toBe("true")
    expect(box("B").getAttribute("aria-checked")).toBe("true")

    await act(async () => box("A").click())

    expect(box("A").getAttribute("aria-checked")).toBe("false")
    expect(box("B").getAttribute("aria-checked")).toBe("true")
  })

  it("ticks the consent box", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { type: "consent", label: "I confirm this is true." }),
      ]),
    ])
    await openPreview()

    const tick = byLabel("I confirm this is true.") as HTMLElement

    expect(tick.getAttribute("aria-checked")).toBe("false")

    await act(async () => tick.click())

    expect(
      (byLabel("I confirm this is true.") as HTMLElement).getAttribute(
        "aria-checked"
      )
    ).toBe("true")
  })

  it("carries a field's placeholder into its control", async () => {
    withForm([
      aStep(1, 1, [
        field(11, { label: "Matric number", placeholder: "KASU/2026/10234" }),
      ]),
    ])
    await openPreview()

    expect((byLabel("Matric number") as HTMLInputElement).placeholder).toBe(
      "KASU/2026/10234"
    )
  })

  it("pulls a stale step index back when a step is removed under it", async () => {
    /*
     * THE BUILD TAB AND THIS ONE READ THE SAME DRAFT, so a step can go while
     * the preview holds an index pointing at it. Without the clamp the tab
     * renders no step at all.
     */
    withForm([aStep(1, 1, [field(11)]), aStep(2, 2, [field(21)])])
    await openPreview()

    await act(async () => named("Continue")?.click())

    expect(host.textContent).toContain("STEP 2 OF 2")

    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          steps: held.data.draft.steps.filter(
            (step: { id: number | string }) => step.id !== 2
          ),
        },
      },
    })

    /* Re-rendered, not remounted, so the index survives. */
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite />)
    })

    expect(host.textContent).toContain("STEP 1 OF 1")
  })

  it("takes the footer line FROM the draft rather than composing it", async () => {
    /* Asserting the real sentence passes whether it is read or hardcoded. */
    const held = mocks.draft()

    withForm([aStep(1, 1, [field(11)])])

    const withForm_ = mocks.draft()

    mocks.draft.mockReturnValue({
      ...withForm_,
      data: {
        ...withForm_.data,
        draft: {
          ...withForm_.data.draft,
          footer: { notice: "Served by something else entirely" },
        },
      },
    })
    await openPreview()

    expect(host.textContent).toContain("Served by something else entirely")
    expect(host.textContent).not.toContain("Powered by Qverse")
    expect(held).toBeTruthy()
  })

  it("walks the stored steps and stops before the review step", async () => {
    withForm([aStep(1, 1, [field(11)]), aStep(2, 2, [field(21)])])
    await openPreview()

    expect(host.textContent).toContain("STEP 1 OF 2")
    expect(named("Back")).toBeUndefined()

    await act(async () => named("Continue")?.click())

    expect(host.textContent).toContain("STEP 2 OF 2")
    expect(named("Back")).toBeTruthy()
    /*
     * NO CONTINUE HERE. The step it would move to is Review & submit, which
     * is S9B.7/S9B.8 and not built — the accepted gap, drawn as an absent
     * control rather than invented copy.
     */
    expect(named("Continue")).toBeUndefined()
    expect(host.textContent).not.toContain("Review & submit is")
  })

  it("goes back a step", async () => {
    withForm([aStep(1, 1, [field(11)]), aStep(2, 2, [field(21)])])
    await openPreview()

    await act(async () => named("Continue")?.click())
    await act(async () => named("Back")?.click())

    expect(host.textContent).toContain("STEP 1 OF 2")
  })

  it("shows the welcome text on the first step only", async () => {
    withForm([aStep(1, 1, [field(11)]), aStep(2, 2, [field(21)])])
    await openPreview()

    expect(host.textContent).toContain("It takes about ten minutes.")

    await act(async () => named("Continue")?.click())

    /* Its own label says "Welcome text (first step only)". */
    expect(host.textContent).not.toContain("It takes about ten minutes.")
  })

  it("paints the lettermark when there is no logo, and the mark when there is", async () => {
    withForm([aStep(1, 1, [field(11)])])
    await openPreview()

    expect(
      (host.querySelector("[data-logo='none']") as HTMLElement).textContent
    ).toBe("KASU")

    withForm([aStep(1, 1, [field(11)])], {
      logo: "p/a.png",
      logoUrl: "http://localhost:8000/storage/p/a.png",
    })
    await openPreview()

    const tile = host.querySelector("[data-logo='set']") as HTMLElement

    expect(tile.style.background).toContain(
      "http://localhost:8000/storage/p/a.png"
    )
  })

  it("draws the server's footer line", async () => {
    withForm([aStep(1, 1, [field(11)])])
    await openPreview()

    expect(host.textContent).toContain("Powered by Qverse Technologies")
  })

  /**
   * THE FOURTEENTH TYPE IS DRAWN NOW — B167 §4.
   *
   * It used to draw no control at all, and this case asserted that: the
   * field's label and nothing else. The preview is where that mattered most,
   * because the preview exists to catch a form that renders wrongly, and a
   * registrar looking at it saw a label with no question under it and no
   * sentence saying why.
   *
   * WITH NO OPEN PROGRAMMES — which is this fixture, whose field carries no
   * options — the drawn answer is `:224`'s sentence IN PLACE of the question.
   * That is the state a school hits before the registry opens anything, and
   * it is the state every previously-seeded form was in.
   */
  it("draws the no-open-programmes sentence for the programme picker", async () => {
    withForm([
      aStep(1, 1, [field(11, { type: "programme", label: "Programme" })]),
    ])
    await openPreview()

    expect(host.textContent).toContain(
      "KASU hasn't opened any programmes for registration yet. " +
        "Check back later, or contact the registry."
    )

    /*
      AND NO DROPDOWN UNDER IT. The note replaces the question rather than
      sitting above an empty one, which is the shape `:231` draws — asserting
      the sentence alone would pass on a preview showing both.
    */
    expect(byLabel("Programme")).toBeNull()
    expect(host.querySelectorAll("select")).toHaveLength(0)
  })

  /**
   * AND IT IS A SELECT ONCE THE SCHOOL HAS OPEN PROGRAMMES, filtered and
   * labelled exactly as the student's form does it — `:230` and `:240`.
   *
   * THE PREVIEW SHARES THE RULE, which is the point of there being one
   * renderer: a preview that offered every programme where the student sees
   * one faculty's would be the surface hiding the drift it was built to
   * reveal.
   */
  it("draws the programme picker as a filtered select once programmes are open", async () => {
    withForm(
      [
        aStep(1, 1, [
          field(11, {
            type: "select",
            label: "Faculty",
            locked: "faculty",
            options: ["Science", "Education"],
          }),
          field(12, {
            type: "programme",
            label: "Programme",
            locked: "programme",
            options: ["B.Sc. Microbiology", "Certificate in Education"],
          }),
        ]),
      ],
      {},
      {
        "B.Sc. Microbiology": { faculty: "Science", type: "Degree" },
        "Certificate in Education": {
          faculty: "Education",
          type: "Certificate",
        },
      }
    )
    await openPreview()

    const select = byLabel("Programme") as HTMLSelectElement | null

    expect(select, "the programme select").not.toBeNull()

    const options = [...(select?.querySelectorAll("option") ?? [])]
      .map((each) => each.getAttribute("value") ?? "")
      .filter((each) => each !== "")

    expect(options).toEqual(["B.Sc. Microbiology", "Certificate in Education"])

    /* `:240` — the degree moves to the end; the value stays the raw name. */
    expect(
      [...(select?.querySelectorAll("option") ?? [])].map(
        (each) => each.textContent
      )
    ).toContain("Microbiology · B.Sc.")
  })

  it("survives a form with no stored steps at all", async () => {
    withForm([])
    await openPreview()

    expect(host.textContent).toContain("Preview of the draft")
    expect(host.textContent).not.toContain("STEP 1 OF")
  })
})

describe("the branding tab", () => {
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const BRAND = {
    color: "#7A1F2B",
    logo: "registration-form-logos/kasu/abc.png",
    logoUrl:
      "http://localhost:8000/storage/registration-form-logos/kasu/abc.png",
    title: "Registration 2026/2027",
    welcome: "It takes about ten minutes.",
    helpEmail: "registry@kasu.edu.ng",
  }

  const withBrand = (over: Record<string, unknown> = {}) => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          short: "KASU",
          school: "Kaduna State University",
          brand: { ...BRAND, ...over },
          footer: { notice: "Powered by Qverse Technologies" },
        },
      },
    })
  }

  const openBranding = async () => {
    await open()

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Branding"
    ) as HTMLButtonElement

    await act(async () => tab.click())
  }

  const named = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    ) as HTMLButtonElement | undefined

  /*
   * THE SWATCHES ARE LABELLED WITH THEIR HEX, so they cannot be found with an
   * attribute selector — happy-dom's parser rejects a `#` inside the quoted
   * value. Scanned in JS instead.
   */
  /** The hidden file input, which has no accessible name by design. */
  const filePicker = () =>
    host.querySelector("input[type='file']") as HTMLInputElement

  const swatch = (hex: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === hex
    ) as HTMLButtonElement | undefined

  const type = async (el: HTMLElement, value: string) => {
    await act(async () => {
      const proto =
        el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set

      setter?.call(el, value)
      el.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  const blur = async (el: HTMLElement) =>
    act(async () =>
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    )

  it("draws the four cards", async () => {
    withBrand()
    await openBranding()

    expect(host.textContent).toContain("Logo")
    expect(host.textContent).toContain("Brand colour")
    expect(host.textContent).toContain("Words")
    expect(host.textContent).toContain("How it looks to students")
  })

  it("paints the logo from the derived address", async () => {
    withBrand()
    await openBranding()

    const tile = host.querySelector("[data-logo='set']") as HTMLElement

    /* The DERIVED address. Painting the stored path would request a file
     * that is not there. */
    expect(tile.style.background).toContain(BRAND.logoUrl)
    expect(tile.style.background).not.toMatch(/url\("registration-form-logos/)
  })

  it("shows the short name when there is no logo", async () => {
    withBrand({ logo: null, logoUrl: null })
    await openBranding()

    /*
     * FOUND BY A TEST HOOK, not by an accessible name: the tile has none, and
     * inventing one would be improvised copy for a mark the canvas never
     * names. See the component's note.
     */
    const tile = host.querySelector("[data-logo='none']") as HTMLElement

    expect(tile.textContent).toBe("KASU")
    expect(named("Upload logo")).toBeTruthy()
    expect(named("Replace logo")).toBeUndefined()
    expect(named("Remove")).toBeUndefined()
  })

  it("offers Replace and Remove once there is one", async () => {
    withBrand()
    await openBranding()

    expect(named("Replace logo")).toBeTruthy()
    expect(named("Remove")).toBeTruthy()
  })

  it("removes the logo with the branding patch's explicit null", async () => {
    withBrand()
    await openBranding()

    await act(async () => named("Remove")?.click())

    expect(brandingSaved).toHaveBeenCalledWith(
      { logo: null },
      expect.anything()
    )
  })

  it("uploads a chosen file", async () => {
    withBrand()
    await openBranding()

    const picker = filePicker()
    const file = new File(["x"], "mark.png", { type: "image/png" })

    Object.defineProperty(file, "size", { value: 1024 })
    Object.defineProperty(picker, "files", { value: [file] })

    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true }))
    )

    expect(logoUploaded).toHaveBeenCalledWith({ file }, expect.anything())
  })

  it("refuses an oversized file without a round trip", async () => {
    withBrand()

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openBranding()

    const picker = filePicker()
    const file = new File(["x"], "huge.png", { type: "image/png" })

    Object.defineProperty(file, "size", { value: 512 * 1024 })
    Object.defineProperty(picker, "files", { value: [file] })

    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true }))
    )

    expect(logoUploaded).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(
      "That logo is 512 KB. Upload one under 300 KB."
    )
  })

  it("offers only the formats the endpoint accepts", async () => {
    withBrand()
    await openBranding()

    /*
     * THE NOTE AND THE PICKER NAME THE SAME TWO FORMATS (B112 §8). The note
     * promised SVG while the endpoint refused it; Design re-cut the note.
     */
    expect(filePicker().accept).toBe("image/png,image/jpeg")
    expect(host.textContent).toContain(
      "PNG or JPG, square works best, up to 300 KB."
    )
    expect(host.textContent).not.toContain("PNG, JPG or SVG")
  })

  /**
   * THE PICKER'S `accept` IS A FILTER, NOT A GUARANTEE — a registrar who
   * switches the dialog to "All files" reaches the guard, and the guard is
   * what keeps a stored-XSS document out of `/storage/`.
   */
  /**
   * B113 §5: the tile is decorative once there is a logo, because the school
   * name sits beside it. Without one the lettermark is the only text
   * identifying the card, so it stays readable.
   */
  it("hides the logo tile from a screen reader once it holds a logo", async () => {
    withBrand({ logo: "/storage/registration-form-logos/kasu.png" })
    await openBranding()

    const tile = host.querySelector('[data-logo="set"]')

    expect(tile).toBeTruthy()
    expect(tile?.getAttribute("aria-hidden")).toBe("true")
    expect(tile?.getAttribute("role")).toBeNull()
  })

  /** The lettermark is the only text identifying the card, so it is read. */
  it("leaves the lettermark readable when there is no logo", async () => {
    /* `logoUrl` is what the tile reads — `logo` is the stored path. */
    withBrand({ logo: null, logoUrl: null })
    await openBranding()

    const tile = host.querySelector('[data-logo="none"]')

    expect(tile).toBeTruthy()
    expect(tile?.getAttribute("aria-hidden")).toBeNull()
    expect(tile?.getAttribute("role")).toBeNull()
    expect(tile?.textContent?.trim()).not.toBe("")
  })

  it("refuses an SVG at the picker and uploads nothing", async () => {
    withBrand()

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    logoUploaded.mockClear()
    await openBranding()

    const picker = filePicker()
    const file = new File(["<svg/>"], "crest.svg", { type: "image/svg+xml" })

    Object.defineProperty(picker, "files", {
      value: [file],
      configurable: true,
    })

    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true }))
    )

    expect(toast.error).toHaveBeenCalledWith(
      "SVG logos aren't accepted. Upload a PNG or JPG."
    )
    expect(logoUploaded).not.toHaveBeenCalled()
  })

  it("marks the chosen swatch and sends it", async () => {
    withBrand({ color: "#0E6B4F" })
    await openBranding()

    expect(swatch("#0E6B4F")?.getAttribute("aria-pressed")).toBe("true")
    expect(swatch("#1D5FBF")?.getAttribute("aria-pressed")).toBe("false")

    await act(async () => swatch("#4B2E83")?.click())

    expect(brandingSaved).toHaveBeenCalledWith(
      { color: "#4B2E83" },
      expect.anything()
    )
  })

  it("sends a typed colour trimmed, even when it is unusable", async () => {
    withBrand()
    await openBranding()

    const box = byLabel("Brand colour") as HTMLElement

    await type(box, "  cornflowerblue  ")
    await blur(box)

    /* The design keeps the keystroke and makes the bad value a publish
     * BLOCK, not a refused write. */
    expect(brandingSaved).toHaveBeenCalledWith(
      { color: "cornflowerblue" },
      expect.anything()
    )
  })

  it("explains an unusable colour and says nothing about a good one", async () => {
    withBrand({ color: "cornflowerblue" })
    await openBranding()

    expect(host.querySelector("[role='alert']")?.textContent).toContain(
      "Use a hex colour like #1D5FBF"
    )

    withBrand({ color: "#7A1F2B" })
    await openBranding()

    expect(host.querySelector("[role='alert']")).toBeNull()
  })

  it("sends the three words under the keys the API names", async () => {
    withBrand()
    await openBranding()

    const welcome = byLabel("Welcome text (first step only)") as HTMLElement

    await type(welcome, "Ten minutes, no more.")
    await blur(welcome)

    /* `welcome`, not the canvas's `intro`. */
    expect(brandingSaved).toHaveBeenCalledWith(
      { welcome: "Ten minutes, no more." },
      expect.anything()
    )

    const email = byLabel("Help email") as HTMLElement

    await type(email, "help@kasu.edu.ng")
    await blur(email)

    /* `helpEmail`, not the canvas's `contact`. */
    expect(brandingSaved).toHaveBeenCalledWith(
      { helpEmail: "help@kasu.edu.ng" },
      expect.anything()
    )
  })

  it("previews with the fallback colour while the typed one is unusable", async () => {
    withBrand({ color: "nonsense" })
    await openBranding()

    const heading = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent === BRAND.title && d.style.color !== ""
    ) as HTMLElement

    expect(heading.style.color).toBe("#1D5FBF")
  })

  it("draws the server's footer line and says it cannot be changed", async () => {
    withBrand()
    await openBranding()

    expect(host.textContent).toContain("Powered by Qverse Technologies")
    expect(host.textContent).toContain("© Kaduna State University")
    expect(host.textContent).toContain(
      "footer is on every form and can't be removed or restyled"
    )
  })

  it("takes the footer line FROM the draft rather than composing it", async () => {
    /*
     * A DIFFERENT NOTICE IS THE WHOLE FIXTURE. Asserting the real sentence
     * passes whether the component reads `footer.notice` or hardcodes the
     * words — which is what let a mutation replacing it with a literal
     * survive. The server owns this line (FOOTER_NOTICE) and refuses every
     * attempt to change it through the branding route; the client's job is to
     * print what it is sent.
     */
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          short: "KASU",
          school: "Kaduna State University",
          brand: BRAND,
          footer: { notice: "Served by something else entirely" },
        },
      },
    })
    await openBranding()

    /*
     * SCOPED TO THE FOOTER ROW. The drawn note beneath it QUOTES the brand
     * name ("The \"Powered by Qverse Technologies\" footer is on every form
     * …"), so a page-wide negative assertion is false for a reason that has
     * nothing to do with where the line came from.
     */
    const footerRow = Array.from(host.querySelectorAll("div")).find((d) =>
      d.textContent?.startsWith("© Kaduna State University")
    ) as HTMLElement

    expect(footerRow.textContent).toContain("Served by something else entirely")
    expect(footerRow.textContent).not.toContain("Powered by Qverse")
  })

  it("gives a reader every control disabled and no Remove", async () => {
    withBrand()
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Branding"
    ) as HTMLButtonElement

    await act(async () => tab.click())

    expect(named("Replace logo")?.disabled).toBe(true)
    expect((byLabel("Brand colour") as HTMLInputElement).disabled).toBe(true)
    expect((byLabel("Form title") as HTMLInputElement).disabled).toBe(true)
    expect(swatch("#1D5FBF")?.disabled).toBe(true)
    expect(named("Remove")).toBeUndefined()
  })
})

describe("the settings tab", () => {
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const SETTINGS = {
    session: "2026/2027",
    sessionId: 7,
    sessions: [
      { id: 7, name: "2026/2027" },
      { id: 8, name: "2027/2028" },
    ],
    opensOn: "2026-10-01",
    closesOn: "2026-11-15",
    lateUntil: null,
    matricPattern: "KASU/YYYY/NNNNN",
    matricExample: "KASU/2026/10234",
    admissionCheck: true,
    oneSubmissionPerMatric: false,
    indigeneState: "Kaduna",
    afterSubmitMessage: "Your registration is in.",
  }

  const withSettings = (over: Record<string, unknown> = {}) => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          short: "KASU",
          settings: { ...SETTINGS, ...over },
        },
      },
    })
  }

  const openSettings = async () => {
    await open()

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Settings"
    ) as HTMLButtonElement

    await act(async () => tab.click())
  }

  const choose = async (el: HTMLElement, value: string) => {
    await act(async () => {
      const proto =
        el.tagName === "SELECT"
          ? window.HTMLSelectElement.prototype
          : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set

      setter?.call(el, value)
      el.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  const type = async (el: HTMLElement, value: string) => {
    await act(async () => {
      const proto =
        el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set

      setter?.call(el, value)
      el.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  const blur = async (el: HTMLElement) =>
    act(async () =>
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    )

  it("replaces the placeholder with the three cards that ship", async () => {
    withSettings()
    await openSettings()

    expect(host.textContent).not.toContain("Settings is not built yet")
    expect(host.textContent).toContain("When it's open")
    expect(host.textContent).toContain("Admission check")
    expect(host.textContent).toContain("Fees on submit")
    expect(host.textContent).toContain("After submitting")
  })

  it("opens each box on its served value", async () => {
    withSettings()
    await openSettings()

    /* THE ID, not the name — B224 ask 4. The name is the readable copy. */
    expect((byLabel("Session") as HTMLSelectElement).value).toBe("7")
    expect((byLabel("Opens") as HTMLInputElement).value).toBe("2026-10-01")
    expect((byLabel("Closes") as HTMLInputElement).value).toBe("2026-11-15")
    expect((byLabel("Matric number format") as HTMLInputElement).value).toBe(
      "KASU/YYYY/NNNNN"
    )
    expect(
      (byLabel("Indigene state (for indigene fee rates)") as HTMLSelectElement)
        .value
    ).toBe("Kaduna")
  })

  it("commits a date on change", async () => {
    withSettings()
    await openSettings()

    await choose(byLabel("Opens") as HTMLElement, "2026-09-15")

    expect(settingsSaved).toHaveBeenCalledWith(
      { opensOn: "2026-09-15" },
      expect.anything()
    )
  })

  /* ───────── B224 ask 4 · the session is chosen, never typed ───────── */

  /**
   * ⚠ THE ID, NOT THE NAME. `admission_applications.session_id` is a real
   * foreign key, and the typed string this replaced resolved to a row only by
   * exact match — so a session with a typo in it silently had no semesters and
   * no applications could be filed under it.
   */
  it("writes the session's id when one is chosen", async () => {
    withSettings()
    await openSettings()

    await choose(byLabel("Session") as HTMLElement, "8")

    expect(settingsSaved).toHaveBeenCalledWith(
      { sessionId: 8 },
      expect.anything()
    )
  })

  /**
   * THE PROMPT IS DRAWN ONLY WHILE NOTHING IS CHOSEN. A form that has a session
   * must not be settable back to none by a stray click — the publish gate's own
   * sentence is the way out of that state.
   */
  it("offers the prompt while no session is chosen", async () => {
    withSettings({ sessionId: null })
    await openSettings()

    const select = byLabel("Session") as HTMLSelectElement

    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      "Choose a session",
      "2026/2027",
      "2027/2028",
    ])
    expect(select.value).toBe("")
  })

  it("drops the prompt once a session is chosen", async () => {
    withSettings()
    await openSettings()

    const select = byLabel("Session") as HTMLSelectElement

    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      "2026/2027",
      "2027/2028",
    ])
    expect(select.value).toBe("7")
  })

  /**
   * ⚠ A SESSION THE LIST DOES NOT CARRY IS STILL SHOWN. `session_id` is
   * `nullOnDelete` and the read asks for 50 rows, so an old form can name a
   * session that is gone or off the end of the list — and a `<select>` with no
   * matching option shows the FIRST one, which reads as a form filed under a
   * year nobody chose.
   */
  it("keeps a session the list no longer carries", async () => {
    withSettings({ sessionId: 3, session: "2019/2020" })
    await openSettings()

    const select = byLabel("Session") as HTMLSelectElement

    expect(select.value).toBe("3")
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      "2019/2020",
      "2026/2027",
      "2027/2028",
    ])
  })

  it("upper-cases the matric pattern as it is typed", async () => {
    withSettings()
    await openSettings()

    const box = byLabel("Matric number format") as HTMLInputElement

    /*
     * A GENUINELY DIFFERENT PATTERN. Typing a lower-case copy of the STORED
     * one upper-cases back to the stored value, so the blur guard correctly
     * sends nothing — the first version of this test asserted a write that
     * should not happen, and the code was right.
     */
    await type(box, "futa/yyyy/nnnnn")

    expect(box.value).toBe("FUTA/YYYY/NNNNN")

    await blur(box)

    expect(settingsSaved).toHaveBeenCalledWith(
      { matricPattern: "FUTA/YYYY/NNNNN" },
      expect.anything()
    )
  })

  it("sends nothing when the pattern upper-cases back to the stored one", async () => {
    withSettings()
    await openSettings()

    const box = byLabel("Matric number format") as HTMLElement

    await type(box, "kasu/yyyy/nnnnn")
    await blur(box)

    expect(settingsSaved).not.toHaveBeenCalled()
  })

  it("quotes the served example under the pattern", async () => {
    withSettings()
    await openSettings()

    expect(host.textContent).toContain(
      "Example a student would type: KASU/2026/10234"
    )
  })

  it("draws the late window's empty note and no Clear", async () => {
    withSettings({ lateUntil: null })
    await openSettings()

    expect(host.textContent).toContain(
      "Empty — the form closes on the closing date."
    )
    expect(
      Array.from(host.querySelectorAll("button")).some(
        (b) => b.textContent?.trim() === "Clear"
      )
    ).toBe(false)
  })

  it("clears the late window by sending an explicit null", async () => {
    withSettings({ lateUntil: "2026-12-01" })
    await openSettings()

    expect(host.textContent).toContain("Open until then.")

    const clear = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Clear"
    ) as HTMLButtonElement

    await act(async () => clear.click())

    expect(settingsSaved).toHaveBeenCalledWith(
      { lateUntil: null },
      expect.anything()
    )
  })

  it("marks a late date that is not after closing", async () => {
    withSettings({ lateUntil: "2026-11-01" })
    await openSettings()

    const note = Array.from(host.querySelectorAll("span")).find((n) =>
      n.textContent?.includes("Must be after the closing date.")
    ) as HTMLElement

    expect(note).toBeTruthy()
    /*
     * THE COLOUR IS THE WHOLE POINT OF THE `refusing` FLAG. Asserting the
     * sentence alone left a mutation that never applies --neg surviving: all
     * three states would then read as ordinary guidance, and the one that
     * blocks publishing would look like the two that do not.
     */
    expect(note.style.color).toBe("var(--neg)")
  })

  it("leaves the other two late states in the ordinary colour", async () => {
    withSettings({ lateUntil: "2026-12-01" })
    await openSettings()

    const note = Array.from(host.querySelectorAll("span")).find((n) =>
      n.textContent?.includes("Open until then.")
    ) as HTMLElement

    expect(note.style.color).toBe("var(--txt4)")
  })

  it("objects to a closing date before the opening date", async () => {
    withSettings({ closesOn: "2026-09-01" })
    await openSettings()

    const alert = host.querySelector("[role='alert']") as HTMLElement

    expect(alert.textContent).toBe(
      "Closing date must be after the opening date"
    )
  })

  it("says nothing about the dates on a form with no window set", async () => {
    /* `null <= null` is true, so the canvas's bare comparison would object
     * here — which is the state a new form starts in. */
    withSettings({ opensOn: null, closesOn: null })
    await openSettings()

    expect(host.querySelector("[role='alert']")).toBeNull()
  })

  it("sends each switch under the key the API names", async () => {
    withSettings()
    await openSettings()

    const one = byLabel("One registration per matric number") as HTMLElement

    expect(one.getAttribute("aria-checked")).toBe("false")

    await act(async () => one.click())

    expect(settingsSaved).toHaveBeenCalledWith(
      { oneSubmissionPerMatric: true },
      expect.anything()
    )
  })

  it("reads each switch's own value, not one for both", async () => {
    withSettings({ admissionCheck: true, oneSubmissionPerMatric: false })
    await openSettings()

    expect(
      byLabel("Check against the admission list")?.getAttribute("aria-checked")
    ).toBe("true")
    expect(
      byLabel("One registration per matric number")?.getAttribute(
        "aria-checked"
      )
    ).toBe("false")
  })

  it("leaves Outside Nigeria out of the indigene list", async () => {
    withSettings()
    await openSettings()

    const select = byLabel(
      "Indigene state (for indigene fee rates)"
    ) as HTMLSelectElement
    const offered = Array.from(select.options).map((o) => o.value)

    expect(offered).toContain("Kaduna")
    expect(offered).not.toContain("Outside Nigeria")
    expect(offered).toHaveLength(37)
  })

  it("draws the fees card's note but quotes no contract", async () => {
    withSettings()
    await openSettings()

    expect(host.textContent).toContain("Set in Fees & contract, not here.")
    /* The quote needs an endpoint that does not exist and a sample student
     * nobody has ruled on. Neither is guessed. */
    expect(host.textContent).not.toContain("fee contract v")
    expect(host.textContent).not.toContain("100 Level")
  })

  it("does not draw the semesters input, which has no API key", async () => {
    withSettings()
    await openSettings()

    expect(host.textContent).not.toContain("Semesters this session")
  })

  it("withholds the server's words when a setting write is refused", async () => {
    withSettings()
    settingsSaved.mockImplementation(
      (_patch: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: { message: "The given data was invalid." },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await openSettings()

    await choose(byLabel("Opens") as HTMLElement, "2026-09-15")

    /*
     * THE MOCK ANSWERS "The given data was invalid." and the registrar never
     * reads it — B144 §A5(b) on untyped framework 422s. One argument, so the
     * assertion fails if a second line comes back.
     */
    expect(toast.error).toHaveBeenCalledWith(
      "That change didn't save. Try again."
    )
  })

  it("gives a reader every control disabled and no Clear", async () => {
    withSettings({ lateUntil: "2026-12-01" })
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const tab = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Settings"
    ) as HTMLButtonElement

    await act(async () => tab.click())

    expect((byLabel("Session") as HTMLInputElement).disabled).toBe(true)
    expect((byLabel("Opens") as HTMLInputElement).disabled).toBe(true)
    expect(
      (byLabel("Check against the admission list") as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      Array.from(host.querySelectorAll("button")).some(
        (b) => b.textContent?.trim() === "Clear"
      )
    ).toBe(false)
  })
})

describe("the submissions tab", () => {
  const ROW = {
    id: 7,
    reference: "REG-2026-0007",
    name: "Abubakar Amina",
    matric: "KASU/2026/00123",
    programme: "Science · 100 Level · DEGREE",
    submittedAt: "2026-10-22T09:05:00.000000Z",
    status: "AWAITING_PAYMENT",
    feesPaidMinor: 250000,
    feesSettledMinor: 250000,
    feesTotalMinor: 750000,
    enrolment: {
      state: "PENDING",
      studentId: null,
      studentName: null,
      studentMatric: null,
    },
  }

  const read = (over: Record<string, unknown> = {}) => ({
    data: {
      rows: [ROW],
      summary: {
        submitted: 1,
        complete: 0,
        awaiting: 1,
        outstandingMinor: 500000,
        collectedMinor: 250000,
      },
      counts: { all: 1, wait: 1, done: 0 },
      ...over,
    },
  })

  /**
   * A DRAFT CARRYING THE SHORT NAME AND THE SESSION, both of which this tab
   * reads and the shared fixture does not set: the session is the first
   * KPI's sub-line and the short name is in every invoice's destination
   * sentence. Served with no steps, which the strip tolerates — the Build
   * tab is the only one that reads them.
   */
  const withDraft = () =>
    mocks.draft.mockReturnValue({
      data: {
        draft: {
          slug: "kasu",
          school: "Kaduna State University",
          short: "KASU",
          settings: { session: "2026/2027" },
          steps: [],
          consent: null,
        },
        palette: [],
        lockedFields: [],
        checklist: { blocks: [], warns: [], informs: [], canPublish: true },
      },
    })

  /** A chip or the export button, by its own words. */
  const button = (label: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (each) => each.textContent?.trim() === label
    ) as HTMLButtonElement | undefined

  it("draws the four figures, the chips and the registration", async () => {
    mocks.submissions.mockReturnValue(read())
    withDraft()
    await open()
    await press("Submissions")

    for (const label of [
      "Submitted",
      "Complete",
      "Awaiting payment",
      "Collected on submit",
    ]) {
      expect(host.textContent).toContain(label)
    }

    // THE FIGURES IN NAIRA, NOT THE KOBO THE WIRE CARRIES. ₦5,000 is
    // 500000 minor; a client that drew the payload raw would say ₦500,000.
    expect(host.textContent).toContain("2026/2027")
    expect(host.textContent).toContain("₦5,000 outstanding")
    expect(host.textContent).toContain("₦2,500")
    expect(host.textContent).not.toContain("₦500,000")

    expect(host.textContent).toContain("REG-2026-0007")
    expect(host.textContent).toContain("Abubakar Amina")
    expect(host.textContent).toContain("KASU/2026/00123")
    expect(host.textContent).toContain("₦2,500 / ₦7,500")
    expect(host.textContent).toContain("AWAITING PAYMENT")

    // The six column heads, in the canvas's casing.
    for (const column of [
      "REFERENCE",
      "STUDENT",
      "PROGRAMME",
      "FEES",
      "SUBMITTED",
      "STATUS",
    ]) {
      expect(host.textContent).toContain(column)
    }
  })

  it("asks the server for the filter the registrar pressed", async () => {
    mocks.submissions.mockReturnValue(read())
    withDraft()
    await open()
    await press("Submissions")

    mocks.submissions.mockClear()

    await act(async () => button("Awaiting payment · 1")?.click())

    // THE FILTER GOES TO THE SERVER. A client-side filter could not label
    // the chips, which count over the whole intake.
    expect(mocks.submissions).toHaveBeenCalledWith("wait", "")
  })

  it("asks the server for what was typed in the search", async () => {
    mocks.submissions.mockReturnValue(read())
    withDraft()
    await open()
    await press("Submissions")

    const search = host.querySelector(
      'input[aria-label="Search the registrations"]'
    ) as HTMLInputElement

    expect(search).toBeTruthy()

    mocks.submissions.mockClear()

    /*
     * THROUGH REACT'S OWN VALUE SETTER. Assigning `.value` directly leaves
     * React's tracked value unchanged, so its onChange never fires and the
     * assertion below reads zero calls — which is what happened first.
     */
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      setter?.call(search, "Abubakar")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(mocks.submissions).toHaveBeenCalledWith("all", "Abubakar")
  })

  it("says so when a filter leaves nothing, and offers no export", async () => {
    mocks.submissions.mockReturnValue(read({ rows: [] }))
    withDraft()
    await open()
    await press("Submissions")

    expect(host.textContent).toContain("No submissions match.")

    // NOTHING TO EXPORT IS NOT AN EXPORT OF NOTHING. The endpoint would
    // write an audit row for a file with only a header in it.
    expect(button("Export CSV")?.disabled).toBe(true)
  })

  it("exports the intake", async () => {
    const mutate = vi.fn()

    mocks.submissions.mockReturnValue(read())
    mocks.exportSubmissions.mockReturnValue({ mutate, isPending: false })

    withDraft()
    await open()
    await press("Submissions")

    expect(button("Export CSV")?.disabled).toBe(false)

    await act(async () => button("Export CSV")?.click())

    expect(mutate).toHaveBeenCalledTimes(1)
  })

  it("opens one registration and reads it by its own id", async () => {
    mocks.submissions.mockReturnValue(read())
    mocks.submission.mockReturnValue({
      data: {
        id: 7,
        reference: "REG-2026-0007",
        name: "Abubakar Amina",
        matric: "KASU/2026/00123",
        submittedAt: "2026-10-22T09:05:00.000000Z",
        status: "COMPLETE",
        /*
         * THE TWO DETAIL FIXTURES IN THIS FILE TAKE DIFFERENT STATES ON
         * PURPOSE: this one is `MATRIC_TAKEN`, the warn arm of the pill, and
         * the one below is `ENROLLED`, the accent arm. Both COMPLETE and both
         * `PENDING` would have left the modal's pill drawing one branch,
         * which is the branch that was already shipped.
         */
        enrolment: {
          state: "MATRIC_TAKEN",
          studentId: 91,
          studentName: "Amina Abubakar",
          studentMatric: "KASU/2026/00123",
        },
        formVersion: 3,
        contractVersion: 2,
        invoices: [
          {
            invoiceNumber: "INV-0001",
            name: "Registration",
            amountMinor: 750000,
            destination: "SCHOOL",
            status: "PAID",
          },
        ],
        groups: [
          {
            title: "Your details",
            rows: [{ label: "Surname", value: "Abubakar" }],
          },
        ],
      },
    })

    withDraft()
    await open()
    await press("Submissions")

    // NOT FETCHED BEFORE THE ROW IS PRESSED: the detail carries every answer
    // the student gave, and is worth nothing until the modal is on screen.
    expect(mocks.submission).toHaveBeenCalledWith(null)

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    expect(row).toBeTruthy()

    await act(async () => row.click())

    expect(mocks.submission).toHaveBeenCalledWith(7)

    const modal = host.querySelector('[role="dialog"]')

    expect(modal).toBeTruthy()
    expect(modal?.textContent).toContain("Invoices raised")
    expect(modal?.textContent).toContain("paid to KASU directly")
    expect(modal?.textContent).toContain("form v3")
    expect(modal?.textContent).toContain("contract v2")
    expect(modal?.textContent).toContain("Your details")
    expect(modal?.textContent).toContain("Surname")

    // THE MODAL'S PILL READS THE SERVED STATE. Before A1 it composed from
    // the status alone, so this registration — complete, but with its matric
    // already held by another student — read a plain positive "COMPLETE"
    // in the one place a registrar reads a single registration closely.
    expect(modal?.textContent).toContain("COMPLETE · MATRIC ALREADY A STUDENT")

    await act(async () => {
      ;(
        host.querySelector('[aria-label="Close"]') as HTMLButtonElement
      )?.click()
    })

    expect(host.querySelector('[role="dialog"]')).toBeNull()
  })

  it("names the school out of the draft, not out of the invoice", async () => {
    mocks.submissions.mockReturnValue(read())
    mocks.submission.mockReturnValue({
      data: {
        id: 7,
        reference: "REG-2026-0007",
        name: "Abubakar Amina",
        matric: "KASU/2026/00123",
        submittedAt: "2026-10-22T09:05:00.000000Z",
        status: "COMPLETE",
        enrolment: {
          state: "ENROLLED",
          studentId: 44,
          studentName: "Abubakar Amina",
          studentMatric: "KASU/2026/00123",
        },
        formVersion: 1,
        contractVersion: null,
        invoices: [
          {
            invoiceNumber: "INV-0002",
            name: "Access fee",
            amountMinor: 100000,
            destination: "QVERSE",
            status: "UNPAID",
          },
        ],
        groups: [],
      },
    })

    withDraft()
    await open()
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    const modal = host.querySelector('[role="dialog"]')

    expect(modal?.textContent).toContain("paid to Qverse for KASU")

    // AND NO "contract v0" where nothing was billed under a contract.
    expect(modal?.textContent).not.toContain("contract v")
  })
})

describe("the unbuilt tabs", () => {
  /*
   * THERE ARE NONE LEFT. "names the tab that has no body yet" lived here
   * through six slices and its own docblock said it should go when S9A.10
   * landed; Submissions was the last tab it could name, so it is deleted
   * here rather than left asserting a placeholder nothing draws.
   *
   * THE PLACEHOLDER BRANCH STAYS IN THE SCREEN, unreachable for the seven
   * keys the strip offers. It is the fallback for a key that does not exist
   * yet — a pressed tab showing nothing reads as broken — and the assertion
   * below is what keeps it unreachable for all seven.
   */
  it("leaves no placeholder on any of the seven tabs", async () => {
    await open()

    for (const built of [
      "Build",
      "Branding",
      "Settings",
      "Preview",
      "Admission list",
      "Publish & share",
      "Submissions",
    ]) {
      await press(built)

      expect(host.textContent).not.toContain("is not built yet.")
    }
  })
})

/**
 * THE BUILD TAB — S9A.2a's surface, mounted.
 *
 * The derivations are asserted without a DOM in step-strip.test.ts. What only
 * a mount shows is that the strip is wired to the draft's steps, that the
 * review row is pinned and unreachable by the move controls, and that each
 * control calls the verb it claims to.
 */
describe("the step strip", () => {
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const stepRowButtons = () =>
    Array.from(host.querySelectorAll("button")).filter(
      (b) =>
        b.getAttribute("aria-pressed") !== null &&
        !TAB_LABELS.includes((b.textContent ?? "").replace(/\d+$/, "").trim())
    )

  it("draws a row per stored step, plus the pinned review row", async () => {
    await open()

    expect(stepRowButtons()).toHaveLength(3)
    expect(host.textContent).toContain("About you")
    expect(host.textContent).toContain("Education")
    expect(host.textContent).toContain("Review & submit")
    expect(host.textContent).toContain("Always last · answers, fees, consent")
  })

  it("heads the column and says what the steps are for", async () => {
    await open()

    expect(host.textContent).toContain("Steps")
    expect(host.textContent).toContain("Students go through them in order.")
    expect(host.textContent).toContain("+ Add step")
  })

  /** The first stored step is selected when nothing has been chosen. */
  it("opens on the first step", async () => {
    await open()

    expect((byLabel("Step title") as HTMLInputElement).value).toBe("About you")
  })

  /**
   * NOTHING MOVES PAST REVIEW & SUBMIT: the last stored step has no ↓, and the
   * review row has neither control.
   */
  it("offers no move control that could reach the review row", async () => {
    await open()

    expect(byLabel("Move About you up")).toBeNull()
    expect(byLabel("Move About you down")).toBeTruthy()
    expect(byLabel("Move Education up")).toBeTruthy()
    expect(byLabel("Move Education down")).toBeNull()
  })

  describe("a refused reorder", () => {
    /**
     * THE STRIP'S TOAST IS THE DRAWN SENTENCE, not a generic headline with the
     * sentence beneath it (B110 words these as the whole toast). The two tests
     * below are a pair: one code that HAS a sentence and one that does not, so
     * "replaces the headline" is a claim that can fail.
     *
     * The draft's first step holds a field, which the default fixture's steps
     * do not — the sentence names it, and a fixture with no fields could only
     * ever produce the fallback.
     */
    const withNamedField = () => {
      const held = mocks.draft()

      mocks.draft.mockReturnValue({
        ...held,
        data: {
          ...held.data,
          draft: {
            ...held.data.draft,
            short: "KASU",
            steps: held.data.draft.steps.map(
              (step: { id: number | string }, index: number) =>
                index === 0
                  ? {
                      ...step,
                      fields: [
                        {
                          id: 77,
                          position: 1,
                          type: "text",
                          label: "Your hostel choice",
                          help: null,
                          required: false,
                          locked: null,
                          lockedBadge: null,
                          lockedReason: null,
                          optionsPinned: false,
                          condition: {
                            fieldId: 78,
                            fieldLabel: "Will you need a hostel?",
                            op: "is",
                            value: "Yes",
                          },
                        },
                      ],
                    }
                  : step
            ),
          },
        },
      })
    }

    const fail = (body: unknown) => {
      reordered.mockImplementation(
        (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
          opts.onError?.(body)
      )
    }

    it("says which field the order would strand", async () => {
      withNamedField()
      fail({
        status: 422,
        data: {
          error: {
            code: "CONDITION_MUST_REFERENCE_EARLIER_FIELD",
            fieldId: 77,
            sourceFieldId: 78,
          },
        },
      })

      const { toast } = (await import("sonner")) as unknown as {
        toast: { error: ReturnType<typeof vi.fn> }
      }

      toast.error.mockClear()
      await open()

      await act(async () => byLabel("Move Education up")?.click())

      /* One argument: the sentence replaces the headline rather than
       * describing it. */
      expect(toast.error).toHaveBeenCalledWith(
        "That order would put \u201CYour hostel choice\u201D before the answer it depends on, so the steps weren't moved."
      )
    })

    it("falls to §A5's one line, with the server's words withheld", async () => {
      withNamedField()
      fail({ status: 500, data: { message: "Server error" } })

      const { toast } = (await import("sonner")) as unknown as {
        toast: { error: ReturnType<typeof vi.fn> }
      }

      toast.error.mockClear()
      await open()

      await act(async () => byLabel("Move Education up")?.click())

      expect(toast.error).toHaveBeenCalledWith(
        "That change didn't save. Try again."
      )
    })
  })

  it("sends the whole order when a step is moved", async () => {
    await open()

    await act(async () => byLabel("Move Education up")?.click())

    expect(reordered).toHaveBeenCalledWith(
      { stepIds: [2, 1] },
      expect.anything()
    )
  })

  it("adds a step with the canvas's title", async () => {
    await open()

    const add = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "+ Add step"
    ) as HTMLButtonElement

    await act(async () => add.click())

    expect(added).toHaveBeenCalledWith({ title: "New step" }, expect.anything())
  })

  const pickReview = async () => {
    const row = stepRowButtons().find((b) =>
      b.textContent?.includes("Review & submit")
    ) as HTMLButtonElement

    await act(async () => row.click())
  }

  it("selects the review step when its row is pressed", async () => {
    await open()
    await pickReview()

    /*
     * THE CANVAS'S CARD, not a sentence about it. What used to be asserted
     * here — "Review & submit is composed from the steps above it." — was
     * invented copy that appears nowhere in the bundle, and it was the SECOND
     * invented sentence to sit in this card.
     */
    expect(host.textContent).not.toContain("composed from the steps above it")
    /* And the editor card is gone, because review is not an editable step. */
    expect(byLabel("Step title")).toBeNull()
  })

  /**
   * THE REVIEW CARD IS THE ONLY DOOR TO THE ELEVENTH LOCKED FIELD.
   *
   * The consent box is carried on `draft.consent` and never in `steps`, so no
   * step list can select it — S9A.4 asks for eleven badges and the screen drew
   * ten until this row existed. The fixture therefore needs BOTH a `short`
   * (the description interpolates it) and a `consent` row; the default
   * fixture has neither, which is why these mount their own.
   */
  describe("the review card's consent row", () => {
    const withConsent = (over: Record<string, unknown> = {}) => {
      const held = mocks.draft()

      mocks.draft.mockReturnValue({
        ...held,
        data: {
          ...held.data,
          draft: {
            ...held.data.draft,
            short: "KASU",
            consent: {
              id: 99,
              position: 1,
              type: "consent",
              label: "I confirm the information I've given is true.",
              help: null,
              required: true,
              locked: "consent",
              lockedBadge: "LOCKED",
              lockedReason: "Students must agree before anything is billed.",
              optionsPinned: false,
              condition: null,
              ...over,
            },
          },
          palette: [
            ...held.data.palette,
            {
              type: "consent",
              addable: false,
              takesOptions: false,
              takesPlaceholder: false,
              takesLengthBounds: false,
              takesNumberBounds: false,
              takesFileRules: false,
              takesRequired: false,
              takesCondition: false,
              canBeConditionSource: false,
            },
          ],
        },
      })
    }

    const consentButton = () =>
      Array.from(host.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("I confirm the information")
      ) as HTMLButtonElement | undefined

    it("draws the card's heading and the school in its description", async () => {
      withConsent()
      await open()
      await pickReview()

      expect(host.textContent).toContain("Built for you, always the last step")
      expect(host.textContent).toContain("KASU's published contract")
    })

    it("draws the consent row with its chip and the agreement", async () => {
      withConsent()
      await open()
      await pickReview()

      const row = consentButton() as HTMLButtonElement

      expect(row).toBeTruthy()
      expect(row.textContent).toContain("Consent")
      expect(row.getAttribute("aria-pressed")).toBe("false")
    })

    /**
     * THE ASSERTION S9A.4 TURNS ON. Opening the panel on consent is what makes
     * the eleventh badge and the eleventh reason reachable at all; before the
     * row existed, `LockedField::REASONS['consent']` was served on every draft
     * read and drawn nowhere.
     */
    it("opens the inspector on the consent box, badge and reason", async () => {
      withConsent()
      await open()
      await pickReview()

      await act(async () => consentButton()?.click())

      expect(byLabel("What the student agrees to")).not.toBeNull()
      expect(host.textContent).toContain(
        "Students must agree before anything is billed."
      )
      expect(host.textContent).toContain(
        "It can be renamed and moved, not removed or made optional."
      )
      expect(consentButton()?.getAttribute("aria-pressed")).toBe("true")
    })

    it("offers the consent box no footer row, so it cannot be copied or deleted", async () => {
      withConsent()
      await open()
      await pickReview()

      await act(async () => consentButton()?.click())

      /* The server refuses both, and the row is hidden rather than refusing. */
      const named = (text: string) =>
        Array.from(host.querySelectorAll("button")).some(
          (b) => b.textContent?.trim() === text
        )

      expect(named("Duplicate")).toBe(false)
      expect(named("Delete")).toBe(false)
      expect(byLabel("The step this field is on")).toBeNull()
    })

    it("draws no row on a form that has lost its consent field", async () => {
      const held = mocks.draft()

      mocks.draft.mockReturnValue({
        ...held,
        data: {
          ...held.data,
          draft: { ...held.data.draft, short: "KASU", consent: null },
        },
      })
      await open()
      await pickReview()

      /* The description still draws — only the row depends on the field. */
      expect(host.textContent).toContain("Built for you, always the last step")
      expect(consentButton()).toBeUndefined()
    })

    it("says nothing about the contract with no school name to put in it", async () => {
      withConsent()
      const held = mocks.draft()

      mocks.draft.mockReturnValue({
        ...held,
        data: { ...held.data, draft: { ...held.data.draft, short: "" } },
      })
      await open()
      await pickReview()

      expect(host.textContent).not.toContain("Built for you")
      /* The heading and the row survive; only the sentence needing the
       * school is withheld. */
      expect(host.textContent).toContain("Review & submit")
      expect(consentButton()).toBeTruthy()
    })
  })

  it("gives a reader no move, add or remove control", async () => {
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    expect(host.textContent).not.toContain("+ Add step")
    expect(byLabel("Move Education up")).toBeNull()
    expect(host.textContent).not.toContain("Remove step")
  })
})

describe("the step editor", () => {
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLInputElement

  const type = async (field: HTMLInputElement, value: string) => {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      setter?.call(field, value)
      field.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  /**
   * `focusout`, NOT `blur`. React maps `onBlur` to the focusout event because
   * blur does not bubble and React attaches its listeners at the root — so a
   * dispatched `blur` reaches nothing. Both commit tests passed with ZERO
   * calls before this was corrected, and the "sends nothing when unchanged"
   * test passed for the same wrong reason: nothing fired at all.
   */
  const blur = async (field: HTMLInputElement) => {
    await act(async () =>
      field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    )
  }

  /**
   * COMMITS ON BLUR, not per keystroke — the canvas writes to localStorage on
   * change, which a PATCH per character is not.
   */
  it("saves a renamed step on blur, and sends only the title", async () => {
    await open()

    const field = byLabel("Step title")

    await type(field, "Your details")
    expect(updated).not.toHaveBeenCalled()

    await blur(field)

    expect(updated).toHaveBeenCalledWith(
      { stepId: 1, patch: { title: "Your details" } },
      expect.anything()
    )
  })

  it("sends nothing when the title was not changed", async () => {
    await open()

    await blur(byLabel("Step title"))

    expect(updated).not.toHaveBeenCalled()
  })

  /** An emptied description clears the column rather than storing "". */
  it("clears a description with an explicit null", async () => {
    await open()

    const field = byLabel("Step description")

    await type(field, "   ")
    await blur(field)

    expect(updated).toHaveBeenCalledWith(
      { stepId: 1, patch: { description: null } },
      expect.anything()
    )
  })

  /** B113.1's second use of the one dialog, with its own verb and count. */
  it("asks before removing a step, counting what goes with it", async () => {
    await open()

    const remove = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Remove step"
    ) as HTMLButtonElement

    await act(async () => remove.click())

    expect(dialog()?.textContent).toContain("Remove “About you”?")
    /* This strip's step carries no fields, so it earns the empty sentence
       rather than "Its 0 questions go with it." — the counted wording is
       covered against both numbers in confirm-dialog.test.ts. */
    expect(dialog()?.textContent).toContain("It has no questions.")
    /* The verb is Remove here and Delete on a field — one shape, two uses. */
    expect(
      Array.from(dialog()?.querySelectorAll("button") ?? []).map((b) =>
        b.textContent?.trim()
      )
    ).toEqual(["Cancel", "Remove"])
    expect(removed).not.toHaveBeenCalled()
  })

  it("offers Remove step on an ordinary step among several", async () => {
    await open()

    const remove = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Remove step"
    ) as HTMLButtonElement

    await act(async () => remove.click())
    await answer("Remove")

    expect(removed).toHaveBeenCalledWith({ stepId: 1 }, expect.anything())
  })
})

/**
 * THE REMOVE CONTROL IS HIDDEN IN BOTH CASES THE SERVER WOULD REFUSE —
 * `STEP_HOLDS_LOCKED_FIELDS` and `LAST_STEP_CANNOT_BE_REMOVED`. Neither has a
 * drawn sentence, so preventing the press IS the canvas's answer, and these
 * two are what hold it: a mutation drawing Remove without consulting the rule
 * survived every other test in this file.
 */
describe("a refused field reorder", () => {
  /**
   * THE SAME SENTENCE, FROM A DIFFERENT WRITE. `reassertConditions()` runs
   * over the whole form for a field reorder as well as a step reorder, so a
   * field dragged above the answer it depends on earns the identical refusal
   * — and the editor composes it separately from the strip. Without this the
   * editor's half was uncovered, and a mutation deleting it survived.
   */
  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  const withTwoFields = () => {
    const held = mocks.draft()

    mocks.draft.mockReturnValue({
      ...held,
      data: {
        ...held.data,
        draft: {
          ...held.data.draft,
          short: "KASU",
          steps: held.data.draft.steps.map(
            (step: { id: number | string }, index: number) =>
              index === 0
                ? {
                    ...step,
                    fields: [
                      {
                        id: 78,
                        position: 1,
                        type: "yesno",
                        label: "Will you need a hostel?",
                        help: null,
                        required: false,
                        locked: null,
                        lockedBadge: null,
                        lockedReason: null,
                        optionsPinned: false,
                        condition: null,
                      },
                      {
                        id: 77,
                        position: 2,
                        type: "text",
                        label: "Your hostel choice",
                        help: null,
                        required: false,
                        locked: null,
                        lockedBadge: null,
                        lockedReason: null,
                        optionsPinned: false,
                        condition: {
                          fieldId: 78,
                          fieldLabel: "Will you need a hostel?",
                          op: "is",
                          value: "Yes",
                        },
                      },
                    ],
                  }
                : step
          ),
        },
      },
    })
  }

  it("names the field the move would strand", async () => {
    withTwoFields()
    fieldsReordered.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({
          status: 422,
          data: {
            error: {
              code: "CONDITION_MUST_REFERENCE_EARLIER_FIELD",
              fieldId: 77,
              sourceFieldId: 78,
            },
          },
        })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await open()

    await act(async () => byLabel("Move Your hostel choice up")?.click())

    expect(toast.error).toHaveBeenCalledWith(
      "That order would put \u201CYour hostel choice\u201D before the answer it depends on, so the steps weren't moved."
    )
  })

  it("falls to §A5's one line where no sentence is drawn", async () => {
    withTwoFields()
    fieldsReordered.mockImplementation(
      (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
        opts.onError?.({ status: 500, data: { message: "Server error" } })
    )

    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()
    await open()

    await act(async () => byLabel("Move Your hostel choice up")?.click())

    expect(toast.error).toHaveBeenCalledWith(
      "That change didn't save. Try again."
    )
  })
})

describe("when a step cannot be removed", () => {
  const draftWith = (steps: unknown[]) => ({
    data: {
      draft: { slug: "kasu", steps },
      palette: [],
      lockedFields: [],
      checklist: { blocks: [], warns: [], informs: [], canPublish: true },
    },
    isPending: false,
    isError: false,
  })

  const review = {
    id: "review",
    position: 9,
    title: "Review & submit",
    description: null,
    editable: false,
    fields: [],
  }

  const step = (over: Record<string, unknown> = {}) => ({
    id: 1,
    position: 1,
    title: "About you",
    description: null,
    editable: true,
    fields: [],
    ...over,
  })

  it("hides Remove step and notes the locked fields instead", async () => {
    mocks.draft.mockReturnValue(
      draftWith([
        step({
          fields: [
            {
              id: 11,
              position: 1,
              type: "text",
              label: "Full name",
              help: null,
              required: true,
              locked: "surname",
              lockedBadge: null,
              lockedReason: null,
              optionsPinned: false,
              condition: null,
            },
          ],
        }),
        step({ id: 2, position: 2, title: "Education" }),
        review,
      ])
    )

    await open()

    expect(host.textContent).not.toContain("Remove step")
    expect(host.textContent).toContain(
      "Holds 1 locked field — move them to another step before this step can be removed."
    )
  })

  /** The last-step case gets no note — that asymmetry is the canvas's. */
  it("hides Remove step on the only stored step, with no note", async () => {
    mocks.draft.mockReturnValue(draftWith([step(), review]))

    await open()

    expect(host.textContent).not.toContain("Remove step")
    expect(host.textContent).not.toContain("Holds")
  })
})

/**
 * THE EDITOR IS KEYED BY STEP ID, which is what keeps its two drafts correct
 * across a selection change — and the reason there is no state-syncing
 * effect. Only a mount can show it: switching steps must reset the boxes, and
 * nothing else in the component does that.
 */
describe("the editor's drafts across a selection change", () => {
  it("resets the boxes to the newly selected step", async () => {
    await open()

    const title = () =>
      host.querySelector("[aria-label='Step title']") as HTMLInputElement

    expect(title().value).toBe("About you")

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      setter?.call(title(), "Half-typed")
      title().dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(title().value).toBe("Half-typed")

    const row = Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-pressed") !== null &&
        b.textContent?.includes("Education")
    ) as HTMLButtonElement

    await act(async () => row.click())

    /* The new step's own title, not the half-typed one left behind. */
    expect(title().value).toBe("Education")
  })
})

/**
 * THE FIELD PALETTE — S9A.2b, mounted.
 *
 * The chip set and the payload are asserted without a DOM in
 * field-palette.test.ts. What only a mount shows is that the chips come from
 * the SERVED rows, and that pressing one posts the body assembled from that
 * row's flags rather than the canvas's default field object.
 */
describe("the field palette", () => {
  const chips = () =>
    Array.from(host.querySelectorAll("button"))
      .map((b) => b.textContent?.trim() ?? "")
      .filter((t) => t.startsWith("+ ") && t !== "+ Add step")

  const press = async (label: string) => {
    const chip = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label
    ) as HTMLButtonElement

    expect(chip, `no chip labelled "${label}"`).toBeTruthy()

    await act(async () => chip.click())
  }

  it("heads the row and draws one chip per addable served type", async () => {
    await open()

    expect(host.textContent).toContain("Add a field to this step")
    expect(chips()).toEqual(["+ Short answer", "+ Dropdown"])
  })

  /** Consent is served `addable: false`, so no chip — the server's call. */
  it("draws no chip for a type the server withholds", async () => {
    await open()

    expect(chips()).not.toContain("+ Consent tick-box")
  })

  /**
   * THE CHIP ROW FOLLOWS THE API. B109 §2's `PROGRAMME` is labelled here and
   * not yet served, so no chip is drawn — which is what stops a chip the API
   * would 422 on.
   */
  it("draws no programme picker until the API serves the type", async () => {
    await open()

    expect(chips()).not.toContain("+ Programme picker")
  })

  it("posts the type, a composed label and the starter options", async () => {
    await open()

    await press("+ Dropdown")

    expect(fieldAdded).toHaveBeenCalledWith(
      {
        stepId: 1,
        body: {
          type: "select",
          label: "New dropdown question",
          required: true,
          options: ["Option 1", "Option 2"],
        },
      },
      expect.anything()
    )
  })

  /**
   * NO `placeholder`, EVER — it is one of the two attributes the server
   * refuses on a type that does not take it, and the canvas's default object
   * sets it for every type.
   */
  it("sends no placeholder and no options where the type takes none", async () => {
    await open()

    await press("+ Short answer")

    expect(fieldAdded).toHaveBeenCalledWith(
      {
        stepId: 1,
        body: {
          type: "text",
          label: "New short answer question",
          required: true,
        },
      },
      expect.anything()
    )
  })

  it("adds to the step that is open, not the first one", async () => {
    await open()

    const row = Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-pressed") !== null &&
        b.textContent?.includes("Education")
    ) as HTMLButtonElement

    await act(async () => row.click())
    await press("+ Short answer")

    expect(fieldAdded.mock.calls.at(-1)?.[0]).toMatchObject({ stepId: 2 })
  })

  it("gives a reader no palette at all", async () => {
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    expect(host.textContent).not.toContain("Add a field to this step")
    expect(chips()).toEqual([])
  })
})

/**
 * THE REMOVAL OFFERS NO UNDO — and this is the only test that can see it.
 *
 * The first guard asserted that `removedStepToast(...)` does not contain
 * "Undo", which is blind to the thing it named: an Undo on a sonner toast is
 * the `action` option passed BESIDE the text. Adding one left that assertion
 * passing. This inspects the toast call's SECOND argument, which is where an
 * Undo would have to live.
 */
describe("the removal toast carries no action", () => {
  it("passes no second argument at all", async () => {
    const { toast } = (await import("sonner")) as unknown as {
      toast: { success: ReturnType<typeof vi.fn> }
    }

    toast.success.mockClear()
    await open()

    const remove = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Remove step"
    ) as HTMLButtonElement

    await act(async () => remove.click())
    await answer("Remove")

    const options = removed.mock.calls.at(-1)?.[1] as { onSuccess: () => void }

    await act(async () => options.onSuccess())

    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith("“About you” removed.")
    /* One argument: no `{ action: … }` rode along with it. */
    expect(toast.success.mock.calls[0]).toHaveLength(1)
  })
})

/**
 * THE INSPECTOR, mounted — S9A.2c.
 *
 * The derivations are asserted without a DOM in field-inspector.test.ts and
 * field-attributes.test.ts. What only a mount shows is which controls are
 * drawn for which field, and that each write sends the key it claims to.
 */
describe("the field inspector", () => {
  const field = (over: Record<string, unknown> = {}) => ({
    id: 11,
    position: 1,
    type: "text",
    label: "Full name",
    help: null,
    required: true,
    locked: null,
    lockedBadge: null,
    lockedReason: null,
    optionsPinned: false,
    condition: null,
    placeholder: null,
    minLength: null,
    maxLength: null,
    ...over,
  })

  const paletteRow = (over: Record<string, unknown> = {}) => ({
    type: "text",
    addable: true,
    takesOptions: false,
    takesPlaceholder: true,
    takesLengthBounds: true,
    takesNumberBounds: false,
    takesFileRules: false,
    takesRequired: true,
    takesCondition: true,
    canBeConditionSource: false,
    ...over,
  })

  const withField = (f: Record<string, unknown>, rows = [paletteRow()]) => {
    mocks.draft.mockReturnValue({
      data: {
        draft: {
          slug: "kasu",
          /* The refusal sentences name the school; without this they would
           * every one of them fall back to the generic line. */
          short: "KASU",
          steps: [
            {
              id: 1,
              position: 1,
              title: "About you",
              description: null,
              editable: true,
              fields: [f],
            },
            {
              id: "review",
              position: 2,
              title: "Review & submit",
              description: null,
              editable: false,
              fields: [],
            },
          ],
        },
        palette: rows,
        lockedFields: [],
        checklist: { blocks: [], warns: [], informs: [], canPublish: true },
      },
      isPending: false,
      isError: false,
    })
  }

  const byLabel = (label: string) =>
    host.querySelector(`[aria-label='${label}']`) as HTMLElement | null

  /**
   * THE INSPECTOR PANEL ONLY. "LOCKED" also appears on the field ROW's tag, so
   * a page-wide `toContain("LOCKED")` held whether the badge was drawn or not
   * — a mutation deleting the badge survived it. The panel is the column that
   * holds the Question box.
   */
  const panel = () =>
    (byLabel("Question") ?? byLabel("Heading"))?.closest("div")?.parentElement
      ?.textContent ?? ""

  const pickField = async () => {
    const row = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Full name")
    ) as HTMLButtonElement

    await act(async () => row.click())
  }

  const type = async (el: HTMLElement, value: string) => {
    await act(async () => {
      const proto =
        el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set

      setter?.call(el, value)
      el.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  const blur = async (el: HTMLElement) => {
    await act(async () =>
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    )
  }

  it("says what to do before a field is chosen", async () => {
    withField(field())
    await open()

    expect(host.textContent).toContain("Click a field to edit it.")
  })

  it("opens on the chosen field, headed by its type", async () => {
    withField(field())
    await open()
    await pickField()

    expect(host.textContent).toContain("Short answer")
    expect((byLabel("Question") as HTMLTextAreaElement).value).toBe("Full name")
  })

  it("saves a renamed question on blur", async () => {
    withField(field())
    await open()
    await pickField()

    const box = byLabel("Question") as HTMLElement

    await type(box, "Your full name")
    expect(fieldUpdated).not.toHaveBeenCalled()

    await blur(box)

    expect(fieldUpdated).toHaveBeenCalledWith(
      { fieldId: 11, patch: { label: "Your full name" } },
      expect.anything()
    )
  })

  /** A cleared help box clears the column rather than storing "". */
  it("clears help with an explicit null", async () => {
    withField(field({ help: "Some help" }))
    await open()
    await pickField()

    const box = byLabel("Help text") as HTMLElement

    await type(box, "  ")
    await blur(box)

    expect(fieldUpdated).toHaveBeenCalledWith(
      { fieldId: 11, patch: { help: null } },
      expect.anything()
    )
  })

  /**
   * A CLEARED BOUND SENDS NULL. Sending 0 would make the field refuse every
   * non-empty answer and block every registration.
   */
  it("sends null for a cleared length bound, never zero", async () => {
    withField(field({ minLength: 2, maxLength: 120 }))
    await open()
    await pickField()

    const max = byLabel("Maximum") as HTMLElement

    await type(max, "")
    await blur(max)

    expect(fieldUpdated).toHaveBeenCalledWith(
      { fieldId: 11, patch: { maxLength: null } },
      expect.anything()
    )
  })

  /** BOTH boxes, since each commits its own key. */
  it("sends null for a cleared minimum too", async () => {
    withField(field({ minLength: 2, maxLength: 120 }))
    await open()
    await pickField()

    const min = byLabel("Minimum") as HTMLElement

    await type(min, "")
    await blur(min)

    expect(fieldUpdated).toHaveBeenCalledWith(
      { fieldId: 11, patch: { minLength: null } },
      expect.anything()
    )
  })

  it("sends a typed bound as a number", async () => {
    withField(field())
    await open()
    await pickField()

    const min = byLabel("Minimum") as HTMLElement

    await type(min, "3")
    await blur(min)

    expect(fieldUpdated).toHaveBeenCalledWith(
      { fieldId: 11, patch: { minLength: 3 } },
      expect.anything()
    )
  })

  /**
   * EVERY SECTION IS GATED ON ITS OWN SERVED FLAG, and a date field takes
   * none of the three — so this is the one test that can tell a gate from a
   * constant `true`. Three mutations forcing the gates open survived
   * everything else in this file.
   */
  it("draws no bounds row and no file rules where the type takes none", async () => {
    withField(field({ type: "date" }), [
      paletteRow({
        type: "date",
        takesPlaceholder: false,
        takesLengthBounds: false,
        takesNumberBounds: false,
        takesFileRules: false,
      }),
    ])
    await open()
    await pickField()

    expect(byLabel("Minimum")).toBeNull()
    expect(byLabel("Maximum")).toBeNull()
    expect(panel()).not.toContain("Length")
    expect(panel()).not.toContain("Accepted files")
    expect(panel()).not.toContain("Largest file")
  })

  /**
   * A MISSING PALETTE ROW GRANTS NOTHING. The server's answer is unknown
   * rather than permissive, so every section stays shut — `?? true` is the
   * easy mistake, and a mutation making it survived until this existed.
   */
  it("draws no capability section when the palette has no row for the type", async () => {
    withField(field({ type: "signature" }), [paletteRow({ type: "text" })])
    await open()
    await pickField()

    expect(byLabel("Minimum")).toBeNull()
    expect(byLabel("Placeholder")).toBeNull()
    expect(byLabel("Required")).toBeNull()
    expect(panel()).not.toContain("Length")
    expect(panel()).not.toContain("Accepted files")
    /* The field is still named, by its raw type — a panel must say something. */
    expect(panel()).toContain("Full name")
  })

  /** And a short answer takes the length pair but not the other two. */
  it("draws the length row alone for a short answer", async () => {
    withField(field())
    await open()
    await pickField()

    expect(byLabel("Minimum")).toBeTruthy()
    expect(panel()).toContain("Length")
    expect(panel()).not.toContain("Accepted files")
  })

  it("draws no placeholder box where the type takes none", async () => {
    withField(field({ type: "date" }), [
      paletteRow({
        type: "date",
        takesPlaceholder: false,
        takesLengthBounds: false,
      }),
    ])
    await open()
    await pickField()

    expect(byLabel("Placeholder")).toBeNull()
  })

  /** A locked field's Required toggle is drawn, on and frozen. */
  it("freezes the required toggle on a locked field", async () => {
    withField(
      field({
        locked: "surname",
        lockedBadge: "LOCKED",
        lockedReason: "Printed on invoices and receipts.",
      })
    )
    await open()
    await pickField()

    const toggle = byLabel("Required") as HTMLButtonElement

    expect(toggle).toBeTruthy()
    expect(toggle.getAttribute("aria-checked")).toBe("true")
    expect(toggle.disabled).toBe(true)
    /* Scoped: the field ROW carries a LOCKED tag too. */
    expect(panel()).toContain("LOCKED")
    expect(host.textContent).toContain(
      "Printed on invoices and receipts. It can be renamed and moved, not removed or made optional."
    )
  })

  /**
   * THE PANEL IS KEYED BY FIELD ID, so choosing another field resets its draft
   * boxes. Nothing else in the component does that, and syncing them in an
   * effect is what eslint refuses.
   */
  it("resets its boxes when another field is chosen", async () => {
    mocks.draft.mockReturnValue({
      data: {
        draft: {
          slug: "kasu",
          steps: [
            {
              id: 1,
              position: 1,
              title: "About you",
              description: null,
              editable: true,
              fields: [field(), field({ id: 12, label: "Email address" })],
            },
            {
              id: "review",
              position: 2,
              title: "Review & submit",
              description: null,
              editable: false,
              fields: [],
            },
          ],
        },
        palette: [paletteRow()],
        lockedFields: [],
        checklist: { blocks: [], warns: [], informs: [], canPublish: true },
      },
      isPending: false,
      isError: false,
    })

    await open()
    await pickField()

    const box = () => byLabel("Question") as HTMLTextAreaElement

    await type(box(), "Half-typed")
    expect(box().value).toBe("Half-typed")

    const other = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Email address")
    ) as HTMLButtonElement

    await act(async () => other.click())

    expect(box().value).toBe("Email address")
  })

  it("sends nothing when the question was not changed", async () => {
    withField(field())
    await open()
    await pickField()

    await blur(byLabel("Question") as HTMLElement)

    expect(fieldUpdated).not.toHaveBeenCalled()
  })

  describe("the options list", () => {
    const choice = (over: Record<string, unknown> = {}) =>
      field({ type: "select", options: ["Science", "Arts"], ...over })

    const rows = [
      paletteRow({
        type: "select",
        takesOptions: true,
        takesLengthBounds: false,
      }),
    ]

    it("draws one editable row per option, and the add control", async () => {
      withField(choice(), rows)
      await open()
      await pickField()

      expect((byLabel("Option 1") as HTMLInputElement).value).toBe("Science")
      expect((byLabel("Option 2") as HTMLInputElement).value).toBe("Arts")
      expect(host.textContent).toContain("+ Add option")
    })

    /**
     * THE LIST CARRIES A BLANK, which is what makes these discriminate: with
     * no blank in it, sending the filtered list and sending the raw one are
     * the same call, and a mutation dropping the filter survived.
     */
    it("appends a numbered option, dropping a blank left behind", async () => {
      withField(choice({ options: ["Science", "", "Arts"] }), rows)
      await open()
      await pickField()

      const add = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "+ Add option"
      ) as HTMLButtonElement

      await act(async () => add.click())

      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { options: ["Science", "Arts", "Option 4"] } },
        expect.anything()
      )
    })

    it("removes one by its ✕, dropping a blank with it", async () => {
      withField(choice({ options: ["Science", "", "Arts"] }), rows)
      await open()
      await pickField()

      await act(async () => (byLabel("Remove option 1") as HTMLElement).click())

      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { options: ["Arts"] } },
        expect.anything()
      )
    })

    /** Blanks are dropped, because a blank cannot round-trip. */
    it("drops a cleared option rather than sending a blank", async () => {
      withField(choice(), rows)
      await open()
      await pickField()

      const box = byLabel("Option 1") as HTMLElement

      await type(box, "")
      await blur(box)

      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { options: ["Arts"] } },
        expect.anything()
      )
    })

    /**
     * PINNED OPTIONS ARE READ-ONLY, from the served flag — three locked keys
     * have them, and the fix is in Fees & contract.
     */
    it("draws pinned options as chips with no edit control", async () => {
      withField(
        choice({
          locked: "faculty",
          lockedBadge: "LOCKED · USED FOR FEES",
          optionsPinned: true,
        }),
        rows
      )
      await open()
      await pickField()

      expect(byLabel("Option 1")).toBeNull()
      expect(host.textContent).not.toContain("+ Add option")
      expect(host.textContent).toContain(
        "These match the fee contract's rules so every student can be priced — change them in Fees & contract."
      )
    })
  })

  describe("the file rules", () => {
    const upload = field({
      type: "file",
      accept: ["PDF", "JPG", "PNG"],
      maxMB: 2,
    })

    const rows = [
      paletteRow({
        type: "file",
        takesFileRules: true,
        takesPlaceholder: false,
        takesLengthBounds: false,
      }),
    ]

    it("lights the accepted types and the size cap", async () => {
      withField(upload, rows)
      await open()
      await pickField()

      const chips = Array.from(host.querySelectorAll("button")).filter((b) =>
        ["PDF", "JPG", "PNG", "DOCX", "1 MB", "2 MB", "5 MB", "10 MB"].includes(
          b.textContent?.trim() ?? ""
        )
      )

      const on = chips
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent?.trim())

      expect(on).toEqual(["PDF", "JPG", "PNG", "2 MB"])
    })

    it("adds a type a chip press turns on", async () => {
      withField(upload, rows)
      await open()
      await pickField()

      const docx = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "DOCX"
      ) as HTMLButtonElement

      await act(async () => docx.click())

      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { accept: ["PDF", "JPG", "PNG", "DOCX"] } },
        expect.anything()
      )
    })

    /**
     * THE LAST TYPE CANNOT BE REMOVED, and the canvas's own refusal says so
     * rather than a write going out to be 422'd.
     */
    it("refuses to empty the accept list and sends nothing", async () => {
      withField(field({ type: "file", accept: ["PDF"], maxMB: 2 }), rows)
      await open()
      await pickField()

      const pdf = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "PDF"
      ) as HTMLButtonElement

      await act(async () => pdf.click())

      expect(fieldUpdated).not.toHaveBeenCalled()
    })
  })

  describe("the bounds row", () => {
    /**
     * THE MOUNT HAS TO SEE THIS ONE, because the gate's own unit test passed
     * while the call site still used the flag alone — the defect was that the
     * SCREEN drew the row on a locked field, and the write then saved it.
     */
    it("draws no length row on a locked short answer", async () => {
      withField(field({ locked: "matric", lockedBadge: "LOCKED" }))
      await open()
      await pickField()

      /* The panel is open on it — the badge proves that — and the row is
       * absent, rather than the whole panel being absent. */
      expect(panel()).toContain("LOCKED")
      expect(byLabel("Minimum")).toBeNull()
      expect(byLabel("Maximum")).toBeNull()
    })

    it("draws it on the same field unlocked", async () => {
      /* The pair: identical type and palette row, the lock the only
       * difference, so the absence above is the lock and not the flag. */
      withField(field())
      await open()
      await pickField()

      expect(byLabel("Minimum")).not.toBeNull()
      expect(panel()).toContain("characters")
    })

    it("names the number pair's unit, which the canvas calls value", async () => {
      withField(field({ type: "number", min: null, max: null }), [
        paletteRow({
          type: "number",
          takesNumberBounds: true,
          takesLengthBounds: false,
        }),
      ])
      await open()
      await pickField()

      expect(byLabel("Minimum")).not.toBeNull()
      expect(panel()).toContain("value")
      /* And not the other pair's word. */
      expect(panel()).not.toContain("characters")
    })
  })

  describe("the footer row", () => {
    /**
     * TWO STEPS, so the step picker has somewhere to go, and TWO FIELDS in
     * the first, so the copy lookup has a row to distinguish from the source.
     */
    const second = {
      id: 2,
      position: 2,
      title: "Education",
      description: null,
      editable: true,
      fields: [],
    }

    const withRow = (
      fields: Record<string, unknown>[],
      rows = [paletteRow()]
    ) => {
      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            short: "KASU",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields,
              },
              second,
              {
                id: "review",
                position: 3,
                title: "Review & submit",
                description: null,
                editable: false,
                fields: [],
              },
            ],
          },
          palette: rows,
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
    }

    const button = (text: string) =>
      Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === text
      ) as HTMLButtonElement | undefined

    /** Whether a node sits inside the footer row, found from its own button. */
    const inFooter = (node: HTMLElement) => {
      const row = button("Duplicate")?.parentElement

      return row !== null && row !== undefined && row.contains(node)
    }

    const sonnerToast = async () =>
      (
        (await import("sonner")) as unknown as {
          toast: {
            success: ReturnType<typeof vi.fn>
            error: ReturnType<typeof vi.fn>
          }
        }
      ).toast

    it("draws the step picker, Duplicate and Delete", async () => {
      withRow([field()])
      await open()
      await pickField()

      const picker = byLabel("The step this field is on") as HTMLSelectElement

      expect(Array.from(picker.options).map((o) => o.textContent)).toEqual([
        "About you",
        "Education",
      ])
      expect(picker.value).toBe("1")
      expect(button("Duplicate")).toBeTruthy()
      expect(button("Delete")).toBeTruthy()
    })

    /**
     * B111 §4: the visible word is the same on every field, so a reader
     * moving through the form hears "Duplicate" eleven times with nothing to
     * say what it would act on.
     *
     * THE REST OF §4 IS FREE HERE. These are real `<button>` elements, so
     * role, the tab stop and Enter/Space all come with them — the canvas
     * added role and tabindex to its `<span onClick>` in this bundle, and
     * production never had spans to fix. The assertions below say so, and
     * would fail if either control were ever rebuilt as a div.
     */
    it("names the two footer actions for a screen reader", async () => {
      withRow([field()])
      await open()
      await pickField()

      expect(button("Duplicate")?.getAttribute("aria-label")).toBe(
        "Duplicate this field"
      )
      expect(button("Delete")?.getAttribute("aria-label")).toBe(
        "Delete this field"
      )

      /* Real buttons: no role or tabindex needed, and none added. */
      expect(button("Duplicate")?.tagName).toBe("BUTTON")
      expect(button("Delete")?.tagName).toBe("BUTTON")
      expect(button("Duplicate")?.getAttribute("role")).toBeNull()
      expect(button("Duplicate")?.getAttribute("tabindex")).toBeNull()
    })

    it("moves the field to the chosen step", async () => {
      withRow([field()])
      await open()
      await pickField()

      const picker = byLabel("The step this field is on") as HTMLSelectElement

      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLSelectElement.prototype,
          "value"
        )?.set

        setter?.call(picker, "2")
        picker.dispatchEvent(new Event("change", { bubbles: true }))
      })

      expect(fieldMovedToStep).toHaveBeenCalledWith(
        { fieldId: 11, stepId: 2 },
        expect.anything()
      )
    })

    it("sends the copy's label, which is the client's word", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Duplicate")?.click())

      expect(fieldDuplicated).toHaveBeenCalledWith(
        { fieldId: 11, label: "Full name (copy)" },
        expect.anything()
      )
    })

    it("opens on the copy and says so", async () => {
      const after = {
        draft: {
          slug: "kasu",
          short: "KASU",
          steps: [
            {
              id: 1,
              position: 1,
              title: "About you",
              description: null,
              editable: true,
              fields: [
                field(),
                field({ id: 31, position: 2, label: "Full name (copy)" }),
              ],
            },
            second,
          ],
        },
        checklist: { blocks: [], warns: [], informs: [], canPublish: true },
      }

      /* The read already holds the post-write draft, as it would after the
       * cache splice, so the selection lands on a field that exists. */
      withRow([
        field(),
        field({ id: 31, position: 2, label: "Full name (copy)" }),
      ])
      fieldDuplicated.mockImplementation(
        (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
          opts.onSuccess?.(after)
      )

      const toast = await sonnerToast()

      toast.success.mockClear()
      await open()
      await pickField()

      await act(async () => button("Duplicate")?.click())

      expect(toast.success).toHaveBeenCalledWith("Field duplicated.")
      expect((byLabel("Question") as HTMLTextAreaElement).value).toBe(
        "Full name (copy)"
      )
    })

    /**
     * THE DIALOG IS THE WHOLE SAFETY NET (B113.1), so the three things it
     * must do are asserted together: it asks before writing, Cancel writes
     * nothing, and only the verb does.
     */
    it("asks before deleting, and writes nothing until the verb", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      expect(dialog()).toBeTruthy()
      expect(dialog()?.textContent).toContain("Delete “Full name”?")
      expect(dialog()?.textContent).toContain(
        "Answers already submitted keep it."
      )
      expect(fieldRemoved).not.toHaveBeenCalled()
    })

    it("writes nothing and closes when Cancel is pressed", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())
      await answer("Cancel")

      expect(dialog()).toBeNull()
      expect(fieldRemoved).not.toHaveBeenCalled()
      /* The field is still there to try again. */
      expect(button("Delete")).toBeTruthy()
    })

    /**
     * ESC IS CANCEL, which B113.1 marks verify-in-lift. A modal with no
     * keyboard way out is a trap, and Cancel is the safe direction for Esc
     * to mean on a destructive dialog.
     */
    it("closes on Esc without writing", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      expect(dialog()).toBeTruthy()

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
      })

      expect(dialog()).toBeNull()
      expect(fieldRemoved).not.toHaveBeenCalled()
    })

    /**
     * THE OVERLAY DOES NOTHING (B46 — only the close control closes). On a
     * destructive dialog a stray click outside must not count as an answer,
     * even the safe one.
     */
    it("ignores a click on the overlay", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      const overlay = dialog()?.parentElement as HTMLElement

      await act(async () => overlay.click())

      expect(dialog()).toBeTruthy()
      expect(fieldRemoved).not.toHaveBeenCalled()
    })

    /**
     * THE DIALOG'S SEMANTICS, AND THEY ARE RULED (B113.1): "a
     * role=\"alertdialog\" with aria-modal, labelled by its title and
     * described by its body."
     *
     * THE RELATIONSHIPS ARE FOLLOWED, not just read. Asserting the
     * attributes exist passes for a dangling id that resolves to nothing,
     * which is the same for a screen reader as not having set it — so each
     * one is dereferenced and its text compared.
     */
    it("announces itself as a modal alert, labelled and described", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      const open_ = dialog() as HTMLElement

      expect(open_.getAttribute("role")).toBe("alertdialog")
      expect(open_.getAttribute("aria-modal")).toBe("true")

      const labelledBy = open_.getAttribute("aria-labelledby") ?? ""
      const describedBy = open_.getAttribute("aria-describedby") ?? ""

      expect(host.querySelector(`#${labelledBy}`)?.textContent).toBe(
        "Delete “Full name”?"
      )
      expect(host.querySelector(`#${describedBy}`)?.textContent).toBe(
        "Answers already submitted keep it."
      )
    })

    /**
     * THE FOCUS IS TRAPPED (B113.2 §3): Tab cycles Cancel → verb → Cancel and
     * Shift+Tab reverses, so a keyboard user cannot tab out of a modal into
     * the page it is covering.
     *
     * THE SECOND HALF IS THE ONE THAT DISCRIMINATES. Asserting focus moves
     * passes for a dialog that simply lets Tab through to the page; asserting
     * it comes BACK to Cancel is what proves the cycle closed.
     */
    it("keeps Tab inside the dialog", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      const tab = (shift = false) =>
        act(async () => {
          window.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Tab",
              shiftKey: shift,
              bubbles: true,
            })
          )
        })

      expect(document.activeElement?.textContent?.trim()).toBe("Cancel")

      await tab()

      expect(document.activeElement?.textContent?.trim()).toBe("Delete")

      await tab()

      expect(document.activeElement?.textContent?.trim()).toBe("Cancel")

      /* Shift+Tab is the same move in a two-control cycle. */
      await tab(true)

      expect(document.activeElement?.textContent?.trim()).toBe("Delete")
    })

    /**
     * AND IT COMES BACK TO THE CONTROL THAT OPENED IT (B113.2 §3), which is
     * what makes Cancel a real escape rather than a dead end — the registrar
     * is back on Delete, able to press it again or tab onward.
     */
    it("returns focus to the opener when it closes", async () => {
      withRow([field()])
      await open()
      await pickField()

      const opener = button("Delete")

      await act(async () => opener?.click())

      expect(document.activeElement).not.toBe(opener)

      await answer("Cancel")

      expect(document.activeElement).toBe(opener)
    })

    /** Focus lands on Cancel, so Enter on arrival deletes nothing. */
    it("puts focus on Cancel rather than the verb", async () => {
      withRow([field()])
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())

      expect(document.activeElement?.textContent?.trim()).toBe("Cancel")
    })

    it("deletes, says which field, and clears the panel", async () => {
      withRow([field()])
      fieldRemoved.mockImplementation(
        (_vars: unknown, opts: { onSuccess?: () => void }) => opts.onSuccess?.()
      )

      const toast = await sonnerToast()

      toast.success.mockClear()
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())
      await answer("Delete")

      expect(fieldRemoved).toHaveBeenCalledWith(
        { fieldId: 11 },
        expect.anything()
      )
      expect(toast.success).toHaveBeenCalledWith("“Full name” deleted.")
      expect(host.textContent).toContain("Click a field to edit it.")
    })

    /**
     * THE DELETE TOAST CARRIES NO UNDO, and this is the only test that can
     * see it — an Undo on a sonner toast is the `action` option passed BESIDE
     * the text, so a string assertion on the message is blind to it. This is
     * the same arity guard the step removal carries, for a strictly stronger
     * reason: a field delete also wipes the conditionals of every field that
     * depended on it, and no route can put those back.
     */
    it("offers no Undo on the delete toast", async () => {
      withRow([field()])
      fieldRemoved.mockImplementation(
        (_vars: unknown, opts: { onSuccess?: () => void }) => opts.onSuccess?.()
      )

      const toast = await sonnerToast()

      toast.success.mockClear()
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())
      await answer("Delete")

      expect(toast.success).toHaveBeenCalledTimes(1)
      expect(toast.success.mock.calls[0]).toHaveLength(1)
    })

    it("offers no Undo on the duplicate toast either", async () => {
      withRow([field()])
      fieldDuplicated.mockImplementation(
        (_vars: unknown, opts: { onSuccess?: (a: unknown) => void }) =>
          opts.onSuccess?.({
            draft: { slug: "kasu", short: "KASU", steps: [] },
            checklist: {
              blocks: [],
              warns: [],
              informs: [],
              canPublish: true,
            },
          })
      )

      const toast = await sonnerToast()

      toast.success.mockClear()
      await open()
      await pickField()

      await act(async () => button("Duplicate")?.click())

      expect(toast.success.mock.calls[0]).toHaveLength(1)
    })

    it("hides Delete on a locked field but keeps Duplicate", async () => {
      withRow([field({ locked: "matric", lockedBadge: "LOCKED" })])
      await open()
      await pickField()

      expect(button("Delete")).toBeUndefined()
      expect(button("Duplicate")).toBeTruthy()
    })

    /*
     * THE CONSENT CASE IS NOT MOUNT-TESTABLE, and asserting it here would be
     * worse than leaving it out. The screen selects a field only out of
     * `selected.fields`, and consent is carried on `draft.consent` and never
     * in `steps` — so no press can open the panel on it, and a test that
     * mounts without selecting anything finds no Duplicate button whether
     * the gate works or not. `showsFieldFooter` is covered directly in
     * field-actions.test.ts, where the field can be handed in.
     */
    it("draws a refusal under the row", async () => {
      withRow([field()])
      fieldRemoved.mockImplementation(
        (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
          opts.onError?.({
            status: 422,
            data: {
              error: {
                code: "LOCKED_FIELD_CANNOT_BE_REMOVED",
                fieldId: 11,
                lockedField: "matric",
              },
            },
          })
      )
      await open()
      await pickField()

      await act(async () => button("Delete")?.click())
      await answer("Delete")

      const alert = host.querySelector("[role='alert']") as HTMLElement

      expect(alert.textContent).toBe(
        "Full name is required on every form, so it can't be removed."
      )
      /*
       * INSIDE THE FOOTER ROW ITSELF. The sentence reads the same wherever
       * it is filed, so text alone cannot tell a refusal drawn under the
       * right control from one drawn at the top of the panel — and neither
       * can walking UP from the alert, because two levels up is the whole
       * column either way. Containment from the footer down is the only
       * form of this assertion that fails when the refusal moves.
       */
      expect(inFooter(alert)).toBe(true)
    })

    it("draws a refused duplicate under the row too", async () => {
      withRow([field()])
      fieldDuplicated.mockImplementation(
        (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
          opts.onError?.({
            status: 422,
            data: {
              error: { code: "CONSENT_CANNOT_BE_DUPLICATED", fieldId: 11 },
            },
          })
      )
      await open()
      await pickField()

      await act(async () => button("Duplicate")?.click())

      const alert = host.querySelector("[role='alert']") as HTMLElement

      /* No drawn sentence for this code, so the catch-all — but it must be
       * drawn in the right place. */
      expect(alert.textContent).toBe("That change didn't save. Try again.")
      expect(inFooter(alert)).toBe(true)
    })

    it("gives a reader the row, disabled", async () => {
      withRow([field()])
      await act(async () => {
        root.render(<RegistrationFormScreen mayWrite={false} />)
      })

      const row = Array.from(host.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Full name")
      ) as HTMLButtonElement

      await act(async () => row.click())

      expect(
        (byLabel("The step this field is on") as HTMLSelectElement).disabled
      ).toBe(true)
      expect(button("Duplicate")?.disabled).toBe(true)
      expect(button("Delete")?.disabled).toBe(true)
    })
  })

  describe("a refused change", () => {
    /**
     * THE SENTENCE GOES UNDER THE CONTROL THAT WAS CHANGED, and that control
     * goes back to its saved value (B110). Both halves need asserting
     * separately: a panel that showed the sentence but kept the rejected text
     * would leave the registrar looking at a value the server does not hold.
     *
     * TWO CONTROLS ARE DRAFTED IN EVERY FIXTURE HERE — the question box and
     * the placeholder — so "under the control that was changed" is a claim a
     * test can fail. A panel with one box cannot distinguish "under the right
     * one" from "anywhere".
     */
    const refuse = (code: string, operands: Record<string, unknown> = {}) => {
      fieldUpdated.mockImplementation(
        (
          _vars: unknown,
          opts: { onError?: (e: unknown) => void; onSuccess?: () => void }
        ) =>
          opts.onError?.({
            status: 422,
            data: { error: { code, ...operands } },
          })
      )
    }

    const accept = () => {
      fieldUpdated.mockImplementation(
        (
          _vars: unknown,
          opts: { onError?: (e: unknown) => void; onSuccess?: () => void }
        ) => opts.onSuccess?.()
      )
    }

    const alerts = () =>
      Array.from(host.querySelectorAll("[role='alert']")).map(
        (node) => node.textContent
      )

    it("draws the sentence and puts the box back", async () => {
      refuse("LOCKED_FIELD_CANNOT_BE_OPTIONAL", { fieldId: 11 })
      withField(field({ locked: "matric", lockedBadge: "LOCKED" }))
      await open()
      await pickField()

      const box = byLabel("Question") as HTMLTextAreaElement

      await type(box, "Admission number")
      await blur(box)

      expect(alerts()).toEqual([
        "Full name is required on every KASU form, so it can't be made optional.",
      ])
      expect(box.value).toBe("Full name")
    })

    it("draws it under the control that was changed and not another", async () => {
      refuse("ATTRIBUTE_NOT_ON_THIS_TYPE", {
        fieldId: 11,
        attribute: "placeholder",
        type: "select",
      })
      withField(field())
      await open()
      await pickField()

      const box = byLabel("Placeholder") as HTMLInputElement

      await type(box, "e.g. Ada")
      await blur(box)

      const said = "A dropdown field doesn't have that setting."
      const alert = host.querySelector("[role='alert']") as HTMLElement

      expect(alert.textContent).toBe(said)
      /* The alert sits after the placeholder input, not after the question
       * textarea — the two are siblings in the panel. */
      expect(alert.previousElementSibling).toBe(box)
      expect(alerts()).toEqual([said])
    })

    it("clears the sentence once a change goes through", async () => {
      refuse("LOCKED_FIELD_CANNOT_BE_OPTIONAL", { fieldId: 11 })
      withField(field())
      await open()
      await pickField()

      const box = byLabel("Question") as HTMLTextAreaElement

      await type(box, "Something")
      await blur(box)

      expect(alerts()).toHaveLength(1)

      accept()

      const help = byLabel("Help text") as HTMLTextAreaElement

      await type(help, "Shown under it")
      await blur(help)

      expect(alerts()).toEqual([])
    })

    it("falls back to one generic line on a code it has no sentence for", async () => {
      refuse("CONDITION_SOURCE_UNSUPPORTED", { fieldId: 11 })
      withField(field())
      await open()
      await pickField()

      const box = byLabel("Question") as HTMLTextAreaElement

      await type(box, "Something")
      await blur(box)

      expect(alerts()).toEqual(["That change didn't save. Try again."])
    })

    it("names the type from a validation 422, which carries no code", async () => {
      fieldUpdated.mockImplementation(
        (_vars: unknown, opts: { onError?: (e: unknown) => void }) =>
          opts.onError?.({
            status: 422,
            data: { message: "invalid", errors: { maxMB: ["bad"] } },
          })
      )
      withField(field({ type: "file", accept: ["PDF"], maxMB: 2 }), [
        paletteRow({
          type: "file",
          takesFileRules: true,
          takesLengthBounds: false,
          takesPlaceholder: false,
        }),
      ])
      await open()
      await pickField()

      const chip = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "10 MB"
      ) as HTMLButtonElement

      await act(async () => chip.click())

      expect(alerts()).toEqual(["Choose 1, 2, 5 or 10 MB."])

      /*
       * UNDER THE SIZE CHIPS AND NOT UNDER THE FILE-TYPE CHIPS. The panel
       * draws two chip rows, so filing this refusal against the wrong one
       * puts the sentence under the wrong heading while the text stays
       * identical — which an assertion on the text alone cannot see.
       */
      const alert = host.querySelector("[role='alert']") as HTMLElement

      expect(alert.previousElementSibling?.contains(chip)).toBe(true)
    })

    it("leaves a toggle alone, which already shows the saved state", async () => {
      refuse("LOCKED_FIELD_CANNOT_BE_OPTIONAL", { fieldId: 11 })
      withField(field({ required: true }))
      await open()
      await pickField()

      const toggle = byLabel("Required") as HTMLButtonElement

      await act(async () => toggle.click())

      expect(alerts()).toEqual([
        "Full name is required on every KASU form, so it can't be made optional.",
      ])
      /* Never turned off locally, so there is nothing to put back. */
      expect(toggle.getAttribute("aria-checked")).toBe("true")
    })
  })

  describe("a minimum above its maximum", () => {
    const alerts = () =>
      Array.from(host.querySelectorAll("[role='alert']")).map(
        (node) => node.textContent
      )

    it("says no answer can pass, and still saves", async () => {
      withField(field({ minLength: 3, maxLength: 9 }))
      await open()
      await pickField()

      const min = byLabel("Minimum") as HTMLInputElement

      await type(min, "20")

      expect(host.textContent).toContain(
        "The minimum is above the maximum, so no answer can pass."
      )

      await blur(min)

      /* B110 §2: "It saves anyway, because a half-typed pair is a normal
       * state." */
      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { minLength: 20 } },
        expect.anything()
      )
      /* And it is not a refusal, so no alert is drawn for it. */
      expect(alerts()).toEqual([])
    })

    it("says nothing while only one bound is typed", async () => {
      withField(field({ minLength: null, maxLength: null }))
      await open()
      await pickField()

      await type(byLabel("Minimum") as HTMLElement, "20")

      expect(host.textContent).not.toContain("no answer can pass")
    })

    it("says nothing once the maximum is raised above it", async () => {
      withField(field({ minLength: 20, maxLength: 9 }))
      await open()
      await pickField()

      expect(host.textContent).toContain("no answer can pass")

      await type(byLabel("Maximum") as HTMLElement, "30")

      expect(host.textContent).not.toContain("no answer can pass")
    })

    it("watches the number pair as well as the length pair", async () => {
      withField(field({ type: "number", min: "50", max: "10" }), [
        paletteRow({
          type: "number",
          takesNumberBounds: true,
          takesLengthBounds: false,
        }),
      ])
      await open()
      await pickField()

      expect(host.textContent).toContain("no answer can pass")
    })
  })

  describe("the conditional", () => {
    /**
     * TWO FIELDS, NOT ONE. Every other inspector test mounts a form with the
     * single field it inspects; a conditional needs something ABOVE it, so
     * these mount a dropdown at position 1 and the inspected field at 2.
     *
     * The dropdown's own type carries `canBeConditionSource: true` while the
     * inspected text field's row carries false — the pair that makes the
     * palette filter visible. A fixture where both could be sources would
     * pass whether the filter ran or not.
     */
    const source = {
      id: 9,
      position: 1,
      type: "select",
      label: "Your faculty",
      help: null,
      required: true,
      locked: null,
      lockedBadge: null,
      lockedReason: null,
      optionsPinned: false,
      condition: null,
      options: ["Science", "Arts"],
    }

    const rows = [
      paletteRow(),
      paletteRow({
        type: "select",
        takesOptions: true,
        takesLengthBounds: false,
        canBeConditionSource: true,
      }),
    ]

    const withPair = (f: Record<string, unknown>) => {
      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [source, f],
              },
            ],
          },
          palette: rows,
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
    }

    const toggle = () => byLabel("Only show this field when\u2026")

    const choose = async (el: HTMLElement, value: string) => {
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLSelectElement.prototype,
          "value"
        )?.set

        setter?.call(el, value)
        el.dispatchEvent(new Event("change", { bubbles: true }))
      })
    }

    it("draws the toggle, off, with no selects under it", async () => {
      withPair(field({ position: 2 }))
      await open()
      await pickField()

      expect(toggle()?.getAttribute("aria-checked")).toBe("false")
      expect(byLabel("The field this one depends on")).toBeNull()
      expect(panel()).not.toContain("Only earlier fields can be used.")
    })

    it("is not drawn where the served flag refuses a condition", async () => {
      withPair(field({ position: 2 }))

      const served = mocks.draft()

      mocks.draft.mockReturnValue({
        ...served,
        data: {
          ...served.data,
          /* takesRequired stays true: a gate on the wrong flag still draws. */
          palette: [paletteRow({ takesCondition: false }), rows[1]],
        },
      })
      await open()
      await pickField()

      /*
       * THE PANEL IS OPEN AND THE TOGGLE IS NOT IN IT. Asserting only the
       * absence would hold just as well if the mount had failed outright and
       * nothing at all were drawn.
       */
      expect(byLabel("Question")).not.toBeNull()
      expect(byLabel("Required")).not.toBeNull()
      expect(toggle()).toBeNull()
    })

    it("switches on against the field directly above it", async () => {
      withPair(field({ position: 2 }))
      await open()
      await pickField()

      await act(async () => toggle()?.click())

      expect(fieldUpdated).toHaveBeenCalledWith(
        {
          fieldId: 11,
          patch: { condition: { fieldId: 9, op: "is", value: "" } },
        },
        expect.anything()
      )
    })

    it("refuses when nothing sits above it, and sends nothing", async () => {
      /* The inspected field at position 1, the dropdown below it at 2 — the
       * same two rows, reordered, so only the ordering decides. */
      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [field({ position: 1 }), { ...source, position: 2 }],
              },
            ],
          },
          palette: rows,
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
      await open()
      await pickField()

      const { toast } = (await import("sonner")) as unknown as {
        toast: { error: ReturnType<typeof vi.fn> }
      }

      toast.error.mockClear()

      await act(async () => toggle()?.click())

      expect(fieldUpdated).not.toHaveBeenCalled()
      expect(toast.error).toHaveBeenCalledWith("No earlier field to depend on")
    })

    it("switches off by clearing the condition", async () => {
      withPair(
        field({
          position: 2,
          condition: {
            fieldId: 9,
            fieldLabel: "Your faculty",
            op: "is",
            value: "Science",
          },
        })
      )
      await open()
      await pickField()

      expect(toggle()?.getAttribute("aria-checked")).toBe("true")

      await act(async () => toggle()?.click())

      expect(fieldUpdated).toHaveBeenCalledWith(
        { fieldId: 11, patch: { condition: null } },
        expect.anything()
      )
    })

    it("offers the source's own answers, and the three operators", async () => {
      withPair(
        field({
          position: 2,
          condition: {
            fieldId: 9,
            fieldLabel: "Your faculty",
            op: "is",
            value: "Science",
          },
        })
      )
      await open()
      await pickField()

      const values = byLabel("The answer it depends on") as HTMLSelectElement

      expect(values.tagName).toBe("SELECT")
      expect(
        Array.from(values.options).map((option) => option.textContent)
      ).toEqual(["Choose\u2026", "Science", "Arts"])

      const ops = byLabel("How the answer is compared") as HTMLSelectElement

      expect(Array.from(ops.options).map((option) => option.value)).toEqual([
        "is",
        "not",
        "filled",
      ])
      expect(panel()).toContain("Only earlier fields can be used.")
    })

    it("drops the value when the source changes", async () => {
      /* A second eligible source above, so the select has somewhere to go. */
      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [
                  source,
                  { ...source, id: 10, position: 2, label: "Your mode" },
                  field({
                    position: 3,
                    condition: {
                      fieldId: 9,
                      fieldLabel: "Your faculty",
                      op: "not",
                      value: "Science",
                    },
                  }),
                ],
              },
            ],
          },
          palette: rows,
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
      await open()
      await pickField()

      await choose(
        byLabel("The field this one depends on") as HTMLElement,
        "10"
      )

      /* The operator survives and the value does not. */
      expect(fieldUpdated).toHaveBeenCalledWith(
        {
          fieldId: 11,
          patch: { condition: { fieldId: 10, op: "not", value: "" } },
        },
        expect.anything()
      )
    })

    it("keeps the value when the operator changes", async () => {
      withPair(
        field({
          position: 2,
          condition: {
            fieldId: 9,
            fieldLabel: "Your faculty",
            op: "is",
            value: "Science",
          },
        })
      )
      await open()
      await pickField()

      await choose(byLabel("How the answer is compared") as HTMLElement, "not")

      expect(fieldUpdated).toHaveBeenCalledWith(
        {
          fieldId: 11,
          patch: { condition: { fieldId: 9, op: "not", value: "Science" } },
        },
        expect.anything()
      )
    })

    it("drops the value control for is-answered", async () => {
      withPair(
        field({
          position: 2,
          condition: {
            fieldId: 9,
            fieldLabel: "Your faculty",
            op: "filled",
            value: null,
          },
        })
      )
      await open()
      await pickField()

      /* The source still has a closed answer set — the operator is the only
       * reason the control is gone. */
      expect(byLabel("The answer it depends on")).toBeNull()
      expect(byLabel("How the answer is compared")).not.toBeNull()
    })

    it("draws a text box over a source with no closed answer set", async () => {
      const typed = {
        ...source,
        id: 9,
        type: "text",
        label: "Your matric",
        options: undefined,
      }

      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [
                  typed,
                  field({
                    position: 2,
                    condition: {
                      fieldId: 9,
                      fieldLabel: "Your matric",
                      op: "is",
                      value: "KASU",
                    },
                  }),
                ],
              },
            ],
          },
          /* The text row is a source here, which is what makes the control
           * reachable; its answer set is what makes it a text box. */
          palette: [paletteRow({ canBeConditionSource: true }), rows[1]],
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
      await open()
      await pickField()

      const box = byLabel("The answer it depends on") as HTMLInputElement

      expect(box.tagName).toBe("INPUT")
      expect(box.value).toBe("KASU")
    })

    it("commits a typed value on blur and not on each keystroke", async () => {
      const typed = { ...source, id: 9, type: "text", options: undefined }

      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [
                  typed,
                  field({
                    position: 2,
                    condition: {
                      fieldId: 9,
                      fieldLabel: "Your faculty",
                      op: "is",
                      value: "",
                    },
                  }),
                ],
              },
            ],
          },
          palette: [paletteRow({ canBeConditionSource: true }), rows[1]],
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
      await open()
      await pickField()

      const box = byLabel("The answer it depends on") as HTMLElement

      await type(box, "KASU")

      expect(fieldUpdated).not.toHaveBeenCalled()

      await blur(box)

      expect(fieldUpdated).toHaveBeenCalledWith(
        {
          fieldId: 11,
          patch: { condition: { fieldId: 9, op: "is", value: "KASU" } },
        },
        expect.anything()
      )
    })

    it("keeps naming a source a reorder left below it", async () => {
      /* The condition points UP at nothing: field 9 now sits BELOW the
       * inspected field, which `reassertConditions()` would refuse. The
       * select must still read the condition rather than show a blank. */
      mocks.draft.mockReturnValue({
        data: {
          draft: {
            slug: "kasu",
            steps: [
              {
                id: 1,
                position: 1,
                title: "About you",
                description: null,
                editable: true,
                fields: [
                  field({
                    position: 1,
                    condition: {
                      fieldId: 9,
                      fieldLabel: "Your faculty",
                      op: "is",
                      value: "Science",
                    },
                  }),
                  { ...source, position: 2 },
                ],
              },
            ],
          },
          palette: rows,
          lockedFields: [],
          checklist: { blocks: [], warns: [], informs: [], canPublish: true },
        },
        isPending: false,
        isError: false,
      })
      await open()
      await pickField()

      const sources = byLabel(
        "The field this one depends on"
      ) as HTMLSelectElement

      expect(
        Array.from(sources.options).map((option) => option.textContent)
      ).toEqual(["Your faculty"])
      expect(sources.value).toBe("9")
    })

    it("gives a reader the toggle and the selects disabled", async () => {
      withPair(
        field({
          position: 2,
          condition: {
            fieldId: 9,
            fieldLabel: "Your faculty",
            op: "is",
            value: "Science",
          },
        })
      )
      await act(async () => {
        root.render(<RegistrationFormScreen mayWrite={false} />)
      })

      const row = Array.from(host.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Full name")
      ) as HTMLButtonElement

      await act(async () => row.click())

      expect((toggle() as HTMLButtonElement).disabled).toBe(true)
      expect(
        (byLabel("The field this one depends on") as HTMLSelectElement).disabled
      ).toBe(true)
    })
  })

  it("gives a reader every box disabled and no add control", async () => {
    withField(field({ type: "select", options: ["Science"] }), [
      paletteRow({
        type: "select",
        takesOptions: true,
        takesLengthBounds: false,
      }),
    ])
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })

    const row = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Full name")
    ) as HTMLButtonElement

    await act(async () => row.click())

    expect((byLabel("Question") as HTMLTextAreaElement).disabled).toBe(true)
    expect(host.textContent).not.toContain("+ Add option")
    expect(byLabel("Remove option 1")).toBeNull()
  })
})

/**
 * B155 §2's "Complete enrolment" — A2.
 *
 * ===================================================================
 * WHY A SCREEN TEST AND NOT ONLY THE PURE MODULE'S
 * ===================================================================
 * `complete-enrolment.test.ts` proves the copy, the gates and the rules.
 * None of that proves the panel is MOUNTED, that it is mounted for the right
 * state, or that the body reaching the service carries the keys the
 * controller reads — and the controller reads `entryMode`/`modeOfStudy`
 * where the service it delegates to takes `entry`/`mode`. A near-miss on
 * either comes back as a 422 naming the pick as missing, which in the panel
 * is indistinguishable from a registrar leaving the select empty.
 */
describe("the Complete enrolment panel", () => {
  const PICKS = {
    programmes: [
      {
        id: 11,
        name: "Laddered Programme",
        levels: [
          { id: 1, name: "100 Level" },
          { id: 2, name: "200 Level" },
        ],
      },
      { id: 12, name: "Cohort Programme", levels: [] },
    ],
    entryModes: ["UTME", "Direct entry", "Transfer"],
    modesOfStudy: ["Full-time", "Part-time", "Sandwich", "Distance"],
    genderNeeded: false,
    unavailableProgramme: null,
  }

  const ROW = {
    id: 7,
    reference: "REG-2026-0007",
    name: "Abubakar Amina",
    matric: "KASU/2026/00123",
    programme: "Science · 100 Level · DEGREE",
    submittedAt: "2026-10-22T09:05:00.000000Z",
    status: "COMPLETE",
    feesPaidMinor: 750000,
    feesSettledMinor: 750000,
    feesTotalMinor: 750000,
    enrolment: {
      state: "PROGRAMME_NEEDED",
      studentId: null,
      studentName: null,
      studentMatric: null,
    },
  }

  const detailWith = (state: string, picks: Record<string, unknown>) => ({
    ...detailFor(state),
    data: { ...detailFor(state).data, picks: { ...PICKS, ...picks } },
  })

  const detailFor = (state: string) => ({
    data: {
      id: 7,
      reference: "REG-2026-0007",
      name: "Abubakar Amina",
      matric: "KASU/2026/00123",
      submittedAt: "2026-10-22T09:05:00.000000Z",
      status: "COMPLETE",
      formVersion: 1,
      contractVersion: null,
      invoices: [],
      groups: [],
      enrolment: {
        state,
        studentId: null,
        studentName: null,
        studentMatric: null,
      },
      picks: PICKS,
    },
  })

  const listOf = (state: string) => ({
    data: {
      rows: [{ ...ROW, enrolment: { ...ROW.enrolment, state } }],
      summary: {
        submitted: 1,
        complete: 1,
        awaiting: 0,
        outstandingMinor: 0,
        collectedMinor: 750000,
      },
      counts: { all: 1, wait: 0, done: 1 },
    },
  })

  /**
   * Set a `<select>` through React's own value tracker.
   *
   * A PLAIN `el.value = x` NEVER FIRES `onChange`. React installs a value
   * setter on the element and compares against its tracked value, so an
   * assignment that bypasses the prototype setter looks to React like no
   * change at all — the handler never runs and the assertion fails as if the
   * component ignored the input.
   */
  const choose = async (select: HTMLSelectElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      "value"
    )?.set

    await act(async () => {
      setter?.call(select, value)
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  const openDetail = async (state: string) => {
    mocks.submissions.mockReturnValue(listOf(state))
    mocks.submission.mockReturnValue(detailFor(state))

    withDraft()
    await open()
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    return host.querySelector('[role="dialog"]') as HTMLElement
  }

  const selectById = (id: string) =>
    host.querySelector(`#${id}`) as HTMLSelectElement

  /** This tab's own draft: it reads the short name and the session. */
  const withDraft = () =>
    mocks.draft.mockReturnValue({
      data: {
        draft: {
          slug: "kasu",
          school: "Kaduna State University",
          short: "KASU",
          settings: { session: "2026/2027" },
          steps: [],
          consent: null,
        },
        palette: [],
        lockedFields: [],
        checklist: { blocks: [], warns: [], informs: [], canPublish: true },
      },
      isPending: false,
      isError: false,
    })

  it("is drawn for a registration that needs a programme", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    expect(modal.textContent).toContain("Complete enrolment")
    expect(modal.textContent).toContain("Create student record")
    expect(modal.textContent).toContain("Choose them to create it.")
  })

  it("offers the four selects the server served, and nothing invented", async () => {
    await openDetail("PROGRAMME_NEEDED")

    const entry = Array.from(selectById("ce-entry").options).map((o) => o.value)
    const mode = Array.from(selectById("ce-mode").options).map((o) => o.value)

    // The placeholder plus exactly what `picks` carried. An "Other" here
    // would be B155's withdrawn option reappearing from a hardcoded list.
    expect(entry).toEqual(["", "UTME", "Direct entry", "Transfer"])
    expect(mode).toEqual(["", "Full-time", "Part-time", "Sandwich", "Distance"])
    expect(entry).not.toContain("Other")
  })

  it("fills the Level select only once a laddered programme is chosen", async () => {
    await openDetail("PROGRAMME_NEEDED")

    // Before any programme: the select is drawn but offers only the
    // placeholder. Drawn rather than removed, so the two-column grid holds.
    expect(selectById("ce-level").options).toHaveLength(1)

    await choose(selectById("ce-programme"), "11")

    expect(
      Array.from(selectById("ce-level").options).map((o) => o.textContent)
    ).toEqual(["Choose…", "100 Level", "200 Level"])
  })

  it("empties the Level select for a cohort programme", async () => {
    await openDetail("PROGRAMME_NEEDED")

    await choose(selectById("ce-programme"), "12")

    expect(selectById("ce-level").options).toHaveLength(1)
  })

  it("names what is missing instead of submitting", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(modal.textContent).toContain(
      "Choose the programme, level, entry mode, mode of study."
    )
    expect(enrolmentCompleted).not.toHaveBeenCalled()
  })

  it("sends the controller's own key spellings", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    await choose(selectById("ce-programme"), "11")
    await choose(selectById("ce-level"), "2")
    await choose(selectById("ce-entry"), "Direct entry")
    await choose(selectById("ce-mode"), "Part-time")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(enrolmentCompleted).toHaveBeenCalledTimes(1)
    expect(enrolmentCompleted.mock.calls[0][0]).toEqual({
      id: 7,
      body: {
        programId: 11,
        levelId: 2,
        entryMode: "Direct entry",
        modeOfStudy: "Part-time",
      },
    })
  })

  it("sends a null level for a cohort programme rather than omitting it", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    await choose(selectById("ce-programme"), "12")
    await choose(selectById("ce-entry"), "UTME")
    await choose(selectById("ce-mode"), "Full-time")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(enrolmentCompleted).toHaveBeenCalledTimes(1)
    expect(enrolmentCompleted.mock.calls[0][0].body).toEqual({
      programId: 12,
      levelId: null,
      entryMode: "UTME",
      modeOfStudy: "Full-time",
    })
  })

  it("drops a level the newly chosen programme does not offer", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    await choose(selectById("ce-programme"), "11")
    await choose(selectById("ce-level"), "2")
    await choose(selectById("ce-programme"), "12")
    await choose(selectById("ce-entry"), "UTME")
    await choose(selectById("ce-mode"), "Full-time")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    // `levelFrom()` checks only that a level EXISTS, not that it is on the
    // chosen programme's ladder, so a leftover 2 would have been written and
    // would claim a level this cohort student is not at.
    expect(enrolmentCompleted.mock.calls[0][0].body.levelId).toBeNull()
  })

  it("draws the refusal in its own slot and raises no toast", async () => {
    const { toast } = (await import("sonner")) as unknown as {
      toast: { error: ReturnType<typeof vi.fn> }
    }

    toast.error.mockClear()

    const modal = await openDetail("PROGRAMME_NEEDED")

    enrolmentCompleted.mockImplementation(
      (
        _vars: unknown,
        handlers: { onError?: (error: unknown) => void } | undefined
      ) => {
        handlers?.onError?.({
          status: 422,
          data: { error: { code: "ENROLMENT_NO_ACCOUNT" } },
        })
      }
    )

    await choose(selectById("ce-programme"), "12")
    await choose(selectById("ce-entry"), "UTME")
    await choose(selectById("ce-mode"), "Full-time")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    // INLINE, NOT A TOAST — `:408` is the canvas's error slot and the panel
    // is on screen when the refusal arrives. B157 §7's exact words.
    expect(modal.textContent).toContain(
      "This registration has no account yet. Try again in a minute."
    )
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("is withheld from the go-live test, which reads §0's line instead", async () => {
    const modal = await openDetail("GO_LIVE_TEST")

    expect(modal.textContent).toContain("Go-live test · no student record.")
    expect(modal.textContent).toContain("Complete enrolment isn't offered.")
    // The sentence and the panel must never be on screen together — which
    // the canvas's own `ceOn` does not prevent.
    expect(modal.querySelector("#ce-programme")).toBeNull()
    expect(modal.textContent).not.toContain("Create student record")
  })

  it("reports the student once the repair has landed", async () => {
    const modal = await openDetail("ENROLLED")

    expect(modal.textContent).toContain(
      "✓ Student record created. They now appear on Students, tagged " +
        "“Registered · REG-2026-0007”."
    )
    expect(modal.querySelector("#ce-programme")).toBeNull()
  })

  it("draws no Gender select when the server resolved it", async () => {
    await openDetail("PROGRAMME_NEEDED")

    expect(host.querySelector("#ce-gender")).toBeNull()
  })

  it("draws a fifth Gender select when the server could not", async () => {
    // B168 §5. The two values are the drawn labels, not the stored members
    // — `genderWord()` folds "Female" onto FEMALE.
    mocks.submissions.mockReturnValue(listOf("PROGRAMME_NEEDED"))
    mocks.submission.mockReturnValue(
      detailWith("PROGRAMME_NEEDED", { genderNeeded: true })
    )

    withDraft()
    await open()
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    expect(
      Array.from(selectById("ce-gender").options).map((o) => o.value)
    ).toEqual(["", "Female", "Male"])
  })

  it("sends the gender only when it was asked for", async () => {
    mocks.submissions.mockReturnValue(listOf("PROGRAMME_NEEDED"))
    mocks.submission.mockReturnValue(
      detailWith("PROGRAMME_NEEDED", { genderNeeded: true })
    )

    withDraft()
    await open()
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    await choose(selectById("ce-programme"), "12")
    await choose(selectById("ce-entry"), "UTME")
    await choose(selectById("ce-mode"), "Full-time")
    await choose(selectById("ce-gender"), "Female")

    const modal = host.querySelector('[role="dialog"]') as HTMLElement
    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(enrolmentCompleted.mock.calls[0][0].body.gender).toBe("Female")
  })

  it("omits the gender key entirely when it was not asked for", async () => {
    // `genderFrom()` reads a sent pick BEFORE the submission's own answer, so
    // a stale non-empty value would override the answer the student gave.
    const modal = await openDetail("PROGRAMME_NEEDED")

    await choose(selectById("ce-programme"), "12")
    await choose(selectById("ce-entry"), "UTME")
    await choose(selectById("ce-mode"), "Full-time")

    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(enrolmentCompleted.mock.calls[0][0].body).not.toHaveProperty(
      "gender"
    )
  })

  it("says so when the registration's programme has since closed", async () => {
    // B168 §6, drawn ABOVE the selects — it is about the registration, not
    // about the field.
    mocks.submissions.mockReturnValue(listOf("PROGRAMME_NEEDED"))
    mocks.submission.mockReturnValue(
      detailWith("PROGRAMME_NEEDED", {
        unavailableProgramme: {
          name: "B.Sc. Computer Science",
          state: "CLOSED",
        },
      })
    )

    withDraft()
    await open()
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    const modal = host.querySelector('[role="dialog"]') as HTMLElement

    expect(modal.textContent).toContain(
      "B.Sc. Computer Science is closed. Reopen it in Programmes to " +
        "complete this enrolment, or choose another open programme."
    )
  })

  it("says nothing about a programme that is still open", async () => {
    const modal = await openDetail("PROGRAMME_NEEDED")

    expect(modal.textContent).not.toContain("is closed.")
  })

  it("offers no repair to a role that cannot write", async () => {
    mocks.submissions.mockReturnValue(listOf("PROGRAMME_NEEDED"))
    mocks.submission.mockReturnValue(detailFor("PROGRAMME_NEEDED"))

    withDraft()
    await act(async () => {
      root.render(<RegistrationFormScreen mayWrite={false} />)
    })
    await press("Submissions")

    const row = Array.from(host.querySelectorAll("button")).find((each) =>
      each.textContent?.includes("REG-2026-0007")
    ) as HTMLButtonElement

    await act(async () => row.click())

    const modal = host.querySelector('[role="dialog"]') as HTMLElement
    const button = Array.from(modal.querySelectorAll("button")).find(
      (each) => each.textContent === "Create student record"
    ) as HTMLButtonElement

    expect(button.disabled).toBe(true)

    await act(async () => button.click())

    expect(enrolmentCompleted).not.toHaveBeenCalled()
  })
})
