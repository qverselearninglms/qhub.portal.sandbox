"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

import {
  platformSettingsKeys,
  platformSettingsService,
} from "@/modules/platform-settings/services/platform-settings.service"
import type { NotificationKind } from "@/modules/platform-notifications/types"

export function useMfaStatus() {
  return useQuery({
    queryKey: platformSettingsKeys.mfa(),
    queryFn: () => platformSettingsService.mfaStatus(),
  })
}

export function usePlatformSessions() {
  return useQuery({
    queryKey: platformSettingsKeys.sessions(),
    queryFn: () => platformSettingsService.sessions(),
  })
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: platformSettingsKeys.notifications(),
    queryFn: () => platformSettingsService.notificationPreferences(),
  })
}

export function useChangePassword() {
  const { update } = useSession()

  return useMutation({
    mutationFn: platformSettingsService.changePassword,
    onSuccess: async ({ message, tokens }) => {
      toast.success(message)

      // The NextAuth session still carries the pair the change ended, and
      // AuthSessionBridge writes the session's tokens back into storage
      // whenever the session changes. Handed the new pair, it writes that.
      if (tokens) {
        await update({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        })
      }
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That password could not be changed.")),
  })
}

export function useBeginMfa() {
  return useMutation({
    mutationFn: () => platformSettingsService.beginMfa(),
    onError: (e) =>
      toast.error(envelopeMessage(e, "Enrolment could not be started.")),
  })
}

export function useConfirmMfa() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (code: string) => platformSettingsService.confirmMfa(code),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: platformSettingsKeys.mfa(),
      })
    },
    onError: (e) =>
      toast.error(
        envelopeMessage(e, "That code is not right. Try the next one.")
      ),
  })
}

// There is no useDisableMfa. QHub staff accounts require MFA (G34): Settings
// draws no turn-off control, and both routes behind the old one answer with a
// typed refusal. A mutation whose success path announced "Two-factor
// authentication is off." could now only ever be wrong.

export function useEndSession() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => platformSettingsService.endSession(id),
    onSuccess: () => {
      toast.success("That session was ended.")
      void queryClient.invalidateQueries({
        queryKey: platformSettingsKeys.sessions(),
      })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That session could not be ended.")),
  })
}

export function useSignOutEverywhere() {
  const queryClient = useQueryClient()
  const { update } = useSession()

  return useMutation({
    mutationFn: () => platformSettingsService.signOutEverywhere(),
    onSuccess: async ({ message, tokens }) => {
      // The API says which of the two happened — every other session ended,
      // or every session including this one, for a client that named none to
      // keep. Saying "signed out everywhere" here would contradict the beat
      // the operator just read, which promises this device survives.
      toast.success(message)

      // Same hand-off as the password change: the NextAuth session still
      // carries the pair the cutoff ended, and AuthSessionBridge writes
      // whatever the session holds back into storage.
      if (tokens) {
        await update({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        })
      }

      void queryClient.invalidateQueries({
        queryKey: platformSettingsKeys.sessions(),
      })
    },
    onError: (e) => toast.error(envelopeMessage(e, "That did not work.")),
  })
}

export function useSetNotificationPreference() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { kind: NotificationKind; enabled: boolean }) =>
      platformSettingsService.setNotificationPreference(
        input.kind,
        input.enabled
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: platformSettingsKeys.notifications(),
      })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That preference could not be saved.")),
  })
}
