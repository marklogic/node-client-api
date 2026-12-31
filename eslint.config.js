/*
* Copyright (c) 2015-2026 Progress Software Corporation and/or its subsidiaries or affiliates. All Rights Reserved.
*/

// ESLint 9+ flat config
const globals = require("globals");

module.exports = [
  {
    // Base configuration for all JS files
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs", // Node.js uses CommonJS
      globals: {
        ...globals.commonjs,
        ...globals.node,
        structuredClone: "readonly",
        // Legacy globals from old config
        Atomics: "readonly",
        SharedArrayBuffer: "readonly"
      }
    },
    rules: {
      // Spacing and formatting
      "indent": ["error", 2],
      "linebreak-style": ["error", "unix"],
      "quotes": ["error", "single"],
      "semi": ["error", "always"],

      // Modern best practices
      // Loose null comparisons intentionally match both null and undefined.
      "eqeqeq": ["error", "always", { null: "ignore" }],
      "curly": ["error", "all"], // Require braces for all control structures
      "no-unused-vars": "error",
      "no-undef": "error",

      // ES6+ modernization - GO TIME! 🚀
      "prefer-const": "error", // Use const for variables never reassigned
      "no-var": "error",

      // Spacing rules
      "arrow-spacing": "error",
      "space-before-blocks": "error",
      "space-before-function-paren": ["error", "never"],
      "space-in-parens": "error",
      "object-curly-spacing": ["error", "never"],
      "keyword-spacing": "error",
      "comma-spacing": "error",
      "key-spacing": "error",
      "space-infix-ops": "error",

      // Style rules
      "array-bracket-spacing": "error",
      "block-spacing": "error",
      "brace-style": "error",
      "func-call-spacing": "error",
      "no-trailing-spaces": "error",

      // Disable console errors for this project
      "no-console": "off",

      // Bracket notation preference
      "dot-notation": "error"
    }
  },
  {
    // Formatting is controlled by the generators rather than hand-edited.
    files: ["lib/plan-builder-generated.js", "lib/server-types-generated.js"],
    rules: {
      "indent": "off",
      "arrow-spacing": "off",
      "space-before-blocks": "off",
      "space-before-function-paren": "off",
      "space-in-parens": "off",
      "object-curly-spacing": "off",
      "keyword-spacing": "off",
      "comma-spacing": "off",
      "key-spacing": "off",
      "space-infix-ops": "off",
      "array-bracket-spacing": "off",
      "block-spacing": "off",
      "brace-style": "off",
      "func-call-spacing": "off",
      "no-trailing-spaces": "off"
    }
  },
  {
    files: ["test-basic/*.js", "test-complete/*.js"],
    languageOptions: {
      globals: {
        ...globals.mocha
      }
    },
    rules: {
      // Mocha and client callbacks often receive arguments that a test does not inspect.
      // Requiring should extends Object.prototype, so its binding can be unused.
      "no-unused-vars": ["error", {args: "none", varsIgnorePattern: "^should$"}]
    }
  },
  {
    // Ignore patterns
    ignores: [
      "**/data/*.js",
      "node_modules/**",
      "coverage/**"
    ]
  }
];
