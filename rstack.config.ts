import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { define } from 'rstack';

import { fileURLToPath } from 'node:url';

import pkg from './package.json' with { type: 'json' };

const buildDate = new Date().toISOString();
const buildDefines = {
  __APP_VERSION__: JSON.stringify(pkg.version),
  __BUILD_DATE__: JSON.stringify(buildDate),
};
const banner = `/**
 * ${pkg.name}
 *
 * @description ${pkg.description}
 * @author ${pkg.author.name}
 * @license ${pkg.license}
 * @version ${pkg.version}
 * @see {@link ${pkg.homepage}}
 */
`;

define.app({
  plugins: [pluginSass(), pluginTypeCheck()],
  source: {
    define: buildDefines,
    entry: { index: './src-docs/index.ts' },
    include: ['./src'],
    tsconfigPath: './tsconfig.json',
  },
  html: {
    template: './index.html',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  output: {
    assetPrefix: './',
    distPath: { root: './docs' },
    filename: {
      js: 'assets/[name]-[contenthash:8].js',
      css: 'assets/[name]-[contenthash:8].css',
    },
  },
});

define.lib({
  plugins: [pluginTypeCheck()],
  bundle: true,
  syntax: 'esnext',
  source: {
    define: buildDefines,
    entry: { smfplayer: './src/index.ts' },
    tsconfigPath: './tsconfig.rslib.json',
  },
  output: {
    target: 'web',
    autoExternal: false,
  },
  banner: {
    js: banner,
    dts: banner,
  },
  lib: [
    {
      format: 'esm',
      dts: {
        bundle: false,
        autoExtension: true,
        tsgo: true,
      },
      output: {
        filename: { js: '[name].es.js' },
        sourceMap: true,
      },
    },
    {
      format: 'umd',
      umdName: 'SMF',
      output: {
        cleanDistPath: false,
        filename: { js: '[name].umd.js' },
        minify: true,
        sourceMap: true,
      },
      tools: {
        rspack(config) {
          config.output.library = {
            type: 'umd',
            name: 'SMF',
            export: 'default',
          };
        },
      },
    },
    {
      format: 'iife',
      umdName: 'SMF',
      output: {
        cleanDistPath: false,
        filename: { js: '[name].iife.js' },
        minify: true,
        sourceMap: true,
      },
      tools: {
        rspack(config) {
          config.output.library = {
            type: 'var',
            name: 'SMF',
            export: 'default',
          };
        },
      },
    },
  ],
});

define.lint(({ js, ts }) => [
  {
    ignores: ['dist/**', 'docs/**', 'public/**', 'node_modules/**'],
  },
  js.configs.recommended,
  ts.configs.recommendedTypeChecked,
  {
    plugins: ['@typescript-eslint'],
    rules: {
      'no-fallthrough': 'error',
      'no-case-declarations': 'error',
      'no-empty': 'error',
      'no-prototype-builtins': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      '@typescript-eslint/no-empty-object-type': 'error',
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
]);

define.fmt({
  ignorePatterns: ['dist/**', 'docs/**', 'pnpm-lock.yaml'],
  printWidth: 80,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: true,
  trailingComma: 'es5',
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'avoid',
  htmlWhitespaceSensitivity: 'ignore',
  endOfLine: 'lf',
  sortPackageJson: false,
});

define.staged({
  '*': 'rs check --fix',
});
