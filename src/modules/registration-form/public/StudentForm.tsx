"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  FieldRender,
  type FileUploadHandlers,
} from "@/modules/registration-form/components/FieldRender"
import type { ExamReference } from "@/modules/registration-form/components/composite-controls"
import {
  type ProgrammeFacets,
  isProgrammeField,
  programmeControl,
} from "@/modules/registration-form/components/programme-control"
import {
  type Answer,
  type RenderableField,
  calendarControl,
  controlKind,
  isCalendarFed,
} from "@/modules/registration-form/components/field-renderer"

import {
  type AnswerRefusal,
  type CheckContext,
  answerRefusalSaid,
} from "./answer-check"
import {
  FILES_STILL_SCANNING,
  FILE_SCAN_MS,
  type FileMeta,
  fileRefusal,
  fileSizeLabel,
  imageRefusal,
  otherFileBytes,
  uploadedWhenLabel,
} from "./file-upload"
import { studentFormView } from "./public-form-state"
import {
  type ProgressStore,
  browserStore,
  clearProgress,
  readProgress,
  wasResumed,
  writeProgress,
} from "./saved-progress"
import {
  RESUMED_SAID,
  START_OVER_LABEL,
  clampStep,
  errorBannerSaid,
  allFields,
  fieldsOn,
  progressStrip,
  reviewSections,
  savedAtSaid,
  stepAfter,
  stepBefore,
  stepHeading,
  stepLabels,
  stepNumberSaid,
  stepRefusals,
} from "./student-form"
import type { PublicFormOpen } from "./types"

/**
 * THE FORM A STUDENT FILLS IN — S9B.3, canvas
 * `Registration Form.dc.html:55-137`.
 *
 * ===================================================================
 * THE ONLY CLIENT COMPONENT IN THIS MODULE
 * ===================================================================
 * The notice states, the header and the footer are server-rendered, because
 * none of them has state. This one has all of it — the answers, the step, what
 * the device remembers — so it is the boundary, and the page above it stays a
 * server component that does the read.
 *
 * ===================================================================
 * WHAT IS DECIDED ELSEWHERE
 * ===================================================================
 * Nothing in this file decides a sentence, a bound or a visibility rule.
 * `student-form.ts` holds the strip, the headings, the gate and the review
 * listing; `answer-check.ts` holds the refusals; `saved-progress.ts` holds the
 * device. This composes them and draws the canvas's markup.
 *
 * ===================================================================
 * THE GATE IS THE BUTTON, NOT THE CONTROL
 * ===================================================================
 * Continue is never disabled — B94 §15: "Continue is NOT disabled — pressing
 * it gives the refusal". So pressing it on a step that is not ready marks the
 * step TRIED, which is what turns the per-field lines and the counting banner
 * on. Before that first press a student is not told they have got anything
 * wrong, which is the drawn behaviour (`tried = !!S.tried[step]`) and the kind
 * one: a required field is not an error until somebody tries to leave it.
 */

/** How long after the last keystroke the answers are written (`:200`). */
const SAVE_AFTER_MS = 500

