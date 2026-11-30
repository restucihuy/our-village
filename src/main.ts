import Phaser from 'phaser';
import './ui/styles.css';
import { audio } from './game/audio';
import { GameController } from './game/GameController';
import { VillageScene } from './game/PhaserScene';
import { AppUI } from './ui/AppUI';

const gameRoot = document.getElementById('game-root') as HTMLElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

let sceneInstance: VillageScene | null = null;
let uiInstance: AppUI | null = null;

const controller = new GameController({
  onWorldUpdate: (world) => {
    sceneInstance?.syncWorldVisuals();
    uiInstance?.onWorldUpdate(world);
  },
  onClockTick: (world) => {
    uiInstance?.updateClock(world);
  },
  onToast: (text) => uiInstance?.showToast(text),
  onDialogue: (payload) => uiInstance?.showDialogue(payload),
  onOpenModal: (modal, opts) => uiInstance?.openModal(modal, opts),
  onStartFishing: (data) => uiInstance?.startFishing(data),
  onNetStatus: (status, connected, roomCode) => uiInstance?.setNetStatus(status, connected, roomCode),
  onEmote: (playerId, emote) => sceneInstance?.showEmote(playerId, emote),
  onChat: (msg) => {
    sceneInstance?.showChatBubble(msg.senderId, msg.text);
    uiInstance?.onChatMessage(msg);
  },
  onEffect: (effect) => sceneInstance?.spawnEffect(effect),
  onSwing: (playerId, itemId, dir, tx, ty) => sceneInstance?.playToolSwing(playerId, itemId, dir, tx, ty),
  onTransition: (label) => uiInstance?.playTransitionCurtain(label),
  onStoryCutscene: (cutsceneId) => uiInstance?.openStoryCutscene(cutsceneId),
});

sceneInstance = new VillageScene();
sceneInstance.setController(controller);
sceneInstance.setLoadProgressCallback((pct, ready) => uiInstance?.updateLoadProgress(pct, ready));

new Phaser.Game({
  type: Phaser.AUTO,
  parent: gameRoot,
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#3a6636',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  render: {
    preserveDrawingBuffer: true,
  },
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [sceneInstance],
});

uiInstance = new AppUI(uiRoot, controller, () => sceneInstance);

// Expose tiny debug handle for automated testing
(window as unknown as Record<string, unknown>).__OV = { controller, scene: sceneInstance, ui: uiInstance, audio };
