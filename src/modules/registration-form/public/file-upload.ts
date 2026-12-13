import { clockWat, dayWat } from "@/lib/datetime"
import type { RenderableField } from "@/modules/registration-form/components/field-renderer"

/**
 * THE APPLICANT'S FILE UPLOAD — the checks and the labels the drawn renderer
 * makes before a file is accepted.
 *
 * WHY THIS EXISTS AT ALL. Four required file fields are seeded on every new
 * school form (`RegistrationFormDefaults.php` — passport photograph, O-level
 * result, birth certificate, international passport), and until this shipped
 * the renderer drew a decorative "Choose file" chip with no input behind it,
 * the submit sent no bytes, and the server turned a file field whose value is
 * not an UploadedFile into nothing given and refused the required field. So a
 * freshly seeded form could not be completed by anybody — four questions a
 * student could neither answer nor skip. The school live in production has
 * exactly that shape: a published form with four required file fields and no
 * submissions.
 *
 * WHAT WAS ACTUALLY MISSING. The canvas draws TWO file surfaces, and the lift
 * took the wrong one. `Registration Form Builder.dc.html` draws a static chip,
 * because a registrar arranging questions does not upload anything; the
 * renderer at `Registration Form.dc.html:95-96` draws a real
 * `input type="file"` with Choose file, Replace, Remove, a scanning state and
 * a preview tile. In this codebase ONE component serves both surfaces
 * (`public/StudentForm.tsx` imports the builder's `FieldRender`), so the chip
 * was what applicants got. B209 §4 ask 5 calls for the renderer's, which is
 * what the `upload` prop now carries.
 *
 * ORDER IS THE DRAWN ORDER. The canvas checks type, then the field's own size
 * limit, then the whole form's, and shows one message at a time — the file
 * error in preference to the answer's own
 * (`S.fileErr[f.id] || Q.check(...)`). The image-pixel check is deliberately
 * NOT here: it needs a decoded image, so it is asynchronous and the caller
 * runs it after these three pass, exactly as the canvas does.
 *
 * THE SERVER MEASURES AGAIN. `RegistrationFormAnswerValidator::fileRefusal()`
 * re-checks extension and size against the published version, so nothing here
 * is a security boundary — it is the drawn courtesy of saying so before a
 * student waits for an upload. Keep both: a client-only check is bypassable
 * and a server-only one is rude.
 */

/**
 * The cap on everything one form sends, in megabytes.
 *
 * Per-field limits do not bound the total: a form seeded with four 2 MB fields
 * and a 1 MB photograph passes every individual check and can still arrive as
 * a request no sane upload limit admits. The canvas states the total as 20 and
 * names it in its own refusal, so the number is drawn rather than chosen here.
 */
export const FILE_FORM_CAP_MB = 20

/**
 * The most pixels a stored image may have.
 *
 * Not a size check — a 400 KB JPEG can decode to a hundred megapixels, and it
 * is the decode that costs the registry its memory when it rasterises for
 * mail. The canvas refuses above 40 megapixels and says so in pixels, because
 * "too large" measured in megabytes is what the student already satisfied.
 */
export const MAX_IMAGE_PIXELS = 40_000_000

/** How long the drawn form shows "Checking your file…" before it settles. */
export const FILE_SCAN_MS = 1800

/*
 * "Remove" is NOT here: `components/preview-tab.ts` already exports it as
 * "the word that clears it", drawn for this verb and until now with no caller
 * at all. One spelling of a drawn word is the point of keeping it there.
 */
export const REPLACE_FILE = "Replace"
export const FILE_SCANNING = "Checking your file…"

/**
 * What the tile says when a file is on the answer but this page never saw it
 * chosen — a student who left and came back to saved progress.
 *
 * The answer carries the file's NAME, so the name survives the round trip
 * while the size and the time do not. Saying "Uploaded earlier" keeps that
 * honest instead of inventing a timestamp for a file this page did not watch
 * arrive.
 */
export const UPLOADED_EARLIER = "Uploaded earlier"

/** Refused at Continue while any file is still being checked. */
export const FILES_STILL_SCANNING = "Wait for your files to finish checking."

/** Who can open what was uploaded, drawn under every chosen file. */
export function registryOnlyLine(short: string): string {
  return `Only ${short || "the school"}'s registry can open it.`
}

/** The size and the time a file was chosen, as the tile prints them. */
export type FileMeta = {
  size: string
  when: string
}