export function StudentForm({
  form,
  slug,
  onSubmit,
  serverRefusals,
  banner,
  busy,
  fees,
  onReachReview,
  store,
  now,
}: {
  form: PublicFormOpen
  /** The form's own slug, which keys what the device remembers. */
  slug: string
  /**
   * Called when a ready review step is submitted.
   *
   * TAKEN AS A PROP because the submit is its own slice: the endpoint, the
   * form-level refusals and the after-submit screen are S9B.9. This component
   * is finished; the page that supplies this is what is not built yet, which
   * is why nothing mounts it at an address yet.
   */
  onSubmit: (answers: Map<number, Answer>, files: Map<number, File>) => void
  /**
   * Refusals the SUBMIT answered with, by field id.
   *
   * MERGED WITH THE LOCAL ONES AND SHOWN UNCONDITIONALLY, because the student
   * has already pressed Submit — there is no "not tried yet" left to respect.
   * They are also the authority where the two disagree: the server checks
   * three things this form cannot (the admission list), and it is what accepts
   * the submission.
   */
  serverRefusals?: Map<number, AnswerRefusal>
  /** One sentence about the whole form, drawn as a banner (`:130`). */
  banner?: string | null
  /** True while the submit is in flight, so it cannot be pressed twice. */
  busy?: boolean
  /**
   * Drawn on the review step between the answers and the consent box — the
   * fee card and the discount code box.
   *
   * A NODE RATHER THAN DATA, because what it needs (a quote over the network)
   * is the page's to fetch and this component's only job is where it goes.
   */
  fees?: React.ReactNode
  /**
   * Called when the student ARRIVES at the review step, with the answers as
   * they stand.
   *
   * ON ARRIVAL, NOT ON EVERY CHANGE. The quote this triggers is asked of an
   * endpoint that shares the discount code check's rate budget — thirty tries
   * per ten minutes — so re-asking on every keystroke would lock a student
   * out of their own form.
   */
  onReachReview?: (answers: Map<number, Answer>) => void
  /** The device's store. Injected so the component is testable without one. */
  store?: ProgressStore | null
  /** The clock, for the saved line. Injected for the same reason. */
  now?: () => Date
}) {
  const steps = form.steps

  const [answers, setAnswers] = useState<Map<number, Answer>>(new Map())
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(0)
  const [tried, setTried] = useState<Set<number>>(new Set())
  const [resumed, setResumed] = useState(false)

  /*
   * FIELDS THE STUDENT HAS CHANGED SINCE THE SERVER REFUSED THEM.
   *
   * WITHOUT THIS A FIXED ANSWER STAYS REFUSED. `serverRefusals` is a prop and
   * nothing changes it until the next submit, so the refusal for a field the
   * student has just corrected still counts — and Continue, which refuses to
   * advance while anything on the step is refused, would never let them off
   * the step they were sent back to. They would be stuck on a form they had
   * already fixed.
   *
   * THE SERVER STILL DECIDES. Clearing it here only lets them get back to
   * Submit; the submit re-checks and refuses again if they are still wrong.
   */
  const [corrected, setCorrected] = useState<Set<number>>(new Set())
  const [saved, setSaved] = useState("")

  /*
   * THE FILES THEMSELVES, which no answer can hold.
   *
   * A file field's ANSWER is the file's NAME — that is what the drawn form
   * keeps (`setAns(f.id, file.name)`) and what the server stores on the answer
   * row beside the file. The bytes have to live somewhere else, and they are
   * deliberately NOT in saved progress: the store is `localStorage`, which
   * holds strings, and a student who resumes a draft re-chooses their files.
   * `fileMetaLine` draws "Uploaded earlier" for exactly that case.
   *
   * `bytes` is kept separately from the files themselves because the
   * form-wide cap has to be measured against what the OTHER fields hold, and
   * a Map lookup per keystroke is worse than a plain record of sizes.
   */
  const [files, setFiles] = useState<Map<number, File>>(new Map())
  const [fileMeta, setFileMeta] = useState<Record<string, FileMeta>>({})
  const [fileBytes, setFileBytes] = useState<Record<string, number>>({})
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({})
  const [fileScanning, setFileScanning] = useState<Record<string, boolean>>({})

  /** The form-level refusal drawn above the nav row on review (`:172`). */
  const [held, setHeld] = useState("")

  /*
   * One timer per field, so replacing a file restarts only its own check.
   * A ref and not state: nothing drawn reads the timer, and keeping it in
   * state would re-render the form on every scan that starts.
   */
  const scanTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  useEffect(
    () => () => {
      for (const timer of Object.values(scanTimers.current)) {
        clearTimeout(timer)
      }
    },
    []
  )

  /*
   * THE STORE IS RESOLVED ONCE, through a lazy initialiser.
   *
   * `browserStore()` touches `window.localStorage`, which THROWS where site
   * data is blocked — it is already guarded, but calling it on every render
   * would be pointless work either way. A lazy `useState` runs it on the first
   * render and never again.
   *
   * NOT A REF, which a first draft used and eslint was right to refuse:
   * writing `ref.current` during render is the pattern that makes a component
   * not re-render when the value changes, and the rule's suggested
   * `if (ref.current == null)` idiom cannot work here anyway, because null is
   * a LEGITIMATE resolved value — it is what "this device has no store" is.
   */
  const [shelf] = useState<ProgressStore | null>(() =>
    store === undefined ? browserStore() : store
  )

  const clock = useMemo(() => now ?? (() => new Date()), [now])

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  /*
   * READ ON MOUNT AND NOT DURING RENDER. The server has no device, so the
   * first paint is the empty form either way — reading in an effect is what
   * keeps the server's HTML and the client's first render the same, which is
   * the condition React hydrates under.
   */
  useEffect(() => {
    const held = readProgress(slug, shelf)

    if (held === null) {
      return
    }

    /*
     * AFTER MOUNT, NOT IN A LAZY INITIALISER — the same reason
     * `(learn)/learn/page.tsx` gives for its own one-shot read: "the server
     * render has no address bar, and a first client render that differed from
     * it would not hydrate". Here it is the device rather than the address
     * bar, and the consequence is the same — the server has no
     * `localStorage`, so a lazy initialiser would render an empty form on the
     * server and a restored one on the client.
     */
    /* eslint-disable react-hooks/set-state-in-effect -- one-shot restore from the device on mount */
    setAnswers(held.answers)
    setStep(clampStep(held.step, steps.length))
    setReached(clampStep(held.step, steps.length))
    setResumed(wasResumed(held))
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [shelf, slug, steps.length])

  /* Nothing in flight when the form goes away. */
  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current)
      }
    },
    []
  )

  const keep = useCallback(
    (next: Map<number, Answer>, at: number) => {
      if (timer.current !== null) {
        clearTimeout(timer.current)
      }

      timer.current = setTimeout(() => {
        writeProgress(
          slug,
          { answers: next, step: at },
          shelf,
          clock().getTime()
        )

        /*
         * THE LINE IS SET AFTER THE WRITE, so it is a statement about what
         * happened rather than about what was attempted — a blocked store
         * writes nothing, and saying "Saved on this device" then would be a
         * promise the device had not kept.
         */
        setSaved(savedAtSaid(clock()))
      }, SAVE_AFTER_MS)
    },
    [clock, shelf, slug]
  )

  /*
   * A SERVER REFUSAL MOVES THE STUDENT TO THE FIELD IT IS ABOUT.
   *
   * WITHOUT THIS THEY WOULD BE STUCK. They press Submit on the review step,
   * the server refuses an answer on step one, and the review step shows
   * nothing wrong — so they press Submit again, for ever. The refused field is
   * on a step they have to be taken back to.
   *
   * THE FIRST ONE, because the server lists them "in the order the student
   * meets the fields", so the first is the earliest step with a problem.
   */
  useEffect(() => {
    if (serverRefusals === undefined || serverRefusals.size === 0) {
      return
    }

    const first = [...serverRefusals.keys()][0]

    const holding = steps.findIndex((each) =>
      each.fields.some((field) => field.id === first)
    )

    const to = holding === -1 ? steps.length : holding

    /* eslint-disable react-hooks/set-state-in-effect -- taking the student to the refused answer */
    setStep(to)
    setReached((furthest) => Math.max(furthest, to))
    setTried((already) => new Set(already).add(to))
    /* A new verdict is about the answers as they are now. */
    setCorrected(new Set())
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [serverRefusals, steps])

  const facets: ProgrammeFacets = form.programmeFacets ?? {}

  const answer = (field: number, value: Answer) => {
    const next = new Map(answers)

    next.set(field, value)

    /*
      `:231` — A PROGRAMME ANSWER THAT HAS LEFT THE LIST IS CLEARED.
      Answering faculty or programme type narrows the programme options, and a
      programme already chosen may no longer be among them.

      IN THE HANDLER, NOT IN RENDER. The canvas does this from render
      (`setTimeout(() => setAns(f.id, ""), 0)`), which this estate's React
      Compiler lint forbids and which only fires while the field is mounted —
      and faculty is often a step BEFORE programme, so the programme field is
      unmounted at exactly the moment its answer goes stale. Here it is
      cleared by the change that caused it, wherever the two questions sit.

      THE FIELD ITSELF IS SKIPPED. Setting the programme makes its own answer
      current by definition, and re-deriving it from `next` would clear a
      choice the student just made if the facets happened to be absent.

      ⚠ EVERY PROGRAMME QUESTION, NOT THE FIRST ONE — B224 ask 5. This was
      `fields.find(isProgrammeField)`, which was right while an application
      asked for one programme. It now asks for two: the second choice is a
      programme picker with the same faculty and programme-type filtering. A
      `find` would have cleared the first choice's stale answer and left the
      second choice holding a programme its new faculty does not offer — which
      the select then draws blank while the stored answer stays put, so the
      student sees an empty control that is somehow already answered.
    */
    const fields = allFields(steps)

    fields.filter(isProgrammeField).forEach((programme) => {
      if (programme.id === field) {
        return
      }

      const after = programmeControl({
        field: programme,
        fields,
        answers: next,
        facets,
        short: form.short ?? "",
        slug,
      })

      if (after.stale) {
        next.set(programme.id, "")
      }
    })

    setAnswers(next)
    keep(next, step)

    if (serverRefusals?.has(field) === true && !corrected.has(field)) {
      setCorrected(new Set(corrected).add(field))
    }
  }

  /*
   * A FILE THE STUDENT CHOSE.
   *
   * The checks run in the drawn order — type, this field's limit, then the
   * form's total — and only one message is shown, which is why a refusal
   * returns here instead of falling through. The answer is left untouched on a
   * refusal, so a student who picks a 30 MB scan still has their previous good
   * file; replacing it is their choice, not an accident of picking badly once.
   */
  const chooseFile = (field: RenderableField, file: File) => {
    const refusal = fileRefusal({
      field,
      name: file.name,
      bytes: file.size,
      otherBytes: otherFileBytes(fileBytes, field.id),
    })

    if (refusal !== null) {
      setFileErrors((prev) => ({ ...prev, [field.id]: refusal }))

      return
    }

    const take = () => {
      setFileErrors((prev) => ({ ...prev, [field.id]: "" }))
      setFileBytes((prev) => ({ ...prev, [field.id]: file.size }))
      setFiles((prev) => new Map(prev).set(field.id, file))
      setFileMeta((prev) => ({
        ...prev,
        [field.id]: {
          size: fileSizeLabel(file.size),
          when: uploadedWhenLabel(new Date()),
        },
      }))
      setFileScanning((prev) => ({ ...prev, [field.id]: true }))
      answer(field.id, file.name)

      clearTimeout(scanTimers.current[field.id])
      scanTimers.current[field.id] = setTimeout(() => {
        setFileScanning((prev) => ({ ...prev, [field.id]: false }))
        /* Lifted from the canvas, which clears this message and only this
           message when a check finishes — a student who was told to wait has
           stopped needing to, while any other refusal still stands. */
        setHeld((prev) => (prev === FILES_STILL_SCANNING ? "" : prev))
      }, FILE_SCAN_MS)
    }

    /*
     * The pixel check needs a DECODED image, so it cannot be one of the three
     * above: it is asynchronous, and the canvas runs it in the same place —
     * after the cheap checks pass, taking the file either way if the decode
     * itself fails. Guarded on the browser APIs existing so a server render
     * and a jsdom test take the straight path rather than throwing.
     */
    const decodable =
      /^image\//.test(file.type) &&
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function" &&
      typeof Image === "function"

    if (!decodable) {
      take()

      return
    }

    const source = URL.createObjectURL(file)
    const probe = new Image()

    probe.onload = () => {
      URL.revokeObjectURL(source)

      const tooLarge = imageRefusal(probe.naturalWidth, probe.naturalHeight)

      if (tooLarge !== null) {
        setFileErrors((prev) => ({ ...prev, [field.id]: tooLarge }))

        return
      }

      take()
    }

    probe.onerror = () => {
      /* Not a refusal: a file this page cannot decode may still be one the
         registry opens, and the server measures it again regardless. */
      URL.revokeObjectURL(source)
      take()
    }

    probe.src = source
  }

  const clearFile = (field: RenderableField) => {
    clearTimeout(scanTimers.current[field.id])

    setFileErrors((prev) => ({ ...prev, [field.id]: "" }))
    setFileBytes((prev) => ({ ...prev, [field.id]: 0 }))
    setFileScanning((prev) => ({ ...prev, [field.id]: false }))
    setFiles((prev) => {
      const next = new Map(prev)

      next.delete(field.id)

      return next
    })
    answer(field.id, "")
  }

  /** What the file field needs to upload, or nothing for every other type. */
  const uploadFor = (field: RenderableField): FileUploadHandlers | null => {
    if (controlKind(field.type) !== "file") {
      return null
    }

    return {
      onFile: (file) => chooseFile(field, file),
      onClear: () => clearFile(field),
      scanning: fileScanning[field.id] === true,
      meta: fileMeta[field.id] ?? null,
      short: form.short ?? "",
    }
  }

  /** Whether any file is still being checked, which holds Continue. */
  const stillScanning = Object.values(fileScanning).some((on) => on === true)

  const context: CheckContext = {
    matricPattern: form.settings.matricPattern,
    matricExample: form.settings.matricExample,
    short: form.short,
  }

  const brand = form.brand?.color ?? "#1D5FBF"
  const labels = stepLabels(steps)
  const onReview = step >= steps.length
  const heading = stepHeading(steps, step)
  const local = stepRefusals(steps, step, answers, form.consent, context)

  /*
   * THE SERVER'S VERDICT WINS ON A FIELD BOTH REFUSED, and only for fields on
   * THIS step.
   *
   * IT IS THE MORE SPECIFIC OF THE TWO: it checks the matric number against
   * the registry's admission list, which this form cannot see at all
   * (B94 §17), and it is what decides whether the submission is taken.
   *
   * AND ONLY THIS STEP'S, because the count under the heading says how many
   * answers need fixing BEFORE YOU CONTINUE — merging a refusal for a field
   * two steps back would make that sentence count something the student
   * cannot see. They are not lost: the effect below moves the student to the
   * step the first one is on.
   */
  const onThisStep = new Set(
    onReview
      ? form.consent === null
        ? []
        : [form.consent.id]
      : fieldsOn(steps, step, answers).map((each) => each.id)
  )

  const refusals = new Map(local)
  let fromServer = false

  for (const [id, refusal] of serverRefusals ?? []) {
    if (!onThisStep.has(id)) {
      continue
    }

    if (corrected.has(id)) {
      continue
    }

    refusals.set(id, refusal)
    fromServer = true
  }

  /*
   * SHOWN ONCE THE STEP HAS BEEN TRIED, or as soon as the server has refused
   * something on it — a student who pressed Submit has tried.
   */
  const shown = tried.has(step) || fromServer
  const counted = shown ? errorBannerSaid(refusals.size) : null

  const go = (to: number) => {
    setStep(to)
    setReached(Math.max(reached, to))
    keep(answers, to)

    /*
     * ASKED ON ARRIVAL, and only when arriving from somewhere else — pressing
     * Back from the review and returning asks again, which is right, but
     * pressing Edit and coming back is the same journey and the same answers.
     * The page decides whether that is worth a second request; this only says
     * when the student got here.
     */
    if (to >= steps.length && step !== to) {
      onReachReview?.(answers)
    }
  }

  const forward = () => {
    if (refusals.size > 0) {
      setTried(new Set(tried).add(step))

      return
    }

    /*
     * HELD WHILE ANY FILE IS STILL BEING CHECKED, as drawn. Submitting mid-
     * check would send a file the form has not finished measuring, and the
     * server would answer with a refusal the student could have been spared.
     * Checked across EVERY field, not just this step's: the files were chosen
     * on an earlier step and the submit is what sends them.
     */
    if (onReview && stillScanning) {
      setHeld(FILES_STILL_SCANNING)

      return
    }

    if (onReview) {
      setHeld("")
      onSubmit(answers, files)

      return
    }

    go(stepAfter(step, steps.length))
  }

  const startOver = () => {
    clearProgress(slug, shelf)
    setAnswers(new Map())
    setStep(0)
    setReached(0)
    setTried(new Set())
    setResumed(false)
    setSaved("")
  }

  const welcome = (form.brand?.welcome ?? "").trim()

  /*
   * THE LATE BANNER COMES FROM THE ONE PLACE THAT COMPOSES IT.
   * `studentFormView` already builds this sentence for the OPEN state, from
   * the server's `late` flag and the house date formatter. A first draft of
   * this file wrote the sentence again with `Intl.DateTimeFormat` — two
   * compositions of one sentence and two date formatters, which is how "15
   * Nov 2026" becomes "15 November 2026" on one surface a year from now.
   */
  const view = studentFormView(form)
  const lateBanner = view.kind === "form" ? view.lateBanner : null

  return (
    <>
      {/* The progress strip — canvas `:56-66`. */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "14px 16px",
          marginTop: -12,
        }}
      >
        <div style={{ display: "flex", gap: 6 }}>
          {progressStrip(labels, step, reached, brand).map((row, index) => (
            <button
              key={row.label + String(index)}
              type="button"
              title={row.label}
              disabled={!row.reachable}
              onClick={() => row.reachable && go(index)}
              style={{
                flex: 1,
                minWidth: 0,
                cursor: row.reachable ? "pointer" : "default",
                /*
                 * A BUTTON'S OWN CHROME RESET. These rows are drawn as bare
                 * `div`s with an onClick; they are buttons here because they
                 * move focus and answer the keyboard, and a UA button brings
                 * its own border, background, padding and font.
                 */
                background: "none",
                border: "none",
                padding: 0,
                font: "inherit",
                textAlign: "left",
                appearance: "none",
              }}
            >
              <div
                style={{
                  height: 4,
                  borderRadius: 999,
                  background: row.bar,
                }}
              />
              <div
                style={{
                  fontSize: 11,
                  fontWeight: row.weight,
                  color: row.color,
                  marginTop: 6,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.label}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* The late banner — canvas `:67`, drawn from the server's own flag. */}
      {lateBanner === null ? null : (
        <div
          style={{
            background: "var(--warn-bg)",
            color: "var(--warn)",
            borderRadius: 12,
            padding: "10px 14px",
            fontSize: 12.5,
            lineHeight: 1.5,
            marginTop: 14,
          }}
        >
          {lateBanner}
        </div>
      )}

      {/* The welcome paragraph, on the first step of a fresh form (`:68`). */}
      {step === 0 && !resumed && welcome !== "" ? (
        <div
          style={{
            fontSize: 13.5,
            color: "var(--txt2)",
            lineHeight: 1.6,
            margin: "16px 4px 0",
            textWrap: "pretty",
          }}
        >
          {welcome}
        </div>
      ) : null}

      {/* The resume bar — canvas `:69`. */}
      {resumed && step === 0 ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "var(--card)",
            borderRadius: 12,
            boxShadow: "var(--shadow-card)",
            padding: "10px 14px",
            marginTop: 12,
            fontSize: 12.5,
          }}
        >
          <span style={{ flex: 1, color: "var(--txt2)" }}>{RESUMED_SAID}</span>
          <button
            type="button"
            onClick={startOver}
            style={{
              color: "var(--neg)",
              whiteSpace: "nowrap",
              background: "none",
              border: "none",
              padding: 0,
              font: "inherit",
              cursor: "pointer",
            }}
          >
            {START_OVER_LABEL}
          </button>
        </div>
      ) : null}

      {/* The step card — canvas `:71-137`. */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "22px 22px 18px",
          marginTop: 14,
        }}
      >
        <div
          className="register-mono"
          style={{ fontSize: 11, letterSpacing: ".08em", color: brand }}
        >
          {stepNumberSaid(step, steps.length)}
        </div>
        <div
          style={{
            fontSize: 19,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            marginTop: 4,
          }}
        >
          {heading.title}
        </div>
        {heading.description === null ? null : (
          <div
            style={{
              fontSize: 13,
              color: "var(--txt3)",
              marginTop: 4,
              lineHeight: 1.5,
            }}
          >
            {heading.description}
          </div>
        )}

        {counted === null ? null : (
          <div
            style={{
              background: "var(--neg-bg)",
              color: "var(--neg)",
              borderRadius: 10,
              padding: "9px 12px",
              fontSize: 12.5,
              marginTop: 14,
            }}
          >
            {counted}
          </div>
        )}

        {onReview ? (
          <ReviewList
            form={form}
            answers={answers}
            onEdit={go}
            refusals={refusals}
            shown={shown}
            brand={brand}
            onAnswer={answer}
            context={context}
            /*
             * NO FEE BOX ON AN APPLY FORM — `feesOn: !apply` (`:370`).
             *
             * ⚠ BEHAVIOUR, NOT WORDING. An apply form raises no fees on submit:
             * the fee, where a school charges one, is paid at the admission
             * hub's Pay step before the form ever opens. Drawing the box here
             * would quote an applicant a second charge for something they have
             * already paid.
             */
            fees={form.kind === "apply" ? null : fees}
          />
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              marginTop: 18,
            }}
          >
            {fieldsOn(steps, step, answers).map((field) => {
              /*
                THE PROGRAMME QUESTION IS REWRITTEN BEFORE IT IS DRAWN — a
                `select` over the filtered list, or a `note` when the school
                has opened nothing. `:231` reassigns the field's own type and
                options in the same way, and it is the only way `FieldRender`
                can draw this field without knowing what a programme is.
              */
              const drawn = isProgrammeField(field)
                ? programmeControl({
                    field,
                    fields: allFields(steps),
                    answers,
                    facets,
                    short: form.short ?? "",
                    slug,
                  })
                : /*
                    AND A CALENDAR-FED SELECT IS REWRITTEN THE SAME WAY —
                    B223 §4. The options are not in the field: they are the
                    school's semesters, served beside the form, and the option
                    VALUE is the semester's id because the application stores
                    the semester rather than its name.
                  */
                  isCalendarFed(field)
                  ? calendarControl(field, form.settings.semesters)
                  : null

              return (
                <FieldWithRefusal
                  key={field.id}
                  field={drawn?.field ?? field}
                  /*
                    A STALE HELD ANSWER IS DRAWN BLANK. A resumed draft can
                    carry a programme that no longer qualifies with no change
                    event to clear it, and a `select` whose value is absent
                    from its options renders empty anyway — so this makes the
                    control and the validator agree that nothing is chosen,
                    and the field refuses on Continue rather than submitting a
                    programme the filter hides.
                  */
                  answer={drawn?.stale === true ? "" : answers.get(field.id)}
                  brand={brand}
                  onAnswer={(value) => answer(field.id, value)}
                  refusal={shown ? refusals.get(field.id) : undefined}
                  context={context}
                  optionLabels={drawn?.labels}
                  upload={uploadFor(field)}
                  examReference={form.examReference}
                  /*
                    Shown whether or not the step has been tried: a refused
                    file and a file still checking are both answers to
                    something the student just did, not a rule they have yet
                    to meet.
                  */
                  fileSaid={
                    fileErrors[field.id] ||
                    (fileScanning[field.id] === true
                      ? FILES_STILL_SCANNING
                      : "")
                  }
                />
              )
            })}
          </div>
        )}

        {/* The form-level refusal — canvas `:172`, drawn between the review
            and the nav row. */}
        {held === "" ? null : (
          <div
            style={{
              background: "var(--neg-bg)",
              color: "var(--neg)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12.5,
              marginTop: 12,
            }}
          >
            {held}
          </div>
        )}

        {/* The nav row — canvas `:133-136`. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          {step > 0 ? (
            <button
              type="button"
              onClick={() => go(stepBefore(step))}
              style={{
                fontSize: 13.5,
                color: "var(--txt2)",
                border: "1px solid var(--line-strong)",
                borderRadius: 11,
                padding: "11px 16px",
                cursor: "pointer",
                background: "none",
                fontFamily: "inherit",
              }}
            >
              Back
            </button>
          ) : null}

          <div
            style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt4)" }}
          >
            {saved}
          </div>

          <button
            type="button"
            onClick={forward}
            disabled={busy === true}
            style={{
              background: brand,
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              padding: "12px 22px",
              borderRadius: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {onReview ? submitLabel(form.kind) : "Continue"}
          </button>
        </div>

        {/*
         * THE FORM-LEVEL BANNER SITS UNDER THE NAV ROW, where the canvas
         * draws it (`:130`) — below the controls rather than above them,
         * because it is the answer to pressing the button that is right
         * there.
         */}
        {(banner ?? null) === null ? null : (
          <div
            style={{
              background: "var(--neg-bg)",
              color: "var(--neg)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12.5,
              marginTop: 12,
            }}
          >
            {banner}
          </div>
        )}
      </div>
    </>
  )
}

