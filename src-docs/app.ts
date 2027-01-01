import type Player from '@/Sequencer';
import { CONSTANTS } from '@docs/core/constants';
import type { AppParameters, AppState } from '@docs/core/state';
import { resolveSynthUrl } from '@docs/core/synth-url';
import { FileManager } from '@docs/services/file-manager';
import { MessageHandler } from '@docs/services/message-handler';
import { getInput, getSelect } from '@docs/ui/dom';
import { PlayerController } from '@docs/ui/player-controller';
import { ProgressMonitor } from '@docs/ui/progress-monitor';
import { ThemeManager } from '@docs/ui/theme-manager';
import { UIManager } from '@docs/ui/ui-manager';

/**
 * Main Application
 */
export class App {
  private readonly player: Player;
  private readonly appState: AppState;
  private readonly params: AppParameters;
  private readonly fileManager: FileManager;
  private readonly playerController: PlayerController;
  private readonly progressMonitor: ProgressMonitor;
  private readonly messageHandler: MessageHandler;
  private readonly themeManager: ThemeManager;

  constructor(player: Player, appState: AppState, parameters: AppParameters) {
    this.player = player;
    this.appState = appState;
    this.params = parameters;

    this.fileManager = new FileManager(player, appState, parameters);
    this.playerController = new PlayerController(player, this.fileManager);
    this.progressMonitor = new ProgressMonitor(player, appState);
    this.messageHandler = new MessageHandler(player, this.fileManager);
    this.themeManager = new ThemeManager(player);
  }

  initialize(): void {
    // Initialize player
    this.player.setTempoRate(Number(getInput('tempo').value));
    this.player.setMasterVolume(
      Number(getInput('volume').value) * CONSTANTS.MASTER_VOLUME_MULTIPLIER
    );
    this.player.setWebMidiLink(
      import.meta.env.VITE_WML_URL ?? resolveSynthUrl('https://logue.dev/sf2synth.js/')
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
    // 区切り線（disabled）は選ばない
    const options = [...select.options].filter(option => !option.disabled);
    if (options.length > 0) {
      select.selectedIndex = options[Math.floor(options.length * Math.random())].index;
    }
  }
}
