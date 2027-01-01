import QueryString from 'query-string';

import Player from '@/Sequencer';

import { Application } from './app';
import { AppState, type AppParams } from './state';
import './style.scss';
import 'bootstrap-icons/font/bootstrap-icons.css';
import 'dseg/css/dseg.css';
import { UIManager } from './ui-manager';

// Initialize global instances
const player = new Player('#wml');
const appState = new AppState();
const { zip, file } = QueryString.parse(window.location.hash);
const params: AppParams = {
  zip: typeof zip === 'string' ? zip : undefined,
  file: typeof file === 'string' ? file : undefined,
};

// Initialize form lock
UIManager.formLock(true);

/**
 * Application Entry Point
 */
document.addEventListener('DOMContentLoaded', () => {
  const app = new Application(player, appState, params);
  app.initialize();
});
