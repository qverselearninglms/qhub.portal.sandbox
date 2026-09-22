import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The certificate is downloaded from the endpoint that records the download.
 *
 * The canvas draws "Download" beside "Close" (MI:4516) and the shipped modal
 * had a "Print" calling window.print() — which is neither the drawn label nor
 * an audited act. Product rule 5 (README 1453) says every generation,
 * download, export and preview is written to the audit log, and a print of the
 * screen leaves nothing behind. These pin the button to the endpoint, the
 * saved file to the name the endpoint gives it, and the facts grid to the
 * stamps the drawn document prints beside the names (MI:4506-4507).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import {
  ErasureCertificate,
  certificateFileName,
  certificatePath,
  downloadCertificate,
} from "@/modules/institutions/drawer/ErasureCertificate"

const CERTIFICATE: Record<string, unknown> = {
  reference: "OFF-2026-141",
  institution: "Ridgemont Polytechnic",
  requestedBy: "A. Rivera",
  approvedBy: "M. Dlamini",
  erasedBy: "A. Rivera",
  erasedAt: "2026-08-26T09:18:00.000Z",
  exportDeliveredAt: "2026-08-26T09:11:00.000Z",
  recordsDestroyed: { students: 4182, enrolments: 19204 },
}

function render(over: Partial<Record<string, unknown>> = {}) {
  return renderToStaticMarkup(
    createElement(ErasureCertificate, {
      certificate: { ...CERTIFICATE, ...over },
      offboardingId: 41,
      requestedAt: "2026-08-26T08:58:00.000Z",
      approvedAt: "2026-08-26T09:04:00.000Z",
      onClose: () => {},
    })
  )
}

describe("downloading the certificate", () => {
  const anchor = { href: "", download: "", click: vi.fn() }
  const objectUrl = vi.fn(() => "blob:certificate")
  const revoke = vi.fn()
  const realCreate = URL.createObjectURL
  const realRevoke = URL.revokeObjectURL

  beforeEach(() => {
    get.mockReset()
    anchor.href = ""
    anchor.download = ""
    anchor.click.mockReset()
    objectUrl.mockClear()
    revoke.mockClear()

    URL.createObjectURL = objectUrl as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = revoke
    vi.stubGlobal("document", { createElement: () => anchor })
  })

  afterEach(() => {
    URL.createObjectURL = realCreate
    URL.revokeObjectURL = realRevoke
    vi.unstubAllGlobals()
  })

  it("asks the endpoint that writes the audit row, not the print dialog", async () => {
    const blob = { size: 1 } as unknown as Blob
    get.mockResolvedValue(blob)

    await downloadCertificate(41, CERTIFICATE)

    expect(get).toHaveBeenCalledWith("/platform/offboardings/41/certificate", {
      access_token: true,
      responseType: "blob",
    })
    // Fetched rather than linked: the route is behind auth:platform, so the
    // bytes have to come back through the client that carries the token.
    expect(objectUrl).toHaveBeenCalledWith(blob)
    expect(anchor.click).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith("blob:certificate")
  })

  it("saves it under the name the endpoint gives it", async () => {
    get.mockResolvedValue({ size: 1 } as unknown as Blob)

    await downloadCertificate(41, CERTIFICATE)

    expect(anchor.download).toBe("OFF-2026-141.html")
  })

  it("lets a refusal through, and saves nothing on the way", async () => {
    // The modal only opens once the offboarding carries a certificate, so this
    // 409 is unreachable from the drawn flow; it is here because the failure
    // has to reach the modal's catch to be said out loud at all.
    get.mockRejectedValue({
      status: 409,
      data: {
        message:
          "There is no certificate for this offboarding yet — one is written when the institution is erased.",
      },
    })

    await expect(downloadCertificate(41, CERTIFICATE)).rejects.toBeTruthy()

    expect(objectUrl).not.toHaveBeenCalled()
    expect(anchor.click).not.toHaveBeenCalled()
  })
})

describe("the path and the file name", () => {
  it("is the offboarding's own certificate", () => {
    expect(certificatePath(41)).toBe("/platform/offboardings/41/certificate")
  })

  it("narrows the reference the way the endpoint narrows it", () => {
    expect(certificateFileName({ reference: "OFF-2026-141" })).toBe(
      "OFF-2026-141.html"
    )
    expect(certificateFileName({ reference: 'a"b/c' })).toBe("abc.html")
  })

  it("falls back rather than naming a file after an em dash", () => {
    expect(certificateFileName({})).toBe("certificate.html")
    expect(certificateFileName({ reference: "—" })).toBe("certificate.html")
  })
})

describe("the certificate on screen", () => {
  it("offers Download, and no longer prints the screen", () => {
    const markup = render()

    expect(markup).toContain("Download")
    expect(markup).not.toContain("Print")
  })

  it("prints who asked and who approved with their stamps", () => {
    const markup = render()

    expect(markup).toContain("A. Rivera · 26 Aug 2026 · 09:58")
    expect(markup).toContain("M. Dlamini · 26 Aug 2026 · 10:04")
  })

  it("reads an unmeasured stamp as an em dash beside the name", () => {
    const markup = renderToStaticMarkup(
      createElement(ErasureCertificate, {
        certificate: CERTIFICATE,
        offboardingId: 41,
        requestedAt: null,
        approvedAt: null,
        onClose: () => {},
      })
    )

    expect(markup).toContain("A. Rivera · —")
    expect(markup).toContain("M. Dlamini · —")
  })
})
