import { afterEach, beforeEach, describe, expect, rs, test } from 'rstack/test';

import { createSmf, END_OF_TRACK, FakeSynth, metaText } from './helpers';

import Player from '@/Sequencer';

const SYNTH_URL = 'about:blank';

/** 480tick = 500ms。0ms、500ms、1000msにノートオンがある */
const SONG = createSmf([
  [
    ...metaText(3, 'Song'),
    ...metaText(2, 'Someone'),
    0,
    0x90,
    60,
    100,
    0x83,
    0x60,
    0x90,
    62,
    100,
    0x83,
    0x60,
    0x90,
    64,
    100,
    ...END_OF_TRACK
  ]
]);

describe('Sequencer', () => {
  let player: Player;
  let synth: FakeSynth;

  beforeEach(() => {
    rs.useFakeTimers();
    document.body.innerHTML = '<div id="wml"></div>';
    player = new Player('#wml');
    player.setWebMidiLink(SYNTH_URL);
    synth = new FakeSynth(player);
  });

  afterEach(() => {
    player.stop();
    rs.useRealTimers();
  });

  const ready = (): void => {
    synth.send('link,ready');
  };

  test('reads the metadata and the length of the song', () => {
    player.loadMidiFile(SONG);

    expect(player.getSequenceName()).toBe('Song');
    expect(player.getCopyright()).toBe('Someone');
    expect(player.getTotalTime()).toBe('0:00:01');
  });

  test('refuses a file without events', () => {
    expect(() => {
      player.loadMidiFile(createSmf([[]]));
    }).toThrow('The file has no events');
  });

  test('sends the notes at their time', () => {
    ready();
    player.loadMidiFile(SONG);
    player.play();

    rs.advanceTimersByTime(10);
    expect(synth.noteOns).toEqual(['midi,90,3c,64']);
    rs.advanceTimersByTime(500);
    expect(synth.noteOns).toHaveLength(2);
    rs.advanceTimersByTime(500);
    expect(synth.noteOns).toHaveLength(3);
  });

  test('follows the tempo rate', () => {
    ready();
    player.setTempoRate(2);
    player.loadMidiFile(SONG);
    player.play();

    rs.advanceTimersByTime(510);
    expect(synth.noteOns).toHaveLength(3);
  });

  test('announces the end of the song and can play it again', () => {
    const onEnd = rs.fn();
    player.onEnd = onEnd;
    ready();
    player.loadMidiFile(SONG);
    player.play();
    rs.advanceTimersByTime(1100);

    expect(player.pause).toBe(true);
    expect(synth.messages).toContain('endoftrack');
    expect(onEnd).toHaveBeenCalledTimes(1);

    player.play();
    rs.advanceTimersByTime(1100);
    expect(synth.noteOns).toHaveLength(6);
  });

  test('repeats the song when the loop is enabled', () => {
    ready();
    player.setLoop(true);
    player.loadMidiFile(SONG);
    player.play();

    rs.advanceTimersByTime(1100);
    expect(player.pause).toBe(false);
    expect(synth.noteOns.length).toBeGreaterThan(3);
  });

  test('does nothing when no song is loaded', () => {
    rs.spyOn(console, 'warn').mockReturnValue();
    ready();
    player.play();

    expect(() => rs.advanceTimersByTime(1000)).not.toThrow();
    expect(player.pause).toBe(true);
  });

  describe('pause and resume', () => {
    beforeEach(() => {
      ready();
      player.loadMidiFile(SONG);
      player.play();
      rs.advanceTimersByTime(200);
      player.stop();
    });

    test('sends nothing while paused', () => {
      rs.advanceTimersByTime(5000);
      expect(synth.noteOns).toHaveLength(1);
    });

    test.each([0, 50, 5000])('resumes where it stopped after %i ms', wait => {
      rs.advanceTimersByTime(wait);
      player.play();

      // 次のノートまでの残りは約300ms
      rs.advanceTimersByTime(250);
      expect(synth.noteOns).toHaveLength(1);
      rs.advanceTimersByTime(100);
      expect(synth.noteOns).toHaveLength(2);
      rs.advanceTimersByTime(10_000);
      expect(synth.noteOns).toHaveLength(3);
    });

    test('keeps the remaining time when stopped twice', () => {
      rs.advanceTimersByTime(1000);
      player.stop();
      player.play();
      rs.advanceTimersByTime(350);
      expect(synth.noteOns).toHaveLength(2);
    });
  });

  test('rewinds to the beginning', () => {
    ready();
    player.loadMidiFile(SONG);
    player.play();
    rs.advanceTimersByTime(600);
    player.rewind();

    expect(player.pause).toBe(true);
    expect(player.getPosition()).toBe(0);
    expect(player.getTime()).toBe('0:00:00');

    synth.messages.length = 0;
    player.play();
    rs.advanceTimersByTime(1100);
    expect(synth.noteOns).toHaveLength(3);
  });

  test('does not send the notes twice when play is called twice', () => {
    ready();
    player.loadMidiFile(SONG);
    player.play();
    player.play();

    rs.advanceTimersByTime(1100);
    expect(synth.noteOns).toHaveLength(3);
  });

  describe('while the synth is not ready', () => {
    beforeEach(() => {
      player.loadMidiFile(SONG);
    });

    test('starts once the synth is ready, even after several requests', () => {
      player.play();
      player.play();
      rs.advanceTimersByTime(1000);
      expect(synth.noteOns).toHaveLength(0);

      ready();
      rs.advanceTimersByTime(1100);
      expect(synth.noteOns).toHaveLength(3);
    });

    test('does not start when it was stopped in the meantime', () => {
      player.play();
      player.stop();
      ready();

      rs.advanceTimersByTime(1100);
      expect(synth.noteOns).toHaveLength(0);
    });

    test('starts anyway when the synth never reports that it is ready', () => {
      const onReady = rs.fn();
      player.onReady = onReady;
      player.play();
      rs.advanceTimersByTime(player.linkTimeout - 1);
      expect(synth.noteOns).toHaveLength(0);

      rs.advanceTimersByTime(1200);
      expect(onReady).toHaveBeenCalledTimes(1);
      expect(synth.noteOns).toHaveLength(3);
    });

    test('starts over when the synth reports later than the timeout', () => {
      player.play();
      rs.advanceTimersByTime(player.linkTimeout + 600);
      expect(synth.noteOns).toHaveLength(2);

      synth.messages.length = 0;
      ready();
      rs.advanceTimersByTime(1100);
      expect(synth.noteOns).toHaveLength(3);
    });

    test('ignores messages from other windows', () => {
      globalThis.dispatchEvent(new MessageEvent('message', { data: 'link,ready' }));
      expect(player.ready).toBe(false);
    });
  });

  test('waits for the new synth after switching', () => {
    ready();
    expect(player.ready).toBe(true);

    player.setWebMidiLink(SYNTH_URL);
    const next = new FakeSynth(player);
    expect(player.ready).toBe(false);

    ready();
    expect(player.ready).toBe(false);
    next.send('link,ready');
    expect(player.ready).toBe(true);
  });

  test('loops between the CC#111 position and the end', () => {
    ready();
    player.setCC111Loop(true);
    player.loadMidiFile(
      createSmf([
        [
          0,
          0x90,
          60,
          100,
          0x83,
          0x60,
          0xb0,
          111,
          0,
          0,
          0x90,
          62,
          100,
          0x83,
          0x60,
          0x90,
          64,
          100,
          ...END_OF_TRACK
        ]
      ])
    );
    player.play();
    rs.advanceTimersByTime(1700);

    const keys = synth.noteOns.map(message => message.split(',')[2]);
    expect(keys.slice(0, 5)).toEqual(['3c', '3e', '40', '3e', '40']);
  });
});
