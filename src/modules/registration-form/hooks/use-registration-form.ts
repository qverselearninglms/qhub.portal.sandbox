"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  registrationFormKeys,
  registrationFormService,
} from "../services/registration-form.service"
import type { SubmissionFilter } from "../components/submissions"
import type {
  RegistrationFormDraftRead,
  RegistrationFormWriteRead,
} from "../types"

/**
 * The draft, the palette, the locked fields and the checklist — S9A.1.
 *
 * NO TENANT ARGUMENT. The builder's routes are tenant-host, so the host the
 * portal is already on decides whose form this is. A tenant id in the key
 * would be a second source of truth for something the request cannot vary.
 */
export function useRegistrationFormDraft() {
  return useQuery({
    queryKey: registrationFormKeys.draft(),
    queryFn: () => registrationFormService.draft(),
  })
}

/**
 * The live version and the public address, for the header's chip, button and
 * head line.
 *
 * SEPARATE FROM THE DRAFT so the header paints as soon as either lands: the
 * draft is the larger read and the chip does not wait on it.
 */
export function useRegistrationFormVersions() {
  return useQuery({
    queryKey: registrationFormKeys.versions(),
    queryFn: () => registrationFormService.versions(),
  })
}

/**
 * The admission-list count, for the one tab badge that has one.
 *
 * ITS OWN QUERY rather than a field on another read, so the badge can arrive
 * late without holding up the strip, and so S9A.8's own list read can share
 * nothing with it — the count is `meta.total` over the whole table, while
 * that tab's list is capped.
 */
export function useAdmissionListCount() {
  return useQuery({
    queryKey: registrationFormKeys.admissionListCount(),
    queryFn: () => registrationFormService.admissionListCount(),
  })
}

/**
 * EVERY BUILDER WRITE MERGES ITS ANSWER INTO THE DRAFT CACHE — S9A.2a.
 *
 * A write answers the NARROW envelope, `{ draft, checklist }`. The draft
 * cache holds `{ draft, palette, lockedFields, checklist }`, and neither the
 * palette nor the locked-field list can change as a result of a write — the
 * server does not resend them for that reason. So this splices the two keys
 * that did change and KEEPS the two that did not.
 *
 * `setQueryData` AND NOT `invalidateQueries`, because the server has just
 * sent the new state: refetching would ask for what we are holding, and the
 * strip would flicker through a pending render on every keystroke-committed
 * rename.
 *
 * IT DOES NOTHING IF THE CACHE IS EMPTY. A write cannot happen before the
 * read that drew the control, so this is defensive rather than reachable —
 * and seeding a half-populated entry from a write would leave the palette
 * undefined, which is the one shape the surface cannot draw.
 */
function useBuilderWrite<TArgs>(
  act: (args: TArgs) => Promise<RegistrationFormWriteRead>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (answer) => {
      queryClient.setQueryData<RegistrationFormDraftRead>(
        registrationFormKeys.draft(),
        (held) =>
          held === undefined
            ? held
            : { ...held, draft: answer.draft, checklist: answer.checklist }
      )
    },
  })
}

/** Add a step — it lands last among the stored steps. */
export function useAddStep() {
  return useBuilderWrite(({ title }: { title: string }) =>
    registrationFormService.addStep(title)
  )
}

/** Rename a step, or change its one-line description. */
export function useUpdateStep() {
  return useBuilderWrite(
    ({
      stepId,
      patch,
    }: {
      stepId: number
      patch: { title?: string | null; description?: string | null }
    }) => registrationFormService.updateStep(stepId, patch)
  )
}

/** Reorder the steps — the whole order, which is what the server takes. */
export function useReorderSteps() {
  return useBuilderWrite(({ stepIds }: { stepIds: number[] }) =>
    registrationFormService.reorderSteps(stepIds)
  )
}

/** Remove a step and its fields. Not undoable; see the service. */
export function useRemoveStep() {
  return useBuilderWrite(({ stepId }: { stepId: number }) =>
    registrationFormService.removeStep(stepId)
  )
}

/** Add a field to a step — it lands last in it. */
export function useAddField() {
  return useBuilderWrite(
    ({
      stepId,
      body,
    }: {
      stepId: number
      body: {
        type: string
        label: string
        required?: boolean
        options?: string[]
        help?: string
        accept?: string[]
        maxMB?: number
      }
    }) => registrationFormService.addField(stepId, body)
  )
}

/** Reorder one step's fields — the whole order, which is what the server takes. */
export function useReorderFields() {
  return useBuilderWrite(
    ({ stepId, fieldIds }: { stepId: number; fieldIds: number[] }) =>
      registrationFormService.reorderFields(stepId, fieldIds)
  )
}

/** Edit one field — the inspector's write. */
/**
 * Publish the next version.
 *
 * NOT a `useBuilderWrite`: this answers the new VERSION row, not
 * `{ draft, checklist }`, so there is nothing to splice into the draft cache.
 * What it does instead is invalidate the versions read, because the header's
 * chip, its publish label and the tab's list are all derived from it.
 */
