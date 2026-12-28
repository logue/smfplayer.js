import { fileURLToPath, URL } from 'node:url';

import banner from 'vite-plugin-banner';
import { checker } from 'vite-plugin-checker';
import { defineConfig, type UserConfig } from 'vite-plus';

import pkg from './package.json';

// Export vite config
export default defineConfig(({ mode }) => {
  const buildDate = new Date().toISOString();

  const config: UserConfig = {
    // https://vitejs.dev/config/shared-options.html#base
    base: './',
    publicDir: mode === 'docs' ? 'public' : false,
    // https://vitejs.dev/config/shared-options.html#define
    define: {
      'process.env': {},
      __APP_VERSION__: JSON.stringify(pkg.version),
      __BUILD_DATE__: JSON.stringify(buildDate),
    },
    plugins: [
      // vite-plugin-checker
      // https://github.com/fi3ework/vite-plugin-checker
      checker({
        typescript: true,
        vueTsc: false,
      }),
      // vite-plugin-banner
      // https://github.com/chengpeiquan/vite-plugin-banner
      banner(`/**
 * ${pkg.name}
 *
 * @description ${pkg.description}
 * @author iyama, Logue
 * @license ${pkg.license}
 * @version ${pkg.version}
 * @see {@link ${pkg.homepage}}
 */
`),
    ],
    resolve: {
      // https://vitejs.dev/config/shared-options.html#resolve-alias
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '~': fileURLToPath(new URL('./node_modules', import.meta.url)),
      },
    },
    build: {
      // https://vitejs.dev/config/build-options.html#build-target
      target: 'esnext',
      outDir: mode === 'docs' ? 'docs' : 'dist',
      minify: true,
      // https://vitejs.dev/config/build-options.html#build-lib
      lib:
        mode === 'docs'
          ? undefined
          : {
              entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
              name: 'SMF',
              formats: ['es', 'umd', 'iife'],
              fileName: format => `smfplayer.${format}.js`,
            },
      sourcemap: true,
    },
    // 型定義ファイルの出力（JavaScript本体はvp buildで出力する）
    pack: {
      entry: { smfplayer: './src/index.ts' },
      outDir: 'dist',
      platform: 'browser',
      dts: { dtsOnly: true },
      // vp buildの出力を消さない
      clean: false,
    },
    // Oxlint
    lint: {
      ignorePatterns: ['dist/**', 'docs/**', 'public/**'],
      plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'import'],
      categories: { correctness: 'error' },
      options: { typeAware: true, typeCheck: true },
      env: { browser: true, builtin: true },
      rules: {
        'no-fallthrough': 'error',
        'no-case-declarations': 'error',
        'no-empty': 'error',
        'no-prototype-builtins': 'error',
        'typescript/ban-ts-comment': 'error',
        'typescript/no-empty-object-type': 'error',
        'typescript/no-explicit-any': 'warn',
      },
    },
    // Oxfmt
    fmt: {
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
      sortImports: {
        internalPattern: ['@/'],
        groups: [
          'builtin',
          'external',
          'internal',
          'parent',
          'sibling',
          'index',
          'unknown',
        ],
      },
    },
    staged: {
      '*': 'vp check --fix',
    },
  };

  return {
    fmt: {},
    lint: {
      rules: {
        'vite-plus/prefer-vite-plus-imports': 'error',
        'vite-plus/vitest-matcher-types': 'error',
      },
      jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
      options: { typeAware: true, typeCheck: true },
    },
    ...config,
  };
});
