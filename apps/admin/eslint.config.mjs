import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  // Static logo and icons: next/image adds nothing here (same as the other apps).
  { rules: { "@next/next/no-img-element": "off" } },
];
