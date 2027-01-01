import { MetaEvent, type MidiEvent, ChannelEvent } from '@/MidiEvent';
import type ParserInterface from '@/interfaces/ParserInterface';
import { SmfParser, MldParser } from '@/parser';
import { MabiIcco, MakiMabiSequence, MapleStory2Mml, ThreeMacroLanguageEditor } from '@/parser/mml';

export interface MergedTrackItem {
  track: number;
  eventId: number;
  time: number;
  event: MidiEvent;
  webMidiLink: string;
}

/**
 * @classdesc Midi Player Class
 * @author    imaya, Logue
 * @license   MIT
 */
export default class Sequencer {
  tempo = 500_000;
  webMidiLink: HTMLIFrameElement | Worker | null = null;
  resume = 0;
  pause = true;
  ready = false;
  position = 0;

  track: MergedTrackItem[];
  timer: number;
  sequence: ParserInterface<MidiEvent>;
  enableCC111Loop: boolean;
  enableFalcomLoop: boolean;
  enableMFiLoop: boolean;
  enableLoop: boolean;
  tempoRate: number;
  masterVolume: number;
  textEvent: string;
  sequenceName: string;
  copyright: string;
  lyrics: string;
  length: number;
  time: number;
  timeTotal: number;
  loaded: number;
  window: Window;
  target: HTMLElement | null;
  targetOrigin: string;
  decoder: TextDecoder;
  /**
   * シンセから準備完了の通知が無い場合に、準備できたとみなすまでの時間（ミリ秒）。
   * 通知しないシンセ（WebMidiLink Level 0など）や、通知が届かない環境でも再生できるようにする
   */
  linkTimeout = 10_000;
  /** シンセが演奏できるようになったときに呼ばれる */
  onReady: (() => void) | null = null;
  /** 曲を最後まで演奏したときに呼ばれる */
  onEnd: (() => void) | null = null;

  /** 準備が完了したら再生を始める */
  private playRequested = false;
  /** 準備完了の通知が無いまま、準備できたとみなしている */
  private readyAssumed = false;
  private linkTimer = 0;
  /** 次のイベントを送る時刻 */
  private nextTime = 0;
  /** 現在のシンセに対するイベントリスナーをまとめて解除する */
  private linkController: AbortController | null = null;

  /** CC#111ループの開始位置 */
  private cc111Mark: number | null = null;
  /** Falcomループ（A-B）の開始位置 */
  private falcomMark: number | null = null;
  /** MFiループの開始位置と残り回数（キーはループID） */
  private readonly mfiMarks: Map<number, { pos: number; count: number }> = new Map();

  constructor(target = '#wml', targetOrigin = '*') {
    this.track = [];
    this.timer = 0;
    this.sequence = {
      timeDivision: 96,
      numberOfTracks: 0,
      tempo: 500_000,
      tracks: [],
      plainTracks: []
    };
    this.enableCC111Loop = false;
    this.enableFalcomLoop = false;
    this.enableMFiLoop = false;
    this.enableLoop = false;
    this.tempoRate = 1;
    this.masterVolume = 16_383;
    this.textEvent = '';
    this.sequenceName = '';
    this.copyright = '';
    this.lyrics = '';
    this.length = 0;
    this.time = 0;
    this.timeTotal = 0;
    this.loaded = 0;
    this.window = globalThis.window;
    this.target = this.window.document.querySelector(target);
    this.targetOrigin = targetOrigin;
    this.decoder = new TextDecoder('UTF-8');
  }

  setCC111Loop(enable: boolean): void {
    this.enableCC111Loop = enable;
  }

  setFalcomLoop(enable: boolean): void {
    this.enableFalcomLoop = enable;
  }

  setMFiLoop(enable: boolean): void {
    this.enableMFiLoop = enable;
  }

  setLoop(enable: boolean): void {
    this.enableLoop = enable;
  }

