/** URLハッシュで指定されたパラメータ */
export interface AppParameters {
  zip?: string;
  file?: string;
}

/**
 * Application State Manager
 */
export class AppState {
  initialized = false;
  parentLyrics = '';
  parentTextEvent = '';
  lyric = '';
}
