import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  {
    // Logo and static art: next/image adds nothing here (same as the customer app).
    rules: { "@next/next/no-img-element": "off" },
  },
];
