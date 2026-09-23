// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  navCounts: vi.fn(),
  library: vi.fn(),
}))

// The three queries behind the page, so it renders one fixed answer rather
// than a fetch. Their keys, params and placeholders are proved in
// MediaLibrary.test.ts; the screen they feed is what is under test here.
vi.mock("@/modules/platform-nav/use-nav-counts", () => ({
  useNavCounts: () => ({ data: mocks.navCounts() }),
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitutions: () => ({ data: { data: [] } }),
}))

vi.mock("@/modules/platform-media/hooks/use-media", () => ({
  useMediaLibrary: () => mocks.library(),
  useMediaUpload: () => ({ isPending: false, mutate: vi.fn() }),
}))

import {
  countLabel,
  MediaLibrary,
} from "@/modules/platform-media/components/MediaLibrary"
import { NO_OBJECT_STORAGE } from "@/modules/platform-media/components/UploadMediaDialog"
import type { MediaItem, MediaList } from "@/modules/platform-media/types"

/**
 * The console media library, mounted, on both of its shapes.
 *
 * storage-off.test.ts proves ruling 27 (README:1515-1518) by reading this
 * file's source for `<StorageOffPlacard />` and for the branch above it. That
 * catches a deletion, but it cannot answer the question the ruling is actually
 * about: with the estate's storage off, does an operator see a page that
 * explains itself, or a page short one section? A regex over source is green
 * either way — including on a page that throws on mount. So this suite mounts
 * the library on both answers to the flag and reads what is on screen.
 *
 * The ruling's point is show-and-explain over D-42's hide: the heading stays,
 * the upload control is withheld rather than removed, and the reason is on the
 * page in the ruling's own words.
 */

const stats = {
  videos: 12,
  videosThisWeek: 3,
  storageBytes: 4 * 1024 ** 3,
  processing: 0,
  institutionsCovered: 2,
  estateWide: 1,
}

const item: MediaItem = {
  id: 1,
  title: "Thermodynamics, lecture 3",
  kind: "VIDEO",
  status: "READY",
  institutionId: 7,
  institution: "Qverse Academy",
  estateWide: false,
  levels: ["YEAR_2"],
  levelLabels: ["Year 2"],
  course: "PHY 204",
  tutor: "Dr A. Okafor",
  bytes: 940 * 1024 ** 2,
  durationSeconds: 3120,
  failedReason: null,
  uploadedBy: "ops@qhub.io",
  readyAt: "2026-09-01T09:00:00Z",
  createdAt: "2026-09-01T08:00:00Z",
}

const LIST: MediaList = {
  data: [item],
  meta: { total: 1, perPage: 8, currentPage: 1, lastPage: 1, stats },
}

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

/** The innermost element whose own trimmed text is exactly `text`. */
const byText = (text: string): HTMLElement | null =>
  Array.from(host.querySelectorAll<HTMLElement>("*")).findLast(
    (el) => el.textContent?.trim() === text
  ) ?? null

const uploadButton = () =>
  Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === "Upload media"
  ) ?? null

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  mocks.navCounts.mockReturnValue({ mediaStorageConfigured: true })
  mocks.library.mockReturnValue({
    data: LIST,
    isPending: false,
    isPlaceholderData: false,
  })
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the media library with a shelf behind it", () => {
  it("draws its heading, its stat strip and the page's rows", async () => {
    await mount(<MediaLibrary />)

    expect(byText("Media library")).not.toBeNull()
    expect(byText("Videos in the library")).not.toBeNull()
    expect(byText("Storage used")).not.toBeNull()
    expect(byText(countLabel(1, 1))).not.toBeNull()
    expect(host.textContent).toContain(item.title)
  })

  it("arms the upload control and says nothing about storage", async () => {
    await mount(<MediaLibrary />)

    const upload = uploadButton()

    expect(upload).not.toBeNull()
    expect(upload?.disabled).toBe(false)
    expect(host.textContent).not.toContain(NO_OBJECT_STORAGE)
  })
})

describe("the media library with no object storage (ruling 27)", () => {
  beforeEach(() => {
    mocks.navCounts.mockReturnValue({ mediaStorageConfigured: false })
  })

  it("keeps the heading and stands the placard where the shelf would be", async () => {
    await mount(<MediaLibrary />)

    expect(byText("Media library")).not.toBeNull()
    expect(byText(NO_OBJECT_STORAGE)).not.toBeNull()

    // Four zeroes would describe a library that exists and is empty, which is
    // a different fact from one that was never provisioned.
    expect(host.textContent).not.toContain("Videos in the library")
    expect(host.textContent).not.toContain(countLabel(1, 1))
    expect(host.textContent).not.toContain(item.title)
  })

  it("withholds the upload control rather than removing it (over D-42)", async () => {
    await mount(<MediaLibrary />)

    const upload = uploadButton()

    // Present — that is the whole of the ruling. Hidden told an operator
    // nothing, and left missing infrastructure looking like a missing
    // permission.
    expect(upload).not.toBeNull()
    expect(upload?.disabled).toBe(true)
    expect(upload?.style.cursor).toBe("default")
  })

  it("carries the reason in the ruling's words, on the page", async () => {
    await mount(<MediaLibrary />)

    // Twice over: once as the caption under the withheld control, once on the
    // placard standing in for the shelf.
    const said = Array.from(host.querySelectorAll<HTMLElement>("*")).filter(
      (el) => el.textContent?.trim() === NO_OBJECT_STORAGE
    )

    expect(said.length).toBeGreaterThanOrEqual(2)
  })

  it("leaves nothing on screen that offers an upload it cannot take", async () => {
    await mount(<MediaLibrary />)

    expect(host.querySelector('input[type="file"]')).toBeNull()

    for (const button of Array.from(host.querySelectorAll("button"))) {
      expect(button.disabled).toBe(true)
    }
  })
})