/**
 * The submit button's label.
 *
 * THE DRAWN LABEL HAS TWO FORMS — "Submit & continue to payment" when the
 * registration raises a fee due now, and "Submit registration" when it does
 * not (`:278`). The fee quote is S9B.8, so the form cannot yet tell which it
 * is, and the one that promises nothing is the safe half: a student sent to a
 * payment screen that does not exist would be worse off than one who finds
 * there is something to pay after submitting.
 */
export const SUBMIT_LABEL = "Submit registration"

/**
 * An APPLY form's submit label — B209 §1.
 *
 * The canvas picks between three (`:375`): "Submit application" when the form
 * is an apply form, then the register form's two. An apply form never reaches
 * the other two, because it raises no fees on submit at all — the fee, where a
 * school charges one, is paid at the admission hub before the form opens.
 */
export const APPLY_SUBMIT_LABEL = "Submit application"

/**
 * The label this form's submit button carries.
 *
 * ⚠ THE KIND DECIDES, NOT THE FEE QUOTE. An apply form has no quote to wait
 * for, so it is the one case the form can answer immediately and correctly.
 */
export function submitLabel(kind: string | undefined): string {
  return kind === "apply" ? APPLY_SUBMIT_LABEL : SUBMIT_LABEL
}

/** One field with the line that is drawn under it when it is refused. */
function FieldWithRefusal({
  field,
  answer,
  brand,
  onAnswer,
  refusal,
  context,
  optionLabels,
  upload,
  fileSaid,
  examReference,
}: {
  field: RenderableField
  answer: Answer
  brand: string
  onAnswer: (value: Answer) => void
  refusal: AnswerRefusal | undefined
  context: CheckContext
  optionLabels?: Record<string, string> | null
  upload?: FileUploadHandlers | null
  fileSaid?: string

  /*
   * THE SUBJECTS AND GRADES A RESULTS GRID IS DRAWN FROM, served with the form
   * and threaded down because `FieldRender` cannot invent them.
   *
   * ⚠ WITHOUT IT A GRID DRAWS AN EMPTY SUBJECT PICKER — every row offers
   * nothing, the applicant cannot answer, and nothing on screen says why. The
   * grades have a fallback in `composite-controls`; the thirty-six subjects
   * cannot, because a wrong list is worse than a missing one: the server
   * measures the answer against its own.
   */
  examReference?: ExamReference | null
}) {
  /*
   * THE FILE'S OWN WORD COMES FIRST, which is the drawn order:
   * `S.fileErr[f.id] || Q.check(...)`. A rejected file leaves the previous
   * answer in place, so the answer check may have nothing to say while the
   * student still needs telling why the file they just picked was refused —
   * and where both have something, the file is the thing they just did.
   */
  const said =
    (fileSaid ?? "") !== ""
      ? (fileSaid as string)
      : refusal === undefined
        ? ""
        : answerRefusalSaid(refusal, field, context)

  return (
    <div>
      <FieldRender
        field={field}
        answer={answer}
        brand={brand}
        onAnswer={onAnswer}
        optionLabels={optionLabels}
        upload={upload}
        examReference={examReference}
      />
      {said === "" ? null : (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
          {said}
        </div>
      )}
    </div>
  )
}

