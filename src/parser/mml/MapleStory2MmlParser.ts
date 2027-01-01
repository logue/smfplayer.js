import MakiMabiSequence from './MakiMabiSequenceParser';

import { MetaEvent, MidiEvent } from '@/MidiEvent';
import PSGConverter from '@/PSGConverter';

/**
 * @classdesc MapleStory2 Mml Parser
 *
 * @author    Logue <logue@hotmail.co.jp>
 * @copyright 2019,2023,2026 Masashi Yoshikawa <https://logue.dev/> All rights reserved.
 * @license   MIT
 */
export default class MapleStory2Mml extends MakiMabiSequence {
  ms2Input: NodeList;

  constructor(input: Uint8Array) {
    super(input);

    const parser = new DOMParser();
    const document_ = parser.parseFromString(
      // BOMが残っているとXML宣言の前に文字がある扱いになり、パースに失敗する
      this.text.replace(/^\u{FEFF}/u, ''),
      'text/xml'
    );
    this.ms2Input = document_.querySelectorAll('ms2 > *');
  }

  /** ヘッダに相当する情報が無い形式なので、トラックのみを処理する */
  public parse(): void {
    this.parseTracks();
    this.toPlainTrack();
  }

  protected parseTracks(): void {
    let track: MidiEvent[] = [];
    const endTimes: number[] = [];

    this.ms2Input.forEach(element => {
      const mml2Midi = new PSGConverter({
        timeDivision: this.timeDivision,
        channel: 0,
        timeOffset: 0,
        mml: (element as Element).textContent.trim(),
        ignoreTempo: false
      });
      track = track.concat(mml2Midi.events);
      endTimes.push(mml2Midi.endTime);
    });

    track.concat(new MetaEvent('EndOfTrack', 0, Math.max(...endTimes)));
    this.tracks.push(track);
  }
}
