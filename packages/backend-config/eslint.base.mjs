import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';

export const ROLE_SUFFIXES = [
  'module',
  'controller',
  'gateway',
  'service',
  'model',
  'repository',
  'dto',
  'entity',
  'types',
  'interface',
  'event',
  'guard',
  'interceptor',
  'filter',
  'adapter',
  'provider',
  'client',
  'consumer',
  'publisher',
  'notifier',
  'command',
  'mapper',
  'metrics',
  'probe',
  'cache',
  'store',
  'config',
  'script',
];

const suffixList = ROLE_SUFFIXES.map((s) => `*.${s}.ts`).join(', ');

export const roleFiles = {
  category: 'role',
  pattern: [
    'src/main.ts',
    'src/**/index.ts',
    `src/**/*.{${ROLE_SUFFIXES.join(',')}}.ts`,
  ],
};

// Boundaries take no eslint-disable: add a policy or a role suffix instead.
export const rolePolicies = [
  {
    from: { file: { isUnknown: true } },
    disallow: { to: { module: { origin: ['local', 'external', 'core'] } } },
    message: `Every src file is main.ts, index.ts or ends in a role suffix: ${suffixList}.`,
  },
  {
    disallow: {
      to: { module: { origin: 'local' }, file: { isUnknown: true } },
    },
    message: `{{ dependency.source }} has no role suffix: ${suffixList}.`,
  },
];

export const backendConfig = (tsconfigRootDir, ...extra) =>
  tseslint.config(
    {
      ignores: [
        'dist/**',
        'coverage/**',
        'node_modules/**',
        'src/generated/**',
        'eslint.config.mjs',
      ],
    },
    eslint.configs.recommended,
    ...tseslint.configs.recommendedTypeChecked,
    prettierRecommended,
    {
      languageOptions: {
        globals: { ...globals.node, ...globals.jest },
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/interface-name-prefix': 'off',
        '@typescript-eslint/explicit-function-return-type': 'off',
        '@typescript-eslint/explicit-module-boundary-types': 'off',
        // consistent-type-imports stays off: a type-only import of a constructor parameter breaks Nest injection.
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        '@typescript-eslint/no-unsafe-call': 'off',
        '@typescript-eslint/no-unsafe-argument': 'off',
        '@typescript-eslint/no-unsafe-return': 'off',
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
            caughtErrors: 'none',
          },
        ],
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': [
          'error',
          { checksVoidReturn: { arguments: false } },
        ],
        '@typescript-eslint/await-thenable': 'error',
        '@typescript-eslint/require-await': 'off',
        '@typescript-eslint/prefer-nullish-coalescing': 'off',
        '@typescript-eslint/prefer-optional-chain': 'warn',
        '@typescript-eslint/no-unnecessary-type-assertion': 'error',
        '@typescript-eslint/switch-exhaustiveness-check': [
          'warn',
          { considerDefaultExhaustiveForUnions: true },
        ],
        '@typescript-eslint/only-throw-error': 'error',
        '@typescript-eslint/return-await': ['error', 'in-try-catch'],
        eqeqeq: ['error', 'always'],
        curly: ['error', 'multi-line'],
        'no-console': ['warn', { allow: ['warn', 'error'] }],
        'no-var': 'error',
        'prefer-const': 'error',
        'object-shorthand': ['error', 'always'],
        'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
        'no-empty': ['error', { allowEmptyCatch: true }],
        'no-case-declarations': 'error',
        'no-return-assign': 'error',
        'no-param-reassign': ['warn', { props: false }],
        'max-classes-per-file': ['error', 1],
      },
    },
    {
      files: ['src/main.ts'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector:
              "Program > :first-child:not(ImportDeclaration[source.value='@chess/backend-kit/otel'])",
            message:
              'Import @chess/backend-kit/otel first: modules loaded before it are not instrumented.',
          },
        ],
      },
    },
    ...extra,
    {
      files: ['test/**/*.ts'],
      rules: {
        'max-classes-per-file': 'off',
        '@typescript-eslint/unbound-method': 'off',
        '@typescript-eslint/no-floating-promises': 'off',
        '@typescript-eslint/no-unnecessary-type-assertion': 'off',
        'no-console': 'off',
      },
    },
  );
