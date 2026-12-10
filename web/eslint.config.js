import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // src/tracker is ported from Focalboard and keeps its own style until stage 3
  // of the tracker plan (dev-plans/2026-12-10-tracker); tsconfig.tracker.json checks its types.
  { ignores: ["dist", "coverage", "src/tracker"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
);
