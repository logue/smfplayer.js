import { describe, expect, test } from 'rstack/test';

import { Riff } from '@/Riff';

const ascii = (text: string): number[] => Array.from(text, char => char.codePointAt(0) ?? 0);

describe('Riff', () => {
  test('reads little-endian chunks aligned to 2 bytes', () => {
    const riff = new Riff(
      Uint8Array.from([...ascii('abcd'), 1, 0, 0, 0, 9, 0, ...ascii('efgh'), 2, 0, 0, 0, 1, 2])
    );
    riff.parse();
    expect(riff.chunkList).toEqual([
      { type: 'abcd', size: 1, offset: 8 },
      { type: 'efgh', size: 2, offset: 18 }
    ]);
  });

  test('reads big-endian chunks without padding', () => {
    const riff = new Riff(
      Uint8Array.from([...ascii('abcd'), 0, 0, 0, 1, 9, ...ascii('efgh'), 0, 0, 0, 0]),
      { bigEndian: true, padding: false }
    );
    riff.parse();
    expect(riff.getNumberOfChunks()).toBe(2);
    expect(riff.getChunk(1)).toEqual({ type: 'efgh', size: 0, offset: 17 });
    expect(riff.getChunk(2)).toBeUndefined();
  });

  test('refuses a missing input', () => {
    expect(() => new Riff(undefined as unknown as Uint8Array)).toThrow(TypeError);
  });
});
