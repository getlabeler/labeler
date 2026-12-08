import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'build', 'storybook-static']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // src/schema/z.ts turns on zod's jitless mode. Importing "zod" directly could skip it.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/schema/z.ts', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'zod', message: 'Import { z } from src/schema/z.ts (a relative path) so jitless mode is on.' }],
          patterns: [{ group: ['zod/*'], message: 'Import { z } from src/schema/z.ts (a relative path) so jitless mode is on.' }],
        },
      ],
    },
  },
  {
    // No HTML from strings in shipped code. src/build/web-ext-lint.ts accepts the two innerHTML
    // warnings in the Firefox build because they come from React DOM, not from us; keep it that way.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Do not set HTML from a string. Build elements instead.' },
        { selector: "AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]", message: 'Do not set HTML from a string. Use textContent or build elements.' },
        { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'Do not set HTML from a string. Build elements instead.' },
      ],
    },
  },
  {
    // Unit tests walk untyped React element trees (props.children[i].props.onClick()).
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
])
