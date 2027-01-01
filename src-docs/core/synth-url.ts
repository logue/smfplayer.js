const SYNTH_HOST = 'https://logue.dev/';

/**
 * 開発サーバーでは、シンセを同一オリジンのプロキシ（rstack.config.ts）経由で読み込む。
 * 現行のsf2synth.jsは、別オリジンのページに準備完了を通知できないため
 * @see {@link https://github.com/logue/sf2synth.js/issues/16}
 */
export const resolveSynthUrl = (url: string, isDevelopment = import.meta.env.DEV): string =>
  isDevelopment && url.startsWith(SYNTH_HOST) ? url.slice(SYNTH_HOST.length - 1) : url;
