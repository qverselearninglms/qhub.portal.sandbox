"use client"

import { useTicketQueue } from "@/modules/tickets/hooks/use-tickets"

export type DrawerTab =
  | "overview"
  | "students"
  | "lecturers"
  | "billing"
  | "tickets"
  | "infra"
  | "regform"
  | "collect"
  | "site"
  | "programmes"
  | "settlements"
  | "contract"
  | "stream"
  | "calendar"
  | "payments"
  | "media"
  | "features"
  | "maint"
  | "import"
  | "audit"

/**
 * The draft's items, with its own icon paths.
 *
 * ===================================================================
 * THE ORDER IS THE CANVAS'S, WITH THE UNBUILT ITEMS SIMPLY ABSENT
 * ===================================================================
 * MI `menuDefs` runs: overview, students, lecturers, billing, tickets, infra,
 * regform, stream, collect, site, progs, calendar, settle, contract,
 * payments, media, features, maint, import, audit — TWENTY, and every one of
 * them now has a tab. Counted off `Marketing Intelligence.dc.html:5734-5755`,
 * which is the whole array.
 *
 * ===================================================================
 * THIS NOTE CLAIMED TWENTY-ONE, WITH AN `inst` AT POSITION 9, AND THAT
 * WAS WRONG IN BOTH DIRECTIONS
 * ===================================================================
 * An earlier correction "re-read off the canvas" and inserted a row the
 * canvas does not draw. There is no `inst` entry in `menuDefs`, and the only
 * occurrence of the word "Instalments" anywhere in the console canvas is the
 * comment at MI:3417, sitting exactly where that pane would be:
 *
 *   "B144 §B4: no console Instalments tab (B139 §6f). The flag lives in
 *    Feature flags; the bursary runs plans in its portal."
 *
 * So the tab is not pending — it is WITHDRAWN. `RULINGS_B144.md:46` reads
 * "B4: B139 §6f stands, so the console has no Instalments tab. B137 §3's
 * instalments row is withdrawn." `dTabInst` does exist in the state object
 * (MI:7760) and is the only one of the dTab* flags with no `<sc-if>` pane and
 * no `menuDefs` entry: vestigial state the canvas left behind after B144 §B4,
 * not a signal of intent. The previous note's "has no tab yet" read as
 * pending work and was an invitation to build a row a ruling killed.
 *
 * A WRONG COUNT THAT EQUALS THE RIGHT TOTAL HIDES ITSELF, which is why this
 * survived: the suite carried the same fabricated entry AND a matching
 * exclusion, so `MENU_DEFS.length - UNBUILT.length` came to 20 — the true
 * rendered count — and three assertions passed over a canvas that does not
 * exist. The census there is now the literal 20, which can fail.
 *
 * THAT LIST WAS SIX, THEN FOUR, THEN THREE, THEN TWO, THEN ONE, AND IS NOW
 * EMPTY. `payments` shipped
 * with the gateway and settlement-account cards; `calendar` shipped once the
 * console had a route that could SET a session's dates — provisioning writes a
 * dateless DRAFT (B134 §4), and before that route only a tenant user could
 * finish it, which a school being onboarded has not got; `site` shipped once
 * `/platform/websites` existed to signpost to, which is the condition B132 §3
 * attaches to it in as many words; `collect` shipped the same way, once
 * `/platform/fee-collection` existed for its pane to point at.
 *
 * THE SCHOOL'S OWN THINGS FIRST, THE OPERATOR'S LEVERS LAST. Feature flags,
 * Maintenance and Bulk import are drawn at 17-19, immediately above Audit log,
 * below everything about the institution. That is what makes the drawer read
 * as a school's record rather than as an ops panel with the school underneath.
 *
 * THEY WERE IN THE RIGHT PLACE AT THE FIRST LIFT AND DRIFTED AFTERWARDS. The
 * original nine (e752e11) ended `…tickets, features, maint, import, audit`,
 * which is exactly the canvas order once the unbuilt items are removed. Then
 * 92955ea APPENDED Infrastructure and Media after `import` instead of placing
 * them at 6 and 16, and the four insertions after it each reasoned correctly
 * about their immediate neighbours while chaining off a block that was already
 * in the wrong place.
 *
 * SO ADDING AN ITEM MEANS FINDING ITS CANVAS POSITION, NOT ITS NEIGHBOURS'.
 * "Nearest drawn neighbour" is the right rule only when the list it is read
 * against is itself in canvas order; appending to the end looks the same for
 * one commit and is how this drifted for five.
 */
