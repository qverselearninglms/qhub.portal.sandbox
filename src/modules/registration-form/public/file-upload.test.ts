import { describe, expect, it } from "vitest"

import type { RenderableField } from "@/modules/registration-form/components/field-renderer"
import {
  FILE_FORM_CAP_MB,
  MAX_IMAGE_PIXELS,
  UPLOADED_EARLIER,
  fileExtension,
  fileMetaLine,
  fileRefusal,
  fileSizeLabel,
  imageRefusal,
  otherFileBytes,
  registryOnlyLine,
  uploadedWhenLabel,
} from "@/modules/registration-form/public/file-upload"

/**
 * THE APPLICANT'S FILE UPLOAD, CHECKED.
 *
 * Every sentence here is the drawn one from `Registration Form.dc.html`, so
 * these assertions are on the copy as much as the arithmetic: a file refused
 * in words the school did not write is a different refusal.
 */

const MB = 1048576

const photo = (over: Partial<RenderableField> = {}) =>
  ({
    accept: ["JPG", "PNG"],
    maxMB: 1,
    ...over,
  }) as Pick<RenderableField, "accept" | "maxMB">

describe("fileSizeLabel", () => {
  it.each([
    [0, "1 KB"],
    [512, "1 KB"],
    [1024, "1 KB"],
    [1536, "2 KB"],
    [1023 * 1024, "1023 KB"],
    [MB, "1.0 MB"],
    [2.5 * MB, "2.5 MB"],
  ])("says %i bytes is %s", (bytes, said) => {
    expect(fileSizeLabel(bytes)).toBe(said)
  })

  /*
   * A file that exists is never "0 KB". Rounding alone would say it is, and a
   * student reading 0 KB would reasonably re-upload a file that arrived.
   */
  it("never says a chosen file is nothing", () => {
    expect(fileSizeLabel(1)).toBe("1 KB")
    expect(fileSizeLabel(40)).toBe("1 KB")
  })
})

/*
 * EVERY INSTANT HERE IS BUILT IN UTC, deliberately: the label is pinned to the
 * Lagos clock, so a fixture built from local parts would assert whatever zone
 * the machine running the suite happens to be in and pass or fail by accident.
 */
describe("uploadedWhenLabel", () => {
  it("prints the day, the month and the clock", () => {
    expect(uploadedWhenLabel(new Date(Date.UTC(2026, 9, 22, 13, 30)))).toBe(
      "22 Oct, 14:30"
    )
  })

  it("pads the hour and the minute but not the day", () => {
    expect(uploadedWhenLabel(new Date(Date.UTC(2026, 0, 4, 8, 7)))).toBe(
      "4 Jan, 09:07"
    )
  })

  it("reads midnight as 00", () => {
    expect(uploadedWhenLabel(new Date(Date.UTC(2026, 11, 30, 23, 0)))).toBe(
      "31 Dec, 00:00"
    )
  })

  /*
   * THE ZONE IS THE POINT, and this is the case that proves it: 23:30 UTC on
   * the 22nd is 00:30 on the 23rd in Lagos. A label on the device's own clock
   * would say the 22nd for a reader in London and the 23rd for one in Lagos,
   * for the same upload.
   */
  it("reads an instant on the Lagos clock, not the reader's", () => {
    expect(uploadedWhenLabel(new Date(Date.UTC(2026, 9, 22, 23, 30)))).toBe(
      "23 Oct, 00:30"
    )
  })

  it("has nothing to say about an instant it cannot read", () => {
    expect(uploadedWhenLabel(new Date("not a date"))).toBe("")
    expect(uploadedWhenLabel("")).toBe("")
  })
})

describe("fileMetaLine", () => {
  it("joins the size and the time", () => {
    expect(fileMetaLine({ size: "2.5 MB", when: "4 Jan, 09:07" })).toBe(
      "2.5 MB · uploaded 4 Jan, 09:07"
    )
  })

  /*
   * A RESUMED DRAFT KEEPS THE NAME AND LOSES THE REST. The answer is a string
   * in `localStorage`; the size and the time were this page's own. Saying
   * "Uploaded earlier" is what the canvas draws rather than inventing a
   * timestamp for a file it never watched arrive.
   */
  it.each([[null], [undefined]])("stands in for absent meta (%s)", (meta) => {
    expect(fileMetaLine(meta)).toBe(UPLOADED_EARLIER)
    expect(fileMetaLine(meta)).toBe("Uploaded earlier")
  })

  /* "200 KB · uploaded " reads as a bug, so an undatable file says the same
     thing as one this page never watched arrive. */
  it("stands in where the time could not be read", () => {
    expect(fileMetaLine({ size: "200 KB", when: "" })).toBe("Uploaded earlier")
  })
})

describe("fileExtension", () => {
  it.each([
    ["scan.pdf", "PDF"],
    ["photo.JPEG", "JPEG"],
    ["photo.jpg", "JPG"],
    ["archive.tar.gz", "GZ"],
    ["results.jpeg2000", "JPEG"],
  ])("reads %s as %s", (name, ext) => {
    expect(fileExtension(name)).toBe(ext)
  })

  it("has nothing to read off a name with no dot", () => {
    expect(fileExtension("noextension")).toBe("")
  })
})

describe("registryOnlyLine", () => {
  it("names the school", () => {
    expect(registryOnlyLine("KASU")).toBe("Only KASU's registry can open it.")
  })

  it("falls back where a school has no short name", () => {
    expect(registryOnlyLine("")).toBe("Only the school's registry can open it.")
  })
})

