import QueryString from 'query-string';

import { App } from './app';
import { AppState, type AppParameters } from './state';
import './style.scss';
import 'bootstrap-icons/font/bootstrap-icons.css';
import 'dseg/css/dseg.css';
import { UIManager } from './ui-manager';

import Player from '@/Sequencer';

// Initialize global instances
const player = new Player('#wml');
const appState = new AppState();
const { zip, file } = QueryString.parse(globalThis.location.hash);
const parameters: AppParameters = {
  zip: typeof zip === 'string' ? zip : undefined,
  file: typeof file === 'string' ? file : undefined
};

// Initialize form lock
UIManager.formLock(true);

/**
 * Application Entry Point
 */
document.addEventListener('DOMContentLoaded', () => {
  const app = new App(player, appState, parameters);
  app.initialize();
});
