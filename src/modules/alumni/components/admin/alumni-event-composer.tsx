"use client"

import { useState } from "react"

import { errorEnvelope, serverWords } from "@/lib/api-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import {
  useCreateEvent,
  useUpdateEvent,
} from "../../hooks/use-alumni-mutations"
import { useAlumniUi } from "../../store/alumni-ui.store"
import type { AlumniOfficeEventRow } from "../../types"

/**
 * The event composer — B219 §22.
 *
 * ===================================================================
 * EVERY REFUSAL ON THIS FORM IS THE SERVER'S SENTENCE
 * ===================================================================
 * Nine of them, each painted beside its own field, and the server returns the
 * field name with the words. This component writes none of that copy: it holds
 * the one refusal the server sent and prints it under the box the server
 * named.
 *
 * WHICH IS WHY `fieldError` KEYS ON THE SERVER'S `field` AND NOT ON A LOCAL
 * MAP. A client-side mapping from code to box would be a second place for the
 * server's answer to be interpreted, and the two would drift.
 *
 * ===================================================================
 * THE PRICE FIELD DISAPPEARS ONCE A TICKET IS SOLD
 * ===================================================================
 * `priceLocked` comes from the server and so does `ticketsSold`, which is what
 * the locked line prints. The server ALSO refuses a re-price, so this is not
 * the only guard — a stale tab still holds the old form.
 */