describe("fileRefusal", () => {
  it("takes a file the field accepts and has room for", () => {
    expect(
      fileRefusal({ field: photo(), name: "me.jpg", bytes: 200 * 1024 })
    ).toBeNull()
  })

  it("refuses a type the field does not accept, naming the ones it does", () => {
    expect(fileRefusal({ field: photo(), name: "scan.pdf", bytes: 200 })).toBe(
      "That file type isn't accepted — use JPG, PNG"
    )
  })

  it("matches the accept list whatever case the name is in", () => {
    expect(
      fileRefusal({ field: photo(), name: "me.JPG", bytes: 200 })
    ).toBeNull()
    expect(
      fileRefusal({ field: photo(), name: "me.jpg", bytes: 200 })
    ).toBeNull()
  })

  it("refuses a file over the field's own limit, in megabytes", () => {
    expect(fileRefusal({ field: photo(), name: "me.jpg", bytes: 2 * MB })).toBe(
      "That file is 2.0 MB — the limit is 1 MB"
    )
  })

  it("admits a file exactly at the field's limit", () => {
    expect(
      fileRefusal({ field: photo(), name: "me.jpg", bytes: MB })
    ).toBeNull()
  })

  /*
   * THE ORDER IS THE DRAWN ORDER, and this is the case that tells the two
   * checks apart: a 30 MB PDF on a 1 MB photograph field breaks both rules.
   * The canvas says the type first, which is the one the student can act on
   * without re-scanning anything.
   */
  it("says the type before the size where a file breaks both", () => {
    expect(
      fileRefusal({ field: photo(), name: "scan.pdf", bytes: 30 * MB })
    ).toBe("That file type isn't accepted — use JPG, PNG")
  })

  it("refuses what the whole form comes to, over every field's own limit", () => {
    expect(
      fileRefusal({
        field: photo({ accept: ["PDF"], maxMB: 25 }),
        name: "scan.pdf",
        bytes: 11 * MB,
        otherBytes: 10 * MB,
      })
    ).toBe(
      "Your files come to 21.0 MB — the limit for one form is 20 MB. Replace a large file with a smaller copy or a photo."
    )
  })

  it("admits a form exactly at the cap", () => {
    expect(
      fileRefusal({
        field: photo({ accept: ["PDF"], maxMB: 25 }),
        name: "scan.pdf",
        bytes: 10 * MB,
        otherBytes: 10 * MB,
      })
    ).toBeNull()
  })

  /*
   * EACH FIELD PASSING IS NOT THE FORM PASSING. Four seeded 2 MB fields and a
   * 1 MB photograph all pass their own checks and still make a request no
   * upload limit admits, which is why the cap is measured at all.
   */
  it("refuses a total that no single field's limit would catch", () => {
    expect(
      fileRefusal({
        field: photo({ accept: ["PDF"], maxMB: 2 }),
        name: "scan.pdf",
        bytes: 2 * MB,
        otherBytes: 19 * MB,
      })
    ).toContain(`the limit for one form is ${FILE_FORM_CAP_MB} MB`)
  })

  /*
   * REPLACING MUST NOT COUNT WHAT IT REPLACES, or swapping a 19 MB scan for a
   * 1 MB one would be refused for bytes that are about to go away.
   */
  it("does not count the file being replaced", () => {
    const held = { "7": 19 * MB }

    expect(
      fileRefusal({
        field: photo({ accept: ["PDF"], maxMB: 25 }),
        name: "smaller.pdf",
        bytes: MB,
        otherBytes: otherFileBytes(held, 7),
      })
    ).toBeNull()
  })

  it("checks nothing but the cap where the field sets no rules", () => {
    const field = photo({ accept: [], maxMB: null })

    expect(
      fileRefusal({ field, name: "anything.xyz", bytes: 30 * 1024 })
    ).toBeNull()
    expect(
      fileRefusal({ field, name: "anything.xyz", bytes: 21 * MB })
    ).toContain("the limit for one form is")
  })

  it("counts nothing held elsewhere when the form has nothing else", () => {
    expect(
      fileRefusal({ field: photo(), name: "me.jpg", bytes: 1000 })
    ).toBeNull()
  })
})

describe("otherFileBytes", () => {
  it("adds up every field but the one named", () => {
    expect(otherFileBytes({ "1": 100, "2": 200, "3": 300 }, 2)).toBe(400)
  })

  it("is nothing where the only file held is the one named", () => {
    expect(otherFileBytes({ "5": 900 }, 5)).toBe(0)
  })

  it("is nothing where no file is held", () => {
    expect(otherFileBytes({}, 1)).toBe(0)
  })

  /* A cleared field is left at 0 rather than deleted, which must not count. */
  it("ignores a field cleared to zero", () => {
    expect(otherFileBytes({ "1": 0, "2": 50 }, 9)).toBe(50)
  })
})

describe("imageRefusal", () => {
  it("takes an image at the pixel limit", () => {
    expect(imageRefusal(8000, 5000)).toBeNull()
    expect(8000 * 5000).toBe(MAX_IMAGE_PIXELS)
  })

  /*
   * MEASURED IN PIXELS, NOT MEGABYTES, and deliberately: a 400 KB JPEG can
   * decode to a hundred megapixels, so a student who already satisfied the
   * size check needs telling what is actually wrong.
   */
  it("refuses one pixel over, saying the dimensions", () => {
    expect(imageRefusal(8000, 5001)).toBe(
      "This image is too large to store (8000 × 5001 pixels). Take a smaller photo or a screenshot, and upload that."
    )
  })

  it("takes an ordinary photograph", () => {
    expect(imageRefusal(4032, 3024)).toBeNull()
  })
})
