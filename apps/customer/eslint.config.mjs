import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  {
    // Figma-exported SVG icons / static art: next/image adds nothing for these.
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    // Jest helpers and CommonJS stubs live outside the shipped code.
    files: ["test-utils/**", "jest.setup.js", "jest.config.js"],
    languageOptions: { globals: { jest: "readonly", module: "readonly", require: "readonly", process: "readonly", global: "readonly" } },
  },
];