/**
 * The live list, keyed by its filter and search so each view is cached on its
 * own — and so a typed search does not discard the unfiltered list behind it.
 */
export function useAdmissionList(filter: string, search: string) {
  return useQuery({
    queryKey: registrationFormKeys.admissionList(filter, search),
    queryFn: () => registrationFormService.admissionList(filter, search),
  })
}

/**
 * WHO HAS REGISTERED — S9A.10.
 *
 * KEYED BY FILTER AND SEARCH, like the admission list's, so each view caches
 * on its own and a typed search does not discard the unfiltered list behind
 * it.
 *
 * THE READ IS NOT PAGED, AND THAT IS THE SERVER'S SHAPE, NOT A CHOICE MADE
 * HERE. `RegistrationSubmissionsRead::rows()` answers every submission the
 * form has, because the four KPIs and the three chip counts are all sums over
 * the whole intake and the canvas's own table renders every row (`:365`).
 * REPORTED: a school with a large intake will carry that in one response, and
 * paging it needs the KPIs and counts to keep arriving whole — a server-side
 * change, not a client one.
 */
export function useSubmissions(filter: SubmissionFilter, search: string) {
  return useQuery({
    queryKey: registrationFormKeys.submissions(filter, search),
    queryFn: () => registrationFormService.submissions(filter, search),
  })
}

/**
 * One registration, whole.
 *
 * NOT FETCHED UNTIL A ROW IS OPENED. The detail carries every answer the
 * student gave, which is the heaviest read in the module and worth nothing
 * until the modal is on screen.
 */
export function useSubmission(id: number | null) {
  return useQuery({
    queryKey: registrationFormKeys.submission(id ?? 0),
    queryFn: () => registrationFormService.submission(id as number),
    enabled: id !== null,
  })
}

/**
 * The intake as a file.
 *
 * A MUTATION THOUGH IT WRITES NOTHING TO THE FORM, for the reason
 * `useCheckAdmissionList` is one: it must run when the registrar presses the
 * button and must never be replayed from a cache. It DOES write — the server
 * records the export in the audit log — so a replayed query would log a
 * second export that nobody asked for.
 */
export function useExportSubmissions() {
  return useMutation({
    mutationFn: () => registrationFormService.exportSubmissions(),
  })
}

export function useAdmissionUploads() {
  return useQuery({
    queryKey: registrationFormKeys.admissionUploads(),
    queryFn: () => registrationFormService.admissionUploads(),
  })
}

/**
 * Check a file. NOT a query: it takes a file the registrar just chose, writes
 * nothing, and must not be replayed from a cache.
 */
export function useCheckAdmissionList() {
  return useMutation({
    mutationFn: ({ file }: { file: File }) =>
      registrationFormService.checkAdmissionList(file),
  })
}

/**
 * Import a file.
 *
 * INVALIDATES THREE READS, because one import moves all of them: the list
 * itself, the history card above it, and the tab badge's count in the shell.
 * The draft is untouched — an import writes students, not the form.
 */
export function useImportAdmissionList() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ file, mode }: { file: File; mode: "MERGE" | "REPLACE" }) =>
      registrationFormService.importAdmissionList(file, mode),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionListAll(),
      })
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionUploads(),
      })
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionListCount(),
      })
    },
  })
}

export function usePublishVersion() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => registrationFormService.publishVersion(),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.versions(),
      }),
  })
}

/**
 * Put a missing locked field back (B110 §3).
 *
 * A BUILDER WRITE LIKE ANY OTHER, which is what the ruling calls it — so it
 * splices the draft AND the checklist the server answers with, and the
 * `LOCKED_FIELD_MISSING` line that offered the action disappears without a
 * refetch. That is the only feedback the action has: there is no toast for it
 * in any bundle.
 */
export function useRestoreLockedField() {
  return useBuilderWrite((key: string) =>
    registrationFormService.restoreLockedField(key)
  )
}

export function useUploadLogo() {
  return useBuilderWrite(({ file }: { file: File }) =>
    registrationFormService.uploadLogo(file)
  )
}

export function useUpdateBranding() {
  return useBuilderWrite((patch: Record<string, unknown>) =>
    registrationFormService.updateBranding(patch)
  )
}

export function useUpdateSettings() {
  return useBuilderWrite((patch: Record<string, unknown>) =>
    registrationFormService.updateSettings(patch)
  )
}

export function useDuplicateField() {
  return useBuilderWrite(
    ({ fieldId, label }: { fieldId: number; label: string }) =>
      registrationFormService.duplicateField(fieldId, label)
  )
}

export function useRemoveField() {
  return useBuilderWrite(({ fieldId }: { fieldId: number }) =>
    registrationFormService.removeField(fieldId)
  )
}

export function useMoveFieldToStep() {
  return useBuilderWrite(
    ({ fieldId, stepId }: { fieldId: number; stepId: number }) =>
      registrationFormService.moveFieldToStep(fieldId, stepId)
  )
}

export function useUpdateField() {
  return useBuilderWrite(
    ({ fieldId, patch }: { fieldId: number; patch: Record<string, unknown> }) =>
      registrationFormService.updateField(fieldId, patch)
  )
}
