import MakiMabiSequence from './MakiMabiSequenceParser';

import { MetaEvent, ChannelEvent, SystemExclusiveEvent, MidiEvent } from '@/MidiEvent';
import PSGConverter from '@/PSGConverter';

/**
 * @classdesc Three Macro Language Editor (3MLE) mml file Parser
 *
 * @author    Logue <logue@hotmail.co.jp>
 * @copyright 2019,2023 Masashi Yoshikawa <https://logue.dev/> All rights reserved.
 * @license   MIT
 */

interface ThreeMleSettings {
  Title: string;
  Source: string;
  TimeBase: string;
  TimeSignatureNN: string;
  TimeSignatureDD: string;
  Memo: string;
}

interface ThreeMleChannelData {
  mml: string;
  name: string;
  instrument: number;
  panpot: number;
}

export default class ThreeMacroLanguageEditor extends MakiMabiSequence {
  protected parseHeader(): void {
    const header = (this.source.Settings as Partial<ThreeMleSettings> | undefined) ?? {};
    this.title = header.Title ?? '';
    this.author = header.Source ?? '';
    this.timeDivision = header.TimeBase ? Number.parseInt(header.TimeBase) : 32;

    const headerTrack: MidiEvent[] = [];
    headerTrack.push(
      new SystemExclusiveEvent('SystemExclusive', 0, 0, [0x7e, 0x7f, 0x09, 0x01]),
      new MetaEvent('SequenceTrackName', 0, 0, [this.encoder.encode(this.title)]),
      new MetaEvent('CopyrightNotice', 0, 0, [this.encoder.encode(this.author)]),
      new MetaEvent('TextEvent', 0, 0, [this.encoder.encode(header.Memo ?? '')]),
      new MetaEvent('TimeSignature', 0, 0, [
        header.TimeSignatureNN ? Number.parseInt(header.TimeSignatureNN) : 4,
        header.TimeSignatureDD ? Number.parseInt(header.TimeSignatureDD) : 4,
        0,
        0
      ]),
      new MetaEvent('EndOfTrack', 0, 0)
    );
    this.tracks.push(headerTrack);

    // 3MLE EXTENSION、Settingsを取り除く
    delete this.source['3MLE EXTENSION'];
    delete this.source.Settings;
  }

  protected parseTracks(): void {
    const input = this.source;
    const endTimes: number[] = [];
    const mmls: string[] = [];
    const settings: {
      name: string;
      instrument: number;
      panpot: number;
    }[] = [];

    for (const block in input) {
      if (!Object.hasOwn(input, block)) continue;

      const channelMatch = /^Channel(\d+)$/i.exec(block);
      if (channelMatch) {
        mmls[Number(channelMatch[1]) - 1] = Object.keys(input[block])
          .join('')
          .replace(/\/\*([^*]|\*[^/])*\*\//g, '');
      }

      const propertyMatch = /^ChannelProperty(\d+)$/i.exec(block);
      if (propertyMatch) {
        settings[Number(propertyMatch[1]) - 1] = {
          name: input[block].Name,
          instrument: Number.parseInt(input[block].Patch),
          panpot: Number.parseInt(input[block].Panpot)
        };
      }
    }

    // チャンネル番号が飛んでいる場合、mmlsは歯抜けの配列になる
    const data: (ThreeMleChannelData | undefined)[] = mmls.map((mml, no) => {
      const panpot = settings[no]?.panpot ?? NaN;
      return {
        mml,
        name: settings[no]?.name || '',
        instrument: settings[no]?.instrument || 0,
        // 0は左端を表すので、未指定のときだけ中央にする
        panpot: Number.isNaN(panpot) ? 64 : panpot
      };
    });

    for (const [ch, part] of data.entries()) {
      // 空のチャンネルは飛ばす
      if (!part?.mml) continue;

      const track: MidiEvent[] = [];

      track.push(
        new MetaEvent('InstrumentName', 0, 48, [this.encoder.encode(part.name)]),
        new ChannelEvent('ProgramChange', 0, 96, ch, part.instrument),

        new ChannelEvent('ControlChange', 0, 154, ch, 10, part.panpot)
      );

      const mml2Midi = new PSGConverter({
        timeDivision: this.timeDivision,
        channel: ch,
        timeOffset: 386,
        mml: part.mml
      });
      track.push(...mml2Midi.events);
      endTimes.push(mml2Midi.endTime);

      track.concat(new MetaEvent('EndOfTrack', 0, Math.max(...endTimes)));
      this.tracks.push(track);
    }

    this.numberOfTracks = this.tracks.length;
  }
}
