import { getElement, getInput, getSelect } from './dom';
import { UIManager } from './ui-manager';

import type { FileManager } from './file-manager';
import type { AppState } from './state';
import type Player from '@/Sequencer';

/**
 * Message Handler for window.postMessage
 */
export class MessageHandler {
  private readonly player: Player;
  private readonly fileManager: FileManager;
  private readonly appState: AppState;

  constructor(player: Player, fileManager: FileManager, appState: AppState) {
    this.player = player;
    this.fileManager = fileManager;
    this.appState = appState;
  }

  initialize(): void {
    globalThis.addEventListener('message', event => {
      this.handleMessage(event.data);
    });
  }

  private handleMessage(event: unknown): void {
    const select = getSelect('files');
    const playButton = getElement('play');

    switch (event) {
      case 'endoftrack':
        this.handleEndOfTrack(select, playButton);
        break;

      case 'progress':
        UIManager.updateInfo('Loading soundfont...');
        break;

      case 'link,ready':
        this.handleReady();
        break;
    }
  }

  private handleEndOfTrack(select: HTMLSelectElement, playButton: HTMLElement): void {
    this.player.stop();

    playButton.innerHTML = '<em class="bi bi-play-fill"></em>';
    playButton.classList.add('theme-primary');
    playButton.classList.remove('theme-success');

    if (getInput('random').checked) {
      this.randomPlay();
    } else {
      this.playNextTrack(select);
    }
  }

  private handleReady(): void {
    this.appState.isReady = true;

    if (getInput('random').checked) {
      void this.fileManager.handleSelect();
    }

    UIManager.updateInfo('Ready.', true);
    UIManager.formLock(false);
  }

  private playNextTrack(select: HTMLSelectElement): void {
    if (select.selectedIndex === 0) return;

    select.selectedIndex =
      select.selectedIndex === select.options.length - 1 ? 0 : select.selectedIndex + 1;

    void this.fileManager.handleSelect();
  }

  private randomPlay(): void {
    const select = getSelect('files');
    select.selectedIndex = Math.floor(select.length * Math.random());
    void this.fileManager.handleSelect();
  }
}
