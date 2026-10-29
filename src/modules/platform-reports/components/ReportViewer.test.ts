import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

/**
 * The report viewer, against the draft (MI:4359-4410, 6143).
 *
 * There is no JSX runner in this repo (vitest.config.ts), so the drawer's
 * three moving parts are exported and exercised directly — the exit delay,
 * the download, and the meta line — and a second suite reads the view's own
 * source to check it still hands them its state and draws the drawn strings.
 */
const { download, error } = vi.hoisted(() => ({
  download: vi.fn(),
  error: vi.fn(),
}))

vi.mock("@/modules/platform-reports/services/platform-reports.service", () => ({
  platformReportKeys: {
    all: ["platform", "reports"],
    templates: () => ["platform", "reports", "templates"],
    runs: () => ["platform", "reports", "runs"],
    schedules: () => ["platform", "reports", "schedules"],
  },
  platformReportsService: { download },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error } }))
// Hands each hook its own options back, so nothing needs a React tree.
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

import {
  VIEWER_EXIT_MS,
  downloadRun,
  scheduleClose,
  viewerMeta,
} from "@/modules/platform-reports/components/ReportViewer"

const RUN = {
  id: 41,
  reference: "RPT-2026-0041",
  template: "Ticket SLA performance",
  scope: "All institutions",
  periodStart: "2026-08-01T00:00:00+01:00",
  periodEnd: "2026-08-25T23:59:59+01:00",
  requestedBy: "A. Rivera",
  format: "HTML" as const,
}

afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe("closing the drawer", () => {
  it("hides at once but holds the unmount for the whole exit", () => {
    vi.useFakeTimers()
    const hide = vi.fn()
    const onClose = vi.fn()

    scheduleClose(hide, onClose)

    // The slide-out starts on the click; the parent still holds the panel.
    expect(hide).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()

    vi.advanceTimersByTime(VIEWER_EXIT_MS - 1)
    expect(onClose).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("waits exactly as long as the drawn transition", () => {
    // MI:4359 transitions the transform over .26s; MI:6143 unmounts at 260ms.
    expect(VIEWER_EXIT_MS).toBe(260)
  })

  it("can be cancelled, so a drawer taken down early never calls back", () => {
    vi.useFakeTimers()
    const onClose = vi.fn()

    clearTimeout(scheduleClose(vi.fn(), onClose))
    vi.advanceTimersByTime(VIEWER_EXIT_MS * 4)

    expect(onClose).not.toHaveBeenCalled()
  })
})

describe("the header's Download", () => {
  it("asks the audited service for the artefact, not for a link", async () => {
    await downloadRun(RUN)

    expect(download).toHaveBeenCalledTimes(1)
    expect(download).toHaveBeenCalledWith(RUN)
  })

  it("says so when the file cannot be fetched, rather than failing silently", async () => {
    download.mockRejectedValueOnce(new Error("network"))

    await expect(downloadRun(RUN)).resolves.toBeUndefined()

    /*
     * B144 §A1's READ arm. `new Error("network")` is not one of the axios
     * codes and carries no status, so it is a failure rather than a dropped
     * connection — "This didn't load. Try again." and not the connection
     * sentence, which this asserts by naming the exact words.
     */
    expect(error).toHaveBeenCalledWith("This didn't load. Try again.")
  })
})

describe("the meta line", () => {
  it("reads as the draft writes it (MI:6143)", () => {
    expect(viewerMeta(RUN)).toBe(
      "Ticket SLA performance · All institutions · 1–25 Aug · requested by A. Rivera · HTML"
    )
  })

  it("falls back the way the row behind it falls back", () => {
    expect(
      viewerMeta({
        ...RUN,
        scope: null,
        requestedBy: null,
        periodStart: null,
        periodEnd: null,
      })
    ).toBe(
      "Ticket SLA performance · All institutions · — · requested by — · HTML"
    )
  })

  it("is empty while the run is still loading", () => {
    expect(viewerMeta(undefined)).toBe("")
  })
})

describe("the drawer's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/components/ReportViewer.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const flat = code.replace(/\s+/g, " ")

  it("mounts off the edge and slides in on the drawn curve (MI:4359)", () => {
    expect(flat).toContain(
      'transform: shown ? "translateX(0)" : "translateX(105%)"'
    )
    expect(flat).toContain(
      'transition: "transform .26s cubic-bezier(.32,.72,.28,1)"'
    )
    expect(code).toMatch(/requestAnimationFrame\(\(\) => setShown\(true\)\)/)
  })

  it("routes every dismissal through the delayed close", () => {
    expect(flat).toContain("onClick={close}")
    expect(code).toMatch(
      /leaving\.current = scheduleClose\(\(\) => setShown\(false\), onClose\)/
    )
    // The raw prop is never wired to a control — that would skip the exit.
    expect(flat).not.toContain("onClick={onClose}")
  })

  it("draws the three header controls the draft draws (MI:4366-4368)", () => {
    expect(flat).toContain("onClick={() => void downloadRun(data)}")
    expect(flat).toContain("> Download </button>")
    expect(flat).toContain('{rerun.isPending ? "Re-running…" : "Re-run now"}')
    expect(flat).toContain("> ✕ </button>")
  })

  it("prints the footer the draft prints (MI:4410)", () => {
    expect(flat).toContain(
      "This preview renders the HTML artefact itself — what you download is exactly this (XLSX/CSV runs carry the same tables as data). Opening it was logged."
    )
  })

  it("keeps the meta line out of the mono face (MI:6143)", () => {
    expect(code).not.toContain("qhub-mono")
  })
})
