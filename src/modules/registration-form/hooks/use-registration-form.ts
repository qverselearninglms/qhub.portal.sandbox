"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

import {
  createRegistrationFormService,
  registrationFormKeys,
} from "../services/registration-form.service"
import { useRegistrationFormHost } from "@/modules/registration-form/host"
import type { SubmissionFilter } from "../components/submissions"
import type {
  RegistrationFormDraftRead,
  RegistrationFormWriteRead,
} from "../types"

/**
 * The draft, the palette, the locked fields and the checklist — S9A.1.
 *
 * THE HOST COMES FROM CONTEXT — B141 §1.2. This used to say "NO TENANT
 * ARGUMENT … a tenant id in the key would be a second source of truth for
 * something the request cannot vary", which was true while the builder only
 * ran on the school's own host: there, the host IS the tenant.
 *
 * The console mounts the same screen for any school, so the request varies
 * and the key has to say which one. `host.tsx` carries the whole argument,
 * including what went wrong without it.
 */
export function useRegistrationFormDraft(kind = "register") {
  const host = useRegistrationFormHost()
  const service = useMemo(
    () => createRegistrationFormService(host, kind),
    [host, kind]
  )

  return useQuery({
    queryKey: registrationFormKeys.draft(host, kind),
    queryFn: () => service.draft(),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.versions(host),
    queryFn: () => service.versions(),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.admissionListCount(host),
    queryFn: () => service.admissionListCount(),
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
  /*
   * THE HOST, BUT NOT A SERVICE. This hook is handed the write to perform —
   * each caller has already bound its own service method — so all it needs
   * the host for is the cache key it merges the answer into.
   */
  const host = useRegistrationFormHost()

  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (answer) => {
      queryClient.setQueryData<RegistrationFormDraftRead>(
        registrationFormKeys.draft(host),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(({ title }: { title: string }) =>
    service.addStep(title)
  )
}

/** Rename a step, or change its one-line description. */
export function useUpdateStep() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(
    ({
      stepId,
      patch,
    }: {
      stepId: number
      patch: { title?: string | null; description?: string | null }
    }) => service.updateStep(stepId, patch)
  )
}

/** Reorder the steps — the whole order, which is what the server takes. */
export function useReorderSteps() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(({ stepIds }: { stepIds: number[] }) =>
    service.reorderSteps(stepIds)
  )
}

/** Remove a step and its fields. Not undoable; see the service. */
export function useRemoveStep() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(({ stepId }: { stepId: number }) =>
    service.removeStep(stepId)
  )
}

/** Add a field to a step — it lands last in it. */
export function useAddField() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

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
    }) => service.addField(stepId, body)
  )
}

/** Reorder one step's fields — the whole order, which is what the server takes. */
export function useReorderFields() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(
    ({ stepId, fieldIds }: { stepId: number; fieldIds: number[] }) =>
      service.reorderFields(stepId, fieldIds)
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.admissionList(host, filter, search),
    queryFn: () => service.admissionList(filter, search),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.submissions(host, filter, search),
    queryFn: () => service.submissions(filter, search),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.submission(host, id ?? 0),
    queryFn: () => service.submission(id as number),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useMutation({
    mutationFn: () => service.exportSubmissions(),
  })
}

export function useAdmissionUploads() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useQuery({
    queryKey: registrationFormKeys.admissionUploads(host),
    queryFn: () => service.admissionUploads(),
  })
}

/**
 * Check a file. NOT a query: it takes a file the registrar just chose, writes
 * nothing, and must not be replayed from a cache.
 */
export function useCheckAdmissionList() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useMutation({
    mutationFn: ({ file }: { file: File }) => service.checkAdmissionList(file),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ file, mode }: { file: File; mode: "MERGE" | "REPLACE" }) =>
      service.importAdmissionList(file, mode),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionListAll(host),
      })
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionUploads(host),
      })
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.admissionListCount(host),
      })
    },
  })
}

/**
 * "Complete enrolment" — B155 §2, A2.
 *
 * ===================================================================
 * REPLACES THE DETAIL IT WAS CALLED FROM, AND INVALIDATES THE LIST
 * ===================================================================
 * Two different moves for two different reasons.
 *
 * The POST answers with the whole detail — the controller returns
 * `$this->read->detail($row->refresh())` — so the new state is already in
 * hand. Writing it into the cache means the panel closes and the pill flips
 * to "COMPLETE · ENROLLED" in one render, which is what the canvas draws
 * (`ceOn` goes false and `ceDoneOn` true from the same fact). Invalidating
 * instead would blank the modal for a round trip and then redraw it.
 *
 * The LIST is a different query and its row changed too — the same pill, and
 * the "Complete" KPI above it. That one has to be refetched, because the
 * answer in hand describes one submission and the list read carries counts
 * over the whole intake. `submissionsAll` is used rather than the exact key:
 * the tab's query is keyed by filter AND search, so the open view is one of
 * many and a repair changes which filter the row belongs to.
 *
 * NOT THE STUDENTS READ, which this write also affects — it creates a
 * `students` row. That list lives in another module with its own keys, is not
 * mounted behind this modal, and refetches on its own mount. Naming it here
 * would reach across a module boundary to invalidate a query that nobody
 * holding this modal open is looking at.
 */
export function useCompleteEnrolment() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: number
      body: {
        programId: number
        levelId: number | null
        entryMode: string
        modeOfStudy: string
        gender?: string
      }
    }) => service.completeEnrolment(id, body),
    onSuccess: (detail, { id }) => {
      queryClient.setQueryData(
        registrationFormKeys.submission(host, id),
        detail
      )

      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.submissionsAll(host),
      })
    },
  })
}

export function usePublishVersion() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => service.publishVersion(),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: registrationFormKeys.versions(host),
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
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite((key: string) => service.restoreLockedField(key))
}

export function useUploadLogo() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(({ file }: { file: File }) => service.uploadLogo(file))
}

export function useUpdateBranding() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite((patch: Record<string, unknown>) =>
    service.updateBranding(patch)
  )
}

export function useUpdateSettings() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite((patch: Record<string, unknown>) =>
    service.updateSettings(patch)
  )
}

export function useDuplicateField() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(
    ({ fieldId, label }: { fieldId: number; label: string }) =>
      service.duplicateField(fieldId, label)
  )
}

export function useRemoveField() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(({ fieldId }: { fieldId: number }) =>
    service.removeField(fieldId)
  )
}

export function useMoveFieldToStep() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(
    ({ fieldId, stepId }: { fieldId: number; stepId: number }) =>
      service.moveFieldToStep(fieldId, stepId)
  )
}

export function useUpdateField() {
  const host = useRegistrationFormHost()
  const service = useMemo(() => createRegistrationFormService(host), [host])

  return useBuilderWrite(
    ({ fieldId, patch }: { fieldId: number; patch: Record<string, unknown> }) =>
      service.updateField(fieldId, patch)
  )
}
