"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

import {
  infrastructureKeys,
  infrastructureService,
} from "@/modules/platform-infrastructure/services/infrastructure.service"

export function useInfrastructure(tenantId: number) {
  return useQuery({
    queryKey: infrastructureKeys.tenant(tenantId),
    queryFn: () => infrastructureService.show(tenantId),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
    // The write window runs down on the clock, so the panel has to notice it
    // running out rather than keep offering operations that will be refused.
    refetchInterval: 30_000,
  })
}

/**
 * The named operations.
 *
 * One hook for all of them because they share a failure mode worth handling
 * once: the API refuses with a 409 when writes are not open, and that refusal
 * should read as "enable writes", not as "the console is broken".
 */
export function useInfrastructureOperation(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (op: {
      kind: "enableWrites" | "disableWrites" | "migrate" | "backup" | "rotate"
    }) => {
      switch (op.kind) {
        case "enableWrites":
          return infrastructureService.enableWrites(tenantId)
        case "disableWrites":
          return infrastructureService.disableWrites(tenantId)
        case "migrate":
          return infrastructureService.migrate(tenantId)
        case "backup":
          return infrastructureService.backup(tenantId)
        case "rotate":
          return infrastructureService.rotate(tenantId)
      }
    },
    onSuccess: (_result, op) => {
      const said: Record<typeof op.kind, string> = {
        enableWrites: "Writes enabled for this session",
        disableWrites: "Writes closed",
        migrate: "Pending migrations run",
        backup: "Backup taken",
        rotate: "Credentials rotated — the old one is valid for 24 hours",
      }

      toast.success(said[op.kind])
      void queryClient.invalidateQueries({
        queryKey: infrastructureKeys.tenant(tenantId),
      })
    },
    onError: (error) =>
      toast.error("That operation did not run", {
        description: envelopeMessage(error, "Nothing was changed."),
      }),
  })
}

/**
 * Loading a backup back over the live database.
 *
 * Its own hook rather than a fifth arm of useInfrastructureOperation: it is
 * the only operation here that carries a value (the typed institution name),
 * and it is the only one whose failure can leave work half done — the service
 * takes a fresh backup first and records where it stopped
 * (TenantInfrastructureService.php:638-664), so neither "that operation did
 * not run" nor "nothing was changed" is a sentence this may say.
 */
export function useRestoreBackup(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (restore: { backupId: number; confirm: string }) =>
      infrastructureService.restoreBackup(
        tenantId,
        restore.backupId,
        restore.confirm
      ),
    onSuccess: () => {
      toast.success("Restored — a fresh backup was taken before it ran")
      // Everything, not this panel's key. The other named operations
      // invalidate only `infrastructureKeys.tenant` because migrate, backup
      // and rotate do not touch the school's rows; a restore replaces the
      // whole database those rows come from, so every cache read out of it is
      // now wrong — the institution record itself and the drawer's people,
      // audit, media and billing tabs, each with its own key. A narrower call
      // would be a list to keep in step with every tab added after this one,
      // and the cost of missing one is an operator reading counts out of a
      // database that no longer exists.
      void queryClient.invalidateQueries()
    },
    onError: (error) => {
      toast.error("That restore did not complete", {
        description: envelopeMessage(
          error,
          "The audit trail says where it stopped."
        ),
      })
      // Both arms, for the same reason and more so: a restore that failed
      // part-way changed the backup history (the safety copy it took is in
      // it) and may have got some way into loading the dump before it
      // stopped, so what the caches hold is not what is in the database
      // either.
      void queryClient.invalidateQueries()
    },
  })
}

/**
 * The compute gate.
 *
 * Separate from useInfrastructureOperation because it carries a code and
 * fails in its own particular way — "that code was not accepted" and "this
 * account has no authenticator" are different problems with different fixes,
 * and the API distinguishes them.
 */
export function useMigrateStorage(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => infrastructureService.migrateStorage(tenantId),
    onSuccess: () => {
      // Says what is actually happening: the copy runs in the background and
      // nothing is deleted while it does.
      toast.success(
        "Moving files — nothing is deleted until every file verifies"
      )
      void queryClient.invalidateQueries({
        queryKey: ["platform-infrastructure", tenantId],
      })
    },
    onError: (error) =>
      toast.error("Could not start that move", {
        description: envelopeMessage(error, "Nothing was moved."),
      }),
  })
}

export function useRetryDomain(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => infrastructureService.retryDomain(tenantId),
    onSuccess: () => {
      // Deliberately not "done": issuance can still fail, and the card's own
      // state says which. Claiming success here would contradict it.
      toast.success("Asked again for a certificate")
      void queryClient.invalidateQueries({
        queryKey: ["platform-infrastructure", tenantId],
      })
    },
    onError: (error) =>
      toast.error("Could not request a certificate", {
        description: envelopeMessage(error, "Nothing changed."),
      }),
  })
}

export function useComputeGate(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (code: string | null): Promise<void> => {
      if (code === null) {
        await infrastructureService.disableComputeWrites(tenantId)

        return
      }

      await infrastructureService.enableComputeWrites(tenantId, code)
    },
    onSuccess: (_result, code) => {
      toast.success(
        code === null
          ? "Compute writes closed"
          : "Compute writes open for 10 minutes"
      )
      void queryClient.invalidateQueries({
        queryKey: infrastructureKeys.tenant(tenantId),
      })
    },
    onError: (error) =>
      toast.error("Compute writes were not opened", {
        description: envelopeMessage(error, "The gate is unchanged."),
      }),
  })
}

export function useSetStorageQuota(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (bytes: number | null) =>
      infrastructureService.setQuota(tenantId, bytes),
    onSuccess: (_result, bytes) => {
      toast.success(bytes === null ? "Quota cleared" : "Quota set")
      void queryClient.invalidateQueries({
        queryKey: infrastructureKeys.tenant(tenantId),
      })
    },
    onError: (error) =>
      toast.error("Could not set that quota", {
        description: envelopeMessage(error, "The ceiling is unchanged."),
      }),
  })
}
