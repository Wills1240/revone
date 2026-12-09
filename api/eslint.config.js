import globals from "globals";
import pluginJs from "@eslint/js";

// API Node.js : règles recommandées, environnement Node.
export default [
  { ignores: ["node_modules/**", "data/**", "data.*/**", "backups/**"] },
  {
    files: ["src/**/*.js", "scripts/**/*.js", "tests/**/*.mjs"],
    ...pluginJs.configs.recommended,
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: globals.node },
    rules: { "no-unused-vars": ["warn", { args: "after-used", argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }], "no-empty": ["error", { allowEmptyCatch: true }] },
  },
];
