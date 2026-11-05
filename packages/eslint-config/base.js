import babelParser from "@babel/eslint-parser";
import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-plugin-turbo";
import onlyWarn from "eslint-plugin-only-warn";
import globals from "globals";

/**
 * A shared ESLint configuration for the repository.
 *
 * @type {import("eslint").Linter.Config[]}
 * */
export const config = [
  js.configs.recommended,
  eslintConfigPrettier,
  {
    // Flat config only lints .js/.mjs/.cjs by default; include TypeScript sources too.
    files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ["@babel/preset-typescript"],
        },
      },
    },
    plugins: {
      turbo: turboPlugin,
    },
    rules: {
      "turbo/no-undeclared-env-vars": "warn",
    },
  },
  {
    // Babel only parses JSX with the syntax plugin; JSX files must opt in explicitly.
    files: ["**/*.{tsx,jsx}"],
    languageOptions: {
      parserOptions: {
        babelOptions: {
          presets: ["@babel/preset-typescript"],
          plugins: ["@babel/plugin-syntax-jsx"],
        },
      },
    },
  },
  {
    // The compiler (`check-types`) already reports undefined names. Core `no-unused-vars` does not
    // understand type-only usage under the Babel parser (e.g. `request: NextRequest`), so it is off for TS.
    files: ["**/*.{ts,tsx}"],
    rules: { "no-undef": "off", "no-unused-vars": "off" },
  },
  {
    // CommonJS tooling files (jest, next, postcss, tailwind configs) run in Node.
    files: ["**/*.config.js", "**/jest.setup.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
  },
  {
    plugins: {
      onlyWarn,
    },
  },
  {
    ignores: ["dist/**"],
  },
];