  stop(): void {
    this.playRequested = false;
    if (!this.pause) {
      this.window.clearTimeout(this.timer);
      // 再開時に待つ、次のイベントまでの残り時間
      this.resume = Math.max(0, this.nextTime - this.window.performance.now());
      this.pause = true;
    }

    this.silence();
  }

  /** 全チャンネルの発音を止める */
  private silence(): void {
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    for (let index = 0; index < 16; ++index) {
      this.webMidiLink.contentWindow?.postMessage(
        'midi,b' + index.toString(16) + ',78,0',
        this.targetOrigin
      );
    }
  }

  /** テキスト系メタイベントの内容を文字列にする */
  private decodeText(event: MidiEvent): string {
    return this.decoder.decode(Uint8Array.from(event.data[0] as ArrayLike<number>));
  }

  /**
   * マーカーを処理し、ループで戻る場合はその位置を返す
   * @param text マーカーの内容
   * @param pos マーカーの位置
   */
  private processMarker(text: string, pos: number): number | null {
    if (this.enableFalcomLoop) {
      // A-B Loop (Ys Eternal 2 Loop)
      const name = text.trim();
      if (name === 'A') {
        this.falcomMark = pos;
      } else if (name === 'B' && this.falcomMark !== null) {
        return this.falcomMark;
      }
    }

    if (this.enableMFiLoop) {
      const match = /^LOOP_(START|END)=ID:(\d+),COUNT:(-?\d+)$/.exec(text);
      if (match) {
        const id = Number(match[2]);
        const mark = this.mfiMarks.get(id);
        if (match[1] === 'START') {
          // ループで戻ってきたときは、残り回数を維持する
          if (!mark) this.mfiMarks.set(id, { pos, count: Number(match[3]) });
        } else if (mark) {
          if (mark.count !== 0) {
            // 負数は無限ループ
            if (mark.count > 0) mark.count--;
            return mark.pos;
          }
          this.mfiMarks.delete(id);
        }
      }
    }

    return null;
  }

  getWebMidiLink(): HTMLIFrameElement | Worker | null {
    return this.webMidiLink;
  }

  init(): void {
    this.stop();
    this.initSequence();
    this.pause = true;
    this.track = [];
    this.resume = 0;
    this.sequence = {
      timeDivision: 96,
      numberOfTracks: 0,
      tempo: 500_000,
      tracks: [],
      plainTracks: []
    };
    this.sequenceName = '';
    this.copyright = '';
    this.lyrics = '';
    this.textEvent = '';
    this.length = 0;
    this.position = 0;
    this.time = 0;
    this.timeTotal = 0;

    this.window.clearTimeout(this.timer);

    // 準備ができていない場合は、準備完了時に送る
    if (this.ready) this.sendInitMessage();
  }

  initSequence(): void {
    this.tempo = 500_000;
    this.position = 0;
    this.time = 0;
    this.cc111Mark = null;
    this.falcomMark = null;
    this.mfiMarks.clear();
    this.sendInitMessage();
    this.pause = false;
  }

  play(): void {
    if (!this.webMidiLink) {
      throw new Error('[smfplayer.js] WebMidiLink not found');
    }

    if (this.track.length === 0) {
      console.warn('[smfplayer.js] No file is loaded.');
      return;
    }

    if (!this.ready) {
      // シンセの準備が完了したら再生する
      this.playRequested = true;
      return;
    }

    this.length = this.track.length;
    if (this.position >= this.length) {
      this.position = 0;
    }
    this.playSequence();
  }

  /** 停止して曲の先頭に戻す */
  rewind(): void {
    this.stop();
    this.initSequence();
    this.pause = true;
    this.resume = 0;
  }

