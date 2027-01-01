import { describe, expect, test } from 'rstack/test';

import { createSmf, encode, END_OF_TRACK, metaText, subTypes } from '@/__tests__/helpers';
import { SmfParser } from '@/parser';

const parseSmf = (...tracks: number[][]): SmfParser => {
  const parser = new SmfParser(createSmf(tracks));
  parser.parse();
  return parser;
};

describe('SmfParser', () => {
  test('reads the header and every track', () => {
    const parser = parseSmf(END_OF_TRACK, [0, 0xc1, 5, ...END_OF_TRACK]);
    expect(parser.timeDivision).toBe(480);
    expect(parser.numberOfTracks).toBe(2);
    expect(parser.tracks.map(track => subTypes(track))).toEqual([
      ['EndOfTrack'],
      ['ProgramChange', 'EndOfTrack']
    ]);
  });

  test('expands the running status', () => {
    const parser = parseSmf([0, 0x92, 60, 100, 10, 64, 90, ...END_OF_TRACK]);
    expect(parser.tracks[0][1]).toMatchObject({
      subType: 'NoteOn',
      channel: 2,
      time: 10,
      parameter1: 64,
      parameter2: 90
    });
    expect([...parser.plainTracks[0][1]]).toEqual([0x92, 64, 90]);
  });

  test('treats a note with velocity 0 as NoteOff', () => {
    const parser = parseSmf([0, 0x93, 60, 0, ...END_OF_TRACK]);
    expect(parser.tracks[0][0].subType).toBe('NoteOff');
    expect([...parser.plainTracks[0][0]]).toEqual([0x83, 60, 0]);
  });

  test('reads delta times of several bytes', () => {
    const parser = parseSmf([0x83, 0x60, 0xc0, 1, 0x81, 0x00, 0xc0, 2, ...END_OF_TRACK]);
    expect(parser.tracks[0].map(event => event.time)).toEqual([480, 608, 608]);
  });

  test('reads the tempo and the system exclusive message', () => {
    const parser = parseSmf([
      0,
      0xff,
      0x51,
      3,
      0x07,
      0xa1,
      0x20,
      0,
      0xf0,
      5,
      0x7e,
      0x7f,
      9,
      1,
      0xf7,
      ...END_OF_TRACK
    ]);
    expect(parser.tracks[0][0].data).toEqual([500_000]);
    expect(parser.tracks[0][1]).toMatchObject({
      subType: 'SystemExclusive',
      data: [0x7e, 0x7f, 9, 1]
    });
  });

  test('converts Shift_JIS text to UTF-8', () => {
    // 「日本語テスト」
    const sjis = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x83, 0x65, 0x83, 0x58, 0x83, 0x67];
    const parser = parseSmf([0, 0xff, 3, sjis.length, ...sjis, ...END_OF_TRACK]);
    const bytes = Uint8Array.from(parser.tracks[0][0].data[0] as ArrayLike<number>);
    expect(new TextDecoder().decode(bytes)).toBe('日本語テスト');
  });

  test('refuses data that is not SMF', () => {
    const parser = new SmfParser(encode('This is not a MIDI file.'));
    expect(() => {
      parser.parse();
    }).toThrow('invalid header signature');
  });

  test('refuses a file with a missing track', () => {
    const data = createSmf([metaText(1, 'a'), END_OF_TRACK]);
    const parser = new SmfParser(data.slice(0, data.length - END_OF_TRACK.length - 8));
    expect(() => {
      parser.parse();
    }).toThrow('invalid header signature');
  });

  test('refuses an unterminated system exclusive message', () => {
    expect(() => parseSmf([0, 0xf0, 2, 1, 2, ...END_OF_TRACK])).toThrow('invalid SysEx event');
  });
});
