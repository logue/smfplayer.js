import type { FileManager } from './file-manager';

import type Player from '@/Sequencer';
import { getInput, getSelect } from '@docs/ui/dom';
import { UIManager } from '@docs/ui/ui-manager';

/**
 * Message Handler for window.postMessage
 */
export class MessageHandler {
  private readonly player: Player;
  private readonly fileManager: FileManager;

  constructor(player: Player, fileManager: FileManager) {
    this.player = player;
    this.fileManager = fileManager;
  }

  initialize(): void {
    this.player.onReady = () => {
      this.handleReady();
    };
    this.player.onEnd = () => {
      this.handleEndOfTrack();
    };
    globalThis.addEventListener('message', event => {
      this.handleMessage(event.data);
    });
  }

  private handleMessage(message: unknown): void {
    if (this.player.ready || typeof message !== 'string') return;
    if (message.startsWith('link,progress')) UIManager.updateInfo('Loading soundfont...');
  }

  private handleEndOfTrack(): void {
    if (getInput('random').checked) {
      this.randomPlay();
    } else {
      this.fileManager.navigateFile('next');
    }
  }

  private handleReady(): void {
    if (this.player.pause) {
      UIManager.updateInfo('Ready.', true);
      if (getInput('random').checked) void this.fileManager.handleSelect();
    } else {
      // 準備を待っていた曲の再生が始まった
      UIManager.updateInfo(`Now playing "${this.fileManager.loadedName}".`, true);
    }
    UIManager.formLock(false);
  }

  private randomPlay(): void {
    const select = getSelect('files');
    select.selectedIndex = Math.floor(select.length * Math.random());
    void this.fileManager.handleSelect();
  }
}
