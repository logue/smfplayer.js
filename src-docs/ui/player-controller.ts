import { getElement, getInput, getSelect } from './dom';

import type Player from '@/Sequencer';
import { CONSTANTS } from '@docs/core/constants';
import { resolveSynthUrl } from '@docs/core/synth-url';
import type { FileManager } from '@docs/services/file-manager';

/**
 * Player Controller
 */
export class PlayerController {
  private readonly player: Player;
  private readonly fileManager: FileManager;

  constructor(player: Player, fileManager: FileManager) {
    this.player = player;
    this.fileManager = fileManager;
  }

  initializeControls(): void {
    // Tempo control
    const tempo = getInput('tempo');
    tempo.addEventListener('change', () => {
      this.player.setTempoRate(Number(tempo.value));
    });
    getElement('tempo_reset').addEventListener('click', () => {
      tempo.value = tempo.defaultValue;
      // プレーヤーと、スライダーの表示の両方に反映する
      tempo.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Volume control
    const volume = getInput('volume');
    volume.addEventListener('change', () => {
      this.player.setMasterVolume(Number(volume.value) * CONSTANTS.MASTER_VOLUME_MULTIPLIER);
    });

    // Loop switches
    const loopSwitches: [string, (enable: boolean) => void][] = [
      [
        'playerloop',
        enable => {
          this.player.setLoop(enable);
        }
      ],
      [
        'cc111loop',
        enable => {
          this.player.setCC111Loop(enable);
        }
      ],
      [
        'falcomloop',
        enable => {
          this.player.setFalcomLoop(enable);
        }
      ],
      [
        'mfi',
        enable => {
          this.player.setMFiLoop(enable);
        }
      ]
    ];
    for (const [id, setEnabled] of loopSwitches) {
      const input = getInput(id);
      // ブラウザが復元したチェック状態も反映する
      setEnabled(input.checked);
      input.addEventListener('change', () => {
        setEnabled(input.checked);
      });
    }

    // Navigation buttons
    getElement('prev').addEventListener('click', () => {
      this.fileManager.navigateFile('prev');
    });

    getElement('next').addEventListener('click', () => {
      this.fileManager.navigateFile('next');
    });

    // Play/Pause button
    getElement('play').addEventListener('click', () => {
      if (this.player.pause) {
        void this.fileManager.playSelected();
      } else {
        this.player.stop();
      }
    });

    // Stop button
    getElement('stop').addEventListener('click', () => {
      this.player.rewind();
      history.pushState('', document.title, globalThis.location.pathname);
    });

    // Panic button
    getElement('panic').addEventListener('click', () => {
      this.player.sendAllSoundOff();
    });

    // Reset button
    getElement('reset').addEventListener('click', () => {
      this.player.sendGmReset();
    });

    // Download button
    getElement('download').addEventListener('click', () => {
      void this.fileManager.downloadCurrentFile();
    });

    // Synth selector
    const synth = getSelect('synth');
    synth.addEventListener('change', () => {
      this.player.stop();
      this.player.setWebMidiLink(resolveSynthUrl(synth.value));
    });
  }

  setupDragAndDrop(): void {
    const playerCard = getElement('player');

    playerCard.addEventListener(
      'drop',
      event => {
        const dt = event.dataTransfer;
        if (dt?.files.length) {
          event.preventDefault();
          event.stopPropagation();
          this.fileManager.handleFile(dt.files[0]);
        }
        playerCard.classList.remove('bg-subtle-info');
      },
      { capture: false }
    );

    playerCard.addEventListener(
      'dragover',
      event => {
        event.preventDefault();
        event.stopPropagation();
        playerCard.classList.add('bg-subtle-info');
      },
      { capture: false }
    );

    playerCard.addEventListener(
      'dragleave',
      event => {
        event.preventDefault();
        event.stopPropagation();
        playerCard.classList.remove('bg-subtle-info');
      },
      { capture: false }
    );
  }
}
