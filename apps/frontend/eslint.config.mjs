import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import boundaries from 'eslint-plugin-boundaries';

const ROLE_SUFFIXES = [
  'config',
  'transport',
  'repository',
  'store',
  'vm',
  'model',
  'util',
  'view',
  'page',
  'router',
  'fake',
  'test',
];
const LAYERS = ['config', 'data', 'vm', 'view'];
const UI = ['lit', '@lit-labs/*', '@chess/ui'];

const ENV = {
  selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
  message: 'Only src/config reads import.meta.env.',
};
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

const element = (type) => ({ element: { type } });
const external = (source) => ({ module: { origin: 'external', source } });

export default defineConfig([
  globalIgnores(['dist/**', 'node_modules/**', 'public/engine/**']),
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
    files: ['src/config/**/*.ts', 'src/vm/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...NET_GLOBALS, ...DOM_GLOBALS],
    },
  },
  {
    files: ['src/view/**/*.ts'],
    rules: { 'no-restricted-globals': ['error', ...NET_GLOBALS] },
  },
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/flag-as-external': {
        customSourcePatterns: ['@chess/*', '@chess/*/**'],
      },
      'boundaries/elements': [
        ...LAYERS.map((type) => ({
          type,
          pattern: `src/${type}`,
          partialMatch: false,
        })),
        { type: 'root', pattern: 'src', partialMatch: false },
      ],
      'boundaries/files': [
        {
          category: 'role',
          pattern: [
            'src/main.ts',
            'src/*.d.ts',
            `src/**/*.{${ROLE_SUFFIXES.join(',')}}.ts`,
          ],
        },
        { category: 'test', pattern: ['src/**/*.test.ts', 'src/**/*.fake.ts'] },
      ],
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      // Boundaries take no eslint-disable: add a policy instead.
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          checkUnknownLocals: true,
          checkInternals: true,
          message:
            '{{ from.element.type }} may not depend on {{ to.element.type }}: see the boundaries policies in eslint.config.mjs.',
          policies: [
            { allow: { to: { module: { origin: ['external', 'core'] } } } },
            { allow: { dependency: { relationship: { to: 'internal' } } } },
            {
              disallow: {
                to: {
                  module: { origin: 'local' },
                  element: { isUnknown: true },
                },
              },
              message: '{{ dependency.source }} is outside src/ layers.',
            },
            { from: element('root'), allow: { to: element(LAYERS) } },
            {
              from: element('config'),
              disallow: { to: { module: { origin: 'local' } } },
              message: 'config imports nothing.',
            },
            {
              from: element('data'),
              disallow: { to: external(UI) },
              message: 'data has no UI.',
            },
            { from: element('vm'), allow: { to: element('data') } },
            {
              from: element('vm'),
              disallow: {
                to: element('data'),
                dependency: { kind: ['value', 'typeof'] },
              },
              message:
                'View models import only types from src/data; instances come through the constructor.',
            },
            {
              from: element('vm'),
              disallow: { to: external([...UI, 'socket.io-client']) },
              message:
                'View models are plain TS over signals and src/data types.',
            },
            { from: element('view'), allow: { to: element('vm') } },
            {
              from: element('view'),
              disallow: { to: external('socket.io-client') },
              message: 'Views talk to view models only.',
            },
            {
              from: { file: { categories: { noneOf: ['test'] } } },
              disallow: { to: { file: { categories: 'test' } } },
              message: 'Only tests import *.test.ts and *.fake.ts.',
            },
            {
              from: { file: { isUnknown: true } },
              disallow: {
                to: { module: { origin: ['local', 'external', 'core'] } },
              },
              message: `Every src file ends in a role suffix: ${ROLE_SUFFIXES.map((s) => `*.${s}.ts`).join(', ')}.`,
            },
            {
              disallow: {
                to: { module: { origin: 'local' }, file: { isUnknown: true } },
              },
              message: `{{ dependency.source }} has no role suffix: ${ROLE_SUFFIXES.map((s) => `*.${s}.ts`).join(', ')}.`,
            },
          ],
        },
      ],
    },
  },
]);
