import * as zip from '@zip.js/zip.js';
import { convert } from 'encoding-japanese';
import { createWriteStream } from 'streamsaver';

import type Player from '@/Sequencer';

import { CONSTANTS, FILE_LOADERS } from './constants';
import { getElement, getInput, getSelect } from './dom';
import type { AppParams, AppState } from './state';
import { UIManager } from './ui-manager';

/**
 * File Manager
 */
export class FileManager {
  private readonly player: Player;
  private readonly appState: AppState;
  private readonly params: AppParams;
  private currentZip: zip.ZipReader<Blob> | null = null;

  constructor(player: Player, appState: AppState, params: AppParams) {
    this.player = player;
    this.appState = appState;
    this.params = params;
  }

  /**
   * Extract a file from the current ZIP archive
   */
  private async extract(filename: string): Promise<Uint8Array<ArrayBuffer>> {
    const entries = (await this.currentZip?.getEntries()) ?? [];
    const entry = entries.find(e => e.filename === filename);
    if (!entry || entry.directory) {
      throw new Error(`"${filename}" is not found in the archive.`);
    }
    return await entry.getData(new zip.Uint8ArrayWriter());
  }

  /**
   * Handle file selection from dropdown
   */
  async handleSelect(): Promise<void> {
    const select = getSelect('files');
    const filename = select.value;

    if (!filename) return;

    // Stop and reset player before loading new file
    this.player.stop();
    this.player.init();

    const data = await this.extract(filename);

    this.handleInput(filename, data);

    UIManager.updateInfo(`Now playing "${filename}".`, true);

    this.updateDocumentMetadata(filename);
    this.updateUrlHash(filename);
  }

  /**
   * Handle file input (load and play)
   */
  private handleInput(filename: string, buffer: Uint8Array): void {
    // Note: stop() and init() are called by the loader methods (e.g., loadMidiFile)
    // but we ensure all sounds are stopped here
    this.player.sendAllSoundOff();

    this.clearMetadata();

    const ext = (filename.split('.').pop() ?? '').toLowerCase();
    const loaderMethod = FILE_LOADERS[ext];

    if (loaderMethod) {
      try {
        this.player[loaderMethod](buffer);
      } catch (error) {
        console.error(`Failed to load file "${filename}":`, error);
        UIManager.updateInfo(
          `Error: Failed to load "${filename}". File may be corrupted or invalid.`,
          false
        );
        return;
      }
    } else {
      console.error(`Unsupported file extension: ${ext}`);
      UIManager.updateInfo(`Error: Unsupported file type "${ext}".`, false);
      return;
    }

    this.player.setMasterVolume(
      Number(getInput('volume').value) * CONSTANTS.MASTER_VOLUME_MULTIPLIER
    );
    this.player.play();
  }

  /**
   * Handle dropped file
   */
  handleFile(file: File): void {
    UIManager.updateInfo('Now Loading...');

    const progressOuter = document.createElement('div');
    progressOuter.className = 'progress';
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar progress-warning';

    progressOuter.appendChild(progressBar);
    getElement('info').appendChild(progressOuter);

    const reader = new FileReader();
    this.player.sendGmReset();

    reader.onload = () => {
      // readAsArrayBufferで読むため、結果は必ずArrayBufferになる
      const input = new Uint8Array(reader.result as ArrayBuffer);
      this.handleInput(file.name, input);
      progressOuter.remove();
      UIManager.updateInfo(`Now Playing "${file.name}".`, true);
    };

    reader.onloadstart = () => {
      const info = getElement('info');
      info.classList.remove('alert-success');
      info.classList.add('alert-warning');
    };

    reader.onprogress = e => {
      if (e.lengthComputable) {
        const percentLoaded = Math.round((e.loaded / e.total) * 100);
        progressBar.style.width = percentLoaded + '%';
        progressBar.innerText = percentLoaded + ' %';
      }
    };

    reader.readAsArrayBuffer(file);
  }

  /**
   * Load ZIP archive
   */
  async loadSample(zipfile: string): Promise<void> {
    UIManager.formLock(true);

    const select = getSelect('files');

    try {
      const blob = await this.fetchWithCache(zipfile);
      await this.loadZipEntries(blob, select);

      if (this.params.file && !this.appState.initialized) {
        select.value = this.params.file;
        await this.handleSelect();
      }

      this.appState.initialized = true;
    } catch (error) {
      console.error('Error loading sample:', error);
      UIManager.updateInfo('Error loading file archive.');
    } finally {
      UIManager.formLock(false);
    }
  }

