"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { Modal } from "@/modules/portal/components/Modal"
import { sizeLen } from "@/modules/portal/data/media"
import { BLOCK_TONE } from "@/modules/portal/seed"
import { coursewareQueryOptions, WHOLE_COURSE } from "@/services/coursewareApi"
import {
  institutionMediaQueryOptions,
  type WireMediaItem,
} from "@/services/institutionMediaApi"

/**
 * The lesson builder, re-lifted from IP:1538-1606 (bundle 52 A1/A3, A2, A4/B5).
 *
 * A lesson is a stack of blocks in the order students meet them, so the list
 * is the editor: add appends, the ✕ removes, and the order on screen is the
 * order on the page. The label under "Content blocks" says as much, because a
 * list that looks like a set of options behaves very differently from one that
 * is a sequence.
 *
 * A1/A3: each block is an editable card, not a row. The label is the tab the
 * student reads, so it starts EMPTY and the old hint copy is only a
 * placeholder — the previous builder sent the hint itself as the label, which
 * put "handout.pdf · students can download" on a student's page. TEXT carries
 * its body; VIDEO/AUDIO/PDF carry a pick from the institution's media library;
 * QUIZ carries the drawn note and nothing else.
 *
 * The note is the whole of the QUIZ block on purpose. A paper is linked to a
 * LESSON, not to a block: course_lesson_blocks has no assessment column, and
 * a lesson that carries `assessmentId` is refused if it also carries pages
 * ("A row that opens a paper carries no pages of its own"). A per-block paper
 * picker would therefore be a control whose pick no endpoint can store, so
 * there is none — which is also what IP:1588-1590 draws.
 *
 * The publish gate follows from that: a block with no name, no text or no
 * picked file is a blank page, and a blank page cannot reach a student. The
 * reason sits beside the button rather than behind a disabled control with
 * nothing to say (IP:2134-2138, IP:2441).
 */

const LAYOUTS = [
  {
    label: "Video lesson",
    sub: "A video leads; notes and materials sit under it",
    icon: "M2 2h30v12H2zM13 5.5l6 2.5-6 2.5zM2 17h20",
  },
  {
    label: "Reading",
    sub: "Long-form text with figures and attachments",
    icon: "M2 3h30M2 8h30M2 13h22M2 18h26",
  },
  {
    label: "Mixed media",
    sub: "Any blocks in any order — video, audio, text, quiz",
    icon: "M2 2h13v8H2zM19 2h13v8H19zM2 14h13v6H2zM19 14h13v6H19z",
  },
]

/**
 * The kinds a lecturer can stack (IP:2429-2435).
 *
 * A2 drops the deck kind: a paged deck is a PDF block, and a second kind at
 * the same file only asked the author which of two identical answers they
 * meant.
 */
export const ADDABLE: [string, string][] = [
  ["VIDEO", "Video"],
  ["AUDIO", "Audio"],
  ["TEXT", "Text section"],
  ["PDF", "PDF / document"],
  ["QUIZ", "Inline quiz"],
]

/** Kinds whose content is a file out of the media library. */
export const MEDIA_KINDS = ["VIDEO", "AUDIO", "PDF"] as const

export const CREATE_LESSON_TITLE = "Create a lesson"

export const CREATE_LESSON_SUBTITLE =
  "Pick a layout, then stack content blocks — the lesson publishes to the course under its module, and students read it in Qverse."

export const BLOCKS_LABEL = "Content blocks — in the order students meet them"

export const BLOCKS_EMPTY = "Nothing yet — add blocks below."

export const TEXT_BODY_PLACEHOLDER =
  "Write the section — students read it as a page of this lesson"

export const MEDIA_EMPTY =
  "Nothing of this kind in your media library yet — upload it there first, then pick it here."

export const QUIZ_NOTE =
  "Built in the assessment builder — this block links the paper into the lesson."

export const PUBLISH_LESSON = "Publish lesson"

export const PUBLISH_HINT =
  "Every block needs a name; text blocks need their text; media blocks need a pick"

