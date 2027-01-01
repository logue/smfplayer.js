import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { RsdoctorRspackPlugin } from '@rsdoctor/core';
import { define } from 'rstack';

import { readFileSync } from 'node:fs';
import path from 'node:path';

import prettierPlugin from 'eslint-config-prettier';

/** Global variable name used when the library is included via a <script> tag. */
const umdName = 'SMF';

/** Parse package.json content */
const packageJson = JSON.parse(readFileSync('./package.json', 'utf-8')) as {
  name: string;
  description: string;
  author: {
    name: string;
    email: string;
    url: string;
  };
  license: string;
  version: string;
  homepage: string;
};

const buildDate = new Date().toISOString();
const bannerText = `/**
* ${packageJson.name}
*
* @description ${packageJson.description}
* @author ${packageJson.author.name} <${packageJson.author.email}>
* @license ${packageJson.license}
* @version ${packageJson.version}
* @see {@link ${packageJson.homepage}}
*/
`;

const createBuildDefines = () => ({
  __APP_VERSION__: JSON.stringify(packageJson.version),
  __BUILD_DATE__: JSON.stringify(buildDate),
  // Rsbuild only exposes PUBLIC_* by default. An empty value is treated as unset.
  'import.meta.env.VITE_WML_URL': process.env.VITE_WML_URL
    ? JSON.stringify(process.env.VITE_WML_URL)
    : 'undefined'
});

/** Only analyze when RSDOCTOR is true, as the plugin increases the build time. */
const createRspackPlugins = () =>
  process.env.RSDOCTOR === 'true'
    ? [
        new RsdoctorRspackPlugin({
          output: {
            // Do not output the report in the dist directory.
            reportDir: '.rstack/'
          }
        })
      ]
    : [];

const IGNORE_PATTERNS = [
  // AI agents skill docs.
  '**/.agent/**',
  '**/.agents/**',
  '**/.claude/**',
  '**/.cursor/**',
  '**/.windsurf/**',
  // Build intermediate artifacts.
  '**/.cache/**',
  '**/.data/**',
  '**/.mf/**',
  '**/.nitro/**',
  '**/.nuxt/**',
  '**/.pnpm/**',
  '**/.rsdoctor/**',
  '**/.rstack/**',
  '**/.vitest/**',
  '**/.weangler/**',
  // Test coverage reports.
  '**/coverage/**',
  '**/e2e/**',
  '**/playwright-report/**',
  '**/reports/**',
  '**/test-results/**',
  // Build artifacts.
  '**/dist/**',
  '**/docs/**',
  '**/storybook-static/**',
  '**/target/**',
  // Static assets served as-is.
  '**/public/**',
  // Wrangler
  '**/worker-configuration.d.ts',
  // Node modules
  '**/node_modules/**'
];

const TSCONFIG_PATHS = [
  // for runtime node
  './tsconfig.node.json',
  // for app
  './tsconfig.rsbuild.json',
  // for library build
  './tsconfig.rslib.json',
  // for docs build
  //'./tsconfig.rspress.json',
  // for testing
  './tsconfig.rstest.json'
];

const APP_FILES = ['**/*.{ts,mts,tsx,js,mjs,jsx,json,jsonc,vue,astro,svelte}'];
const TEST_FILES = ['**/*.{test,spec}.{ts,mts,tsx,js,mjs,jsx}'];

/** Keep in sync with `paths` in tsconfig.rslib.json and tsconfig.rsbuild.json. */
const ALIAS = {
  '@': path.resolve(import.meta.dirname, 'src'),
  '@docs': path.resolve(import.meta.dirname, 'src-docs')
};

/** Serve the synthesizers from the dev server, as sf2synth.js can only notify a same-origin page. */
const SYNTH_PROXY = Object.fromEntries(
  ['/sf2synth.js/', '/Wml2WebMidiApi/', '/MabiMmlEmu/', '/cdn-cgi/'].map(pathname => [
    pathname,
    { target: 'https://logue.dev', changeOrigin: true }
  ])
);

