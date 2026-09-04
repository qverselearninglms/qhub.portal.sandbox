import { defineConfig } from "vitest/config"

/**
 * Unit tests for pure logic only — no JSX, no DOM.
 *
 * That is deliberate rather than a limitation. The bugs this suite exists to
 * catch have all been in functions with no rendering in them: a seeded draw
 * whose low bits were degenerate, a greeting with no boundaries, mappers
 * turning a wire shape into a canvas shape. Rendering tests would need a React
 * plugin, which cannot currently install against this dependency tree
 * (@vitejs/plugin-react wants @babel/core 8, Next.js pins 7), and would not
 * have caught any of them.
 */
export default defineConfig({
  // Resolves the "@/…" paths from tsconfig. Native since Vite 8 — no plugin.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
})