/** What the composer holds for one block, before anything is sent. */
export type ComposerBlock = {
  kind: string
  /** The tab the student reads. Starts empty — the author writes it. */
  label: string
  /** TEXT only; "" on every other kind. */
  body: string
  /** VIDEO/AUDIO/PDF only. */
  mediaItemId: number | null
}

/**
 * The whole composition, handed to whoever writes it to the API.
 *
 * The row the list draws is a summary — kinds, not content — so it cannot
 * carry a label, a body or a pick. This does.
 *
 * It also carries the two ids the write needs. They are resolved here because
 * this is where the course and module were picked: the offering the chips
 * were built from, and the module the chip names — null where that chip is
 * the whole-course grouping, and null again where the lecturer added the
 * module in this session, since it has no id until it is written.
 */
export type LessonDraft = {
  course: string
  module: string
  /** True when this module was added in this session and does not exist yet. */
  moduleIsNew: boolean
  title: string
  layout: string
  blocks: ComposerBlock[]
  /** Null only if the course left this lecturer's list while it was open. */
  offeringId: number | null
  moduleId: number | null
}

/** A course this lecturer may author on, and the offering it resolves to. */
export type CourseOffering = { code: string; offeringId: number }

export function isMediaKind(kind: string): boolean {
  return (MEDIA_KINDS as readonly string[]).includes(kind)
}

/** IP:2422 — the hint copy, as a placeholder and never as a value. */
export function labelPlaceholder(kind: string): string {
  if (kind === "TEXT") return "e.g. Reading — AVL invariants"
  if (kind === "QUIZ") return "e.g. Check-in — week 6"

  return "e.g. Lecture video"
}

/** A block a student can actually read: named, and carrying its content. */
export function blockComplete(block: ComposerBlock): boolean {
  if (block.label.trim().length === 0) return false
  if (block.kind === "TEXT") return block.body.trim().length > 0
  if (isMediaKind(block.kind)) return block.mediaItemId !== null

  return true
}

/** IP:2134-2138 — title, course, at least one block, and every block complete. */
export function lessonReady(draft: {
  title: string
  course: string | null
  blocks: ComposerBlock[]
}): boolean {
  if (draft.title.trim().length <= 2) return false
  if (draft.course === null) return false
  if (draft.blocks.length === 0) return false

  return draft.blocks.every(blockComplete)
}

/** IP:2437 — "2 blocks · Video lesson · Module 1", singular at one. */
export function lessonSummary(
  count: number,
  layout: string,
  module: string
): string {
  return `${count} block${count === 1 ? "" : "s"} · ${layout} · ${module}`
}

/** IP:2441 — the reason, and only while there is one. */
export function publishHint(ready: boolean): string {
  return ready ? "" : PUBLISH_HINT
}

/**
 * IP:2446 — the receipt.
 *
 * A4/B5: it names who it reached, not the system it was copied to. The lesson
 * is live for the students enrolled on the course, and names no other system.
 */
export function publishedReceipt(
  title: string,
  course: string,
  module: string
): string {
  return `Lesson published — “${title}” · ${course} ${module} · live for enrolled students`
}

/**
 * The chip a media item is picked by: its title and the measure the shelf
 * already writes for it, rather than a second format invented here.
 */
export function mediaChipLabel(item: WireMediaItem): string {
  return `${item.title} · ${sizeLen(item)}`
}

/**
 * The name the next module takes: "Module N", past the ones already there.
 *
 * The count alone is not enough — a course whose modules are "Module 1" and
 * "Week 4 revision" would be given a second "Module 2" once and then a third,
 * and two chips with one name are two chips the lecturer cannot tell apart.
 */
export function nextModuleTitle(taken: string[]): string {
  let n = taken.length + 1

  while (taken.includes(`Module ${n}`)) n += 1

  return `Module ${n}`
}