/** The review step — the answers by step, then the consent box (`:256`). */
function ReviewList({
  form,
  answers,
  onEdit,
  refusals,
  shown,
  brand,
  onAnswer,
  context,
  fees,
}: {
  form: PublicFormOpen
  answers: Map<number, Answer>
  onEdit: (step: number) => void
  refusals: ReturnType<typeof stepRefusals>
  shown: boolean
  brand: string
  onAnswer: (field: number, value: Answer) => void
  context: CheckContext
  fees?: React.ReactNode
}) {
  return (
    <div style={{ marginTop: 18 }}>
      {reviewSections(form.steps, answers).map((section) => (
        <div key={section.step} style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, flex: 1 }}>
              {section.title}
            </div>
            <button
              type="button"
              onClick={() => onEdit(section.step)}
              style={{
                fontSize: 12.5,
                color: brand,
                background: "none",
                border: "none",
                padding: 0,
                font: "inherit",
                cursor: "pointer",
              }}
            >
              Edit
            </button>
          </div>

          {section.rows.map((row) => (
            <div
              key={row.label}
              style={{
                display: "flex",
                gap: 12,
                padding: "7px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 13,
              }}
            >
              <span style={{ color: "var(--txt3)", flex: "0 0 45%" }}>
                {row.label}
              </span>
              <span>{row.value}</span>
            </div>
          ))}
        </div>
      ))}

      {/*
       * THE MONEY SITS BETWEEN THE ANSWERS AND THE AGREEMENT, which is the
       * canvas's order (`:113-128` then `:129`): a student reads what they
       * said, then what it costs, then agrees to both.
       */}
      {fees}

      {form.consent === null ? null : (
        <div style={{ marginTop: 14 }}>
          <FieldWithRefusal
            field={form.consent}
            answer={answers.get(form.consent.id)}
            brand={brand}
            onAnswer={(value) =>
              form.consent === null
                ? undefined
                : onAnswer(form.consent.id, value)
            }
            refusal={shown ? refusals.get(form.consent.id) : undefined}
            context={context}
          />
        </div>
      )}
    </div>
  )
}
