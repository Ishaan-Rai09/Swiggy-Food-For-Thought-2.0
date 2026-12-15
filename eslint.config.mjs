import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    rules: {
      // This prototype intentionally uses small effects to read LocalStorage,
      // detect the client clock and drive countdowns. The React Compiler rule
      // treats those standard patterns as errors; keep them visible as warnings.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
