"use client"

import { useState } from "react"

import { webhookSub } from "@/modules/platform-gateway/drawn"
import { useTenantGatewayConfig } from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * The Payments pane's Webhook card — MI:3505-3510.
 *
 * ===================================================================
 * THE URL COMES FROM THE SERVER, AND THAT IS THE POINT
 * ===================================================================
 * `webhookUrl` is on the wire and the schema says why it must not be composed
 * here: "the shipped SecretsCard builds a Credo-shaped bare path
 * (SecretsCard.tsx:229-238) while `Tenant::webhookUrl` appends the provider
 * segment for Global Pay (Tenant.php:475-479), so the two disagree and only
 * this one is authoritative." An operator who pastes the wrong one into a
 * gateway's dashboard gets a school whose payments never confirm, so this card
 * renders the server's string verbatim and composes nothing.
 *
 * It is null when the school has no custom domain yet, which is a real state
 * on a school mid-onboarding rather than an error.
 *
 * ===================================================================
 * "SEND TEST EVENT" IS DRAWN AND NOT HERE
 * ===================================================================
 * The canvas draws the control and a results list beneath it (`pgNoTests`,
 * which is the one key in the whole pane the `.dc.html` itself defines — as an
 * empty list). There is no endpoint: a grep of `routes/` for `test-event`
 * returns nothing, and the backlog records the pair as blocked.
 *
 * It is NOT blocked on the vendor, unlike the test charge. A webhook test
 * event is ours to send to ourselves — the URL is our route — so this is an
 * endpoint we can build. What it must not do is credit anything: the handler
 * it would exercise is the one that marks a payment paid, so a "test" that
 * reached the real path would move a school's money. That is a dry-run design
 * and its own slice, not a button.
 *
 * The canvas's own sub-line already tells the operator the adjacent story for
 * Global Pay — "no test mode yet, so there's no test charge" — so the card is
 * not silent about the gap while the control is absent.
 */
export function WebhookCard({ tenantId }: { tenantId: number }) {
  const { data } = useTenantGatewayConfig(tenantId)
  const [copied, setCopied] = useState(false)

  if (data === undefined) return null

  /*
   * B172 §3 — THE CARD HIDES FOR A PROVIDER THAT SERVES NO WEBHOOK.
   *
   * "The card hides when the selected provider doesn't implement
   * `GatewayWebhook`, not only when it has no adapter." TransactPay is why
   * the distinction matters: it has an adapter and opens checkouts, and
   * B156 §6 ships it with no verifier because TransactPay publishes no
   * signature scheme. `PaymentController::delivery()` therefore answers 404
   * on its segment — and §3's reason for hiding is exactly that: "a copyable
   * URL that 404s is a false instruction, and an operator would paste it
   * into the gateway."
   *
   * NO SENTENCE IN ITS PLACE, also §3: the Provider card already explains
   * why, and payments settle by verify polling.
   *
   * THE SECOND ARM IS THE CANVAS'S OWN. `gateway.js:146` reads
   * `(!!OPENS[g.provider] && !NOHOOK[g.provider]) || !g.provider`, so a
   * school with NO provider chosen yet still sees the card — it is the
   * webhook address for the school, not for a provider, and hiding it before
   * a choice is made would read as a card that does not exist.
   *
   * Read off the SELECTED provider's own row rather than a name list, so a
   * provider whose adapter later gains a webhook needs no edit here.
   */
  const chosen = (data.provider ?? "").trim()

  const selected = (data.providers ?? []).find((p) => p.provider === chosen)

  /*
   * FALSY AND NOT `!== null`, which is the canvas's own test and a real
   * difference. `gateway.js:146` reads `|| !g.provider`, and a school that
   * has chosen nothing yet carries the EMPTY STRING here, not null. Written
   * as a null check this hid the card from exactly that school — caught by
   * the case that pins the "the school's gateway" generic, which is the
   * sub-line drawn for a provider with no name.
   */
  if (chosen !== "" && selected?.servesWebhook !== true) return null

  const url = data.webhookUrl

  const copy = () => {
    if (url === null) return

    /*
     * Clipboard access can be refused outright — an insecure origin, a denied
     * permission, or a browser that has no `navigator.clipboard` at all. The
     * catch keeps the press from throwing into React; the operator still has
     * the URL on screen to select by hand, which is why there is no error
     * state drawn for this and none invented.
     */
    void navigator.clipboard
      ?.writeText(url)
      .then(() => setCopied(true))
      .catch(() => undefined)
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>Webhook</div>

      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        {webhookSub(data.provider)}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginTop: 10,
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: "'Geist Mono', monospace",
            fontSize: 11.5,
            background: "var(--panel)",
            borderRadius: 9,
            padding: "8px 11px",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {/*
            The drawn slot holds the URL. With no custom domain there is no URL
            to register yet, and an em dash is this estate's drawn stand-in for
            an absent value in a mono slot (the Provider card's `pgHost` uses
            the same one, `gateway.js`).
          */}
          {url ?? "—"}
        </div>

        {url !== null && (
          <button
            type="button"
            onClick={copy}
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              background: "transparent",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "6px 12px",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            {/*
              "Copied" is not drawn and is not invented: the canvas's Copy
              control has no second state, so the label does not change. The
              flag drives `aria-live` only, so a screen-reader user learns the
              press did something — a sighted operator sees the clipboard
              behave and a blind one otherwise gets silence.
            */}
            Copy
          </button>
        )}
      </div>

      <span aria-live="polite" style={{ position: "absolute", left: -9999 }}>
        {copied ? "Webhook URL copied" : ""}
      </span>
    </div>
  )
}
