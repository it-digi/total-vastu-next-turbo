import { config } from "@repo/eslint-config/base";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...config,
  { ignores: ["playwright-report/**", "test-results/**"] },
  // plain-node helper scripts (webServer commands)
  { files: ["**/*.mjs"], languageOptions: { globals: { process: "readonly", Buffer: "readonly", console: "readonly" } } },
];
