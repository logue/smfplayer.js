import * as zip from '@zip.js/zip.js';
import { convert } from 'encoding-japanese';
import { createWriteStream } from 'streamsaver';

import type Player from '@/Sequencer';
import { CONSTANTS, FILE_LOADERS } from '@docs/core/constants';
import type { AppParameters, AppState } from '@docs/core/state';
import { getElement, getInput, getSelect } from '@docs/ui/dom';
import { UIManager } from '@docs/ui/ui-manager';

/**
 * File Manager
 */
export class FileManager {
  private readonly player: Player;
  private readonly appState: AppState;
  private readonly params: AppParameters;
  private currentZip: zip.ZipReader<Blob> | null = null;
  /** 曲を読み込んだ時点の選択内容 */
  private loadedSelection = '';
  /** 読み込んだ曲のファイル名 */
  loadedName = '';

  constructor(player: Player, appState: AppState, parameters: AppParameters) {
    this.player = player;
    this.appState = appState;
    this.params = parameters;
  }

  /**
   * Extract a file from the current ZIP archive
   */
  private async extract(filename: string): Promise<Uint8Array<ArrayBuffer>> {
    const entries = (await this.currentZip?.getEntries()) ?? [];
    const entry = entries.find(item => item.filename === filename);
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

    if (!this.handleInput(filename, data)) return;

    this.updateDocumentMetadata(filename);
    this.updateUrlHash(filename);
  }

  /**
   * Handle file input (load and play)
   */
  private handleInput(filename: string, buffer: Uint8Array): boolean {
    // Note: stop() and init() are called by the loader methods (e.g., loadMidiFile)
    // but we ensure all sounds are stopped here
    this.player.sendAllSoundOff();

    this.clearMetadata();

    const extension = (filename.split('.').pop() ?? '').toLowerCase();
    const loaderMethod = FILE_LOADERS[extension];

    if (loaderMethod) {
      try {
        this.player[loaderMethod](buffer);
      } catch (error) {
        console.error(`Failed to load file "${filename}":`, error);
        UIManager.updateInfo(
          `Error: Failed to load "${filename}". File may be corrupted or invalid.`,
          false
        );
        return false;
      }
    } else {
      console.error(`Unsupported file extension: ${extension}`);
      UIManager.updateInfo(`Error: Unsupported file type "${extension}".`, false);
      return false;
    }

    this.player.setMasterVolume(
      Number(getInput('volume').value) * CONSTANTS.MASTER_VOLUME_MULTIPLIER
    );
    this.loadedSelection = this.getSelection();
    this.loadedName = filename;
    this.player.play();

    UIManager.updateInfo(
      this.player.ready
        ? `Now playing "${filename}".`
        : `Waiting for the synthesizer to play "${filename}"...`,
      this.player.ready
    );
    return true;
  }

  /** 選択中のアーカイブとファイル */
  private getSelection(): string {
    return JSON.stringify([getSelect('zips').value, getSelect('files').value]);
  }

  /**
   * Play the selected file. It is loaded first when it is not the current one.
   */
  async playSelected(): Promise<void> {
    if (this.player.track.length === 0 || this.loadedSelection !== this.getSelection()) {
      await this.handleSelect();
    } else {
      this.player.play();
    }
  }

  /**
   * Handle dropped file
   */
  handleFile(file: File): void {
    UIManager.updateInfo('Now Loading...');

    const progressOuter = document.createElement('div');
    progressOuter.className = 'progress';
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar theme-warning';

    progressOuter.append(progressBar);
    getElement('info').append(progressOuter);

    const reader = new FileReader();
    this.player.sendGmReset();

    reader.onload = () => {
      // readAsArrayBufferで読むため、結果は必ずArrayBufferになる
      const input = new Uint8Array(reader.result as ArrayBuffer);
      this.handleInput(file.name, input);
      progressOuter.remove();
    };

    reader.onloadstart = () => {
      const info = getElement('info');
      info.classList.remove('theme-success');
      info.classList.add('theme-warning');
    };

    reader.onprogress = event => {
      if (event.lengthComputable) {
        const percentLoaded = Math.round((event.loaded / event.total) * 100);
        progressBar.style.width = `${percentLoaded}%`;
        progressBar.textContent = `${percentLoaded} %`;
      }
    };

    // 進捗を表示するため、進捗イベントの無いBlob#arrayBuffer()は使わない
    // eslint-disable-next-line unicorn/prefer-blob-reading-methods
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
    const cache = await globalThis.caches.open(CONSTANTS.CACHE_NAME);
    const cached = await cache.match(url);

    if (cached) {
      return await cached.blob();
    }

    const response = await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      credentials: 'include'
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
  private async loadZipEntries(blob: Blob, select: HTMLSelectElement): Promise<void> {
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
            type: 'string'
          });
          return decoded as string;
        }
        // その他のエンコーディングはzip.jsのデフォルト処理に任せる
        return;
      }
    });

    const entries = await this.currentZip.getEntries();

    for (const entry of entries) {
      const extension = entry.filename.slice(entry.filename.lastIndexOf('.')).toLowerCase();

      if (extension === '/' || !CONSTANTS.AVAILABLE_EXTS.includes(extension)) {
        continue;
      }

      const option = document.createElement('option');
      option.textContent = entry.filename;
      option.value = entry.filename;
      select.append(option);
    }

    // Randomize initial selection
    this.randomizeSelection(select);
  }

  /**
   * Randomize select dropdown selection
   */
  private randomizeSelection(select: HTMLSelectElement): void {
    if (select.length === 0) return;

    const previous = select.selectedIndex;
    let next = previous;
    while (previous === next && select.length > 1) {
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
      size: bytes.byteLength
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
      select.selectedIndex = current <= 0 ? select.options.length - 1 : current - 1;
    } else {
      select.selectedIndex = current >= select.options.length - 1 ? 0 : current + 1;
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

    globalThis.history.pushState(null, '', hash);

    if (this.params.zip && this.params.file) {
      this.player.play();
    }
  }
}