  /**
   * Fetch file with cache support
   */
  private async fetchWithCache(url: string): Promise<Blob> {
    const cache = await window.caches.open(CONSTANTS.CACHE_NAME);
    const cached = await cache.match(url);

    if (cached) {
      return await cached.blob();
    }

    const response = await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error('Network response was not ok.');
    }

    void cache.put(url, response.clone());
    return await response.blob();
  }

  /**
   * Load ZIP entries into select dropdown
   */
  private async loadZipEntries(
    blob: Blob,
    select: HTMLSelectElement
  ): Promise<void> {
    while (select.firstChild) {
      select.removeChild(select.firstChild);
    }

    this.currentZip = new zip.ZipReader(new zip.BlobReader(blob), {
      filenameEncoding: 'Shift_JIS',
      decodeText: (value, encoding) => {
        // encoding-japaneseを使用してShift_JISをデコード
        if (encoding === 'Shift_JIS' || encoding === 'shift_jis') {
          const decoded = convert(value, {
            to: 'UNICODE',
            from: 'SJIS',
            type: 'string',
          });
          return decoded as string;
        }
        // その他のエンコーディングはzip.jsのデフォルト処理に任せる
        return undefined;
      },
    });

    const entries = await this.currentZip.getEntries();

    entries.forEach(entry => {
      const ext = entry.filename
        .slice(entry.filename.lastIndexOf('.'))
        .toLowerCase();

      if (ext === '/' || !CONSTANTS.AVAILABLE_EXTS.includes(ext)) {
        return;
      }

      const option = document.createElement('option');
      option.textContent = entry.filename;
      option.value = entry.filename;
      select.appendChild(option);
    });

    // Randomize initial selection
    this.randomizeSelection(select);
  }

  /**
   * Randomize select dropdown selection
   */
  private randomizeSelection(select: HTMLSelectElement): void {
    if (select.length === 0) return;

    const prev = select.selectedIndex;
    let next = prev;
    while (prev === next && select.length > 1) {
      next = Math.floor(select.length * Math.random());
    }
    select.selectedIndex = next;
  }

  /**
   * Download current file
   */
  async downloadCurrentFile(): Promise<void> {
    const select = getSelect('files');
    const filename = select.value;
    if (!filename) return;

    const bytes = await this.extract(filename);

    const fileStream = createWriteStream(filename, {
      size: bytes.byteLength,
    });

    const writer = fileStream.getWriter();
    await writer.write(bytes);
    await writer.close();
  }

  /**
   * Navigate to previous/next file
   */
  navigateFile(direction: 'prev' | 'next'): void {
    const select = getSelect('files');
    const current = select.selectedIndex;

    if (direction === 'prev') {
      select.selectedIndex =
        current <= 0 ? select.options.length - 1 : current - 1;
    } else if (direction === 'next') {
      select.selectedIndex =
        current >= select.options.length - 1 ? 0 : current + 1;
    }

    void this.handleSelect();
  }

  /**
   * Clear metadata fields
   */
  private clearMetadata(): void {
    getInput('music_title').value = '';
    getInput('copyright').value = '';
    getInput('text_event').value = '';
    document.title = 'SMF Player';
  }

  /**
   * Update document metadata
   */
  private updateDocumentMetadata(filename: string): void {
    getInput('music_title').value = this.player.getSequenceName();
    getInput('copyright').value = this.player.getCopyright();

    const zipsValue = getSelect('zips').value;
    document.title = `${filename} - ${zipsValue} / Standard MIDI Player for Web`;
  }

  /**
   * Update URL hash
   */
  private updateUrlHash(filename: string): void {
    const zipsValue = getSelect('zips').value;
    const hash = `#zip=${encodeURIComponent(zipsValue)}&file=${encodeURIComponent(filename)}`;

    if (window.history?.pushState) {
      window.history.pushState(null, '', hash);
    } else {
      document
        .querySelector('link[rel="canonical"]')
        ?.setAttribute('href', `${location.href}/${hash}`);
    }

    if (this.params.zip && this.params.file) {
      this.player.play();
    }
  }
}
