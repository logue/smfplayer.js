/** URLハッシュで指定されたパラメータ */
export interface AppParameters {
  zip?: string;
  file?: string;
}

/**
 * Application State Manager
 */
export class AppState {
  isReady = false;
  initialized = false;
  parentLyrics = '';
  parentTextEvent = '';
  lyric = '';
}
