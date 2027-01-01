import { Tab, Tooltip } from 'bootstrap';

import { getElement } from './dom';

/**
 * UI Manager
 */
export class UIManager {
  static formLock(lock = true): void {
    document
      .querySelectorAll<
        HTMLInputElement | HTMLButtonElement | HTMLSelectElement
      >('input, button, select')
      .forEach(e => {
        e.disabled = lock;
      });
  }

  static updateInfo(message: string, success = false): void {
    const info = getElement('info');
    info.innerText = message;
    info.classList.toggle('alert-success', success);
    info.classList.toggle('alert-warning', !success);
  }

  static initializeTooltips(): void {
    document
      .querySelectorAll('*[title]')
      .forEach(tooltipTriggerEl => new Tooltip(tooltipTriggerEl));
  }

  static initializeTabs(): void {
    document.querySelectorAll('#control-tab button').forEach(triggerEl => {
      const tabTrigger = new Tab(triggerEl);
      triggerEl.addEventListener('click', event => {
        event.preventDefault();
        void tabTrigger.show();
      });
    });
  }
}
