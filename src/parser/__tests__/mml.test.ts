import { describe, expect, test } from 'rstack/test';

import type { MidiEvent } from '@/MidiEvent';
import { encode, subTypes } from '@/__tests__/helpers';
import type AbstractParser from '@/parser/AbstractParser';
import { MabiIcco, MakiMabiSequence, MapleStory2Mml, ThreeMacroLanguageEditor } from '@/parser/mml';

const load = <T extends AbstractParser<object, MidiEvent>>(
  Parser: new (input: Uint8Array) => T,
  text: string
): T => {
  const parser = new Parser(encode(text));
  parser.parse();
  // Sequencerは、両者の添字が対応していることを前提にしている
  expect(parser.plainTracks.map(track => track.length)).toEqual(
    parser.tracks.map(track => track.length)
  );
  return parser;
};

const textOf = (event: MidiEvent): string =>
  new TextDecoder().decode(Uint8Array.from(event.data[0] as ArrayLike<number>));

const NOTE = ['NoteOn', 'NoteOff'];
const PART = ['InstrumentName', 'ProgramChange', 'ControlChange'];

describe('ThreeMacroLanguageEditor', () => {
  const parser = load(
    ThreeMacroLanguageEditor,
    `[Settings]
Title=Song
Source=Composer
TimeBase=96
[Channel1]
c4/* comment */d4
[Channel3]
e4
[ChannelProperty1]
Name=Lute
Patch=24
Panpot=0
`
  );

  test('reads the metadata', () => {
    expect(parser.timeDivision).toBe(96);
    expect(textOf(parser.tracks[0][1])).toBe('Song');
    expect(textOf(parser.tracks[0][2])).toBe('Composer');
  });

  test('reads the channels with their settings', () => {
    expect(parser.tracks).toHaveLength(3);
    expect(subTypes(parser.tracks[1])).toEqual([...PART, ...NOTE, ...NOTE]);
    expect(parser.tracks[1][1]).toMatchObject({ parameter1: 24 });
    expect(parser.tracks[1][2]).toMatchObject({ parameter1: 10, parameter2: 0 });
  });

  test('keeps the channel number when one is skipped', () => {
    expect(parser.tracks[2][1]).toMatchObject({ channel: 2, parameter1: 0 });
    expect(parser.tracks[2][2]).toMatchObject({ parameter2: 64 });
  });
});

test('MakiMabiSequence reads the metadata and the chords', () => {
  const parser = load(
    MakiMabiSequence,
    `[mms-file]
version=1
[infomation]
title=Song
auther=Composer
timeBase=96
rythmNum=3
rythmBase=4
[part0]
name=Flute
instrument=18
panpot=-64
ch0_mml=c4
ch1_mml=e4
ch2_mml=
`
  );
  expect(textOf(parser.tracks[0][1])).toBe('Song');
  expect(parser.tracks[0][3].data).toEqual([3, 4, 0, 0]);
  expect(subTypes(parser.tracks[1])).toEqual([...PART, ...NOTE, ...NOTE]);
  expect(parser.tracks[1][1]).toMatchObject({ parameter1: 65 });
  expect(parser.tracks[1][2]).toMatchObject({ parameter2: 0 });
});

describe('MabiIcco', () => {
  test('reads the metadata and the melody, chords and song', () => {
    const parser = load(
      MabiIcco,
      `[mml-score]
version=1
title=Song
author=Composer
time=3/4
tempo=0T150
mml-track=MML@c4,e4,,g4;
name=Track1
program=3
songProgram=100
panpot=32
`
    );
    expect(textOf(parser.tracks[0][1])).toBe('Song');
    expect(parser.tracks[0][4].data).toEqual([400_000]);
    const noteOns = parser.tracks[1].filter(event => event.subType === 'NoteOn');
    expect(noteOns).toMatchObject([
      { channel: 0, parameter1: 60 },
      { channel: 0, parameter1: 64 },
      { channel: 15, parameter1: 67 }
    ]);
  });

  test('refuses other files', () => {
    expect(() => load(MabiIcco, '[other]\n')).toThrow('Not MabiIcco File.');
  });
});

test('MapleStory2Mml reads the melody and the chords, with or without BOM', () => {
  // 実際のファイルはCDATAを使うが、happy-domのXMLパーサーが対応していない
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<ms2><melody>c4d4</melody><chord index="1">e4</chord></ms2>`;
  for (const text of [xml, `\u{FEFF}${xml}`]) {
    const parser = load(MapleStory2Mml, text);
    expect(subTypes(parser.tracks[0])).toEqual([...NOTE, ...NOTE, ...NOTE]);
  }
});
