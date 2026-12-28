import type Player from '@/Sequencer';

/** テーマ名 */
export type Theme = 'light' | 'dark' | 'auto';

/** ファイルを読み込むPlayerのメソッド名 */
type LoaderMethod = {
  [K in keyof Player]: K extends `load${string}File` ? K : never;
}[keyof Player];

/**
 * Application Constants
 */
export const CONSTANTS = {
  AVAILABLE_EXTS: ['.mid', '.midi', '.mld', '.mml', '.mms', '.mmi', '.ms2mml'],
  CACHE_NAME: 'zips',
  UPDATE_INTERVAL: 600,
  MASTER_VOLUME_MULTIPLIER: 16383,
  THEME_MIDI_MESSAGES: {
    light: 'F0,0A,7D,10,00,01,01,F7',
    dark: 'F0,0A,7D,10,00,01,02,F7',
    auto: 'F0,0A,7D,10,00,01,00,F7',
  } satisfies Record<Theme, string>,
};

/**
 * File extensions to loader method mapping
 */
export const FILE_LOADERS: Partial<Record<string, LoaderMethod>> = {
  mid: 'loadMidiFile',
  midi: 'loadMidiFile',
  mld: 'loadMldFile',
  ms2mml: 'loadMs2MmlFile',
  mms: 'loadMakiMabiSequenceFile',
  mml: 'load3MleFile',
  mmi: 'loadMabiIccoFile',
};
