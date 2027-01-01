import { describe, expect, test } from 'rstack/test';

import PSGConverter from '@/PSGConverter';
import type PSGConverterOptions from '@/interfaces/PSGConverterOptions';
import OctaveMode from '@/types/OctaveMode';

/** [種類, 時刻, 音階またはテンポ] の一覧にする */
const convertMml = (mml: string, options: Partial<PSGConverterOptions> = {}) =>
  new PSGConverter({ mml, ...options }).events.map(event => [
    event.subType,
    event.time,
    event.data[0] ?? ('parameter1' in event ? event.parameter1 : undefined)
  ]);

const noteOns = (mml: string, options?: Partial<PSGConverterOptions>) =>
  convertMml(mml, options).filter(([type]) => type === 'NoteOn');

describe('PSGConverter', () => {
  test('converts notes, accidentals and octaves', () => {
    expect(noteOns('cc+d-o5c>c<<b').map(([, , note]) => note)).toEqual([60, 61, 61, 72, 84, 71]);
  });

  test('advances the time by the length of the note', () => {
    expect(noteOns('l8cd4e.r16c').map(([, time]) => time)).toEqual([0, 48, 144, 240]);
  });

  test('releases the note slightly before the next one', () => {
    expect(convertMml('c4d4')).toEqual([
      ['NoteOn', 0, 60],
      ['NoteOff', 94, 60],
      ['NoteOn', 96, 62],
      ['NoteOff', 190, 62]
    ]);
  });

  test('joins tied notes of the same pitch', () => {
    expect(convertMml('c4&c4')).toEqual([
      ['NoteOn', 0, 60],
      ['NoteOff', 190, 60]
    ]);
  });

  test('converts the tempo and the velocity', () => {
    const { events } = new PSGConverter({ mml: 't150v15c' });
    expect(events[0]).toMatchObject({ subType: 'SetTempo', data: [400_000] });
    expect(events[1]).toMatchObject({ subType: 'NoteOn', parameter2: 105 });
  });

  test('starts at the time offset and reports the end time', () => {
    const converter = new PSGConverter({ mml: 'c4', timeOffset: 386, channel: 3 });
    expect(converter.events[0]).toMatchObject({ time: 386, channel: 3 });
    expect(converter.endTime).toBe(482);
  });

  test('uses a single note when the pitch is ignored', () => {
    const notes = noteOns('cdo7e', { octaveMode: OctaveMode.IGNORE, maxNote: 60 });
    expect(notes.map(([, , note]) => note)).toEqual([60, 60, 60]);
  });

  test('returns no events for an empty MML', () => {
    expect(convertMml('')).toEqual([]);
  });
});
