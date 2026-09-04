import type { Ticket, TicketMessage } from "@/modules/portal/seed"
import type { WireTicket, WireTicketMessage } from "@/services/supportApi"

/**
 * Support tickets, wire shape to the shape the canvas draws.
 *
 * The canvas keys a ticket by its reference rather than its id, because that
 * is what a person quotes back at you. The numeric id is kept alongside so the
 * single-ticket read and the reply both have something to address.
 */

/** "Yesterday 14:20" — how the canvas writes a thread timestamp. */
export function threadWhen(iso: string | null, now = new Date()): string {
  if (iso === null) return ""

  const at = new Date(iso)
  const time = at.toTimeString().slice(0, 5)
  const days = Math.floor(
    (new Date(now.toDateString()).getTime() -
      new Date(at.toDateString()).getTime()) /
      86_400_000
  )

  if (days === 0) return `Today ${time}`
  if (days === 1) return `Yesterday ${time}`

  const month = at.toLocaleDateString("en-GB", { month: "short" })

  return `${month} ${at.getDate()} ${time}`
}

function toMessage(m: WireTicketMessage, now?: Date): TicketMessage {
  return {
    // TicketMessage::SIDE_INSTITUTION — the institution's own messages are
    // theirs; anything else is the platform team, named as the canvas
    // names them.
    who: m.side === "INSTITUTION" ? `${m.author} (you)` : m.author,
    when: threadWhen(m.createdAt, now),
    text: m.body,
  }
}

export function toTicket(t: WireTicket, now?: Date): Ticket & { id: number } {
  return {
    id: t.id,
    ref: t.reference,
    pri: t.priority,
    subject: t.subject,
    status: t.status,
    // Absent on the list endpoint — a thread arrives with the single read.
    thread: (t.messages ?? []).map((m) => toMessage(m, now)),
  }
}
