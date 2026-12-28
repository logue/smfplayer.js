import { convert } from 'encoding-japanese';
import { parse } from 'ini';

import type ParserOptions from '@/interfaces/ParserOptions';
import {
  MetaEvent,
  ChannelEvent,
  SystemExclusiveEvent,
  MidiEvent,
} from '@/MidiEvent';
import AbstractParser from '@/parser/AbstractParser';
import PSGConverter from '@/PSGConverter';

/**
 * @classdesc MakiMabi Sequence File Parser
 *
 * @author    Logue <logue@hotmail.co.jp>
 * @copyright 2019,2023,2026 Masashi Yoshikawa <https://logue.dev/> All rights reserved.
 * @license   MIT
 */

interface MmsInformation {
  /** タイトル */
  title: string;
  /** 作者 */
  auther: string; // mms側のスペルミスでautherになっている。
  /** 分解能 */
  timeBase: string;
  /** 拍子の分子 */
  rythmNum: string;
  /** 拍子の分母ｓ */
  rythmBase: string;
}

/** イベント名からステータス値を引くテーブルを作る */
const reverseTable = (table: Record<number, string>): Record<string, number> =>
  Object.fromEntries(
    Object.entries(table).map(([key, value]) => [value, Number(key)])
  );

/** イベントデータをバイト列にする（数値以外は0で埋める） */
const toBytes = (data: MidiEvent['data']): number[] =>
  data.map(value => (typeof value === 'number' ? value : 0));

export default class MakiMabiSequence extends AbstractParser<
  ParserOptions,
  MidiEvent
> {
  static readonly mmsInstTable = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 65, 66, 67,
    68, 69, 70, 71, 72, 73, 74, 75, 76, 18,
  ];

  protected encoder: TextEncoder;

  protected title: string = '';
  protected author: string = '';
  /** UTF-16に変換した入力ファイルの内容 */
  protected readonly text: string;
  /** INIとしてパースした入力ファイルの内容 */
  protected source: Record<string, Record<string, string>>;

  constructor(input: Uint8Array, options?: ParserOptions) {
    super(input, { ...options, timeDivision: options?.timeDivision ?? 96 });
    this.encoder = new TextEncoder();
    this.text = convert(input, {
      to: 'UNICODE',
      from: 'AUTO',
      type: 'string',
    }) as string;
    this.source = parse(this.text);
  }

  public parse(): void {
    this.parseHeader();
    this.parseTracks();
    this.toPlainTrack();
  }

  protected parseHeader(): void {
    const header = (this.source.infomation ?? {}) as Partial<MmsInformation>; // mms側のスペルミスでinfomationになっている
    this.title = header.title ?? '';
    this.author = header.auther ?? '';
    this.timeDivision = header.timeBase ? Number.parseInt(header.timeBase) : 96;

    const headerTrack: MidiEvent[] = [];
    headerTrack.push(
      new SystemExclusiveEvent(
        'SystemExclusive',
        0,
        0,
        [0x7e, 0x7f, 0x09, 0x01]
      )
    );
    headerTrack.push(
      new MetaEvent('SequenceTrackName', 0, 0, [
        this.encoder.encode(this.title),
      ])
    );
    headerTrack.push(
      new MetaEvent('CopyrightNotice', 0, 0, [this.encoder.encode(this.author)])
    );
    headerTrack.push(
      new MetaEvent('TimeSignature', 0, 0, [
        Number.parseInt(header.rythmNum ?? '4') || 4,
        Number.parseInt(header.rythmBase ?? '4') || 4,
        0,
        0,
      ])
    );
    headerTrack.push(new MetaEvent('EndOfTrack', 0, this.timeDivision));
    this.tracks.push(headerTrack);

    delete this.source.infomation;
    delete this.source['mms-file'];
  }

  protected parseTracks(): void {
    const endTimes: number[] = [];
    let ch = 0;

    for (const part in this.source) {
      if (!Object.hasOwn(this.source, part)) continue;

      const currentPart = this.source[part];
      let track: MidiEvent[] = [];
      const mmls = [
        currentPart.ch0_mml,
        currentPart.ch1_mml,
        currentPart.ch2_mml,
      ];
      const panpot = (Number.parseInt(currentPart.panpot) || 0) + 64;

      track.push(
        new MetaEvent('InstrumentName', 0, 48, [
          this.encoder.encode(currentPart.name),
        ])
      );
      track.push(
        new ChannelEvent(
          'ProgramChange',
          0,
          96,
          ch,
          MakiMabiSequence.mmsInstTable[Number(currentPart.instrument)]
        )
      );
      track.push(new ChannelEvent('ControlChange', 0, 154, ch, 10, panpot));

      mmls.forEach(chord => {
        const mml2Midi = new PSGConverter({
          timeDivision: this.timeDivision,
          channel: ch,
          timeOffset: 386,
          mml: chord,
        });
        track = track.concat(mml2Midi.events);
        endTimes.push(mml2Midi.endTime);
      });

      ch++;
      track.concat(new MetaEvent('EndOfTrack', 0, Math.max(...endTimes)));
      this.tracks.push(track);
    }
    this.numberOfTracks = this.tracks.length;
  }

  /** WebMidiLink信号に変換 */
  protected toPlainTrack(): void {
    const channelEventRevTable = reverseTable(ChannelEvent.table);
    const metaEventRevTable = reverseTable(MetaEvent.table);

    // tracksとplainTracksは、同じ添字でイベントが１対１に対応する必要がある
    this.plainTracks = this.tracks.map(track =>
      track.map(event => {
        if (event instanceof ChannelEvent) {
          const status =
            event.subType === 'NoteOn' && event.parameter2 === 0
              ? 0x80
              : channelEventRevTable[event.subType];
          return new Uint8Array([
            status | event.channel,
            event.parameter1,
            event.parameter2,
          ]);
        }
        if (event instanceof MetaEvent) {
          // Metaイベントの内容は実際使われない。配列の数合わせのためのプレースホルダ
          return new Uint8Array([
            0xff,
            metaEventRevTable[event.subType],
            // データが無い場合（EndOfTrack）は長さ0を入れる
            ...(event.data.length > 0 ? toBytes(event.data) : [0]),
          ]);
        }
        return new Uint8Array([0xf0, 0x05, ...toBytes(event.data)]);
      })
    );
  }
}