define.app({
  plugins: [pluginSass(), pluginTypeCheck()],
  server: { proxy: SYNTH_PROXY },
  source: {
    define: createBuildDefines(),
    entry: { index: './src-docs/index.ts' },
    include: ['./src'],
    tsconfigPath: './tsconfig.rsbuild.json'
  },
  html: {
    template: './src-docs/index.html'
  },
  resolve: { alias: ALIAS },
  output: {
    // Relative to each referencing file, so that fonts in CSS also resolve on a sub path.
    assetPrefix: 'auto',
    distPath: { root: './docs' },
    // Bootstrap 6 relies on light-dark(). Its down-leveled form ignores a nested data-bs-theme.
    overrideBrowserslist: [
      'chrome >= 123',
      'edge >= 123',
      'firefox >= 120',
      'safari >= 17.5',
      'ios_saf >= 17.5'
    ],
    filename: {
      js: 'assets/[name]-[contenthash:8].js',
      css: 'assets/[name]-[contenthash:8].css'
    }
  }
});

define.lib({
  plugins: [pluginTypeCheck()],
  // Do not copy the demo's static files into the package.
  server: { publicDir: false },
  tools: { rspack: { plugins: createRspackPlugins() } },
  bundle: true,
  syntax: 'esnext',
  source: {
    define: createBuildDefines(),
    entry: { smfplayer: './src/index.ts' },
    tsconfigPath: './tsconfig.rslib.json'
  },
  output: {
    target: 'web',
    autoExternal: false
  },
  banner: {
    js: bannerText,
    dts: bannerText
  },
  lib: [
    {
      format: 'esm',
      dts: {
        bundle: false,
        autoExtension: true,
        tsgo: true
      },
      output: {
        filename: { js: '[name].es.js' },
        sourceMap: true
      }
    },
    {
      format: 'umd',
      umdName,
      output: {
        cleanDistPath: false,
        filename: { js: '[name].umd.js' },
        minify: true,
        sourceMap: true
      },
      tools: {
        rspack(config) {
          config.output.library = {
            type: 'umd',
            name: umdName,
            export: 'default'
          };
        }
      }
    },
    {
      format: 'iife',
      umdName,
      output: {
        cleanDistPath: false,
        filename: { js: '[name].iife.js' },
        minify: true,
        sourceMap: true
      },
      tools: {
        rspack(config) {
          config.output.library = {
            type: 'var',
            name: umdName,
            export: 'default'
          };
        }
      }
    }
  ]
});
/**
 * Rstest Config
 * @see {@link https://rstest.rs/config/ | Rstest Config}
 */
define.test({
  // Do not inherit define.app(): tests need neither the HTML template nor the type checker.
  extends: {},
  include: ['src/**/*.test.ts', 'src-docs/**/*.test.ts'],
  testEnvironment: 'happy-dom',
  restoreMocks: true,
  source: {
    define: createBuildDefines(),
    tsconfigPath: './tsconfig.rstest.json'
  },
  resolve: { alias: ALIAS }
});

/**
 * Rslint Config
 * @see {@link https://rslint.rs/config/ | Rslint Config}
 */
