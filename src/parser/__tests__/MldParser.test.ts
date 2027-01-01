import { expect, test } from 'rstack/test';

import { createMld, subTypes } from '@/__tests__/helpers';
import { MldParser, SmfParser } from '@/parser';

test('MldParser converts the notes of each voice to a MIDI channel', () => {
  const parser = new MldParser(
    createMld(
      [
        [0, 0xff, 0xc3, 120],
        // デルタタイム、ボイスと音階、長さ、ベロシティとオクターブ
        [0, 0x0f, 24, 63 << 2],
        [24, 0x4f, 24, 63 << 2],
        [24, 0xff, 0xdf, 0]
      ].flat()
    )
  );
  parser.parse();

  const smf = new SmfParser(parser.convertToMidiTracks());
  smf.parse();

  expect(smf.timeDivision).toBe(48);
  expect(smf.tracks[0][0]).toMatchObject({ subType: 'SetTempo', data: [500_000] });
  expect(subTypes(smf.tracks[0].slice(1, 3))).toEqual(['NoteOn', 'NoteOff']);
  expect(smf.tracks[0].slice(1, 3)).toMatchObject([
    { time: 0, channel: 0, parameter1: 60 },
    { time: 24, channel: 0, parameter1: 60 }
  ]);
  expect(smf.tracks[1].slice(0, 2)).toMatchObject([
    { subType: 'NoteOn', time: 24, channel: 1, parameter1: 60 },
    { subType: 'NoteOff', time: 48, channel: 1, parameter1: 60 }
  ]);
});
