import {
   defineConfig,
   globalIgnores
} from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
   ...nextVitals,
   ...nextTs,
   {
      rules: {
         "@typescript-eslint/no-unused-vars": [
            "warn",
            {
               argsIgnorePattern: "^_",
               varsIgnorePattern: "^_"
            },
         ],
      },
   },
   // Override default ignores of eslint-config-next.
   globalIgnores([
      // Default ignores of eslint-config-next:
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // public/ is served byte-for-byte and never compiled. It holds the
      // design-canvas runtime (public/docs/support.js), which START_HERE.md
      // says explicitly is never to be ported, so linting it reports on code
      // this project does not own.
      "public/**",
   ]),
]);

export default eslintConfig;
