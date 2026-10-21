"use client"

import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import { reportRefusal } from "@/modules/platform-shared/MissingPermissionBanner"
import {
  CREATE_FOOTNOTE,
  MIN_CREDIT_UNITS_NOTE,
  createDraftIsReady,
  createRefusal,
  createdToast,
  degreeAwardOptions,
  emptyProgrammeDraft,
  normaliseProgrammeCode,
  suggestedMinCreditUnits,
} from "@/modules/platform-programmes/components/programme-create"
import {
  CHOOSE_DEPARTMENT,
  departmentFacultyLine,
  departmentOptionLabel,
  noDepartmentsSentence,
  selectableDepartments,
} from "@/modules/platform-programmes/components/programme-department"
import { programmeCategoryOptions } from "@/modules/platform-programmes/components/programme-list"
import { useCreateProgramme } from "@/modules/platform-programmes/hooks/use-platform-programmes"
import type {
  ConsoleDepartment,
  Programme,
} from "@/modules/platform-programmes/types"

const LABEL = { fontSize: 12, color: "var(--txt3)", marginBottom: 5 } as const

const FIELD = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "8px 9px",
  fontSize: 13,
  fontFamily: "inherit",
  color: "var(--txt)",
} as const

const PAIR = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 10,
} as const

/**
 * "+ NEW PROGRAMME" — B108 ruling 1, the dialog B107 held.
 *
 * ITS OWN FILE, unlike every other card on this surface, because it is the
 * only one that is modal: it owns a draft nothing else reads, and inlining
 * ~200 lines of it would have pushed `ProgrammesTab` past 1,700.
 *
 * THE DERIVATIONS ARE IN `programme-create.ts` and tested without a DOM. What
 * is here is the markup and the one thing only the mount can get wrong —
 * which of the eight refusals reaches the single error line.
 *
 * THE FACULTY LINE IS 11.5px TEXT, not the record card's dashed box: the
 * canvas draws the dialog's faculty as a quiet line under the department
 * select (`:155`) and the card's as a bordered field of its own (`:58`). Same
 * fact, two treatments, both the canvas's.
 */
