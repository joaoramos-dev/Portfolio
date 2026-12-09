import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier'

export default [
  {
    ignores: [
      'dist/',
      'node_modules/',
      'bake/',
      'artifacts/',
      'assets/',
      'public/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      '.tools/',
      '.edge-*/',
      '.impeccable/',
      '.blender-tmp/',
    ],
  },
  js.configs.recommended,

  // Application code (browser).
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.flat.recommended.rules,
      ...reactRefresh.configs.vite.rules,
      // No TypeScript in this project; props are documented with JSDoc instead.
      'react/prop-types': 'off',
      // React Three Fiber maps JSX props onto three.js objects (`args`, `position`,
      // `intensity`, `attach`, ...), which this DOM-attribute rule cannot know about.
      'react/no-unknown-property': 'off',
      // React Compiler rule (the project does not use the compiler). R3F code mutates
      // three.js objects held in hooks (texture.needsUpdate, uniforms, camera, gl.info) by
      // design; that is the imperative contract of three.js, not a stale-render bug.
      'react-hooks/immutability': 'off',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },

  // Node: build tooling, scripts and config files.
  {
    files: ['scripts/**/*.{js,mjs}', '*.config.js', 'vite.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },

  // Unit tests (Vitest, Node environment) and Playwright e2e specs.
  {
    files: ['tests/**/*.{js,mjs}', 'src/**/*.test.{js,jsx}'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
  },

  // Must stay last: turns off stylistic rules that Prettier owns.
  prettier,
]
