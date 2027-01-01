import { Tab, Tooltip } from 'bootstrap';

import { getElement } from './dom';

/**
 * UI Manager
 */
export const UIManager = {
  formLock(lock = true): void {
    document
      .querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>(
        'input, button, select'
      )
      .forEach(element => {
        element.disabled = lock;
      });
  },

  updateInfo(message: string, success = false): void {
    const info = getElement('info');
    info.textContent = message;
    info.classList.toggle('theme-success', success);
    info.classList.toggle('theme-warning', !success);
  },

  initializeTooltips(): void {
    document
      .querySelectorAll('*[title]')
      .forEach(tooltipTriggerElement => new Tooltip(tooltipTriggerElement));
  },

  initializeTabs(): void {
    document.querySelectorAll('#control-tab button').forEach(triggerElement => {
      const tabTrigger = new Tab(triggerElement);
      triggerElement.addEventListener('click', event => {
        event.preventDefault();
        void tabTrigger.show();
      });
    });
  }
};