export function AlumniEventComposer({
  event,
}: {
  event: AlumniOfficeEventRow | null
}) {
  const { closeComposer } = useAlumniUi()
  const create = useCreateEvent()
  const update = useUpdateEvent()

  const [title, setTitle] = useState(event?.title ?? "")
  const [startsAt, setStartsAt] = useState(localValue(event?.startsAt))
  const [endsAt, setEndsAt] = useState(localValue(event?.endsAt))
  const [online, setOnline] = useState(event?.locationKind === "ONLINE")
  const [venue, setVenue] = useState(event?.venue ?? "")
  const [link, setLink] = useState(event?.link ?? "")
  const [description, setDescription] = useState(event?.description ?? "")
  const [limited, setLimited] = useState(
    event?.capacity !== null && event !== null
  )
  const [capacity, setCapacity] = useState(
    event?.capacity === null || event === undefined
      ? ""
      : String(event?.capacity ?? "")
  )
  const [paid, setPaid] = useState((event?.price ?? 0) > 0)
  const [price, setPrice] = useState(event === null ? "" : String(event.price))
  const [memberPrice, setMemberPrice] = useState(
    event?.memberPrice === null || event === null
      ? ""
      : String(event.memberPrice)
  )

  const pending = create.isPending || update.isPending
  /*
   * THE REFUSAL, READ THROUGH THE ESTATE'S ONE READER.
   *
   * `serverWords` gives the sentence and `errorEnvelope` the rest of the typed
   * `{ code, message, field }` body — which is where `field` lives, and `field`
   * is the whole reason the server sends it: the code alone cannot tell this
   * component which box to paint the sentence under, and matching on the words
   * would be a second interpretation of the server's answer.
   */
  const refusal = refusalOf(create.error) ?? refusalOf(update.error)
  const locked = event?.priceLocked ?? false

  function submit(publish: boolean) {
    const body = {
      title,
      startsAt,
      endsAt: endsAt === "" ? null : endsAt,
      locationKind: online ? ("ONLINE" as const) : ("IN_PERSON" as const),
      venue: online ? null : venue,
      link: online ? link : null,
      description: description === "" ? null : description,
      limited,
      capacity: limited && capacity !== "" ? Number(capacity) : null,
      paid,
      price: paid && price !== "" ? Number(price) : null,
      memberPrice: paid && memberPrice !== "" ? Number(memberPrice) : null,
      publish,
    }

    if (event === null) {
      create.mutate(body, { onSuccess: closeComposer })
    } else {
      update.mutate({ id: event.id, dto: body }, { onSuccess: closeComposer })
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-border p-4 sm:max-w-[460px]">
      <h2 className="text-sm font-semibold text-foreground">
        {event === null ? "New event" : "Change event"}
      </h2>

      <Field label="Name" error={fieldError(refusal, "title")}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Field label="When it starts" error={fieldError(refusal, "startsAt")}>
        <Input
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
      </Field>

      <Field
        label="When it ends · optional"
        error={fieldError(refusal, "endsAt")}
      >
        <Input
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Where</p>

        <div className="flex gap-2">
          <Chip on={!online} onClick={() => setOnline(false)}>
            In person
          </Chip>
          <Chip on={online} onClick={() => setOnline(true)}>
            Online
          </Chip>
        </div>

        {online ? (
          <Field label="" error={fieldError(refusal, "link")}>
            <Input
              value={link}
              placeholder="https://"
              onChange={(e) => setLink(e.target.value)}
            />
          </Field>
        ) : (
          <Field label="" error={fieldError(refusal, "venue")}>
            <Input
              value={venue}
              placeholder="The Great Hall"
              onChange={(e) => setVenue(e.target.value)}
            />
          </Field>
        )}
      </div>

      <Field label="About · optional" error={null}>
        <Textarea
          value={description}
          maxLength={600}
          rows={3}
          placeholder="What happens, the dress code, who to contact"
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Places</p>

        <div className="flex items-center gap-2">
          <Chip on={!limited} onClick={() => setLimited(false)}>
            No limit
          </Chip>
          <Chip on={limited} onClick={() => setLimited(true)}>
            Limited
          </Chip>

          {limited ? (
            <Input
              value={capacity}
              inputMode="numeric"
              className="w-24"
              onChange={(e) => setCapacity(e.target.value)}
            />
          ) : null}
        </div>

        {fieldError(refusal, "capacity") === null ? null : (
          <p className="text-xs text-destructive">
            {fieldError(refusal, "capacity")}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Price</p>

        {locked ? (
          /*
            NO FIELD AT ALL once a ticket is sold — the price is what was paid.
            The count is the server's; it is what makes the line true rather
            than a guess at how many sales there were.
          */
          <p className="text-sm text-foreground">
            ₦{event?.price.toLocaleString()}{" "}
            <span className="text-xs text-muted-foreground">
              · Locked: {event?.ticketsSold} tickets sold.
            </span>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Chip on={!paid} onClick={() => setPaid(false)}>
                Free
              </Chip>
              <Chip on={paid} onClick={() => setPaid(true)}>
                Paid
              </Chip>

              {paid ? (
                <>
                  <span className="text-xs text-muted-foreground">₦</span>
                  <Input
                    value={price}
                    inputMode="numeric"
                    placeholder="25000"
                    className="w-28"
                    onChange={(e) => setPrice(e.target.value)}
                  />
                  <span className="text-xs text-muted-foreground">
                    Members pay ₦
                  </span>
                  <Input
                    value={memberPrice}
                    inputMode="numeric"
                    placeholder="optional"
                    className="w-24"
                    onChange={(e) => setMemberPrice(e.target.value)}
                  />
                </>
              ) : null}
            </div>

            {fieldError(refusal, "price") === null ? null : (
              <p className="text-xs text-destructive">
                {fieldError(refusal, "price")}
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex gap-2 pt-2">
        <Button size="sm" disabled={pending} onClick={() => submit(true)}>
          Publish
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => submit(false)}
        >
          Save as draft
        </Button>
        <Button size="sm" variant="ghost" onClick={closeComposer}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function Field({
  label,
  error,
  children,
}: {
  label: string
  error: string | null
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      {label === "" ? null : (
        <p className="text-xs text-muted-foreground">{label}</p>
      )}
      {children}
      {error === null ? null : (
        <p className="text-xs text-destructive">{error}</p>
      )}
    </div>
  )
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
        on
          ? "border-primary bg-primary/10 font-semibold text-primary"
          : "border-border text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  )
}

/**
 * One refusal as {field, message}, or null.
 *
 * NOTHING IS INVENTED WHEN THE SERVER SENDS NO SENTENCE. Two of the composer's
 * refusals are about the event rather than a field and carry a null field; a
 * fallback here would put undrawn copy beside a box the officer never touched.
 */
function refusalOf(
  error: unknown
): { field: string | null; message: string } | null {
  const message = serverWords(error)

  if (message === null) {
    return null
  }

  const envelope = errorEnvelope<{ field?: unknown }>(error)
  const field = envelope?.field

  return { field: typeof field === "string" ? field : null, message }
}

function fieldError(
  refusal: { field: string | null; message: string } | null,
  field: string
): string | null {
  return refusal !== null && refusal.field === field ? refusal.message : null
}

/**
 * An ISO instant as a `datetime-local` value.
 *
 * SLICED RATHER THAN RE-FORMATTED, because the server already sends the
 * school's own offset and re-deriving a local time here would shift an event
 * by whatever the officer's browser thinks the zone is.
 */
function localValue(iso: string | null | undefined): string {
  return typeof iso === "string" ? iso.slice(0, 16) : ""
}