/**
 * A file's size for the tile: whole kilobytes below a megabyte, one decimal
 * above it.
 *
 * Rounds up to 1 KB rather than down to 0 — a file that exists is never
 * "0 KB", and a student reading that would reasonably think the upload failed.
 */
export function fileSizeLabel(bytes: number): string {
  const kilobytes = bytes / 1024

  if (kilobytes < 1024) {
    return `${Math.max(1, Math.round(kilobytes))} KB`
  }

  return `${(kilobytes / 1024).toFixed(1)} MB`
}

/**
 * When a file was chosen, as the tile prints it: `4 Mar, 09:07`.
 *
 * ON THE LAGOS CLOCK, NOT THE DEVICE'S, which is the one place this departs
 * from the canvas. The drawn handler reads `d.getHours()` and friends, because
 * a prototype runs in one browser; this repo pins every date it shows to the
 * Lagos wall clock through `lib/datetime.ts` (ruling 8), and
 * `console-dates.test.ts` enforces it across everything the console imports —
 * this file included, through `FieldRender`. A student abroad would otherwise
 * read their upload in their own zone and the session's closing date in
 * Lagos's, which is the inconsistency that rule exists to prevent.
 *
 * THE DRAWN SHAPE IS UNCHANGED: `fmtDay` gives the unpadded day and short
 * month the canvas prints, and the comma and the padded clock are its own.
 * Only the zone moves.
 */
export function uploadedWhenLabel(at: Date | string): string {
  const day = dayWat(at)

  if (day === "") {
    return ""
  }

  return `${day}, ${clockWat(at)}`
}

/** The tile's second line, or the stand-in when this page never saw the file. */
export function fileMetaLine(meta: FileMeta | null | undefined): string {
  /*
   * AN UNREADABLE TIME IS NO TIME AT ALL. `uploadedWhenLabel` answers "" for
   * an instant it cannot place, and "200 KB · uploaded " reads as a bug; the
   * stand-in the canvas already draws for a file this page never watched
   * arrive is the right thing to say about one it cannot date either.
   */
  if (!meta || meta.when === "") {
    return UPLOADED_EARLIER
  }

  return `${meta.size} · uploaded ${meta.when}`
}

/** The extension the accept list is matched on, as the tile's badge prints it. */
export function fileExtension(name: string): string {
  const parts = String(name).split(".")

  if (parts.length < 2) {
    return ""
  }

  return String(parts[parts.length - 1])
    .toUpperCase()
    .slice(0, 4)
}

/**
 * Why a chosen file cannot be accepted, or `null` when it can.
 *
 * `otherBytes` is what the form's OTHER file fields already hold. The field
 * being replaced must not count itself, or replacing a 12 MB file with a 1 MB
 * one would be refused for the 12 MB that is about to go away.
 *
 * A field with no accept list and no size limit is not checked here: the
 * builder lets a registrar leave both unset, and inventing a default would
 * refuse a file the published form permits and the server would store.
 */
export function fileRefusal({
  field,
  name,
  bytes,
  otherBytes = 0,
}: {
  field: Pick<RenderableField, "accept" | "maxMB">
  name: string
  bytes: number
  otherBytes?: number
}): string | null {
  const accept = field.accept ?? []
  const megabytes = field.maxMB ?? null

  if (accept.length > 0) {
    const extension = fileExtension(name)

    if (!accept.includes(extension)) {
      return `That file type isn't accepted — use ${accept.join(", ")}`
    }
  }

  if (megabytes !== null && bytes > megabytes * 1048576) {
    return `That file is ${(bytes / 1048576).toFixed(1)} MB — the limit is ${megabytes} MB`
  }

  const total = (otherBytes + bytes) / 1048576

  if (total > FILE_FORM_CAP_MB) {
    return `Your files come to ${total.toFixed(1)} MB — the limit for one form is ${FILE_FORM_CAP_MB} MB. Replace a large file with a smaller copy or a photo.`
  }

  return null
}

/** Why a decoded image cannot be stored, or `null` when it can. */
export function imageRefusal(width: number, height: number): string | null {
  if (width * height <= MAX_IMAGE_PIXELS) {
    return null
  }

  return `This image is too large to store (${width} × ${height} pixels). Take a smaller photo or a screenshot, and upload that.`
}

/** What the other file fields hold, for the form-wide cap. */
export function otherFileBytes(
  bytes: Record<string, number>,
  exceptFieldId: number
): number {
  return Object.keys(bytes)
    .filter((key) => key !== String(exceptFieldId))
    .reduce((total, key) => total + (bytes[key] || 0), 0)
}
