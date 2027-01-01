import type { MidiEvent } from '@/MidiEvent';
import type Player from '@/Sequencer';

const ascii = (text: string): number[] => Array.from(text, char => char.codePointAt(0) ?? 0);

const uint32 = (value: number): number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff
];

/** SMFのバイト列を組み立てる。各トラックには、デルタタイムを含むイベント列を渡す */
export const createSmf = (tracks: number[][], timeDivision = 480): Uint8Array =>
  Uint8Array.from([
    ...ascii('MThd'),
    ...uint32(6),
    0,
    tracks.length > 1 ? 1 : 0,
    0,
    tracks.length,
    timeDivision >> 8,
    timeDivision & 0xff,
    ...tracks.flatMap(track => [...ascii('MTrk'), ...uint32(track.length), ...track])
  ]);

/** MFi（MLD）のバイト列を組み立てる */
export const createMld = (track: number[]): Uint8Array =>
  Uint8Array.from([
    ...ascii('melo'),
    ...uint32(0),
    0,
    11,
    1,
    1,
    1,
    ...ascii('note'),
    0,
    2,
    0,
    1,
    ...ascii('trac'),
    ...uint32(track.length),
    ...track
  ]);

export const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

export const metaText = (type: number, text: string): number[] => [
  0,
  0xff,
  type,
  text.length,
  ...ascii(text)
];

export const END_OF_TRACK = [0, 0xff, 0x2f, 0];

export const subTypes = (track: MidiEvent[]): string[] => track.map(event => event.subType);

/** iframe内のシンセの代わり。受け取ったメッセージを記録する */
export class FakeSynth {
  readonly messages: string[] = [];
  readonly window = {
    postMessage: (message: string): void => {
      this.messages.push(message);
    }
  } as unknown as Window;

  constructor(player: Player) {
    const iframe = player.getWebMidiLink();
    if (!(iframe instanceof HTMLIFrameElement)) throw new TypeError('The synth is not an iframe');
    Object.defineProperty(iframe, 'contentWindow', { value: this.window });
  }

  /** シンセからプレーヤーへメッセージを送る */
  send(data: string): void {
    globalThis.dispatchEvent(
      new MessageEvent('message', { data, source: this.window, origin: 'https://synth.example' })
    );
  }

  get noteOns(): string[] {
    return this.messages.filter(message => message.startsWith('midi,9'));
  }
}
