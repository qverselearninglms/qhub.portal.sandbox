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
 * Write-only in the strict sense the copy promises, FOR EVERY CREDENTIAL. A
 * credential row has no field a value could arrive in — see the union below,
 * which is how that stays true now that two rows are exceptions.
 *
 * B126 §4 made those two exceptions: Bunny's library id and pull zone host are
 * identifiers, not secrets. They appear in every playback URL a student's
 * browser requests, and the drawn card says so — "shown in full. The keys
 * above are what's secret." Hiding them would stop an operator checking what
 * they typed against the Bunny dashboard, which is what the card is for.
 */
const AUTH = { access_token: true } as const

const BASE = "/platform/secrets"

type PlatformRowBase = SecretRow & {
  /**
   * Who stored it, or null for a row that holds nothing. Answered by the API,
   * drawn nowhere — for the same reason `setAt` is drawn nowhere on the card
   * this one follows: a name beside "Not set" would be whoever emptied the row
   * posing as whoever set it.
   */
  setBy: string | null
}

/**
 * A credential. NO `value` FIELD, deliberately — the guarantee the card's copy
 * makes is kept by the type, so a value cannot arrive in one by accident.
 */
export type PlatformCredentialRow = PlatformRowBase & {
  identifier?: false
}

/**
 * An identifier — B126 §4's two. The only rows that carry a value at all.
 *
 * `value` is nullable because an identifier that has never been set holds
 * nothing, which is the state production is in for the pull zone host: the
 * card draws an em dash rather than an empty cell.
 */
export type PlatformIdentifierRow = PlatformRowBase & {
  identifier: true
  value: string | null
}

/**
 * A DISCRIMINATED UNION on `identifier`, rather than an optional `value` on one
 * row type. The difference is the point: with an optional field, every
 * credential row would have somewhere a value could be read from, and the
 * guard asserting none does would have nothing left to assert. This way the
 * compiler refuses `row.value` until the row is narrowed to an identifier.
 */
export type PlatformSecretRow = PlatformCredentialRow | PlatformIdentifierRow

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
