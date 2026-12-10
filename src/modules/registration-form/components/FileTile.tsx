"use client"

import { useEffect, useMemo, useState } from "react"

import {
  CHOOSE_FILE,
  REMOVE_FILE,
  REPLACE_FILE,
  registryOnlyLine,
} from "./preview-tab"

/**
 * THE DRAWN FILE TILE — `Registration Form.dc.html:93-96`, the `f.isFile` block.
 *
 * B204: "the upload *is* drawn. It's the canvas, not FieldRender.tsx...
 * FieldRender.tsx is an incomplete lift." What was there drew a `<span>`
 * reading "Choose file" with no `<input type="file">` behind it — a picture of
 * a control. Every seeded form carries four REQUIRED file fields, so the
 * public form could not be submitted by anybody, for any school: the server
 * reads a bare name as nothing given and answers "Upload this file".
 *
 * WHAT IS LIFTED, and nothing beyond it: the dashed tile, the brand-colour
 * button, the extension badge, the file name, the ✓ line, the "Only X's
 * registry can open it." line, Replace and Remove, and the brand-colour border
 * while a file is dragged over it.
 *
 * TWO STATES THE RULING NAMES ARE NOT HERE, because this form cannot reach
 * them: "Checking your file…" and "Uploading… n%" both describe a file in
 * flight, and this form holds its files until the submission carries them all
 * in one request. Neither has a predicate that can flip, so neither is drawn —
 * raised with Design rather than built blind.
 */
export function FileTile({
  chosen,
  accept,
  acceptLine,
  brand,
  registryShort,
  invalid,
  onPick,
  onClear,
  buttonLabel,
  showReplace = true,
}: {
  /** The file this field holds, or null for the empty tile. */
  chosen: File | null
  /** The `accept` attribute, from the field's own accepted types. */
  accept: string | undefined
  /** "JPG, PNG · up to 5 MB", already built from the field. */
  acceptLine: string | null
  /** The school's brand colour, as every other control here takes it. */
  brand: string
  /**
   * The school's short name for the privacy line. The line is LEFT OUT when
   * there is none, rather than naming a school this form cannot name.
   */
  registryShort: string | null
  invalid: boolean
  onPick: (file: File) => void
  onClear: () => void
  /**
   * The empty tile's button. Defaults to the drawn "Choose file"; a field that
   * already holds files reads "Add another file" (B204).
   */
  buttonLabel?: string
  /**
   * Whether a chosen tile offers Replace as well as Remove. One of several
   * tiles does not: B204 gives each "its own Remove", and replacing one of a
   * list is removing it and adding another.
   */
  showReplace?: boolean
}) {
  const [draggingOver, setDraggingOver] = useState(false)

  const border = draggingOver
    ? brand
    : invalid
      ? "var(--neg)"
      : "var(--line-strong)"

  return (
    <div
      onDragOver={(event) => {
        // Without this the browser opens the file instead of offering a drop.
        event.preventDefault()
        setDraggingOver(true)
      }}
      onDragLeave={() => setDraggingOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDraggingOver(false)
        const dropped = event.dataTransfer?.files?.[0]
        if (dropped) onPick(dropped)
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        border: `1px dashed ${border}`,
        borderRadius: 12,
        padding: "12px 14px",
        flexWrap: "wrap",
      }}
    >
      {chosen === null ? (
        <>
          <label
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: "#fff",
              background: brand,
              borderRadius: 10,
              padding: "9px 14px",
              cursor: "pointer",
            }}
          >
            {buttonLabel ?? CHOOSE_FILE}
            <input
              type="file"
              accept={accept}
              onChange={(event) => {
                const picked = event.target.files?.[0]
                if (picked) onPick(picked)
              }}
              style={{ display: "none" }}
            />
          </label>
          {acceptLine === null ? null : (
            <span style={{ fontSize: 12, color: "var(--txt3)" }}>
              {acceptLine}
            </span>
          )}
        </>
      ) : (
        <>
          <FileBadge file={chosen} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 500,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {chosen.name}
            </div>
            {/*
             * "✓ {size}" AND NOT "✓ {size} · uploaded {when}", which is how
             * B204 quotes the canvas. There is no "when": this form holds the
             * file until submit, so nothing has been uploaded at the moment
             * this line is read, and writing that it had would be false. The
             * missing half is raised with Design.
             */}
            <div
              style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}
            >{`✓ ${sizeSaid(chosen.size)}`}</div>
            {registryShort === null ? null : (
              <div
                style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}
              >
                {registryOnlyLine(registryShort)}
              </div>
            )}
          </div>
          {showReplace ? (
            <label
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                border: "1px solid var(--line-strong)",
                borderRadius: 9,
                padding: "7px 11px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {REPLACE_FILE}
              <input
                type="file"
                accept={accept}
                onChange={(event) => {
                  const picked = event.target.files?.[0]
                  if (picked) onPick(picked)
                }}
                style={{ display: "none" }}
              />
            </label>
          ) : null}
          <button
            type="button"
            onClick={onClear}
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              cursor: "pointer",
              background: "none",
              border: "none",
              padding: 0,
              fontFamily: "inherit",
            }}
          >
            {REMOVE_FILE}
          </button>
        </>
      )}
    </div>
  )
}