export function NewProgrammeDialog({
  tenantId,
  shortName,
  departments,
  existing,
  onClose,
  onCreated,
}: {
  tenantId: number
  shortName: string
  departments: ConsoleDepartment[]
  /** The school's programmes, for the two local duplicate checks. */
  existing: Programme[]
  onClose: () => void
  onCreated: (programme: Programme) => void
}) {
  const [draft, setDraft] = useState(emptyProgrammeDraft)
  const [refusal, setRefusal] = useState<string | null>(null)
  const create = useCreateProgramme()

  /** Every edit clears the error, as the canvas's `setN` does. */
  const edit = (patch: Partial<typeof draft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setRefusal(null)
  }

  const awards = degreeAwardOptions(draft.programCategory)
  const offered = selectableDepartments(departments, draft.departmentId)

  const submit = () => {
    const said = createRefusal(draft, existing, departments, shortName)

    if (said !== null) {
      setRefusal(said)

      return
    }

    create.mutate(
      {
        tenantId,
        payload: {
          name: draft.name.trim(),
          code: draft.code,
          degreeType: draft.degreeType,
          programCategory: draft.programCategory,
          durationYears: draft.durationYears,
          /*
           * THE DEPARTMENT IS NON-NULL BY HERE — `createRefusal` has already
           * refused a null one. The cast is narrowing, not an assumption.
           */
          departmentId: draft.departmentId as number,
          minCreditUnits: Number(draft.minCreditUnits),
        },
      },
      {
        onSuccess: (programme) => {
          toast.success(createdToast(draft.name))
          onCreated(programme)
        },
        onError: (error: unknown) => {
          reportRefusal(error)

          /*
           * THE SERVER'S WORDS, IN THE DIALOG'S OWN ERROR LINE rather than a
           * toast. The two local duplicate checks can be beaten by another
           * operator between the listing and the press, and `name.unique` and
           * `code.unique` answer the same two sentences this dialog would
           * have shown — so they belong in the same place.
           */
          setRefusal(envelopeMessage(error, "The programme was not created."))
        },
      }
    )
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10,14,20,.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New programme"
        style={{
          width: "100%",
          maxWidth: 460,
          background: "var(--surface-solid)",
          borderRadius: 18,
          boxShadow: "var(--shadow-pop)",
          padding: "20px 22px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
            New programme
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              background: "none",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "6px 11px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Close
          </button>
        </div>

        <div>
          <div style={LABEL}>Name</div>
          <input
            value={draft.name}
            onChange={(event) => edit({ name: event.target.value })}
            placeholder="e.g. B.Sc. Biochemistry"
            aria-label="Programme name"
            style={FIELD}
          />
        </div>

        <div style={PAIR}>
          <div>
            <div style={LABEL}>Code</div>
            <input
              value={draft.code}
              onChange={(event) =>
                edit({ code: normaliseProgrammeCode(event.target.value) })
              }
              placeholder="e.g. BSC-BCH"
              aria-label="Programme code"
              style={{
                ...FIELD,
                fontFamily: "var(--font-geist-mono), monospace",
                textTransform: "uppercase",
              }}
            />
          </div>

          <div>
            <div style={LABEL}>Degree awarded</div>
            <select
              value={draft.degreeType}
              onChange={(event) => edit({ degreeType: event.target.value })}
              aria-label="Degree awarded"
              style={FIELD}
            >
              <option value="">Choose…</option>

              {awards.map((award) => (
                <option key={award} value={award}>
                  {award}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={PAIR}>
          <div>
            <div style={LABEL}>Category</div>
            {/*
              THE OPTIONS COME FROM `programmeCategoryOptions()`, whose value
              is the STORED key and whose label is the word. The canvas's own
              list is the four words as both, which `Rule::in` refuses.
            */}
            <select
              value={draft.programCategory}
              onChange={(event) =>
                /* Changing the category clears the degree — ruling 1. */
                edit({ programCategory: event.target.value, degreeType: "" })
              }
              aria-label="Category"
              style={FIELD}
            >
              {programmeCategoryOptions().map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={LABEL}>Duration</div>
            <select
              value={String(draft.durationYears)}
              onChange={(event) => {
                const years = Number(event.target.value)

                /*
                 * THE PREFILL FOLLOWS THE DURATION UNTIL THE OPERATOR EDITS
                 * THE FIELD — ruling 1. Once touched it is theirs, and a
                 * later duration change must not overwrite a senate-approved
                 * figure with 30 × years.
                 */
                edit(
                  draft.minTouched
                    ? { durationYears: years }
                    : {
                        durationYears: years,
                        minCreditUnits: String(suggestedMinCreditUnits(years)),
                      }
                )
              }}
              aria-label="Duration in years"
              style={FIELD}
            >
              {[1, 2, 3, 4, 5, 6].map((years) => (
                <option key={years} value={years}>
                  {years} {years === 1 ? "year" : "years"}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div style={LABEL}>Department</div>

          {departments.length === 0 ? (
            <div
              style={{
                fontSize: 12,
                color: "var(--warn)",
                background: "var(--warn-bg)",
                borderRadius: 9,
                padding: "9px 11px",
                lineHeight: 1.45,
              }}
            >
              {noDepartmentsSentence(shortName)}
            </div>
          ) : (
            <>
              <select
                value={
                  draft.departmentId === null ? "" : String(draft.departmentId)
                }
                onChange={(event) =>
                  edit({
                    departmentId:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  })
                }
                aria-label="Department"
                style={FIELD}
              >
                <option value="">{CHOOSE_DEPARTMENT}</option>

                {offered.map((department) => (
                  <option key={department.id} value={String(department.id)}>
                    {departmentOptionLabel(department)}
                  </option>
                ))}
              </select>

              {/*
                THE PLACEHOLDER IS SELECTABLE HERE, unlike the record card's.
                The card's is disabled because clearing a department would
                422; nothing is created yet, so choosing nothing is just an
                unfinished draft the refusal order already handles.
              */}
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 4,
                }}
              >
                {departmentFacultyLine(departments, draft.departmentId)}
              </div>
            </>
          )}
        </div>

        <div>
          <div style={LABEL}>Minimum credit units to graduate</div>
          <input
            value={draft.minCreditUnits}
            onChange={(event) =>
              edit({
                minCreditUnits: event.target.value.replace(/[^0-9]/g, ""),
                minTouched: true,
              })
            }
            inputMode="numeric"
            aria-label="Minimum credit units to graduate"
            style={{
              ...FIELD,
              fontFamily: "var(--font-geist-mono), monospace",
            }}
          />
          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 4 }}>
            {MIN_CREDIT_UNITS_NOTE}
          </div>
        </div>

        {refusal === null ? null : (
          <div style={{ fontSize: 12, color: "var(--neg)" }}>{refusal}</div>
        )}

        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 11.5, color: "var(--txt4)", flex: 1 }}>
            {CREATE_FOOTNOTE}
          </span>

          {/*
            IT GREYS BUT STAYS PRESSABLE — B107 ruling 2 is explicit that
            there is no disabled state, because a disabled button cannot say
            why it is disabled and the eight-step refusal is the whole point.
          */}
          <button
            type="button"
            onClick={submit}
            disabled={create.isPending}
            style={{
              background: createDraftIsReady(draft)
                ? "var(--accent)"
                : "var(--txt4)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "9px 15px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            Create draft
          </button>
        </div>
      </div>
    </div>
  )
}