  /**
   * シンセが演奏できるようになった
   * @param assumed 通知が無いまま時間切れになり、準備できたとみなす場合はtrue
   */
  private handleReady(assumed = false): void {
    // みなしで始めた後に本当の通知が来た場合、それまでの音は鳴っていないので最初からやり直す
    const isLate = this.readyAssumed && !assumed;
    const isFirst = !this.ready || isLate;
    const shouldPlay = this.playRequested || (isLate && !this.pause);

    this.window.clearTimeout(this.linkTimer);
    this.playRequested = false;
    this.readyAssumed = assumed;
    this.ready = true;
    this.loaded = 100;

    if (isLate) {
      this.rewind();
    } else if (isFirst) {
      this.sendInitMessage();
    }
    this.setMasterVolume(this.masterVolume);
    if (shouldPlay) this.play();
    if (isFirst) this.onReady?.();
  }

  onSequenceEnd(): void {
    this.pause = true;
    if (this.webMidiLink instanceof HTMLIFrameElement) {
      this.webMidiLink.contentWindow?.postMessage('endoftrack', this.targetOrigin);
    }
    this.onEnd?.();
  }

  sendInitMessage(): void {
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    const win = this.webMidiLink.contentWindow;
    if (!win) return;

    for (let index = 0; index < 16; ++index) {
      win.postMessage('midi,b' + index.toString(16) + ',128,0', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',07,64', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',0a,40', this.targetOrigin);
      win.postMessage('midi,e' + index.toString(16) + ',00,40', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',64,00', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',65,00', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',06,02', this.targetOrigin);
      win.postMessage('midi,b' + index.toString(16) + ',26,00', this.targetOrigin);
    }
    this.sendGmReset();
  }

