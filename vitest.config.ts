import { defineConfig } from "vitest/config"

/**
 * Two kinds of test, one runner.
 *
 * Almost all of this suite is pure logic — a seeded draw whose low bits were
 * degenerate, a greeting with no boundaries, mappers turning a wire shape into
 * a canvas shape — and those run in `node` with no DOM, which is why `node` is
 * still the default environment here.
 *
 * The rest render. A handful of page surfaces were proved only by reading their
 * own source and matching a regex over it, which passes on code that never
 * renders: a component can hold the right string and still throw on mount, and
 * the test would go green. Those surfaces now mount for real. A render test
 * opts itself in with a first-line `// @vitest-environment happy-dom` pragma,
 * so the DOM costs nothing on the hundreds of files that do not need one.
 *
 * happy-dom is the only test dependency this adds. There is deliberately no
 * @vitejs/plugin-react: it wants @babel/core 8 where Next.js pins 7, so it
 * cannot install against this dependency tree — and it is not needed, because
 * Vite's own esbuild transform already compiles the .tsx under
 * tsconfig's `"jsx": "react-jsx"`.
 */
export default defineConfig({
  // Resolves the "@/…" paths from tsconfig. Native since Vite 8 — no plugin.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
