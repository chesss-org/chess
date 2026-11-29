import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierRecommended from 'eslint-plugin-prettier/recommended';

const layer = (name) => [`**/${name}`, `**/${name}/**`];
const ENV = {
  selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
  message: 'Only src/config reads import.meta.env.',
};
const restrict = (patterns, message) => ({ group: patterns, message });
const global = (name, message) => ({ name, message });

const NET_GLOBALS = [
  global('fetch', 'Network calls live in src/data.'),
  global('WebSocket', 'Network calls live in src/data.'),
  global('XMLHttpRequest', 'Network calls live in src/data.'),
  global('EventSource', 'Network calls live in src/data.'),
  global('localStorage', 'Storage lives in src/data.'),
  global('sessionStorage', 'Storage lives in src/data.'),
];
const DOM_GLOBALS = [
  'window',
  'document',
  'location',
  'history',
  'navigator',
  'customElements',
  'HTMLElement',
].map((name) => global(name, 'View models have no DOM; it lives in src/view.'));

export default defineConfig([
  globalIgnores(['dist/**', 'node_modules/**']),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettierRecommended,
  {
    rules: {
      eqeqeq: ['error', 'always'],
      curly: ['error', 'multi-line'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-var': 'error',
      'prefer-const': 'error',
      'object-shorthand': ['error', 'always'],
      'max-classes-per-file': ['error', 1],
    },
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { arguments: false, attributes: false } },
      ],
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/prefer-optional-chain': 'warn',
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/config/**'],
    rules: { 'no-restricted-syntax': ['error', ENV] },
  },
  {
    files: ['src/config/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [restrict(['./*', '../*'], 'config imports nothing.')] },
      ],
      'no-restricted-globals': ['error', ...NET_GLOBALS, ...DOM_GLOBALS],
    },
  },
  {
    files: ['src/data/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            restrict(
              [...layer('vm'), ...layer('view'), ...layer('config')],
              'data depends on nothing but @chess/contract and its clients.',
            ),
            restrict(['lit', 'lit/*', '@chess/ui'], 'data has no UI.'),
          ],
        },
      ],
    },
  },
  {
    files: ['src/vm/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            restrict(
              [...layer('view'), ...layer('config')],
              'View models get config and data injected; they never import views.',
            ),
            restrict(
              ['lit', 'lit/*', '@lit-labs/*', '@chess/ui', 'socket.io-client'],
              'View models are plain TS over signals and src/data types.',
            ),
          ],
        },
      ],
      'no-restricted-globals': ['error', ...NET_GLOBALS, ...DOM_GLOBALS],
    },
  },
  {
    files: ['src/view/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            restrict(
              [...layer('data'), ...layer('config')],
              'Views talk to view models only.',
            ),
            restrict(['socket.io-client'], 'Views talk to view models only.'),
          ],
        },
      ],
      'no-restricted-globals': ['error', ...NET_GLOBALS],
    },
  },
]);