  setWebMidiLink(port: string | Worker = import.meta.env.VITE_WML_URL ?? './wml.html'): void {
    this.playRequested = false;
    this.readyAssumed = false;
    this.window.clearTimeout(this.linkTimer);
    this.linkController?.abort();
    this.linkController = new AbortController();
    const { signal } = this.linkController;
    this.ready = false;
    this.loaded = 0;

    const resizeHeight = (): void => {
      if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
      // contentWindow.document is only accessible for same-origin
      // iframes; cross-origin WebMidiLink synths (the common case)
      // throw a SecurityError here, so guard the access.
      try {
        this.webMidiLink.style.height = `${
          this.webMidiLink.contentWindow?.document.body.scrollHeight ?? 0
        }px`;
      } catch {
        // Cross-origin iframe: height can't be read, ignore.
      }
    };

    const process = (event_: Event): void => {
      const messageEvent = event_ as MessageEvent;
      if (this.webMidiLink instanceof HTMLIFrameElement) {
        // 他のウィンドウや、切り替え前のシンセからのメッセージは無視する
        if (messageEvent.source !== this.webMidiLink.contentWindow) return;
        if (this.targetOrigin !== '*' && messageEvent.origin !== this.targetOrigin) return;
      }
      if (typeof messageEvent.data === 'string') {
        const message = messageEvent.data.split(',');
        if (message[0] === 'link') {
          if (message[1] === 'ready') {
            resizeHeight();
            this.handleReady();
          } else if (message[1] === 'progress') {
            this.loaded = Math.round((Number(message[2]) / Number(message[3])) * 10_000);
          }
        }
      }
    };

    if (typeof port === 'string') {
      if (this.webMidiLink instanceof HTMLIFrameElement) {
        try {
          this.sendAllSoundOff();
          this.sendGmReset();
        } catch (error) {
          console.warn('Failed to cleanup previous synth:', error);
        }
        this.webMidiLink.remove();
        this.webMidiLink = null;
      }

      if (this.target?.firstChild) {
        this.target.firstChild.remove();
      }

      const iframe = document.createElement('iframe');
      iframe.src = port;
      iframe.setAttribute('crossorigin', 'anonymous');
      iframe.allow = 'autoplay';
      iframe.className = 'wml';

      this.target?.append(iframe);
      this.window.addEventListener('message', process, { signal });

      this.window.addEventListener('load', resizeHeight, { signal });

      let timer = 0;
      this.window.addEventListener(
        'resize',
        () => {
          if (timer > 0) clearTimeout(timer);
          timer = this.window.setTimeout(resizeHeight, 100);
        },
        { signal }
      );
      this.webMidiLink = iframe;
      this.linkTimer = this.window.setTimeout(() => {
        this.handleReady(true);
      }, this.linkTimeout);
    } else {
      // Worker Mode
      port.addEventListener('message', process, { signal });
      this.webMidiLink = port;
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = volume;
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    this.webMidiLink.contentWindow?.postMessage(
      'midi,f0,7f,7f,04,01,' +
        [
          ('0' + (volume & 0x7f).toString(16)).slice(-2),
          ('0' + ((volume >> 7) & 0x7f).toString(16)).slice(-2),
          '7f'
        ].join(','),
      this.targetOrigin
    );
  }

  setTempoRate(tempo: number): void {
    this.tempoRate = tempo;
  }

  playSequence(): void {
    const timeDivision = this.sequence.timeDivision;
    const mergedTrack = this.track;
    const webMidiLink = (this.webMidiLink as HTMLIFrameElement | null)?.contentWindow;
    if (!webMidiLink) {
      throw new Error('[smfplayer.js] WebMidiLink not found');
    }
    // 二重に再生しないよう、予約済みのイベントを取り消す
    this.window.clearTimeout(this.timer);
    let pos = this.position;

    const schedule = (delay: number): void => {
      this.nextTime = this.window.performance.now() + delay;
      this.timer = this.window.setTimeout(update, delay);
    };

    const update = (): void => {
      const time = mergedTrack[pos].time;
      const length = mergedTrack.length;
      let procTime = globalThis.performance.now();

      /** ループの開始位置に戻る。戻り先が同時刻の場合は、無限に回り続けるため戻らない */
      const jump = (to: number | null): boolean => {
        if (to === null || mergedTrack[to].time >= time) return false;
        // 戻ると以降のノートオフが送られないため、鳴っている音を止める
        this.silence();
        pos = to;
        this.position = pos;
        this.time = time;
        schedule(0);
        return true;
      };

      do {
        const event = mergedTrack[pos].event;

        switch (event.subType) {
          case 'TextEvent':
            this.textEvent = this.decodeText(event);
            break;
          case 'Lyrics':
            this.lyrics = this.decodeText(event);
            break;
          case 'Marker':
            if (jump(this.processMarker(this.decodeText(event), pos))) return;
            break;
          case 'SetTempo':
            this.tempo = event.data[0] as number;
            break;
        }

        if (
          event instanceof ChannelEvent &&
          event.subType === 'ControlChange' &&
          event.parameter1 === 111
        ) {
          this.cc111Mark = pos;
        }

        webMidiLink.postMessage(mergedTrack[pos++].webMidiLink, this.targetOrigin);
      } while (pos < length && mergedTrack[pos].time === time);

      this.position = pos;
      this.time = time;

      if (pos < length) {
        procTime = this.window.performance.now() - procTime;
        schedule(
          (this.tempo / (1000 * timeDivision)) *
            (mergedTrack[pos].time - time - procTime) *
            (1 / this.tempoRate)
        );
        return;
      }

      // 最後まで演奏した
      if (this.enableCC111Loop && jump(this.cc111Mark)) return;
      if (this.enableLoop) {
        this.initSequence();
        this.playSequence();
        return;
      }
      this.onSequenceEnd();
    };

    if (this.pause) {
      schedule(Math.max(0, this.resume));
      this.pause = false;
      this.resume = 0;
    } else {
      schedule((this.tempo / (1000 * timeDivision)) * (mergedTrack[pos].time - this.time));
    }
  }

  loadMidiFile(buffer: Uint8Array): void {
    const parser = new SmfParser(buffer);
    this.init();
    parser.parse();
    this.mergeMidiTracks(parser);
  }

  loadMldFile(buffer: Uint8Array): void {
    const parser = new MldParser(buffer);
    parser.parse();
    // 一旦SMFに変換してから読み込む
    this.loadMidiFile(parser.convertToMidiTracks());
  }

  loadMs2MmlFile(buffer: Uint8Array): void {
    const parser = new MapleStory2Mml(buffer);
    this.init();
    parser.parse();
    this.mergeMidiTracks(parser);
  }

  loadMakiMabiSequenceFile(buffer: Uint8Array): void {
    const parser = new MakiMabiSequence(buffer);
    this.init();
    parser.parse();
    this.mergeMidiTracks(parser);
  }

  load3MleFile(buffer: Uint8Array): void {
    const parser = new ThreeMacroLanguageEditor(buffer);
    this.init();
    parser.parse();
    this.mergeMidiTracks(parser);
  }

  loadMabiIccoFile(buffer: Uint8Array): void {
    const parser = new MabiIcco(buffer);
    this.init();
    parser.parse();
    this.mergeMidiTracks(parser);
  }

  mergeMidiTracks(midi: ParserInterface<MidiEvent>): void {
    const mergedTrack: MergedTrackItem[] = [];
    this.track = mergedTrack;
    const tracks = midi.tracks;
    const plainTracks = midi.plainTracks;

    for (let index = 0; index < tracks.length; ++index) {
      const track = tracks[index];
      for (let index_ = 0; index_ < track.length; ++index_) {
        if (track[index_] instanceof MetaEvent) {
          if (index === 0 && track[index_].subType === 'SequenceTrackName') {
            this.sequenceName = this.decoder.decode(
              Uint8Array.from(track[index_].data[0] as ArrayLike<number>)
            );
          } else if (track[index_].subType === 'CopyrightNotice') {
            this.copyright = this.decoder.decode(
              Uint8Array.from(track[index_].data[0] as ArrayLike<number>)
            );
          }
        }

        mergedTrack.push({
          track: index,
          eventId: index_,
          time: track[index_].time,
          event: track[index_],
          webMidiLink:
            'midi,' + Array.from(plainTracks[index][index_], byte => byte.toString(16)).join(',')
        });
      }
    }

    mergedTrack.sort((a, b) => a.time - b.time || a.track - b.track || a.eventId - b.eventId);

    const lastItem = mergedTrack.at(-1);
    if (!lastItem) {
      throw new Error('[smfplayer.js] The file has no events');
    }
    this.timeTotal = lastItem.time;
    this.sequence = midi;
  }

  getSequenceName(): string {
    return this.sequenceName;
  }

  getCopyright(): string {
    return this.copyright;
  }

  getLyrics(): string {
    return this.lyrics;
  }

  getTextEvent(): string {
    return this.textEvent;
  }

  getPosition(): number {
    return this.position;
  }

  setPosition(pos: number): void {
    this.position = pos;
  }

  getLength(): number {
    return this.length;
  }

  sendGmReset(lv = false): void {
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    this.webMidiLink.contentWindow?.postMessage(
      `midi,F0,7E,7F,09,${lv ? '03' : '01'},F7'`,
      this.targetOrigin
    );
  }

  sendAllSoundOff(): void {
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    this.webMidiLink.contentWindow?.postMessage('midi,b0,78,0', this.targetOrigin);
  }

  sendRawMidiMessage(message: string): void {
    console.log(message);
    if (!(this.webMidiLink instanceof HTMLIFrameElement)) return;
    this.webMidiLink.contentWindow?.postMessage('midi,' + message, this.targetOrigin);
  }

  getTempo(): number {
    return Math.floor(60 / (this.tempo / 1_000_000));
  }

  private tick2time(tick: number): string {
    const s = this.tempo / 1_000_000;
    const div = s / this.sequence.timeDivision;
    const seconds = Number.parseInt(String(tick * div));
    const divisorForMinutes = seconds % 3600;
    const divisorForSeconds = divisorForMinutes % 60;

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(divisorForMinutes / 60);

    return `${hours}:${String(minutes).padStart(2, '0')}:${String(
      Math.ceil(divisorForSeconds)
    ).padStart(2, '0')}`;
  }

  getTime(): string {
    return this.tick2time(this.time);
  }

  getTotalTime(): string {
    return this.tick2time(this.timeTotal);
  }
}