/**
 * The 38×44 badge: the file's extension, or the picture itself for an image.
 *
 * B204: "Images (passport). A 38×44 thumbnail replaces the extension badge."
 * Same box either way, so a field of mixed types does not change height as
 * files are swapped.
 */
function FileBadge({ file }: { file: File }) {
  /*
   * DERIVED, NOT SET FROM AN EFFECT. Making the URL in an effect and storing
   * it with setState is the obvious shape and this repo's lint refuses it —
   * "Calling setState synchronously within an effect can trigger cascading
   * renders" — so the URL is computed for the file and the effect does only
   * the one thing an effect is for here: releasing it.
   */
  const preview = useMemo(
    () => (file.type.startsWith("image/") ? URL.createObjectURL(file) : null),
    [file]
  )

  useEffect(() => {
    if (preview === null) return

    // Each chosen image makes a blob URL, and without this every Replace
    // leaked one for as long as the tab stayed open.
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  const box = {
    width: 38,
    height: 44,
    flex: "0 0 38px",
    borderRadius: 7,
    border: "1px solid var(--line-strong)",
  } as const

  if (preview !== null) {
    return (
      /*
       * A PLAIN <img>, AND next/image WOULD BE WRONG HERE. The source is a
       * `blob:` URL for a file sitting in this browser — there is nothing for
       * an image loader to fetch or optimise, and routing it through one would
       * ask the optimiser for a URL only this tab can resolve.
       */
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={preview}
        alt=""
        style={{ ...box, objectFit: "cover", display: "block" }}
      />
    )
  }

  return (
    <div
      style={{
        ...box,
        background: "var(--panel)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: 6,
        fontFamily: "'Geist Mono', monospace",
        fontSize: 9,
        fontWeight: 600,
        color: "var(--txt2)",
      }}
    >
      {extensionOf(file.name)}
    </div>
  )
}

/** The extension the badge shows, upper-cased, or nothing for a bare name. */
export function extensionOf(name: string): string {
  const parts = name.split(".")

  return parts.length < 2 ? "" : (parts.pop() ?? "").toUpperCase()
}

/**
 * The size beside the tick.
 *
 * MEGABYTES AGAINST 1048576, which is the divisor the canvas counts with
 * (`:239`) and the one the size refusal already uses, so a file called 4.9 MB
 * by the tile is not called 5.1 MB by the sentence that refuses it.
 */
export function sizeSaid(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`

  return `${(bytes / 1048576).toFixed(1)} MB`
}
