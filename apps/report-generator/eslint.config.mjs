import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  {
    // Floor plans and the logo are static art: next/image adds nothing here (same as the other apps).
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    // Ported from the VastuScan reference app (golden-tested engine and canvas editor). These stricter
    // React 19 / lint rules flag its patterns; the behaviour is covered by its tests, so keep the code
    // as delivered and only silence these rules here.
    files: [
      "components/{editor,map,review,report,report-pdf,chart,chakra}/**",
      "lib/{vastu-engine,dimensions,geo,repo,upload}/**",
    ],
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "no-empty": "off",
      "no-useless-assignment": "off",
    },
  },
];