const ITEMS: Array<{
  key: DrawerTab
  label: string
  d: string
  warn?: boolean
}> = [
  {
    key: "overview",
    label: "Overview",
    d: "M4 11l8-6.5 8 6.5v7.5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18.5z",
  },
  {
    key: "students",
    label: "Students",
    d: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  },
  {
    key: "lecturers",
    label: "Lecturers",
    d: "M22 9L12 4 2 9l10 5 10-5zM6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5",
  },
  {
    key: "billing",
    label: "Billing & invoices",
    d: "M5 4.5h14v15l-2.3-1.5-2.3 1.5-2.4-1.5-2.4 1.5-2.3-1.5L5 19.5zM8.5 9h7M8.5 12.5h5",
    warn: true,
  },
  {
    key: "tickets",
    label: "Tickets",
    d: "M4 6.5h16v4a2 2 0 000 4v4H4v-4a2 2 0 000-4z",
  },
  {
    key: "infra",
    label: "Infrastructure",
    d: "M4 5h16v5H4zM4 14h16v5H4zM7 7.5h.01M7 16.5h.01",
  },
  {
    /*
     * MI menuDefs:5673 — `{ key: "regform", label: "Registration form",
     * d: "M5 3h14v18H5zM8 7h8M8 11h8M8 15h5", n: "" }`. Key, label and path
     * lifted as drawn.
     *
     * AT 7, WHICH IS ITS CANVAS POSITION, between Infrastructure and
     * Streaming — and for once the canvas position and the nearest mounted
     * neighbours agree, so this is the easy case of the rule the head states.
     *
     * IT ARRIVES WITH ITS ROUTE, as every item here has: the pane is a
     * signpost to `/platform/registration-form?tenant={id}` (B143 §1), which
     * is why this could not land before today.
     */
    key: "regform",
    label: "Registration form",
    d: "M5 3h14v18H5zM8 7h8M8 11h8M8 15h5",
  },
  {
    /*
     * MI menuDefs places `stream` at 8, between `regform` and `inst`.
     * `regform` is MOUNTED now, directly above, so the canvas position and
     * the nearest mounted neighbour finally coincide here; `inst` below is
     * still unbuilt.
     */
    key: "stream",
    label: "Streaming",
    d: "M4 7h11a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2zM19 10l3-2v8l-3-2z",
  },
  {
    /*
     * MI menuDefs:5601 — `{ key: "collect", label: "Fee collection", d: "M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0 .01M17 12h.01", n: "" }`.
     * Key, label and path lifted as drawn.
     *
     * At 10 in the canvas, between `inst` (unbuilt) and `site`, which puts it
     * between Streaming and Website here. Withheld from this list until
     * production had a route to signpost to, which is the condition B132 §3
     * attaches to every pane of its kind; `/platform/fee-collection` is that
     * route, so it arrives with its tab exactly as the rule says.
     */
    key: "collect",
    label: "Fee collection",
    d: "M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0 .01M17 12h.01",
  },
  {
    /*
     * MI menuDefs:5602 — `{ key: "site", label: "Website", d: "M3 5h18v14H3zM3
     * 9h18M7 7h.01M10 7h.01", n: "" }`. Key, label and path lifted as drawn.
     *
     * At 11 in the canvas, between `collect` and `progs`, which puts it
     * between Fee collection and Programmes here. B132 §3 withheld it from this
     * list until production had a route to signpost to; `/platform/websites`
     * is that route, so it arrives with its tab exactly as the rule says.
     */
    key: "site",
    label: "Website",
    d: "M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01",
  },
  {
    // MI menuDefs:5516 — `{ key: "progs", label: "Programmes", d: "M3 8l9-4 9
    // 4-9 4zM7 10v5c3 2 7 2 10 0v-5", n: "" }`. The key is spelled out here
    // where the canvas abbreviates it, the same way `settle` became
    // `settlements` below, so it reads as the `programmes.*` grants and the
    // `platform-programmes` module do.
    //
    // In the canvas this sits between `stream` and `calendar`; neither ships,
    // so its nearest drawn neighbours are Infrastructure above and
    // Settlements below, which is where it goes.
    key: "programmes",
    label: "Programmes",
    d: "M3 8l9-4 9 4-9 4zM7 10v5c3 2 7 2 10 0v-5",
  },
  {
    /*
     * MI menuDefs places `calendar` at 12, between `progs` and `settle` —
     * found by its CANVAS POSITION and not by its neighbours, which is the
     * rule this file's head records after four insertions chained off a block
     * already in the wrong place.
     */
    key: "calendar",
    label: "Academic calendar",
    d: "M7 3v3M17 3v3M4 9h16M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1z",
  },
  {
    // Drawn in the same menuDefs list as every item above it, between
    // Infrastructure and Media (MI menuDefs: `{ key: "settle", label:
    // "Settlements", d: "M3 6h18v12H3zM3 10h18M7 15h3" }`). The key is
    // spelled out here where the canvas abbreviates it, so it reads as the
    // grant and the module do.
    key: "settlements",
    label: "Settlements",
    d: "M3 6h18v12H3zM3 10h18M7 15h3",
  },
  {
    // MI menuDefs: `{ key: "contract", label: "Fees & contract", d: "M6 3h9l4
    // 4v14H6zM14 3v5h5M9 12h7M9 16h5" }` — key, label and path lifted as
    // drawn. It sits between Settlements and Payments in the canvas; Payments
    // does not ship, so its nearest drawn neighbours here are Settlements
    // above and Media below, which is where it goes. Same reasoning as
    // Programmes and Settlements above.
    //
    // NOT GATED ON `contracts.read`. Every item is offered and the tab says
    // what it cannot do itself — bundle 67 ruling 27, the rule Media is
    // written on. An absent item cannot name the permission to ask for.
    key: "contract",
    label: "Fees & contract",
    d: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5",
  },
  {
    /*
     * MI menuDefs places `payments` between `contract` and `media`, after
     * `payments` in the canvas's own order — the drawn tab is `dTabPay`, the
     * second-largest pane it draws. Four of its nine drawn cards ship today —
     * Keys, Settlement accounts, Where each fee settles and Held payments —
     * and PaymentsTab records what the other five still need.
     */
    key: "payments",
    label: "Payments",
    d: "M3 7h18v10H3zM3 11h18M6.5 14.5h3",
  },
  {
    key: "media",
    label: "Media",
    d: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z",
  },
  {
    key: "features",
    label: "Feature flags",
    d: "M6 3v18M6 4h12l-2.5 4L18 12H6",
  },
  {
    key: "maint",
    label: "Maintenance",
    d: "M14.5 6.5a4.5 4.5 0 00-6 6L3 18l3 3 5.5-5.5a4.5 4.5 0 006-6L14 13l-3-3z",
  },
  {
    key: "import",
    label: "Bulk import",
    d: "M12 3v12M7 10l5 5 5-5M4 21h16",
  },
  {
    key: "audit",
    label: "Audit log",
    d: "M12 8v4l2.5 1.5M20 12a8 8 0 11-16 0 8 8 0 0116 0z",
  },
]

