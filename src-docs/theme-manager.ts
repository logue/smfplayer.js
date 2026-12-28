import type Player from '@/Sequencer';

import { CONSTANTS, type Theme } from './constants';

const isTheme = (value: unknown): value is Theme =>
  value === 'light' || value === 'dark' || value === 'auto';

/**
 * Theme Manager
 */
export class ThemeManager {
  private readonly player: Player;

  constructor(player: Player) {
    this.player = player;
  }

  private getStoredTheme(): Theme | null {
    const theme = localStorage.getItem('theme');
    return isTheme(theme) ? theme : null;
  }

  private setStoredTheme(theme: Theme): void {
    localStorage.setItem('theme', theme);
  }

  private getPreferredTheme(): Theme {
    const storedTheme = this.getStoredTheme();
    if (storedTheme) {
      return storedTheme;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  private setTheme(theme: Theme): void {
    const effectiveTheme =
      theme === 'auto' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : theme;

    document.documentElement.dataset.bsTheme = effectiveTheme;

    this.player.sendRawMidiMessage(CONSTANTS.THEME_MIDI_MESSAGES[theme]);
  }

  private showActiveTheme(theme: Theme, focus = false): void {
    const themeSwitcher = document.querySelector<HTMLElement>('#bd-theme');
    if (!themeSwitcher) return;

    const themeSwitcherText = document.querySelector('#bd-theme-text');
    const activeThemeIcon = document.querySelector('.theme-icon-active use');
    const btnToActive = document.querySelector<HTMLElement>(
      `[data-bs-theme-value="${theme}"]`
    );

    if (!btnToActive) return;

    const svgOfActiveBtn = btnToActive
      .querySelector('svg use')
      ?.getAttribute('href');

    document.querySelectorAll('[data-bs-theme-value]').forEach(element => {
      element.classList.remove('active');
      element.setAttribute('aria-pressed', 'false');
    });

    btnToActive.classList.add('active');
    btnToActive.setAttribute('aria-pressed', 'true');
    if (svgOfActiveBtn) {
      activeThemeIcon?.setAttribute('href', svgOfActiveBtn);
    }

    const themeSwitcherLabel = `${themeSwitcherText?.textContent ?? ''} (${theme})`;
    themeSwitcher.setAttribute('aria-label', themeSwitcherLabel);

    if (focus) {
      themeSwitcher.focus();
    }
  }

  initialize(): void {
    this.setTheme(this.getPreferredTheme());
    this.showActiveTheme(this.getPreferredTheme());

    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', () => {
        const storedTheme = this.getStoredTheme();
        if (storedTheme !== 'light' && storedTheme !== 'dark') {
          this.setTheme(this.getPreferredTheme());
        }
      });

    document.querySelectorAll('[data-bs-theme-value]').forEach(toggle => {
      toggle.addEventListener('click', () => {
        const theme = toggle.getAttribute('data-bs-theme-value');
        if (!isTheme(theme)) return;
        this.setStoredTheme(theme);
        this.setTheme(theme);
        this.showActiveTheme(theme, true);
      });
    });
  }
}
