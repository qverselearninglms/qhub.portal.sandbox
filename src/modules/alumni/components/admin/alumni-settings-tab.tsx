"use client"

import type { UseQueryResult } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { useState } from "react"

import { serverWords } from "@/lib/api-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import {
  useSetRequestFees,
  useSwitchTier,
} from "../../hooks/use-alumni-mutations"
import type { AlumniOfficeSettings } from "../../types"

/**
 * Settings → Request fees and Membership tiers — B219 §23.
 *
 * ===================================================================
 * THE TIER SWITCH STOPS NEW SIGN-UPS. IT DOES NOT END MEMBERSHIPS.
 * ===================================================================
 * "Switching a tier off stops new sign-ups; members on it keep it until it
 * lapses." The plausible misreading would take a paid year of benefits away
 * from everybody on that tier the instant an officer tidied the list — so the
 * count of holders is drawn beside the switch, before the officer decides.
 *
 * ===================================================================
 * THE FEE FLOOR COMES FROM THE SERVER
 * ===================================================================
 * "Each fee has to be at least ₦500." is the server's sentence, and the server
 * re-applies the floor on READ because `settings.value` is an unshaped text
 * column other paths can reach. The hint below prints the served figure rather
 * than a copy of 500, which would disagree silently the day the floor moves.
 */
export function AlumniSettingsTab({
  query,
}: {
  query: UseQueryResult<AlumniOfficeSettings>
}) {
  if (query.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        The settings could not be loaded.
      </p>
    )
  }

  return (
    <div className="space-y-8">
      <RequestFees settings={query.data} />
      <MembershipTiers settings={query.data} />
    </div>
  )
}

function RequestFees({ settings }: { settings: AlumniOfficeSettings }) {
  const save = useSetRequestFees()

  const [transcript, setTranscript] = useState(
    String(settings.requestFees.transcript)
  )
  const [certificate, setCertificate] = useState(
    String(settings.requestFees.certificate)
  )

  /*
   * THE SERVER'S OWN WORDS, THROUGH THE ONE READER.
   *
   * `serverWords` is the estate's single copy of this — eleven modules once
   * kept private versions that read `error.response.data.message`, a shape
   * ApiClientError does not have, so every refusal the backend had carefully
   * worded fell through to a generic fallback and reached nobody.
   *
   * It returns null rather than inventing a sentence, which is what this
   * surface wants: every refusal the office API sends with a message is copy
   * Design wrote, and a fallback here would put undrawn words on screen.
   */
  const refusal = serverWords(save.error)

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Request fees</h2>
        <p className="text-xs text-muted-foreground">
          What this school charges for a transcript and a certificate. A change
          applies to new requests only.
        </p>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="space-y-1 text-xs text-muted-foreground">
          <span>Transcript</span>
          <Input
            value={transcript}
            inputMode="numeric"
            onChange={(e) => setTranscript(e.target.value)}
            className="w-32"
          />
        </label>

        <label className="space-y-1 text-xs text-muted-foreground">
          <span>Certificate</span>
          <Input
            value={certificate}
            inputMode="numeric"
            onChange={(e) => setCertificate(e.target.value)}
            className="w-32"
          />
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        Each fee has to be at least ₦
        {settings.requestFees.floor.toLocaleString()}.
      </p>

      {refusal === null ? null : (
        <p className="text-xs text-destructive">{refusal}</p>
      )}

      <Button
        size="sm"
        disabled={save.isPending}
        onClick={() =>
          save.mutate({
            transcript: Number(transcript),
            certificate: Number(certificate),
          })
        }
      >
        Save fees
      </Button>
    </section>
  )
}

function MembershipTiers({ settings }: { settings: AlumniOfficeSettings }) {
  const switchTier = useSwitchTier()

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">
          Membership tiers
        </h2>
        <p className="text-xs text-muted-foreground">
          Switching a tier off stops new sign-ups. Members on it keep it until
          it lapses.
        </p>
      </div>

      <div className="space-y-2">
        {settings.tiers.map((tier) => (
          <div
            key={tier.slug}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm text-foreground">{tier.name}</p>
              <p className="text-xs text-muted-foreground">
                {/*
                  THE STATE WORDS AND THE HOLDER COUNT ARE BOTH SERVED, plural
                  included. An officer about to close a tier should see how many
                  people are on it, and the server composes "1 member" against
                  "0 members" so no client has to get that right twice.
                */}
                {tier.state} · {tier.holdersLine}
              </p>
            </div>

            <Button
              size="sm"
              variant="outline"
              aria-label={tier.aria}
              disabled={switchTier.isPending}
              onClick={() =>
                switchTier.mutate({ slug: tier.slug, open: !tier.open })
              }
            >
              {tier.open ? "Close to new members" : "Open to new members"}
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}