/**
 * THE MENU'S OWN NAME FOR A TAB, for anything outside the menu that has to say
 * where it is sending somebody.
 *
 * B206 needs the Area name three times per jump — §2's accessible name ("Go to
 * {Area} to finish: {row}"), §2's tooltip ("Open {Area}") and §3's banner line
 * ("Finish "{row}" here in {Area}.") — and the ruling's §1 table spells all
 * seven to match these labels character for character. Spelling them a second
 * time in the jump table is how "Fees & contract" becomes "Fees and contract"
 * in one of the three places a year from now, so the table carries the tab key
 * and reads the word from here.
 *
 * Falls back to the key, which is unreachable for every tab in `ITEMS` — but a
 * `DrawerTab` added to the union without a menu row would otherwise render
 * "Go to undefined to finish".
 */
export function tabLabel(tab: DrawerTab): string {
  return ITEMS.find((i) => i.key === tab)?.label ?? tab
}

export function DrawerMenu({
  tab,
  onTab,
  tenantId,
}: {
  tab: DrawerTab
  onTab: (tab: DrawerTab) => void
  tenantId: number
}) {
  // Only the ticket count is knowable without opening a tab, so only it
  // carries a badge — an invented number beside a menu item is worse than no
  // number.
  // Counted by the API, not by filtering one page of the estate-wide queue:
  // that page holds the most urgent tickets across every tenant, so as soon
  // as the estate had more open tickets than a page holds, this badge
  // silently undercounted — and a tenant with tickets could read as none.
  const { data: tickets } = useTicketQueue({ status: "active", tenantId })

  const openTickets = tickets?.meta.total ?? 0

  return (
    <nav
      style={{
        flex: "0 0 236px",
        borderRight: "1px solid var(--line-strong)",
        background: "var(--card)",
        padding: "16px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 3,
      }}
      aria-label="Institution sections"
    >
      {/* Every item, always. D-42 filtered Media out when the estate had no
          object storage; bundle 67 ruling 27 (README:1515-1518) overturns
          that — the tab is offered and says "no object storage provisioned"
          itself, which an absent item could not. */}
      {ITEMS.map((item) => {
        const on = tab === item.key
        const count = item.key === "tickets" ? openTickets : 0

        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onTab(item.key)}
            aria-current={on ? "page" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              borderRadius: 11,
              fontSize: 13,
              fontWeight: on ? 600 : 500,
              color: on ? "var(--txt)" : "var(--txt2)",
              background: on ? "var(--panel)" : "transparent",
              border: "none",
              cursor: "pointer",
              textAlign: "left",
              fontFamily: "inherit",
            }}
          >
            <svg
              style={{ stroke: on ? "var(--accent)" : "var(--icon)" }}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={item.d} />
            </svg>
            {item.label}
            {count > 0 && (
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: item.warn ? "var(--neg)" : "var(--txt3)",
                  background: item.warn ? "var(--neg-bg)" : "var(--panel)",
                  padding: "2px 7px",
                  borderRadius: 999,
                }}
              >
                {count}
              </span>
            )}
          </button>
        )
      })}

      <div
        style={{
          marginTop: "auto",
          fontSize: 10.5,
          color: "var(--txt4)",
          padding: "0 12px",
          lineHeight: 1.5,
        }}
      >
        Everything here is scoped to this tenant only.
      </div>
    </nav>
  )
}
