import { afterEach, beforeEach, describe, expect, rs, test } from 'rstack/test';

import { readFileSync } from 'node:fs';

import * as zip from '@zip.js/zip.js';

import Player from '@/Sequencer';
import { createSmf, END_OF_TRACK, FakeSynth } from '@/__tests__/helpers';
import { AppState } from '@docs/core/state';
import { resolveSynthUrl } from '@docs/core/synth-url';
import { FileManager } from '@docs/services/file-manager';
import { MessageHandler } from '@docs/services/message-handler';
import { getElement, getInput, getSelect } from '@docs/ui/dom';
import { PlayerController } from '@docs/ui/player-controller';

const SONG = createSmf([[0, 0x90, 60, 100, 0x60, 0x80, 60, 0, ...END_OF_TRACK]]);

const createArchive = async (names: string[]): Promise<Blob> => {
  const writer = new zip.ZipWriter(new zip.BlobWriter());
  for (const name of names) await writer.add(name, new zip.Uint8ArrayReader(SONG));
  return await writer.close();
};

describe('playback on the demo page', () => {
  let player: Player;
  let synth: FakeSynth;
  let fileManager: FileManager;

  beforeEach(async () => {
    zip.configure({ useWebWorkers: false });
    // 実際のページの要素を使う
    const html = readFileSync('src-docs/index.html', 'utf8');
    document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;

    const archive = await createArchive(['a.mid', 'b.mid', 'readme.txt']);
    rs.stubGlobal('caches', {
      open: () => Promise.resolve({ match: () => Promise.resolve(new Response(archive)) })
    });

    player = new Player('#wml');
    player.setWebMidiLink('about:blank');
    synth = new FakeSynth(player);

    fileManager = new FileManager(player, new AppState(), {});
    new PlayerController(player, fileManager).initializeControls();
    new MessageHandler(player, fileManager).initialize();
    await fileManager.loadSample('sample.zip');
    getInput('random').checked = false;
    getSelect('files').value = 'a.mid';
  });

  afterEach(() => {
    player.setWebMidiLink('about:blank');
    player.stop();
    rs.unstubAllGlobals();
  });

  const info = (): string => getElement('info').textContent;

  test('lists only the supported files', () => {
    expect([...getSelect('files').options].map(option => option.value)).toEqual(['a.mid', 'b.mid']);
  });

  test('plays the selected song when the play button is the first thing clicked', async () => {
    synth.send('link,ready');
    getElement('play').click();

    await expect.poll(() => synth.noteOns.length).toBe(1);
    expect(info()).toBe('Now playing "a.mid".');
  });

  test('waits for the synth and then plays', async () => {
    getElement('play').click();
    await expect.poll(info).toBe('Waiting for the synthesizer to play "a.mid"...');
    expect(synth.noteOns).toEqual([]);

    synth.send('link,ready');
    await expect.poll(() => synth.noteOns.length).toBe(1);
    expect(info()).toBe('Now playing "a.mid".');
  });

  test('applies the sliders to the player', () => {
    for (const [id, value] of [
      ['tempo', '2'],
      ['volume', '1']
    ]) {
      getInput(id).value = value;
      getInput(id).dispatchEvent(new Event('change'));
    }
    expect(player.tempoRate).toBe(2);
    expect(player.masterVolume).toBe(16_383);
  });

  test('resets the tempo', () => {
    const tempo = getInput('tempo');
    tempo.value = '2';
    tempo.dispatchEvent(new Event('change'));
    getElement('tempo_reset').click();
    expect(Number(tempo.value)).toBe(1);
    expect(player.tempoRate).toBe(1);
  });

  test('pauses and resumes the same song', async () => {
    synth.send('link,ready');
    getElement('play').click();
    await expect.poll(() => synth.noteOns.length).toBe(1);

    getElement('play').click();
    expect(player.pause).toBe(true);
    const position = player.getPosition();

    getElement('play').click();
    expect(player.pause).toBe(false);
    expect(player.getPosition()).toBe(position);
  });

  test('returns to the beginning with the stop button', async () => {
    synth.send('link,ready');
    getElement('play').click();
    await expect.poll(() => synth.noteOns.length).toBe(1);

    getElement('stop').click();
    expect(player.pause).toBe(true);
    expect(player.getPosition()).toBe(0);
  });

  test('continues with the next song', async () => {
    synth.send('link,ready');
    getElement('play').click();
    await expect.poll(() => synth.noteOns.length).toBe(1);

    await expect.poll(() => getSelect('files').value).toBe('b.mid');
    await expect.poll(info).toBe('Now playing "b.mid".');
  });
});

test('resolveSynthUrl uses the proxy only on the dev server', () => {
  const url = 'https://logue.dev/sf2synth.js/?url=A320U.sf2';
  expect(resolveSynthUrl(url, true)).toBe('/sf2synth.js/?url=A320U.sf2');
  expect(resolveSynthUrl(url, false)).toBe(url);
  expect(resolveSynthUrl('https://aikelab.net/websynth/', true)).toBe(
    'https://aikelab.net/websynth/'
  );
});