export function CreateLesson({
  courses,
  initialCourse = null,
  saving = false,
  refusal = null,
  onClose,
  onPublish,
}: {
  courses: CourseOffering[]
  /**
   * The course this opened on, where it was opened from one — the catalogue's
   * "Create lesson" is pressed inside a course's own row, so arriving with no
   * course picked asked the lecturer a question they had just answered.
   */
  initialCourse?: string | null
  /** The three writes are in flight; the control says so rather than looking ignored. */
  saving?: boolean
  /**
   * Why the server refused, in its words — a module it would not take, a
   * media item this institution cannot use, a course that is no longer this
   * lecturer's. A refusal the lecturer cannot see is a button that does
   * nothing.
   */
  refusal?: string | null
  onClose: () => void
  onPublish: (draft: LessonDraft, notice: string) => void
}) {
  const [course, setCourse] = useState<string | null>(initialCourse)
  // Null until the lecturer picks one: which module is first depends on the
  // course's own, and those arrive from the server.
  const [module, setModule] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [layout, setLayout] = useState("Video lesson")
  const [blocks, setBlocks] = useState<ComposerBlock[]>([])
  // Modules added in this session, per course: names, not a count, because
  // the course's own modules are named by whoever wrote them.
  const [extra, setExtra] = useState<Record<string, string[]>>({})

  // The read is already in flight on the portal page, so the picker costs a
  // cache hit rather than a request.
  const mediaQuery = useQuery(institutionMediaQueryOptions.list())

  const offeringId =
    course === null
      ? null
      : (courses.find((c) => c.code === course)?.offeringId ?? null)

  /**
   * The modules this course is taught in, from the course itself.
   *
   * They were a two-entry fixture keyed on the canvas's codes, so every real
   * course offered "Module 1" and "Module 2" whatever it had — and a lesson
   * filed under one of them named a module that did not exist. Same key as
   * the lessons table and the catalogue's expansion, so opening the composer
   * from either is a cache hit rather than a fourth request.
   */
  const authoredQuery = useQuery({
    ...coursewareQueryOptions.authored(offeringId ?? 0),
    enabled: offeringId !== null,
  })

  const written = authoredQuery.data?.modules ?? []
  const added = extra[course ?? "_"] ?? []
  const named = [...written.map((m) => m.title), ...added]
  // The whole-course chip goes last, as the canvas appends it — unless the
  // course already has a module by that name, in which case it is that
  // module's chip and a second one would be the same word twice.
  const modules = named.includes(WHOLE_COURSE)
    ? named
    : [...named, WHOLE_COURSE]

  /**
   * The chip that is actually on. A pick the current course does not offer —
   * the course was switched, or the modules arrived after the first render —
   * falls back to its first module rather than leaving every chip off.
   */
  const picked =
    module !== null && modules.includes(module)
      ? module
      : (modules[0] ?? WHOLE_COURSE)

  const moduleIsNew = added.includes(picked)
  const moduleId = written.find((m) => m.title === picked)?.id ?? null

  const ready = lessonReady({ title, course, blocks })

  // A picked file must be one students can open, so the shelf's unfinished and
  // failed rows are not offered — picking one would publish a dead block.
  const library = (mediaQuery.data ?? []).filter((m) => m.status === "READY")

  const addModule = () => {
    const key = course ?? "_"
    const next = nextModuleTitle([...written.map((m) => m.title), ...added])
    setExtra((v) => ({ ...v, [key]: [...(v[key] ?? []), next] }))
    setModule(next)
  }

  const update = (index: number, patch: Partial<ComposerBlock>) => {
    setBlocks((all) =>
      all.map((b, j) => (j === index ? { ...b, ...patch } : b))
    )
  }

  return (
    <Modal onClose={onClose} width={720} label={CREATE_LESSON_TITLE}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{CREATE_LESSON_TITLE}</div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "4px 0 16px",
        }}
      >
        {CREATE_LESSON_SUBTITLE}
      </div>

      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 12,
          alignItems: "center",
        }}
      >
        {courses.map((c) => (
          <Chip
            key={c.code}
            label={c.code}
            mono
            active={course === c.code}
            onClick={() => {
              setCourse(c.code)
              // The new course's own modules decide which chip is first.
              setModule(null)
            }}
          />
        ))}

        <div
          style={{ width: 1, height: 20, background: "var(--line-strong)" }}
        />

        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          {modules.map((m) => (
            <Chip
              key={m}
              label={m}
              active={picked === m}
              onClick={() => setModule(m)}
            />
          ))}
          <button
            type="button"
            onClick={addModule}
            style={{
              fontSize: 12,
              fontWeight: 500,
              padding: "7px 12px",
              borderRadius: 9,
              cursor: "pointer",
              color: "var(--accent)",
              border: "1px dashed var(--accent-brd)",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            + New module
          </button>
        </div>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Lesson title — e.g. Week 7: B-trees and disk-friendly structures"
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "10px 13px",
          fontSize: 13,
          color: "var(--txt)",
          fontFamily: "inherit",
          outline: "none",
          marginBottom: 14,
        }}
      />

      <Label>Layout</Label>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 8,
          marginBottom: 14,
        }}
      >
        {LAYOUTS.map((c) => {
          const on = layout === c.label

          return (
            <button
              key={c.label}
              type="button"
              onClick={() => setLayout(c.label)}
              style={{
                border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                background: on ? "var(--accent-soft)" : "transparent",
                borderRadius: 12,
                padding: "12px 14px",
                cursor: "pointer",
                textAlign: "left",
                fontFamily: "inherit",
              }}
            >
              <svg
                width="34"
                height="22"
                viewBox="0 0 34 22"
                style={{ display: "block", marginBottom: 8 }}
              >
                <path
                  d={c.icon}
                  fill="none"
                  stroke={on ? "var(--accent)" : "var(--txt4)"}
                  strokeWidth={1.4}
                />
              </svg>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: on ? "var(--accent)" : "var(--txt)",
                }}
              >
                {c.label}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 3,
                  lineHeight: 1.4,
                }}
              >
                {c.sub}
              </div>
            </button>
          )
        })}
      </div>

      <Label>{BLOCKS_LABEL}</Label>

      {blocks.length === 0 && (
        <div
          style={{
            border: "1.5px dashed var(--line-strong)",
            borderRadius: 12,
            padding: 14,
            textAlign: "center",
            fontSize: 12,
            color: "var(--txt4)",
            marginBottom: 10,
          }}
        >
          {BLOCKS_EMPTY}
        </div>
      )}

      {blocks.map((b, i) => {
        const [tone, background] = BLOCK_TONE[b.kind] ?? BLOCK_TONE.TEXT!
        const media = isMediaKind(b.kind)
        const pickable = media ? library.filter((m) => m.kind === b.kind) : []

        return (
          <div
            key={`${b.kind}-${i}`}
            style={{
              border: "1px solid var(--line)",
              borderRadius: 11,
              padding: "11px 13px",
              marginBottom: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                className="portal-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".06em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: tone,
                  background,
                }}
              >
                {b.kind}
              </span>
              <input
                value={b.label}
                onChange={(e) => update(i, { label: e.target.value })}
                placeholder={labelPlaceholder(b.kind)}
                aria-label={`${b.kind} block name`}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 8,
                  padding: "7px 11px",
                  fontSize: 12.5,
                  color: "var(--txt)",
                  fontFamily: "inherit",
                  outline: "none",
                }}
              />
              <button
                type="button"
                aria-label={`Remove ${b.kind} block`}
                onClick={() =>
                  setBlocks((all) => all.filter((_, j) => j !== i))
                }
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  cursor: "pointer",
                  padding: "2px 6px",
                  border: "none",
                  background: "transparent",
                  fontFamily: "inherit",
                }}
              >
                ✕
              </button>
            </div>

            {b.kind === "TEXT" && (
              <textarea
                value={b.body}
                onChange={(e) => update(i, { body: e.target.value })}
                placeholder={TEXT_BODY_PLACEHOLDER}
                aria-label="Text block body"
                rows={4}
                style={{
                  width: "100%",
                  marginTop: 9,
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  padding: "10px 12px",
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  color: "var(--txt)",
                  fontFamily: "inherit",
                  outline: "none",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            )}

            {media && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 9,
                }}
              >
                {pickable.map((m) => (
                  <PickChip
                    key={m.id}
                    label={mediaChipLabel(m)}
                    active={b.mediaItemId === m.id}
                    onClick={() =>
                      update(i, {
                        mediaItemId: b.mediaItemId === m.id ? null : m.id,
                      })
                    }
                  />
                ))}
                {pickable.length === 0 && (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      padding: "6px 2px",
                    }}
                  >
                    {MEDIA_EMPTY}
                  </div>
                )}
              </div>
            )}

            {b.kind === "QUIZ" && (
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 9,
                }}
              >
                {QUIZ_NOTE}
              </div>
            )}
          </div>
        )
      })}

      <div
        style={{
          display: "flex",
          gap: 7,
          flexWrap: "wrap",
          margin: "10px 0 18px",
        }}
      >
        {ADDABLE.map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            onClick={() =>
              setBlocks((all) => [
                ...all,
                {
                  kind,
                  label: "",
                  body: "",
                  mediaItemId: null,
                },
              ])
            }
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 500,
              padding: "8px 13px",
              borderRadius: 9,
              cursor: "pointer",
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            + {label}
          </button>
        ))}
      </div>

      {/* The server's own words, drawn as the assessment builder draws its
          refusal — the same act, refused for the same kinds of reason. */}
      {refusal !== null && (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: "12px 16px",
            borderRadius: 11,
            background: "var(--neg-bg)",
            color: "var(--neg)",
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          {refusal}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>

        {/* Reads back what is about to be published, and — while it cannot be —
            why, next to the button that publishes it. */}
        <div
          style={{
            marginLeft: "auto",
            fontSize: 11.5,
            color: "var(--txt4)",
            textAlign: "right",
          }}
        >
          {lessonSummary(blocks.length, layout, picked)}
          <br />
          {publishHint(ready)}
        </div>

        <button
          type="button"
          disabled={!ready || saving}
          onClick={() => {
            if (!ready || saving) return

            const clean = title.trim()

            onPublish(
              {
                course: course!,
                module: picked,
                moduleIsNew,
                title: clean,
                layout,
                blocks,
                offeringId,
                moduleId,
              },
              publishedReceipt(clean, course!, picked)
            )
          }}
          style={{
            background:
              ready && !saving ? "var(--accent)" : "var(--line-strong)",
            color: ready && !saving ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready && !saving ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {saving ? "Publishing…" : PUBLISH_LESSON}
        </button>
      </div>
    </Modal>
  )
}

/** The mono picker chip a media item or a paper is chosen by (IP:1581). */
function PickChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="portal-mono"
      style={{
        fontSize: 10.5,
        padding: "6px 11px",
        borderRadius: 8,
        border: `1px solid ${active ? "var(--accent)" : "var(--line-strong)"}`,
        background: active ? "var(--accent-soft)" : "transparent",
        color: active ? "var(--accent)" : "var(--txt3)",
        cursor: "pointer",
        fontFamily: "inherit",
        textAlign: "left",
      }}
    >
      {label}
    </button>
  )
}

function Chip({
  label,
  active,
  onClick,
  mono,
}: {
  label: string
  active: boolean
  onClick: () => void
  mono?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={mono === true ? "portal-mono" : undefined}
      style={{
        fontSize: mono === true ? 11.5 : 12,
        fontWeight: 500,
        padding: "7px 12px",
        borderRadius: 9,
        cursor: "pointer",
        color: active ? "var(--accent)" : "var(--txt2)",
        background: active ? "var(--accent-soft)" : "transparent",
        border: `1px solid ${
          active ? "var(--accent-brd)" : "var(--line-strong)"
        }`,
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
      {children}
    </div>
  )
}
