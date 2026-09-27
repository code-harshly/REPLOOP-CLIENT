// @ts-check
const js = require('@eslint/js');
const tseslint = require('typescript-eslint');
const reactHooks = require('eslint-plugin-react-hooks');

/**
 * Lean config on purpose: correctness rules that catch real defects, not
 * formatting opinions. `npm run typecheck` covers what tsc is better at, and
 * React/React Native rule sets are deliberately not installed — the codebase
 * uses hand-rolled hooks and they produced mostly false positives here.
 */
module.exports = tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'android/**',
      '.expo/**',
      'coverage/**',
      '*.config.js',
      '*.config.cjs',
      'jest.setup.cjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // Types are checked by `npm run typecheck`; these are the ones that
      // catch bugs tsc cannot see.
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      'no-console': 'off',

      // supabase-js returns untyped rows, so the sync transport is legitimately
      // `any` in places. Worth revisiting, not worth failing a build over.
      '@typescript-eslint/no-explicit-any': 'warn',

      // --- correctness ---
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-implicit-coercion': ['error', { boolean: false }],
      'no-return-await': 'error',
      'no-throw-literal': 'error',
      'require-await': 'error',
      'no-await-in-loop': 'off', // the sync pull loop is intentionally sequential
      'no-promise-executor-return': 'error',

      // --- React / RN correctness ---
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // server.ts runs on Node, not in the app bundle.
    files: ['server.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    // `require('./icon.png')` is the required React Native idiom for static
    // assets — Metro resolves it at build time and there is no ESM equivalent.
    files: ['**/*.tsx'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // k6 injects __ENV / __VU / __ITER as globals.
    files: ['k6/**/*.js'],
    languageOptions: {
      globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' },
    },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    languageOptions: {
      globals: { jest: 'readonly', describe: 'readonly', it: 'readonly', expect: 'readonly', beforeEach: 'readonly' },
    },
  }
);
