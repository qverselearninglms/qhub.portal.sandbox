#!/usr/bin/env node
/**
 * Which drawn strings are not in the shipped code — per canvas pane.
 *
 * WHY THIS IS A SCRIPT AND NOT A TEST. The canvas lives in the API repo's
 * handoff bundle, which this repo cannot depend on from CI. So the guard is
 * run by hand with the bundle's path, and its output is the worklist.
 *
 *   node scripts/verbatim-diff.mjs ../qhub_backend_api/qhub_handoff/b163 [paneName]
 *
 * COMMENTS ARE STRIPPED FROM THE SHIPPED SIDE, which is the whole reason this
 * is worth having rather than grepping. A docblock that quotes drawn copy to
 * explain why it is absent makes that copy look shipped — twice already this
 * produced an undercount and a "fixed" report on a gap that was still open.
 */
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, extname } from "node:path"

const [bundle, only] = process.argv.slice(2)

if (!bundle) {
  console.error("usage: verbatim-diff.mjs <handoff-bundle-dir> [paneName]")
  process.exit(2)
}

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

/** Every shipped source line, with comments removed. */
const shipped = walk("src")
  .filter((f) => [".ts", ".tsx"].includes(extname(f)) && !f.includes(".test."))
  .map((f) => readFileSync(f, "utf8"))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^.*\/\/.*$/gm, (line) => (line.includes('"') ? line : ""))

const canvas = readFileSync(
  join(bundle, "Marketing Intelligence.dc.html"),
  "utf8"
)
const lines = canvas.split("\n")