define.lint(
  ({
    globals,
    // See https://rslint.rs/config/rules-and-presets
    js,
    ts,
    reactPlugin,
    // reactHooksPlugin,
    importPlugin,
    // nodePlugin,
    promisePlugin,
    // jestPlugin,
    rstestPlugin,
    unicornPlugin,
    jsxA11yPlugin
  }) => [
    // `ignores` must live in its own object to act as a global ignore.
    {
      ignores: IGNORE_PATTERNS
    },
    {
      languageOptions: {
        globals: {
          ...globals.browser,
          ...globals.nodeBuiltin
        },
        parserOptions: {
          project: TSCONFIG_PATHS
        }
      }
    },

    // Base TypeScript recommended sets.
    js.configs.recommended,
    ts.configs.strictTypeChecked,
    ts.configs.stylisticTypeChecked,
    importPlugin.configs.recommended,
    promisePlugin.configs.recommended,
    unicornPlugin.configs.recommended,
    // nodePlugin.configs.recommended,
    reactPlugin.configs.recommended,
    // reactHooksPlugin.configs.recommended,
    jsxA11yPlugin.configs.recommended,

    {
      name: 'Application',
      files: APP_FILES,
      plugins: ['@typescript-eslint', 'import', 'promise', 'unicorn'],
      rules: {
        '@typescript-eslint/array-type': [
          'error',
          {
            default: 'array'
          }
        ],

        // Keep project lint behavior aligned with the previous baseline.
        '@typescript-eslint/ban-ts-comment': 'off',
        '@typescript-eslint/consistent-generic-constructors': ['error', 'type-annotation'],
        '@typescript-eslint/explicit-function-return-type': 'off',

        // Ignore intentionally unused identifiers with underscore prefix.
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            args: 'all',
            argsIgnorePattern: '^_',
            caughtErrors: 'all',
            caughtErrorsIgnorePattern: '^_',
            destructuredArrayIgnorePattern: '^_',
            ignoreRestSiblings: true,
            varsIgnorePattern: '^_'
          }
        ],
        // Numbers are safe to interpolate.
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        '@typescript-eslint/triple-slash-reference': 'off',
        // Use them according to the context (see AGENTS.md).
        '@typescript-eslint/consistent-type-definitions': 'off',

        // Using parent traversal is prohibited in app code. Use @/ alias instead.
        'import/no-relative-parent-imports': [
          'error',
          {
            ignore: ['^@/', '^@docs/']
          }
        ],
        'import/order': [
          'error',
          {
            alphabetize: {
              order: 'asc'
            },
            groups: ['builtin', 'external', 'parent', 'sibling', 'index', 'object', 'type'],
            'newlines-between': 'always',
            pathGroups: [
              {
                group: 'builtin',
                pattern:
                  '{@rsbuild/**,@rsdoctor/**,@rslint/**,@rslib/*,@rspack/**,@rstest/**,rstack,rstack/**}',
                position: 'before'
              },
              {
                group: 'internal',
                pattern: '{@/**,@docs/**}',
                position: 'before'
              }
            ],
            pathGroupsExcludedImportTypes: ['builtin']
          }
        ],
        // File names should, in principle, be in PascalCase, with some exceptions.
        'unicorn/filename-case': 'off',
        // `props` is the idiomatic Vue name; do not force `properties`.
        'unicorn/name-replacements': [
          'error',
          {
            replacements: {
              props: false
            }
          }
        ],
        // This is because the handling of uppercase and lowercase letters in hexadecimal numbers was reversed,
        // causing them to be rewritten alternately.
        'unicorn/number-literal-case': 'off',
        // `null` is part of the DOM API and of this library's public API (e.g. `getWebMidiLink()`).
        'unicorn/no-null': 'off',
        // Vue Options API (`render()`) and webpack loaders rely on `this`.
        'unicorn/no-this-outside-of-class': 'off'
      },
      settings: {
        'import/resolver': {
          typescript: {
            project: TSCONFIG_PATHS
          }
        }
      }
    },

    {
      // Test files intentionally import from parent directories.
      name: 'Tests',
      files: TEST_FILES,
      ...rstestPlugin.configs.recommended,
      rules: {
        // The demo data for the test code should preferably be of type `any`.
        '@typescript-eslint/no-explicit-any': 'warn',
        'import/no-relative-parent-imports': 'off'
      }
    },
    {
      // Since env.d.ts is a definition file, it does not check for some errors.
      name: 'env.d.ts file',
      files: ['**/env.d.ts'],
      rules: {
        '@typescript-eslint/ban-types': 'off',
        '@typescript-eslint/no-empty-object-type': 'off',
        '@typescript-eslint/no-explicit-any': 'off',
        'unicorn/name-replacements': 'off'
      }
    },
    // Finally, disable any conflicts with Prettier's settings.
    prettierPlugin.rules
  ]
);

/**
 * Prettier Configs
 * @see {@link https://prettier.io/docs/options | Prettier Options}
 */
define.fmt({
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: true,
  trailingComma: 'none',
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'avoid',
  endOfLine: 'lf',
  // Vue
  vueIndentScriptAndStyle: true,
  // Bellow is rstack options
  // see https://rstack.rs/guide/formatting
  ignorePatterns: IGNORE_PATTERNS,
  sortPackageJson: true
});

/**
 * Git hooks
 * @see {@link https://rstack.rs/guide/cli/hooks | Git Hooks}
 */
define.staged({
  '*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx}': ['rs lint --fix', 'rs fmt'],
  '*.{json,jsonc,md,mdx,yml,yaml,css,scss,less,html,vue}': 'rs fmt'
});
