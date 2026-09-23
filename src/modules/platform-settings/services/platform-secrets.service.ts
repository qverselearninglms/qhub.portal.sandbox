import apiClient from "@/lib/clients/apiClient"
import {
  storeBody,
  type SecretEntry,
  type SecretRow,
} from "@/modules/institutions/drawer/SecretsCard"
import { platformSettingsKeys } from "@/modules/platform-settings/services/platform-settings.service"

/**
 * The credentials the PLATFORM runs on — the institution drawer's Secrets card
 * one scope up, against GET/PUT /platform/secrets.
 *
 * Why there are two stores. The live-class keys are one Video SDK account,
 * held by QHub and billed to QHub, so every school pasting the same three
 * values was the same secret copied once per institution. They live in one
 * place now, and the readers fall back to them for a school that holds none of
 * its own (VideoSdkToken, LiveWebhookController). Credo is not among the keys
 * this endpoint admits and is refused at the model, the service and the wire:
 * those keys move money into a school's own bank account, so they stay per
 * school on the tenant routes.
 *
 * Kept out of platform-settings.service.ts on the same reasoning the drawer's
 * card gives for keeping its own two calls to itself: that file is imported by
 * everything that reads this page's account settings, and nothing which merely
 * reads settings should acquire a function that takes a secret.
 *
 * Write-only in the strict sense the copy promises. Neither call reads a value
 * back — the API answers whether a row holds one, when, and who stored it, and
 * the types below have no field a value could arrive in.
 */
const AUTH = { access_token: true } as const

const BASE = "/platform/secrets"

export type PlatformSecretRow = SecretRow & {
  /**
   * Who stored it, or null for a row that holds nothing. Answered by the API,
   * drawn nowhere — for the same reason `setAt` is drawn nowhere on the card
   * this one follows: a name beside "Not set" would be whoever emptied the row
   * posing as whoever set it.
   */
  setBy: string | null
}

/** GET /platform/secrets. No health code — that table is per school. */
export type PlatformSecretsRead = { data: PlatformSecretRow[] }

/** PUT /platform/secrets/{key}. */
export type PlatformSecretWrite = { data: PlatformSecretRow }

export const platformSecretsKeys = {
  live: () => [...platformSettingsKeys.all, "live-credentials"] as const,
}

export const platformSecretsService = {
  index: () => apiClient.get<PlatformSecretsRead>(BASE, AUTH),

  /**
   * Store one credential.
   *
   * The body is the drawer card's own `storeBody`, imported rather than
   * rewritten: `confirm` carries the key being written rather than a bare
   * true, which is what stops one confirmation from covering a credential the
   * operator was not looking at. The API refuses any other value, and a second
   * copy of that rule here would be a second copy free to drift from it.
   */
  store: (entry: SecretEntry) =>
    apiClient.put<PlatformSecretWrite, ReturnType<typeof storeBody>>(
      `${BASE}/${encodeURIComponent(entry.key)}`,
      storeBody(entry),
      AUTH
    ),
}
