import { getElement, getInput } from './dom';

import type Player from '@/Sequencer';
import { CONSTANTS } from '@docs/core/constants';
import type { AppState } from '@docs/core/state';

/**
 * Progress Monitor
 */
export class ProgressMonitor {
  private readonly player: Player;
  private readonly appState: AppState;

  constructor(player: Player, appState: AppState) {
    this.player = player;
    this.appState = appState;
  }

  start(): void {
    setInterval(() => {
      this.update();
    }, CONSTANTS.UPDATE_INTERVAL);
  }

  private update(): void {
    if (!this.player.ready) return;

    this.updatePlayButton();
    this.updateProgressBar();
    this.updateTimeDisplay();
    this.updateTempo();
    this.updateLyrics();
    this.updateTextEvent();
  }

  private updatePlayButton(): void {
    const playButton = getElement('play');

    if (this.player.pause) {
      playButton.innerHTML = '<em class="bi bi-play"></em>';
      playButton.classList.remove('theme-success');
      playButton.classList.add('theme-primary');
    } else {
      playButton.innerHTML = '<em class="bi bi-pause"></em>';
      playButton.classList.remove('theme-primary');
      playButton.classList.add('theme-success');
    }
  }

  private updateProgressBar(): void {
    const progressBar = getElement('music-progress').querySelector<HTMLElement>('.progress-bar');
    if (!progressBar) return;

    const percentage = Math.min(
      100,
      Math.round((this.player.getPosition() / (this.player.getLength() || 1)) * 100)
    );

    progressBar.style.width = `${percentage}%`;
    progressBar.textContent = `${percentage}%`;
  }

  private updateTimeDisplay(): void {
    getElement('time-now').textContent = this.player.getTime();
    getElement('time-total').textContent = this.player.getTotalTime();
  }

  private updateTempo(): void {
    getElement('current-tempo').textContent = String(this.player.getTempo());
  }

  private updateLyrics(): void {
    const lyrics = this.player.getLyrics();
    if (!lyrics || lyrics.length === 0) return;

    if (this.appState.parentLyrics !== lyrics) {
      this.appState.lyric = '';

      const formattedLyrics = lyrics
        .replaceAll('/', '<br />')
        .replaceAll('>', '    ')
        .replaceAll('&m', '👨‍🎤')
        .replaceAll('&f', '👩‍🎤')
        .replaceAll('&c', '👫');

      this.appState.lyric += formattedLyrics;
      // 歌詞の改行を<br>として表示するため、textContentは使わない
      // eslint-disable-next-line unicorn/prefer-dom-node-text-content
      getElement('lyrics').innerText = this.appState.lyric;
    }

    this.appState.parentLyrics = lyrics;
  }

  private updateTextEvent(): void {
    const textEvent = this.player.getTextEvent();
    if (this.appState.parentTextEvent !== textEvent) {
      getInput('text_event').value = textEvent;
      this.appState.parentTextEvent = textEvent;
    }
  }
}