const starts = []
lines.forEach((l, i) => {
  const m = l.match(/sc-if value="\{\{ dTab(\w+)/)
  if (m) starts.push([i + 1, m[1]])
})

/** The shipped code with runs of whitespace collapsed, so a JSX line break
 *  inside a sentence does not hide it. */
const flat = shipped
  .replace(/\s+/g, " ")
  /*
   * `&apos;` and `&#39;` ARE APOSTROPHES. JSX text cannot carry a bare `'`
   * through react/no-unescaped-entities, so every lifted sentence with one in
   * it is written as an entity — and comparing the canvas's `institution's`
   * against the code's `institution&apos;s` reported a shipped card missing.
   */
  .replaceAll("&apos;", "'")
  .replaceAll("&#39;", "'")
  .replaceAll("&rsquo;", "’")
  /*
   * AND SO IS EVERY OTHER ENTITY JSX FORCES. `react/no-unescaped-entities`
   * and plain JSX syntax between them mean a lifted `&` is written `&amp;`, a
   * `"` is `&quot;`, an ellipsis is `&hellip;`. The canvas writes the
   * character. Comparing the two spellings reported the WHOLE shipped
   * `Bulk import — courses & mappings` card as missing, and the Import pane
   * as nine gaps when its card is 581 lines of shipped code.
   *
   * `&amp;` is decoded LAST so a code-side `&amp;amp;` does not collapse two
   * steps at once.
   */
  .replaceAll("&hellip;", "…")
  .replaceAll("&mdash;", "—")
  .replaceAll("&ndash;", "–")
  .replaceAll("&middot;", "·")
  .replaceAll("&rarr;", "→")
  .replaceAll("&larr;", "←")
  .replaceAll("&times;", "×")
  .replaceAll("&ldquo;", "“")
  .replaceAll("&rdquo;", "”")
  .replaceAll("&nbsp;", " ")
  .replaceAll("&quot;", '"')
  .replaceAll("&lt;", "<")
  .replaceAll("&gt;", ">")
  .replaceAll("&amp;", "&")

const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Is this drawn string in the shipped code?
 *
 * THREE READINGS, because a lift is rarely a literal. Two are straight
 * containment, with the apostrophe both ways. The third is the one that
 * matters: JSX SPLITS COPY. `PeopleTab` renders
 *
 *     No {kind === "students" ? "students" : "lecturers"} match these filters.
 *
 * which IS the drawn sentence, and no substring search finds it — the word
 * the canvas wrote sits inside an expression. So the last reading lets ANY
 * drawn word be replaced by a `{…}` expression.
 *
 * Deliberately generous. A false "shipped" costs a second look at one
 * string; a false "missing" sends somebody to re-lift copy already on
 * screen, which is how the first run of this reported 117 gaps.
 */
const has = (text) => {
  const plain = text.replaceAll("&amp;", "&").replaceAll("&quot;", '"')

  if (flat.includes(plain)) return true
  if (flat.includes(plain.replaceAll("'", "’"))) return true

  const words = plain.split(/\s+/).filter(Boolean)

  /*
   * ONE SUBSTITUTION, AND ONLY IN A SENTENCE. Letting every word be an
   * expression made a two-word heading match any adjacent pair of `{…}` —
   * "Configuration history" and "Support sessions" both read as shipped
   * while they are in fact whole dropped CARDS, which an independent audit
   * had already confirmed. So: at least four words, and exactly one of them
   * may be interpolated. That is the shape real split copy takes — a
   * sentence with a value in it — and it cannot swallow a short label.
   */
  if (words.length < 4) return false

  for (let i = 0; i < words.length; i++) {
    const pattern = words
      .map((w, j) => (j === i ? "\\{[^}]*\\}" : escape(w)))
      .join("\\s*")

    if (new RegExp(pattern).test(flat)) return true
  }

  return false
}

let total = 0
let panes = 0

for (const [n, name] of starts) {
  /*
   * ACCEPTS BOTH SPELLINGS. The output prints `dTabAudit` and the canvas's
   * own attribute reads `dTabAudit`, so that is what anybody types — and the
   * captured group is `Audit`. A filter that matched only the bare name
   * skipped every pane and printed "TOTAL MISSING: 0", which reads exactly
   * like a clean run.
   */
  const wanted = only?.replace(/^dTab/i, "").toLowerCase()

  if (wanted !== undefined && wanted !== name.toLowerCase()) continue

  /*
   * THE PANE ENDS AT ITS OWN `</sc-if>`, found by balancing the tag — not at
   * the next pane's start. The last pane in the file has no next, so the
   * naive range ran to EOF and swallowed the onboarding wizard's markup and
   * the whole state script: dTabAudit reported 234 drawn strings and 54
   * missing, most of them JavaScript fragments and another surface's labels.
   */
  let depth = 0
  let end = lines.length
  for (let i = n - 1; i < lines.length; i++) {
    depth += (lines[i].match(/<sc-if\b/g) ?? []).length
    depth -= (lines[i].match(/<\/sc-if>/g) ?? []).length
    if (depth <= 0) {
      end = i + 1
      break
    }
  }

  panes += 1

  const pane = lines.slice(n - 1, end).join("\n")

  const drawn = [
    ...new Set(
      [...pane.matchAll(/>([^<>{}]{3,90})</g)]
        .map((m) => m[1].trim())
        .filter(Boolean)
    ),
  ].sort()

  /*
   * NOT EVERY STRING BETWEEN TAGS IS COPY. Two classes are dropped:
   *
   *  - CODE. An inline expression's `>` and `<` are matched by the same
   *    regex, so comparisons and arrow functions surface as "strings".
   *  - DEMO DATA. The canvas seeds figures, dates and names so the mockup
   *    renders; a shipped surface puts real data there. "45,015", "41s ago"
   *    and "A. Rivera · Aug 26, 09:58" are not copy to lift.
   */
  const isCode = (t) =>
    /[\n;{}]|=>|var\(--|\.indexOf\(|\.length|\breturn\b|^\s*[=?:]/.test(t)

  const isDemoData = (t) =>
    /^[+\u2212-]?[\d.,]+%?$/.test(t) ||
    /^\d+[smhd] ago$/.test(t) ||
    /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/.test(t) ||
    /·\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/.test(t)

  const missing = drawn.filter((t) => !isCode(t) && !isDemoData(t) && !has(t))
  total += missing.length

  if (missing.length === 0 && only === undefined) continue

  console.log(
    `\n=== dTab${name} — ${drawn.length} drawn, ${missing.length} missing`
  )
  for (const m of missing) console.log(`  ${JSON.stringify(m)}`)
}

/*
 * A filter that matched no pane is a run with NO VERDICT, and it used to print
 * the same "TOTAL MISSING: 0" a clean run prints. Said out loud instead.
 */
if (only !== undefined && panes === 0) {
  console.error(
    `no pane matches ${JSON.stringify(only)} — the canvas draws: ` +
      starts.map(([, n]) => `dTab${n}`).join(", ")
  )
  process.exit(2)
}

console.log(`\nTOTAL MISSING: ${total}`)
