import type Player from '@/Sequencer';

import { CONSTANTS } from './constants';
import { getInput, getSelect } from './dom';
import { FileManager } from './file-manager';
import { MessageHandler } from './message-handler';
import { PlayerController } from './player-controller';
import { ProgressMonitor } from './progress-monitor';
import type { AppParams, AppState } from './state';
import { ThemeManager } from './theme-manager';
import { UIManager } from './ui-manager';

/**
 * Main Application
 */
export class Application {
  private readonly player: Player;
  private readonly appState: AppState;
  private readonly params: AppParams;
  private readonly fileManager: FileManager;
  private readonly playerController: PlayerController;
  private readonly progressMonitor: ProgressMonitor;
  private readonly messageHandler: MessageHandler;
  private readonly themeManager: ThemeManager;

  constructor(player: Player, appState: AppState, params: AppParams) {
    this.player = player;
    this.appState = appState;
    this.params = params;

    this.fileManager = new FileManager(player, appState, params);
    this.playerController = new PlayerController(player, this.fileManager);
    this.progressMonitor = new ProgressMonitor(player, appState);
    this.messageHandler = new MessageHandler(
      player,
      this.fileManager,
      appState
    );
    this.themeManager = new ThemeManager(player);
  }

  initialize(): void {
    // Initialize player
    this.player.setLoop(getInput('playerloop').checked);
    this.player.setTempoRate(Number(getInput('tempo').value));
    this.player.setMasterVolume(
      Number(getInput('volume').value) * CONSTANTS.MASTER_VOLUME_MULTIPLIER
    );
    this.player.setWebMidiLink(
      import.meta.env.VITE_WML_URL || 'https://logue.dev/sf2synth.js/'
    );

    // Initialize UI components
    UIManager.initializeTooltips();
    UIManager.initializeTabs();
    this.themeManager.initialize();

    // Setup controls
    this.playerController.initializeControls();
    this.playerController.setupDragAndDrop();

    // Setup file selection
    this.setupFileSelection();

    // Initialize message handler
    this.messageHandler.initialize();

    // Start progress monitor
    this.progressMonitor.start();

    UIManager.formLock(false);
  }

  private setupFileSelection(): void {
    const zips = getSelect('zips');

    getSelect('files').addEventListener('change', () => {
      void this.fileManager.handleSelect();
    });

    zips.addEventListener('change', () => {
      void this.fileManager.loadSample(zips.value);
    });

    if (this.params.zip && !this.appState.initialized) {
      zips.value = this.params.zip;
    } else {
      this.randomizeArchive();
    }

    void this.fileManager.loadSample(zips.value);
  }

  private randomizeArchive(): void {
    const select = getSelect('zips');
    if (select.length > 0) {
      select.selectedIndex = Math.floor(select.length * Math.random());
    }
  }
}
