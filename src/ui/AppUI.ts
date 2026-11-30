import { resolveIcon } from '../data/iconData';
import {
  HARVEST_SPRITES,
  POWER_BERRIES,
  STORY_CHAPTERS,
  STORY_CUTSCENES,
  TV_COOKING_SHOWS,
  TV_SECRET_TIPS,
  TV_SHOP_CATALOG,
  VILLAGE_LIGHTS,
} from '../data/story';
import { audio, type SfxName } from '../game/audio';
import {
  ANIMAL_BY_KIND,
  ANIMAL_CATALOG,
  ARTISAN_RECIPES,
  AVATARS,
  BOAT_REPAIR_COST,
  CALENDAR_EVENTS,
  COMMUNITY_BUNDLES,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  FISH_BY_ID,
  FURNITURE_SHOP_ITEMS,
  GUILD_GOALS,
  HOUSE_FLOOR_STYLES,
  HOUSE_WALL_STYLES,
  ITEM_BY_ID,
  LOADING_TIPS,
  MONSTER_DEFS,
  MUSEUM_ITEMS,
  MUSEUM_MILESTONES,
  PET_CATALOG,
  QUICK_CHAT_PRESETS,
  SEASON_FESTIVALS,
  SKILL_BY_ID,
  SKILL_DEFS,
  SWORD_FORGE_CATALOG,
  TOOL_TIER_NAMES,
  TOOL_UPGRADE_COSTS,
  VILLAGERS,
  VILLAGER_BY_ID,
  getSeasonalShopItems,
  isAvatarUnlocked,
} from '../game/catalog';
import { GameController, type ModalOpenOptions, getMapTitle } from '../game/GameController';
import { TILE_SIZE, getMapDef } from '../game/maps';
import type { VillageScene } from '../game/PhaserScene';
import type {
  AnimalKind,
  BundleRoomId,
  ChatMessage,
  DialoguePayload,
  Direction,
  EmoteId,
  HouseFloorStyle,
  HouseWallStyle,
  ItemQuality,
  MapId,
  ModalType,
  PartnerActionKind,
  PetKind,
  PolaroidPhoto,
  RecipeDef,
  SeasonId,
  SpriteId,
  UpgradeableToolId,
  WorldState,
} from '../game/types';
import {
  FOREST_MANUAL_UNLOCK_COST,
  HORSE_ADOPT_COST,
  HOUSE_LV3_UPGRADE_COST,
  HOUSE_UPGRADE_COST,
  MAX_ANIMALS,
  MAX_MINE_FLOOR,
  TOOL_MASTERY_MAX_XP,
  WEDDING_RING_PRICE,
  canCompleteQuest,
  canMakeRecipe,
  computeFarmRating,
  countItem,
  countItemWithMinQuality,
  deleteSaveSlot,
  deserializeWorld,
  evaluateStoryChapterStatus,
  formatClock,
  getArtisanKindForRecipe,
  getBirthdayVillagers,
  getCalendarDay,
  getCalendarEvent,
  getFestivalInfo,
  getItemSellPrice,
  getNpcHearts,
  getQualityLabel,
  getSeasonalFestivalForWorld,
  getShopBuyPrice,
  getSkillLevel,
  getSpriteHearts,
  getVillagerScheduleTarget,
  getWeatherLabel,
  getXpForNextLevel,
  hasRecipeSkill,
  listSaveSlots,
  scoreGrangeDisplay,
  scoreVillageSoup,
  serializeWorld,
} from '../game/worldLogic';

type ActiveModal = null | ModalType | 'inventory' | 'menu' | 'craft';
type BoardTab = 'quests' | 'villagers' | 'skills' | 'calendar';
type BlacksmithTab = 'tools' | 'house' | 'smelt';
type CoupleTab = 'letters' | 'polaroids' | 'memories' | 'romance' | 'style';
type ArtisanKind = 'furnace' | 'mayo' | 'cheese' | 'jam' | 'coffee_maker' | 'loom';
type TouchControlKey = 'move' | 'use' | 'act' | 'emote';

interface TouchSlotPos {
  x: number; // % from left (6..94)
  y: number; // % from top (16..92)
  scale: number; // 0.7..1.4
}

interface TouchLayoutConfig {
  mode: 'joystick' | 'dpad';
  opacity: number; // 0.35..1.0
  customized: boolean;
  move: TouchSlotPos;
  use: TouchSlotPos;
  act: TouchSlotPos;
  emote: TouchSlotPos;
}

const TOUCH_LAYOUT_KEY = 'our_village_touch_layout_v1';

function createDefaultTouchLayout(mode: 'joystick' | 'dpad' = 'joystick'): TouchLayoutConfig {
  return {
    mode,
    opacity: 0.88,
    customized: false,
    move: { x: 13, y: 78, scale: 1 },
    use: { x: 90, y: 79, scale: 1 },
    act: { x: 78, y: 83, scale: 1 },
    emote: { x: 80, y: 65, scale: 1 },
  };
}

function createTouchPreset(preset: 'default' | 'big' | 'lefty', mode: 'joystick' | 'dpad'): TouchLayoutConfig {
  if (preset === 'default') return createDefaultTouchLayout(mode);
  if (preset === 'big') {
    return {
      mode,
      opacity: 0.92,
      customized: true,
      move: { x: 15, y: 76, scale: 1.22 },
      use: { x: 88, y: 77, scale: 1.24 },
      act: { x: 75, y: 83, scale: 1.18 },
      emote: { x: 77, y: 61, scale: 1.14 },
    };
  }
  // Kidal (Left-handed: movement on right, action buttons on left!)
  return {
    mode,
    opacity: 0.88,
    customized: true,
    move: { x: 86, y: 78, scale: 1 },
    use: { x: 10, y: 79, scale: 1 },
    act: { x: 22, y: 83, scale: 1 },
    emote: { x: 20, y: 65, scale: 1 },
  };
}

function loadTouchLayout(): TouchLayoutConfig {
  let fallbackMode: 'joystick' | 'dpad' = 'joystick';
  try {
    const legacy = localStorage.getItem('our_village_touch_mode');
    if (legacy === 'dpad' || legacy === 'joystick') fallbackMode = legacy;
    const raw = localStorage.getItem(TOUCH_LAYOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TouchLayoutConfig>;
      const def = createDefaultTouchLayout(parsed.mode === 'dpad' ? 'dpad' : fallbackMode);
      const clampSlot = (s?: Partial<TouchSlotPos>, fb?: TouchSlotPos): TouchSlotPos => ({
        x: Math.max(6, Math.min(94, typeof s?.x === 'number' ? s.x : fb!.x)),
        y: Math.max(16, Math.min(92, typeof s?.y === 'number' ? s.y : fb!.y)),
        scale: Math.max(0.7, Math.min(1.4, typeof s?.scale === 'number' ? s.scale : fb!.scale)),
      });
      return {
        mode: parsed.mode === 'dpad' ? 'dpad' : 'joystick',
        opacity: Math.max(0.35, Math.min(1, typeof parsed.opacity === 'number' ? parsed.opacity : def.opacity)),
        customized: Boolean(parsed.customized),
        move: clampSlot(parsed.move, def.move),
        use: clampSlot(parsed.use, def.use),
        act: clampSlot(parsed.act, def.act),
        emote: clampSlot(parsed.emote, def.emote),
      };
    }
  } catch {
    // ignore
  }
  return createDefaultTouchLayout(fallbackMode);
}

interface FestivalSession {
  running: boolean;
  finished: boolean;
  score: number;
  timeLeft: number;
  tickTimer: number | null;
  spawnTimer: number | null;
}

interface FishingSession {
  fishId: string;
  usedBait: boolean;
  phase: 'waiting' | 'reeling';
  waitTimer: number | null;
  rafId: number | null;
  holding: boolean;
  barPos: number; // 0 .. (100 - barWidth)
  barVel: number;
  barWidth: number;
  fishPos: number; // 4 .. 96
  fishTarget: number;
  fishRetargetAt: number;
  progress: number; // 0 .. 100
  lastTs: number;
}

function renderHearts(hearts: number): string {
  return '❤️'.repeat(hearts) + '🤍'.repeat(Math.max(0, 6 - hearts));
}

function qualityStarHtml(quality?: ItemQuality): string {
  if (quality === 2) return `<span class="qual-star q2" title="Kualitas Emas (1.5×)">🌟</span>`;
  if (quality === 1) return `<span class="qual-star q1" title="Kualitas Perak (1.25×)">⭐</span>`;
  return '';
}

function parseShippingKey(rawKey: string): { itemId: string; quality: ItemQuality } {
  const m = rawKey.match(/^(.+)@q([12])$/);
  if (m) return { itemId: m[1], quality: Number(m[2]) as ItemQuality };
  return { itemId: rawKey, quality: 0 };
}

function mapDisplayName(mapId?: MapId): string {
  if (mapId === 'island') return 'Pulau Kenangan';
  if (mapId === 'beach') return 'Pantai Selatan';
  if (mapId === 'forest') return 'Hutan Rahasia';
  if (mapId === 'greenhouse') return 'Rumah Kaca';
  if (mapId === 'mine') return 'Gua Tambang';
  if (mapId === 'house') return 'Rumah Kita';
  if (mapId === 'farm') return 'Kebun Kita';
  return 'Alun-Alun Desa';
}

function seasonEmoji(season: SeasonId): string {
  if (season === 'Musim Panas') return '🌻';
  if (season === 'Musim Gugur') return '🍁';
  if (season === 'Musim Dingin') return '❄️';
  return '🌸';
}

function weatherEmoji(weather: WorldState['weather']): string {
  if (weather === 'hujan') return '🌧️';
  if (weather === 'salju') return '❄️';
  return '☀️';
}

export class AppUI {
  private root: HTMLElement;
  private controller: GameController;
  private sceneGetter: () => VillageScene | null;

  private lobbyScreen: 'title' | 'load' | 'new' | 'join' = 'title';
  private lobbyMode: 'host' | 'join' | 'solo' = 'solo';
  private selectedSaveSlot: 0 | 1 | 2 = 0;
  private confirmDeleteSlot: 0 | 1 | 2 | null = null;
  private playerName = '';
  private selectedAvatar = 'Boy';
  private joinCodeInput = '';
  private lobbyBusy = false;
  private lobbyError = '';

  private activeModal: ActiveModal = null;
  private activeChestKey: string | null = null;
  private activeArtisanKind: ArtisanKind = 'furnace';
  private boardTab: BoardTab = 'quests';
  private blacksmithTab: BlacksmithTab = 'tools';
  private coupleTab: CoupleTab = 'letters';
  private bundleTab: BundleRoomId = 'farm_bundle';
  private selectedPetDraft: PetKind | null = null;
  private selectedCalDay: number | null = null;
  private selectedGrangeSlot: number | null = null;
  private shopTab: 'buy' | 'sell' = 'buy';
  private swapFromSlot: number | null = null;
  private testSfxIdx = 0;

  private festivalSession: FestivalSession | null = null;
  private fishingSession: FishingSession | null = null;
  private dialogue: DialoguePayload | null = null;
  private netStatus = '';
  private partnerConnected = false;
  private roomCode = '';

  private mobileMenuOpen = false;
  private mobileEmotesOpen = false;
  private chatOpen = false;
  private chatUnread = 0;
  private minimapOpen = false;
  private minimapTimer: number | null = null;
  private touchLayout: TouchLayoutConfig;
  private touchControlMode: 'joystick' | 'dpad' = 'joystick';
  private layoutEditorOpen = false;
  private layoutEditorSelected: TouchControlKey = 'move';
  private layoutDraft: TouchLayoutConfig | null = null;
  private itemTagVisible = false;
  private itemTagTimer: number | null = null;

  private loadingHidden = false;
  private loadingShownAt = performance.now();
  private loadingPct = 10;
  private loadingTipIdx = Math.floor(Math.random() * LOADING_TIPS.length);
  private loadingTipTimer: number | null = null;

  private tvChannel: 1 | 2 | 3 | 4 = 1;
  private storyTab: 'chapter' | 'rating' | 'berries' = 'chapter';
  private activeCutsceneId: string | null = null;
  private cutsceneStepIdx = 0;
  private cutsceneReply: { speaker: string; face: string; text: string } | null = null;
  private cutsceneChoiceNote: string | undefined = undefined;
  private sumoSession: {
    running: boolean;
    finished: boolean;
    won: boolean;
    pos: number; // -100 (lose) .. +100 (win)
    timer: number | null;
    animalId?: string;
    chickenName: string;
    hearts: number;
  } | null = null;
  private selectedSpriteGiftSlot: number | null = null;
  private selectedSumoChickenId: string | null = null;

  private toastEl!: HTMLDivElement;
  private toastTimer: number | null = null;
  private hudLayer!: HTMLDivElement;
  private chatLayer!: HTMLDivElement;
  private minimapLayer!: HTMLDivElement;
  private modalLayer!: HTMLDivElement;
  private cutsceneLayer!: HTMLDivElement;
  private fishingLayer!: HTMLDivElement;
  private lobbyLayer!: HTMLDivElement;
  private dialogueLayer!: HTMLDivElement;
  private layoutEditorLayer!: HTMLDivElement;
  private curtainLayer!: HTMLDivElement;
  private loadingLayer!: HTMLDivElement;
  private cameraFlashEl!: HTMLDivElement;

  constructor(root: HTMLElement, controller: GameController, sceneGetter: () => VillageScene | null) {
    this.root = root;
    this.controller = controller;
    this.sceneGetter = sceneGetter;
    this.touchLayout = loadTouchLayout();
    this.touchControlMode = this.touchLayout.mode;

    try {
      this.playerName = localStorage.getItem('our_village_name') || '';
      const savedAv = localStorage.getItem('our_village_avatar') || 'Boy';
      const starterAv = AVATARS.find((a) => a.id === savedAv && !a.unlockId);
      this.selectedAvatar = starterAv ? starterAv.id : 'Boy';
    } catch {
      // ignore
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam) {
        this.lobbyScreen = 'join';
        this.lobbyMode = 'join';
        this.joinCodeInput = roomParam.toUpperCase();
      }
    } catch {
      // ignore
    }

    this.root.innerHTML = `
      <div id="ov-hud"></div>
      <div id="ov-minimap"></div>
      <div id="ov-chat"></div>
      <div id="ov-touch" class="touch-controls mode-${this.touchControlMode}">
        <div id="ov-move-pad" class="touch-item touch-move-pad">
          <div class="joystick-zone" id="ov-joystick" aria-label="Joystick">
            <div class="joystick-knob" id="ov-joystick-knob"></div>
          </div>
          <div class="dpad">
            <div></div><button class="touch-btn" data-dir="up">▲</button><div></div>
            <button class="touch-btn" data-dir="left">◀</button><div></div><button class="touch-btn" data-dir="right">▶</button>
            <div></div><button class="touch-btn" data-dir="down">▼</button><div></div>
          </div>
        </div>
        <div class="action-pad">
          <button class="touch-btn touch-item act-mini" id="ov-touch-emote" title="Emote &amp; Aksi Pasangan">😊</button>
          <button class="touch-btn touch-item act-circle" id="ov-touch-act">Aksi</button>
          <button class="touch-btn touch-item act-circle primary" id="ov-touch-use" title="Ketuk untuk pakai, tahan 0.5 detik untuk Charge AoE!">Pakai</button>
        </div>
      </div>
      <div id="ov-dialogue"></div>
      <div id="ov-modal"></div>
      <div id="ov-fishing"></div>
      <div id="ov-lobby"></div>
      <div id="ov-layout-editor"></div>
      <div id="ov-cutscene"></div>
      <div id="ov-curtain"></div>
      <div id="ov-loading"></div>
      <div id="ov-camera-flash" class="camera-flash"></div>
      <div id="ov-toast" class="cozy-pill toast-box"></div>
    `;

    this.hudLayer = this.root.querySelector('#ov-hud') as HTMLDivElement;
    this.minimapLayer = this.root.querySelector('#ov-minimap') as HTMLDivElement;
    this.chatLayer = this.root.querySelector('#ov-chat') as HTMLDivElement;
    this.dialogueLayer = this.root.querySelector('#ov-dialogue') as HTMLDivElement;
    this.modalLayer = this.root.querySelector('#ov-modal') as HTMLDivElement;
    this.cutsceneLayer = this.root.querySelector('#ov-cutscene') as HTMLDivElement;
    this.fishingLayer = this.root.querySelector('#ov-fishing') as HTMLDivElement;
    this.lobbyLayer = this.root.querySelector('#ov-lobby') as HTMLDivElement;
    this.layoutEditorLayer = this.root.querySelector('#ov-layout-editor') as HTMLDivElement;
    this.curtainLayer = this.root.querySelector('#ov-curtain') as HTMLDivElement;
    this.loadingLayer = this.root.querySelector('#ov-loading') as HTMLDivElement;
    this.cameraFlashEl = this.root.querySelector('#ov-camera-flash') as HTMLDivElement;
    this.toastEl = this.root.querySelector('#ov-toast') as HTMLDivElement;

    this.bindTouchControls();
    this.applyTouchLayout();
    this.bindGlobalShortcuts();
    audio.onStateChange(() => this.updateAudioStatusUI());
    this.renderLobby();
    this.renderLoadingScreen();
    this.sceneGetter()?.setLoadProgressCallback((pct, ready) => this.updateLoadProgress(pct, ready));
  }

  // ---------- v6 Animated Loading Screen & Transition Curtain ----------
  private renderLoadingScreen() {
    if (this.loadingHidden) return;
    const tip = LOADING_TIPS[this.loadingTipIdx % LOADING_TIPS.length];
    this.loadingLayer.innerHTML = `
      <div class="loading-screen pointer-auto" id="ov-load-wrap">
        <div class="loading-stars"></div>
        <div class="loading-card">
          <div class="loading-walk-track">
            <div class="loading-walker" id="ov-load-walker" style="left:${Math.max(4, Math.min(92, this.loadingPct))}%">
              <img class="pixel-img" src="${resolveIcon('assets/chars/Boy_face.png')}" alt="" />
              <img class="pixel-img walker-pet" src="${resolveIcon('assets/animals/cat_face.png')}" alt="" />
            </div>
          </div>
          <div class="loading-brand">🌸 Our Village</div>
          <div class="loading-sub">Menyiapkan kebun, warga desa &amp; Pulau Kenangan...</div>
          <div class="loading-bar-track">
            <div class="loading-bar-fill" id="ov-load-fill" style="width:${this.loadingPct}%"></div>
          </div>
          <div class="loading-pct" id="ov-load-pct">${this.loadingPct}%</div>
          <div class="loading-tip" id="ov-load-tip">${this.escapeHtml(tip)}</div>
        </div>
      </div>
    `;
    if (this.loadingTipTimer !== null) window.clearInterval(this.loadingTipTimer);
    this.loadingTipTimer = window.setInterval(() => {
      this.loadingTipIdx = (this.loadingTipIdx + 1) % LOADING_TIPS.length;
      const tipEl = this.loadingLayer.querySelector('#ov-load-tip');
      if (tipEl) tipEl.textContent = LOADING_TIPS[this.loadingTipIdx];
    }, 2600);
  }

  public updateLoadProgress(pct: number, ready: boolean) {
    if (this.loadingHidden) return;
    this.loadingPct = Math.max(this.loadingPct, Math.min(100, Math.round(pct)));
    const fill = this.loadingLayer.querySelector('#ov-load-fill') as HTMLElement | null;
    const pctEl = this.loadingLayer.querySelector('#ov-load-pct') as HTMLElement | null;
    const walker = this.loadingLayer.querySelector('#ov-load-walker') as HTMLElement | null;
    if (fill) fill.style.width = `${this.loadingPct}%`;
    if (pctEl) pctEl.textContent = ready ? '100% — Siap!' : `${this.loadingPct}%`;
    if (walker) walker.style.left = `${Math.max(4, Math.min(92, this.loadingPct))}%`;

    if (ready) {
      const elapsed = performance.now() - this.loadingShownAt;
      const wait = Math.max(0, 420 - elapsed);
      window.setTimeout(() => {
        if (this.loadingHidden) return;
        this.loadingHidden = true;
        if (this.loadingTipTimer !== null) {
          window.clearInterval(this.loadingTipTimer);
          this.loadingTipTimer = null;
        }
        const wrap = this.loadingLayer.querySelector('#ov-load-wrap');
        if (wrap) wrap.classList.add('fade-out');
        window.setTimeout(() => {
          this.loadingLayer.innerHTML = '';
        }, 360);
      }, wait);
    }
  }

  public playTransitionCurtain(label: string) {
    this.curtainLayer.innerHTML = `
      <div class="scene-curtain show">
        <div class="scene-curtain-badge">
          <img class="pixel-img" src="${resolveIcon('assets/animals/cat_face.png')}" alt="" />
          <span>${this.escapeHtml(label)}</span>
        </div>
      </div>
    `;
    window.setTimeout(() => {
      const c = this.curtainLayer.querySelector('.scene-curtain');
      if (c) c.classList.add('leave');
      window.setTimeout(() => {
        this.curtainLayer.innerHTML = '';
      }, 320);
    }, 460);
  }

  private triggerCameraFlash() {
    this.cameraFlashEl.classList.remove('flash');
    void this.cameraFlashEl.offsetWidth;
    this.cameraFlashEl.classList.add('flash');
    audio.playSfx('catch', 0.65);
  }

  private captureAndSavePolaroid(customCaption?: string) {
    const world = this.controller.world;
    const me = this.controller.getLocalPlayer();
    const scene = this.sceneGetter();
    if (!world || !me || !scene) return;
    this.triggerCameraFlash();
    const dataUrl = scene.capturePolaroidSnapshot();
    if (!dataUrl) {
      this.showToast('Gagal mengambil foto layar. Coba lagi ya 📸');
      return;
    }
    const partner = this.controller.getPartner();
    const locName = mapDisplayName(me.map);
    const caption =
      (customCaption || '').trim() ||
      (partner && partner.map === me.map
        ? `Momen manis bersama ${partner.name} di ${locName} 💕`
        : `Kenangan indah di ${locName} • ${world.season}`);
    const photo: PolaroidPhoto = {
      id: `pol_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      dataUrl,
      caption,
      day: world.day,
      season: world.season,
      map: me.map,
    };
    this.controller.requestSavePolaroid(photo);
  }

  private updateAudioStatusUI() {
    if (!this.controller.active) return;
    const st = audio.getStatus();
    const muteBtn = this.hudLayer.querySelector('#ov-btn-mute');
    if (muteBtn) {
      muteBtn.textContent = st.muted ? '🔇' : st.playingBgm ? '🔊 ♪' : '🔊';
    }
    const muteBtnM = this.hudLayer.querySelector('#ov-btn-mute-m');
    if (muteBtnM) {
      muteBtnM.textContent = st.muted ? '🔇 Suara: Mati' : st.playingBgm ? '🔊 Suara: ♪ Aktif' : '🔊 Suara: Aktif';
    }
    const badge = this.modalLayer.querySelector('#ov-audio-status');
    if (badge) {
      const world = this.controller.world;
      badge.className = `mini-pill ${st.muted ? '' : st.error ? 'pink' : st.playingBgm ? 'green' : 'amber'}`;
      badge.textContent = st.muted
        ? '🔇 Suara Dibisukan'
        : st.error
          ? `⚠️ ${st.error}`
          : st.loadingBgm
            ? '⏳ Memuat musik...'
            : st.playingBgm
              ? `▶ ${st.trackLabel}${world?.weather === 'hujan' ? ' + 🌧️' : ''}`
              : `♪ ${st.trackLabel}`;
    }
  }

  private saveTouchLayout(cfg: TouchLayoutConfig) {
    this.touchLayout = cfg;
    this.touchControlMode = cfg.mode;
    try {
      localStorage.setItem(TOUCH_LAYOUT_KEY, JSON.stringify(cfg));
      localStorage.setItem('our_village_touch_mode', cfg.mode);
    } catch {
      // ignore
    }
    this.applyTouchLayout();
  }

  private setTouchControlMode(mode: 'joystick' | 'dpad') {
    this.saveTouchLayout({ ...this.touchLayout, mode });
    this.sceneGetter()?.setVirtualVector(0, 0);
  }

  private applyTouchLayout() {
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement | null;
    if (!touchRoot) return;
    const cfg = this.touchLayout;
    touchRoot.classList.toggle('mode-joystick', cfg.mode === 'joystick');
    touchRoot.classList.toggle('mode-dpad', cfg.mode === 'dpad');
    touchRoot.classList.toggle('is-custom', cfg.customized);
    touchRoot.style.setProperty('--touch-opacity', String(cfg.opacity));

    const mapEls: [TouchControlKey, HTMLElement | null][] = [
      ['move', this.root.querySelector('#ov-move-pad') as HTMLElement | null],
      ['use', this.root.querySelector('#ov-touch-use') as HTMLElement | null],
      ['act', this.root.querySelector('#ov-touch-act') as HTMLElement | null],
      ['emote', this.root.querySelector('#ov-touch-emote') as HTMLElement | null],
    ];
    for (const [key, el] of mapEls) {
      if (!el) continue;
      if (cfg.customized) {
        const slot = cfg[key];
        el.style.left = `${slot.x}%`;
        el.style.top = `${slot.y}%`;
        el.style.transform = `translate(-50%, -50%) scale(${slot.scale})`;
      } else {
        el.style.left = '';
        el.style.top = '';
        el.style.transform = cfg[key].scale !== 1 ? `scale(${cfg[key].scale})` : '';
      }
    }
  }

  public openLayoutEditor() {
    this.layoutDraft = JSON.parse(JSON.stringify(this.touchLayout)) as TouchLayoutConfig;
    this.layoutEditorOpen = true;
    this.layoutEditorSelected = 'move';
    this.mobileMenuOpen = false;
    this.mobileEmotesOpen = false;
    if (this.activeModal === 'menu') {
      this.activeModal = null;
      this.modalLayer.innerHTML = '';
    }
    this.root.classList.add('editing-touch-layout');
    if (this.controller.active) this.renderHud();
    this.renderLayoutEditor();
    this.syncInputLock();
  }

  private closeLayoutEditor(save: boolean) {
    if (save && this.layoutDraft) {
      this.saveTouchLayout(this.layoutDraft);
      audio.playSfx('ui_ok');
      this.showToast('🎛️ Tata letak tombol layar tersimpan!');
    }
    this.layoutEditorOpen = false;
    this.layoutDraft = null;
    this.root.classList.remove('editing-touch-layout');
    this.layoutEditorLayer.innerHTML = '';
    this.syncInputLock();
  }

  private renderLayoutEditor() {
    if (!this.layoutEditorOpen || !this.layoutDraft) {
      this.layoutEditorLayer.innerHTML = '';
      return;
    }
    const d = this.layoutDraft;
    const selKey = this.layoutEditorSelected;
    const selSlot = d[selKey];
    const labels: Record<TouchControlKey, string> = {
      move: d.mode === 'joystick' ? '🕹️ Joystick' : '✚ D-Pad',
      use: '💖 Pakai / Charge',
      act: '✨ Aksi (E)',
      emote: '😊 Emote',
    };

    const renderHandle = (key: TouchControlKey, innerHtml: string, cls: string) => {
      const s = d[key];
      const active = selKey === key ? 'selected' : '';
      return `
        <div class="le-handle ${cls} ${active}" data-le-key="${key}"
          style="left:${s.x}%;top:${s.y}%;transform:translate(-50%,-50%) scale(${s.scale});opacity:${d.opacity};">
          ${innerHtml}
          <span class="le-tag">${labels[key]}</span>
        </div>
      `;
    };

    const moveInner =
      d.mode === 'joystick'
        ? `<div class="joystick-zone" style="pointer-events:none;"><div class="joystick-knob"></div></div>`
        : `<div class="dpad" style="pointer-events:none;">
            <div></div><div class="touch-btn">▲</div><div></div>
            <div class="touch-btn">◀</div><div></div><div class="touch-btn">▶</div>
            <div></div><div class="touch-btn">▼</div><div></div>
           </div>`;

    this.layoutEditorLayer.innerHTML = `
      <div class="layout-editor-backdrop pointer-auto" id="ov-le-stage">
        <div class="cozy-panel layout-editor-bar">
          <div class="le-top-row">
            <span class="le-title">🎛️ Atur Tombol Layar</span>
            <span class="mini-pill amber">Seret tombol untuk memindahkan</span>
            <div style="margin-left:auto;display:flex;gap:5px;">
              <button id="ov-le-cancel" class="cozy-btn sm">Batal</button>
              <button id="ov-le-save" class="cozy-btn sm green">💾 Simpan</button>
            </div>
          </div>

          <div class="le-controls-row">
            <div class="le-seg">
              <button type="button" class="cozy-btn sm ${d.mode === 'joystick' ? 'primary' : ''}" id="ov-le-joy">🕹️ Joystick</button>
              <button type="button" class="cozy-btn sm ${d.mode === 'dpad' ? 'primary' : ''}" id="ov-le-dpad">✚ D-Pad</button>
            </div>

            <div class="le-sliders">
              <label class="le-slider">
                <span>📐 Ukuran (${labels[selKey]}): <b id="ov-le-scale-val">${Math.round(selSlot.scale * 100)}%</b></span>
                <input id="ov-le-scale" class="cozy-range" type="range" min="70" max="140" value="${Math.round(selSlot.scale * 100)}" />
              </label>
              <label class="le-slider">
                <span>👁️ Opasitas: <b id="ov-le-op-val">${Math.round(d.opacity * 100)}%</b></span>
                <input id="ov-le-op" class="cozy-range" type="range" min="35" max="100" value="${Math.round(d.opacity * 100)}" />
              </label>
            </div>
          </div>

          <div class="le-presets-row">
            <span style="font-size:11px;font-weight:700;color:var(--ink-muted);">Preset:</span>
            <button type="button" class="cozy-btn sm" data-le-preset="default">✨ Nyaman</button>
            <button type="button" class="cozy-btn sm" data-le-preset="big">👍 Jempol Besar</button>
            <button type="button" class="cozy-btn sm" data-le-preset="lefty">🤚 Mode Kidal</button>
            <button type="button" class="cozy-btn sm" id="ov-le-reset">↺ Reset</button>
          </div>
        </div>

        ${renderHandle('move', moveInner, 'le-move')}
        ${renderHandle('emote', `<div class="touch-btn act-mini" style="pointer-events:none;">😊</div>`, 'le-btn')}
        ${renderHandle('act', `<div class="touch-btn act-circle" style="pointer-events:none;width:48px;height:48px;">Aksi</div>`, 'le-btn')}
        ${renderHandle('use', `<div class="touch-btn act-circle primary" style="pointer-events:none;width:56px;height:56px;">Pakai</div>`, 'le-btn')}
      </div>
    `;

    // Bind toolbar buttons
    this.layoutEditorLayer.querySelector('#ov-le-cancel')?.addEventListener('click', () => this.closeLayoutEditor(false));
    this.layoutEditorLayer.querySelector('#ov-le-save')?.addEventListener('click', () => this.closeLayoutEditor(true));
    this.layoutEditorLayer.querySelector('#ov-le-joy')?.addEventListener('click', () => {
      if (!this.layoutDraft) return;
      this.layoutDraft.mode = 'joystick';
      this.renderLayoutEditor();
    });
    this.layoutEditorLayer.querySelector('#ov-le-dpad')?.addEventListener('click', () => {
      if (!this.layoutDraft) return;
      this.layoutDraft.mode = 'dpad';
      this.renderLayoutEditor();
    });
    this.layoutEditorLayer.querySelectorAll<HTMLButtonElement>('[data-le-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!this.layoutDraft) return;
        const p = b.dataset.lePreset as 'default' | 'big' | 'lefty';
        this.layoutDraft = createTouchPreset(p, this.layoutDraft.mode);
        audio.playSfx('slot');
        this.renderLayoutEditor();
      });
    });
    this.layoutEditorLayer.querySelector('#ov-le-reset')?.addEventListener('click', () => {
      this.layoutDraft = createDefaultTouchLayout('joystick');
      audio.playSfx('slot');
      this.renderLayoutEditor();
    });

    const scaleIn = this.layoutEditorLayer.querySelector('#ov-le-scale') as HTMLInputElement | null;
    const scaleVal = this.layoutEditorLayer.querySelector('#ov-le-scale-val');
    scaleIn?.addEventListener('input', () => {
      if (!this.layoutDraft) return;
      const pct = Number(scaleIn.value);
      this.layoutDraft[this.layoutEditorSelected].scale = pct / 100;
      this.layoutDraft.customized = true;
      if (scaleVal) scaleVal.textContent = `${pct}%`;
      const h = this.layoutEditorLayer.querySelector(`[data-le-key="${this.layoutEditorSelected}"]`) as HTMLElement | null;
      if (h) h.style.transform = `translate(-50%,-50%) scale(${pct / 100})`;
    });

    const opIn = this.layoutEditorLayer.querySelector('#ov-le-op') as HTMLInputElement | null;
    const opVal = this.layoutEditorLayer.querySelector('#ov-le-op-val');
    opIn?.addEventListener('input', () => {
      if (!this.layoutDraft) return;
      const pct = Number(opIn.value);
      this.layoutDraft.opacity = pct / 100;
      if (opVal) opVal.textContent = `${pct}%`;
      this.layoutEditorLayer.querySelectorAll<HTMLElement>('.le-handle').forEach((h) => {
        h.style.opacity = String(pct / 100);
      });
    });

    // Live Drag & Drop for every handle!
    this.layoutEditorLayer.querySelectorAll<HTMLElement>('.le-handle').forEach((handle) => {
      const key = handle.dataset.leKey as TouchControlKey;
      let draggingId: number | null = null;
      let moved = false;

      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        draggingId = e.pointerId;
        moved = false;
        try {
          handle.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (this.layoutEditorSelected !== key) {
          this.layoutEditorSelected = key;
          this.layoutEditorLayer.querySelectorAll('.le-handle').forEach((el) => el.classList.remove('selected'));
          handle.classList.add('selected');
          const curScale = Math.round((this.layoutDraft?.[key].scale || 1) * 100);
          if (scaleIn) scaleIn.value = String(curScale);
          if (scaleVal) scaleVal.textContent = `${curScale}%`;
          const lblSpan = scaleIn?.parentElement?.querySelector('span');
          if (lblSpan && this.layoutDraft) {
            const lbl = key === 'move' ? (this.layoutDraft.mode === 'joystick' ? '🕹️ Joystick' : '✚ D-Pad') : labels[key];
            lblSpan.innerHTML = `📐 Ukuran (${lbl}): <b id="ov-le-scale-val">${curScale}%</b>`;
          }
        }
      });

      handle.addEventListener('pointermove', (e) => {
        if (draggingId !== e.pointerId || !this.layoutDraft) return;
        e.preventDefault();
        moved = true;
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        const nx = Math.max(6, Math.min(94, Math.round((e.clientX / w) * 1000) / 10));
        const ny = Math.max(22, Math.min(92, Math.round((e.clientY / h) * 1000) / 10));
        this.layoutDraft[key].x = nx;
        this.layoutDraft[key].y = ny;
        this.layoutDraft.customized = true;
        handle.style.left = `${nx}%`;
        handle.style.top = `${ny}%`;
      });

      const stopDrag = (e: PointerEvent) => {
        if (draggingId !== e.pointerId) return;
        draggingId = null;
        if (moved) audio.playSfx('slot', 0.45);
      };
      handle.addEventListener('pointerup', stopDrag);
      handle.addEventListener('pointercancel', stopDrag);
    });
  }

  private bindTouchControls() {
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement;
    touchRoot.style.display = 'none';

    // Smooth analog virtual joystick
    const joyZone = this.root.querySelector('#ov-joystick') as HTMLElement | null;
    const joyKnob = this.root.querySelector('#ov-joystick-knob') as HTMLElement | null;
    if (joyZone && joyKnob) {
      let activePointerId: number | null = null;
      const updateStick = (clientX: number, clientY: number) => {
        const rect = joyZone.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.34;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const nx = dist > 0.5 ? (dx / dist) * (clamped / maxR) : 0;
        const ny = dist > 0.5 ? (dy / dist) * (clamped / maxR) : 0;
        joyKnob.style.transform = `translate(${Math.round(nx * maxR)}px, ${Math.round(ny * maxR)}px)`;
        this.sceneGetter()?.setVirtualVector(nx, ny);
      };
      const resetStick = () => {
        activePointerId = null;
        joyZone.classList.remove('active');
        joyKnob.style.transform = 'translate(0px, 0px)';
        this.sceneGetter()?.setVirtualVector(0, 0);
      };
      joyZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        activePointerId = e.pointerId;
        joyZone.classList.add('active');
        try {
          joyZone.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateStick(e.clientX, e.clientY);
      });
      joyZone.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });
      joyZone.addEventListener('pointerup', (e) => {
        if (activePointerId === e.pointerId) resetStick();
      });
      joyZone.addEventListener('pointercancel', (e) => {
        if (activePointerId === e.pointerId) resetStick();
      });
    }

    // Classic D-pad buttons
    touchRoot.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      const dir = btn.dataset.dir as Direction;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        this.sceneGetter()?.setVirtualDir(dir, true);
      });
      const stop = () => this.sceneGetter()?.setVirtualDir(dir, false);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointerleave', stop);
      btn.addEventListener('pointercancel', stop);
    });

    // Pakai button supports Tap = Normal Use, Hold >= 0.42s = Charged AoE!
    const useBtn = this.root.querySelector('#ov-touch-use') as HTMLButtonElement;
    let useHolding = false;
    useBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      useHolding = true;
      useBtn.classList.add('holding');
      try {
        useBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.sceneGetter()?.setChargeHolding(true);
    });
    const endUseHold = () => {
      if (!useHolding) return;
      useHolding = false;
      useBtn.classList.remove('holding');
      this.sceneGetter()?.setChargeHolding(false);
    };
    useBtn.addEventListener('pointerup', endUseHold);
    useBtn.addEventListener('pointercancel', endUseHold);

    const actBtn = this.root.querySelector('#ov-touch-act') as HTMLButtonElement;
    actBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      this.sceneGetter()?.triggerInteract();
    });
    const emoteToggleBtn = this.root.querySelector('#ov-touch-emote') as HTMLButtonElement;
    emoteToggleBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      audio.unlock();
      this.mobileEmotesOpen = !this.mobileEmotesOpen;
      if (this.mobileEmotesOpen) this.mobileMenuOpen = false;
      this.renderHud();
    });

    document.addEventListener('pointerdown', (e) => {
      if (!this.mobileMenuOpen && !this.mobileEmotesOpen) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('.hud-mobile-actions') ||
        target.closest('.emote-strip') ||
        target.closest('.hotbar') ||
        target.closest('#ov-touch-emote')
      ) {
        return;
      }
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
      this.renderHud();
    });
  }

  private bindGlobalShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (!this.controller.active) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.code === 'Escape' && this.chatOpen) {
          this.chatOpen = false;
          this.renderChatOverlay();
          this.syncInputLock();
        }
        return;
      }

      if (this.fishingSession) {
        if (e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          this.fishingSession.holding = true;
        } else if (e.code === 'Escape') {
          this.stopFishing();
          this.showToast('Memancing dibatalkan.');
        }
        return;
      }

      if (this.activeCutsceneId) {
        if (e.code === 'Escape') {
          this.closeStoryCutscene();
        } else if (e.code === 'Space' || e.code === 'Enter') {
          const nextBtn = this.cutsceneLayer.querySelector('#ov-cs-next') as HTMLButtonElement | null;
          if (nextBtn) {
            e.preventDefault();
            nextBtn.click();
          }
        }
        return;
      }

      if (this.activeModal === 'chicken_sumo' && this.sumoSession?.running && e.code === 'Space') {
        e.preventDefault();
        this.cheerChickenSumo();
        return;
      }

      if (e.code === 'Escape') {
        if (this.layoutEditorOpen) {
          this.closeLayoutEditor(false);
          return;
        }
        if (this.dialogue) {
          this.dialogue = null;
          this.renderDialogue();
          this.syncInputLock();
          return;
        }
        if (this.activeModal && this.activeModal !== 'summary') {
          this.openModal(null);
          return;
        }
        if (this.chatOpen) {
          this.chatOpen = false;
          this.renderChatOverlay();
          this.syncInputLock();
          return;
        }
      }

      if (this.activeModal || this.dialogue || this.layoutEditorOpen) return;

      if (e.key >= '1' && e.key <= '9') {
        this.controller.selectSlot(Number(e.key) - 1);
      } else if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        this.openModal('inventory');
      } else if (e.code === 'KeyK') {
        this.openModal('craft');
      } else if (e.code === 'KeyL') {
        this.openModal('couple');
      } else if (e.code === 'KeyJ') {
        this.openModal('story');
      } else if (e.code === 'KeyH') {
        const w = this.controller.world;
        const me = this.controller.getLocalPlayer();
        if (w?.horse?.owned) {
          if (me?.ridingHorse) this.controller.toggleRideHorse();
          else this.controller.whistleHorse();
        }
      } else if (e.code === 'KeyQ') {
        this.boardTab = 'quests';
        this.openModal('board');
      } else if (e.code === 'KeyC') {
        this.boardTab = 'calendar';
        this.openModal('board');
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.toggleChat();
      } else if (e.code === 'KeyN') {
        this.toggleMinimap();
      } else if (e.code === 'KeyM') {
        audio.toggleMute();
        this.renderHud();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.fishingSession && (e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'KeyD')) {
        this.fishingSession.holding = false;
      }
    });
  }

  public onChatMessage(msg: ChatMessage) {
    if (!this.chatOpen && msg.senderId !== this.controller.localPlayerId) {
      this.chatUnread = Math.min(9, this.chatUnread + 1);
      if (this.controller.active) this.renderHud();
    }
    if (this.chatOpen) {
      this.renderChatOverlay();
    }
  }

  private toggleChat() {
    this.chatOpen = !this.chatOpen;
    if (this.chatOpen) {
      this.chatUnread = 0;
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
    }
    this.renderChatOverlay();
    this.renderHud();
  }

  private renderChatOverlay() {
    if (!this.chatOpen || !this.controller.active) {
      this.chatLayer.innerHTML = '';
      return;
    }
    const msgs = this.controller.chatMessages.slice(-12);
    this.chatLayer.innerHTML = `
      <div class="cozy-panel chat-panel pointer-auto">
        <div class="chat-head">
          <span>💬 Obrolan Desa</span>
          <button id="ov-chat-close" class="cozy-btn sm" style="padding:1px 6px;font-size:11px;">✕</button>
        </div>
        <div class="chat-log" id="ov-chat-log">
          ${
            msgs.length === 0
              ? `<div style="color:var(--ink-muted);text-align:center;padding:8px 0;">Kirim pesan cepat atau ketik obrolan ke pasanganmu 💕</div>`
              : msgs
                  .map(
                    (m) => `
                  <div class="chat-msg">
                    <b>${this.escapeHtml(m.senderName)}:</b> ${this.escapeHtml(m.text)}
                  </div>`
                  )
                  .join('')
          }
        </div>
        <div class="chat-presets">
          ${QUICK_CHAT_PRESETS.map(
            (q) => `<button type="button" class="chat-chip" data-qchat="${this.escapeHtml(q)}">${this.escapeHtml(q)}</button>`
          ).join('')}
        </div>
        <form class="chat-form" id="ov-chat-form">
          <input id="ov-chat-in" class="cozy-input" maxlength="80" placeholder="Ketik pesan..." autocomplete="off" />
          <button type="submit" class="cozy-btn sm primary">Kirim</button>
        </form>
      </div>
    `;
    const log = this.chatLayer.querySelector('#ov-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
    this.chatLayer.querySelector('#ov-chat-close')?.addEventListener('click', () => {
      this.chatOpen = false;
      this.renderChatOverlay();
      this.renderHud();
    });
    this.chatLayer.querySelectorAll<HTMLButtonElement>('[data-qchat]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.sendChat(b.dataset.qchat!);
      });
    });
    this.chatLayer.querySelector('#ov-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.chatLayer.querySelector('#ov-chat-in') as HTMLInputElement | null;
      if (inp && inp.value.trim()) {
        this.controller.sendChat(inp.value);
        inp.value = '';
      }
    });
  }

  private toggleMinimap() {
    this.minimapOpen = !this.minimapOpen;
    this.mobileMenuOpen = false;
    this.renderMinimap();
    this.renderHud();
  }

  private stopMinimapTimer() {
    if (this.minimapTimer !== null) {
      window.clearInterval(this.minimapTimer);
      this.minimapTimer = null;
    }
  }

  private renderMinimap() {
    this.stopMinimapTimer();
    if (!this.minimapOpen || !this.controller.active || !this.controller.world) {
      this.minimapLayer.innerHTML = '';
      return;
    }
    const me = this.controller.getLocalPlayer();
    const mapLabel = me ? getMapTitle(me.map, this.controller.world) : 'Peta';
    this.minimapLayer.innerHTML = `
      <div class="cozy-panel minimap-box pointer-auto">
        <div class="minimap-head">
          <span id="ov-mm-title">🗺️ ${this.escapeHtml(mapLabel)}</span>
          <button id="ov-mm-close" class="cozy-btn sm" style="padding:0 5px;font-size:10px;">✕</button>
        </div>
        <canvas id="ov-mm-canvas" class="minimap-canvas" width="136" height="98"></canvas>
        <div class="minimap-legend">
          <span>🔵 Kamu</span><span>🩷 Pasangan</span><span>🟡 Warga</span>
        </div>
      </div>
    `;
    this.minimapLayer.querySelector('#ov-mm-close')?.addEventListener('click', () => {
      this.minimapOpen = false;
      this.renderMinimap();
      this.renderHud();
    });
    this.drawMinimapCanvas();
    this.minimapTimer = window.setInterval(() => this.drawMinimapCanvas(), 140);
  }

  private drawMinimapCanvas() {
    const canvas = this.minimapLayer.querySelector('#ov-mm-canvas') as HTMLCanvasElement | null;
    const world = this.controller.world;
    const me = this.controller.getLocalPlayer();
    if (!canvas || !world || !me) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const titleEl = this.minimapLayer.querySelector('#ov-mm-title');
    if (titleEl) titleEl.textContent = `🗺️ ${getMapTitle(me.map, world)}`;

    const def = getMapDef(me.map, world);
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = me.map === 'mine' ? '#1c1724' : me.map === 'house' ? '#2c1f1a' : '#2d4d2c';
    ctx.fillRect(0, 0, w, h);

    const sx = w / def.width;
    const sy = h / def.height;

    for (let y = 0; y < def.height; y++) {
      for (let x = 0; x < def.width; x++) {
        if (def.onsen?.[y]?.[x]) {
          ctx.fillStyle = '#5eead4';
        } else if (def.water[y]?.[x]) {
          ctx.fillStyle = '#38bdf8';
        } else if (def.solid[y]?.[x]) {
          ctx.fillStyle = me.map === 'mine' ? '#4b3f5e' : '#3a5735';
        } else if (def.tillable[y]?.[x]) {
          ctx.fillStyle = me.map === 'greenhouse' ? '#6da863' : '#659b57';
        } else {
          ctx.fillStyle = me.map === 'mine' ? '#2d2638' : me.map === 'beach' ? '#e7cf96' : '#c9aa76';
        }
        ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }

    // Portals (bright cyan markers)
    ctx.fillStyle = '#67e8f9';
    for (const pt of def.portals) {
      ctx.fillRect(pt.tx * sx, pt.ty * sy, Math.max(3, sx), Math.max(3, sy));
    }

    // Mine monsters (red dots)
    if (me.map === 'mine') {
      ctx.fillStyle = '#ef4444';
      for (const m of world.mineMonsters || []) {
        ctx.beginPath();
        ctx.arc((m.x / TILE_SIZE) * sx, (m.y / TILE_SIZE) * sy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Live Villagers (gold dots)
    const scene = this.sceneGetter();
    if (scene) {
      ctx.fillStyle = '#fde047';
      for (const v of scene.getVillagerPositions()) {
        ctx.beginPath();
        ctx.arc((v.x / TILE_SIZE) * sx, (v.y / TILE_SIZE) * sy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Partner (pink dot)
    const partner = this.controller.getPartner();
    if (partner && partner.map === me.map) {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc((partner.x / TILE_SIZE) * sx, (partner.y / TILE_SIZE) * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local player (blue dot with white ring)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc((me.x / TILE_SIZE) * sx, (me.y / TILE_SIZE) * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc((me.x / TILE_SIZE) * sx, (me.y / TILE_SIZE) * sy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  private syncInputLock() {
    const busy =
      this.activeModal !== null ||
      this.dialogue !== null ||
      this.fishingSession !== null ||
      this.layoutEditorOpen ||
      this.activeCutsceneId !== null;
    const blocked = !this.controller.active || busy;
    this.controller.setModalOpen(busy);
    this.sceneGetter()?.setInputBlocked(blocked);
  }

  private stopChickenSumo() {
    if (this.sumoSession?.timer) {
      clearInterval(this.sumoSession.timer);
    }
    this.sumoSession = null;
  }

  public openStoryCutscene(cutsceneId: string) {
    if (!STORY_CUTSCENES[cutsceneId]) return;
    if (this.activeModal && this.activeModal !== 'summary') {
      this.activeModal = null;
      this.modalLayer.innerHTML = '';
    }
    this.activeCutsceneId = cutsceneId;
    this.cutsceneStepIdx = 0;
    this.cutsceneReply = null;
    this.cutsceneChoiceNote = undefined;
    audio.playSfx('emote', 0.65);
    this.renderStoryCutscene();
    this.syncInputLock();
  }

  private closeStoryCutscene() {
    const id = this.activeCutsceneId;
    const note = this.cutsceneChoiceNote;
    this.activeCutsceneId = null;
    this.cutsceneStepIdx = 0;
    this.cutsceneReply = null;
    this.cutsceneChoiceNote = undefined;
    this.cutsceneLayer.innerHTML = '';
    if (id) {
      this.controller.markCutsceneSeen(id, note);
    }
    this.syncInputLock();
  }

  private renderStoryCutscene() {
    if (!this.activeCutsceneId) {
      this.cutsceneLayer.innerHTML = '';
      return;
    }
    const def = STORY_CUTSCENES[this.activeCutsceneId];
    if (!def) {
      this.closeStoryCutscene();
      return;
    }
    const step = def.steps[this.cutsceneStepIdx];
    if (!step) {
      this.closeStoryCutscene();
      return;
    }
    const isLastStep = this.cutsceneStepIdx >= def.steps.length - 1;
    const showingReply = Boolean(this.cutsceneReply);
    const speaker = this.cutsceneReply ? this.cutsceneReply.speaker : step.speaker;
    const face = this.cutsceneReply ? this.cutsceneReply.face : step.face;
    const text = this.cutsceneReply ? this.cutsceneReply.text : step.text;
    const hasChoices = !showingReply && Array.isArray(step.choices) && step.choices.length > 0;
    const progressDots = def.steps
      .map((_, i) => `<span class="cs-dot ${i <= this.cutsceneStepIdx ? 'on' : ''}"></span>`)
      .join('');

    this.cutsceneLayer.innerHTML = `
      <div class="story-cutscene-backdrop mood-${def.mood} pointer-auto" id="ov-cs-wrap">
        <div class="story-cs-sparkles" aria-hidden="true"></div>
        <div class="story-cs-stage">
          <div class="story-cs-banner">
            <div>
              <div class="story-cs-kicker">${def.chapter === 0 ? '📜 PROLOG' : `📖 BAB ${def.chapter}`}</div>
              <div class="story-cs-title">${this.escapeHtml(def.title)}</div>
              <div class="story-cs-sub">${this.escapeHtml(def.subtitle)}</div>
            </div>
            <button class="cozy-btn sm" id="ov-cs-skip">Lewati ⏭</button>
          </div>

          <div class="story-cs-box">
            <div class="story-cs-portrait">
              ${face ? `<img class="pixel-img" src="${resolveIcon(face)}" alt="${this.escapeHtml(speaker)}" />` : '<span>📜</span>'}
            </div>
            <div class="story-cs-body">
              <div class="story-cs-speaker">
                ${this.escapeHtml(speaker)}
                ${!showingReply && step.role ? `<span class="story-cs-role">• ${this.escapeHtml(step.role)}</span>` : ''}
              </div>
              <div class="story-cs-text">${this.escapeHtml(text)}</div>
              ${
                hasChoices
                  ? `<div class="story-cs-choices">
                      ${step.choices!
                        .map(
                          (c, idx) =>
                            `<button class="cozy-btn story-choice-btn" data-cs-choice="${idx}">${this.escapeHtml(c.label)}</button>`
                        )
                        .join('')}
                    </div>`
                  : `<div class="story-cs-foot">
                      <div class="cs-dots">${progressDots}</div>
                      <button class="cozy-btn primary" id="ov-cs-next">
                        ${isLastStep ? '✨ Mulai / Lanjutkan' : 'Lanjut ▸'}
                      </button>
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.cutsceneLayer.querySelector('#ov-cs-skip')?.addEventListener('click', () => {
      audio.playSfx('ui_ok');
      this.closeStoryCutscene();
    });
    this.cutsceneLayer.querySelector('#ov-cs-next')?.addEventListener('click', () => {
      audio.playSfx('ui_ok');
      if (showingReply || isLastStep) {
        if (isLastStep) {
          this.closeStoryCutscene();
          return;
        }
        this.cutsceneReply = null;
        this.cutsceneStepIdx += 1;
        this.renderStoryCutscene();
      } else {
        this.cutsceneStepIdx += 1;
        this.renderStoryCutscene();
      }
    });
    this.cutsceneLayer.querySelectorAll<HTMLButtonElement>('[data-cs-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.csChoice);
        const choice = step.choices?.[idx];
        if (!choice) return;
        audio.playSfx('emote', 0.8);
        this.cutsceneReply = {
          speaker: choice.replySpeaker,
          face: choice.replyFace,
          text: choice.replyText,
        };
        if (choice.memoryNote) this.cutsceneChoiceNote = choice.memoryNote;
        this.renderStoryCutscene();
      });
    });
  }

  public showToast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 3200);
  }

  public showDialogue(payload: DialoguePayload) {
    if (this.mobileMenuOpen || this.mobileEmotesOpen) {
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
      this.renderHud();
    }
    this.dialogue = payload;
    this.renderDialogue();
    this.syncInputLock();
  }

  private flashItemTag() {
    this.itemTagVisible = true;
    const tag = this.hudLayer.querySelector('.active-item-tag');
    if (tag) tag.classList.add('mobile-flash');
    if (this.itemTagTimer !== null) window.clearTimeout(this.itemTagTimer);
    this.itemTagTimer = window.setTimeout(() => {
      this.itemTagVisible = false;
      this.itemTagTimer = null;
      const el = this.hudLayer.querySelector('.active-item-tag');
      if (el) el.classList.remove('mobile-flash');
    }, 1800);
  }

  private copyRoomInvite() {
    const code = this.roomCode;
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl).then(
        () => this.showToast(`Link undangan & kode ${code} disalin! Kirim ke pasanganmu 💌`),
        () => this.showToast(`Kode room: ${code} 💌`)
      );
    } else {
      this.showToast(`Kode room: ${code} 💌`);
    }
  }

  public setNetStatus(status: string, connected: boolean, roomCode: string) {
    this.netStatus = status;
    this.partnerConnected = connected;
    this.roomCode = roomCode;
    if (this.controller.active) this.renderHud();
  }

  private stopFestivalGame() {
    if (!this.festivalSession) return;
    if (this.festivalSession.tickTimer !== null) window.clearInterval(this.festivalSession.tickTimer);
    if (this.festivalSession.spawnTimer !== null) window.clearInterval(this.festivalSession.spawnTimer);
    this.festivalSession = null;
  }

  public openModal(modal: ActiveModal, opts?: ModalOpenOptions) {
    if (this.mobileMenuOpen || this.mobileEmotesOpen) {
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
      if (this.controller.active) this.renderHud();
    }
    if (modal !== 'festival') {
      this.stopFestivalGame();
    }
    if (modal !== 'chicken_sumo') {
      this.stopChickenSumo();
    }
    this.activeModal = modal;
    this.swapFromSlot = null;
    this.selectedGrangeSlot = null;
    if (modal === 'chest' && opts?.chestKey) {
      this.activeChestKey = opts.chestKey;
    } else if (modal !== 'chest') {
      this.activeChestKey = null;
    }
    if (modal === 'artisan' && opts?.artisanKind) {
      this.activeArtisanKind = opts.artisanKind;
    }
    if (modal === 'couple' && this.controller.world) {
      this.selectedPetDraft = this.controller.world.couple?.petKind || 'cat';
    }
    if (modal === 'board' && this.controller.world) {
      this.selectedCalDay = getCalendarDay(this.controller.world.day);
    }
    this.renderModal();
    this.syncInputLock();
  }

  public updateClock(world: WorldState) {
    const clockEl = this.hudLayer.querySelector('#ov-hud-clock');
    if (clockEl) {
      const frozen = this.controller.isIndoorTimeFrozen();
      clockEl.textContent = `${frozen ? '⏸️' : '🕒'} ${formatClock(world.minutes)}`;
    }
  }

  public onWorldUpdate(_world: WorldState) {
    if (!this.controller.active) return;
    this.lobbyLayer.innerHTML = '';
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement;
    touchRoot.style.display = '';
    this.applyTouchLayout();
    this.renderHud();
    if (
      this.activeModal &&
      !(this.activeModal === 'festival' && this.festivalSession?.running) &&
      !(this.activeModal === 'chicken_sumo' && this.sumoSession?.running)
    ) {
      this.renderModal();
    }
    if (this.dialogue) this.renderDialogue();
    this.syncInputLock();
  }

  private savePrefs() {
    try {
      localStorage.setItem('our_village_name', this.playerName);
      localStorage.setItem('our_village_avatar', this.selectedAvatar);
    } catch {
      // ignore
    }
  }

  private renderLobby() {
    const slots = listSaveSlots();
    const occupiedSlots = slots.filter((s) => s.exists);
    const hasAnySave = occupiedSlots.length > 0;
    const latestSlot = occupiedSlots.sort((a, b) => (b.day || 0) - (a.day || 0))[0];

    const sceneBackdrop = `
      <div class="title-scene" aria-hidden="true">
        <div class="title-sun"></div>
        <div class="title-cloud c1"></div>
        <div class="title-cloud c2"></div>
        <div class="title-cloud c3"></div>
        <div class="title-hill h-far"></div>
        <div class="title-hill h-mid"></div>
        <div class="title-hill h-near"></div>
        <div class="title-petals">
          ${Array.from({ length: 12 })
            .map((_, i) => `<span class="title-petal p${(i % 6) + 1}" style="left:${(i * 8.5 + 3) % 96}%;animation-delay:${(i * 0.65).toFixed(2)}s;">🌸</span>`)
            .join('')}
        </div>
      </div>
    `;

    let cardHtml = '';
    if (this.lobbyScreen === 'title') {
      cardHtml = `
        <div class="title-hero">
          <div class="title-sprites">
            <img class="pixel-img title-char c-left" src="${resolveIcon('assets/chars/Boy_face.png')}" alt="" />
            <img class="pixel-img title-pet" src="${resolveIcon('assets/animals/cat_face.png')}" alt="" />
            <img class="pixel-img title-char c-right" src="${resolveIcon('assets/chars/Princess_face.png')}" alt="" />
          </div>
          <div class="title-ribbon">✨ v7 • Edisi Warisan &amp; Cerita Desa ✨</div>
          <h1 class="title-logo">🌸 Our Village</h1>
          <p class="title-tagline">Kisah warisan Kakek, bertani, kurcaci kebun, kuda &amp; hidup hangat berdua</p>
        </div>

        <div class="title-menu-stack">
          ${
            hasAnySave && latestSlot
              ? `<button id="ov-title-continue" class="cozy-btn title-btn primary">
                   <span>▶ Lanjutkan (${this.escapeHtml(latestSlot.hostName || 'Petani')} • ${seasonEmoji(latestSlot.season || 'Musim Semi')} H${getCalendarDay(latestSlot.day || 1)})</span>
                 </button>`
              : ''
          }
          <button id="ov-title-load" class="cozy-btn title-btn ${hasAnySave ? 'green' : ''}">
            <span>📂 Muat Game / Pilih Slot Save</span>
            <span class="mini-pill ${hasAnySave ? 'amber' : ''}">${occupiedSlots.length}/3 Slot</span>
          </button>
          <button id="ov-title-new" class="cozy-btn title-btn ${hasAnySave ? '' : 'primary'}">
            <span>🌱 Permainan Baru (Solo / Buat Room)</span>
          </button>
          <button id="ov-title-join" class="cozy-btn title-btn">
            <span>💕 Gabung Room Pasangan</span>
          </button>
          <div class="title-sub-actions">
            <button id="ov-title-layout" class="cozy-btn sm" style="flex:1;">🎛️ Atur Tombol Layar</button>
            <button id="ov-title-audio" class="cozy-btn sm">${audio.isMuted() ? '🔇 Suara Mati' : '🔊 Suara Aktif'}</button>
          </div>
        </div>
      `;
    } else if (this.lobbyScreen === 'load') {
      cardHtml = `
        <div class="lobby-subhead">
          <button id="ov-lobby-back" class="cozy-btn sm">← Kembali</button>
          <h2>📂 Muat Game (3 Slot Save)</h2>
        </div>
        <div style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">
          Pilih salah satu dari 3 slot dunia tersimpan. Kamu bisa melanjutkan sendiri atau langsung buka sebagai <b>Room Co-op Berdua</b>!
        </div>
        <div class="save-slot-list">
          ${slots
            .map((s) => {
              if (!s.exists) {
                return `
                  <div class="save-slot-card empty">
                    <div class="save-slot-info">
                      <div class="save-slot-title">Slot ${s.slot + 1} — Kosong</div>
                      <div class="save-slot-meta">Belum ada desa tersimpan di slot ini.</div>
                    </div>
                    <button class="cozy-btn sm green" data-new-slot="${s.slot}">+ Buat Desa Baru</button>
                  </div>`;
              }
              const cday = getCalendarDay(s.day || 1);
              const confirming = this.confirmDeleteSlot === s.slot;
              return `
                <div class="save-slot-card occupied">
                  <div class="save-slot-top">
                    <img class="pixel-img save-slot-av" src="${resolveIcon(`assets/chars/${s.hostAvatar || 'Boy'}_face.png`)}" alt="" />
                    <div class="save-slot-info">
                      <div class="save-slot-title">
                        Slot ${s.slot + 1}: ${this.escapeHtml(s.hostName || 'Petani')} ${s.married ? '💍' : ''}
                      </div>
                      <div class="save-slot-meta">
                        ${seasonEmoji(s.season || 'Musim Semi')} ${this.escapeHtml(s.season || 'Musim Semi')} Th.${s.year || 1} • Hari ${cday} &nbsp;•&nbsp; 💰 <b>${s.gold || 0}g</b>
                      </div>
                      <div class="save-slot-badges">
                        <span class="mini-pill green">🏛️ Bundel ${s.bundlesDone || 0}/4</span>
                        <span class="mini-pill blue">🏛️ Museum ${s.museumCount || 0}/16</span>
                      </div>
                    </div>
                  </div>
                  <div class="save-slot-actions">
                    <button class="cozy-btn sm green" data-load-solo="${s.slot}" ${this.lobbyBusy ? 'disabled' : ''}>▶ Main Solo</button>
                    <button class="cozy-btn sm primary" data-load-host="${s.slot}" ${this.lobbyBusy ? 'disabled' : ''}>💕 Host Co-op</button>
                    ${
                      confirming
                        ? `<button class="cozy-btn sm danger" data-del-confirm="${s.slot}">⚠️ Yakin Hapus?</button>
                           <button class="cozy-btn sm" data-del-cancel="1">Batal</button>`
                        : `<button class="cozy-btn sm" data-del-ask="${s.slot}" title="Hapus slot ini">🗑️</button>`
                    }
                  </div>
                </div>`;
            })
            .join('')}
        </div>
        ${this.lobbyError ? `<div class="lobby-error">${this.escapeHtml(this.lobbyError)}</div>` : ''}
      `;
    } else if (this.lobbyScreen === 'new') {
      const targetSlot = slots[this.selectedSaveSlot];
      cardHtml = `
        <div class="lobby-subhead">
          <button id="ov-lobby-back" class="cozy-btn sm">← Kembali</button>
          <h2>🌱 Permainan Baru</h2>
        </div>

        <label class="field-label">Pilih Slot Penyimpanan</label>
        <div class="mode-tabs" style="margin-bottom:10px;">
          ${slots
            .map(
              (s) => `
              <button type="button" class="mode-tab ${this.selectedSaveSlot === s.slot ? 'active' : ''}" data-pick-slot="${s.slot}">
                Slot ${s.slot + 1} ${s.exists ? '(Timpa)' : '(Kosong)'}
              </button>`
            )
            .join('')}
        </div>
        ${
          targetSlot?.exists
            ? `<div style="font-size:11px;color:#9a3412;background:#ffedd5;border:1px solid #fdba74;border-radius:7px;padding:5px 8px;margin-bottom:9px;">
                 ⚠️ Slot ${this.selectedSaveSlot + 1} sudah berisi desa <b>${this.escapeHtml(targetSlot.hostName || 'Petani')}</b>. Memulai baru akan menimpa slot ini.
               </div>`
            : ''
        }

        <div style="margin-bottom:10px;">
          <label class="field-label" for="ov-name-in">Nama Karaktermu</label>
          <input id="ov-name-in" class="cozy-input" maxlength="16" placeholder="Mis. Raka / Nadia / Sayang" value="${this.escapeHtml(this.playerName)}" />
        </div>

        <label class="field-label">Pilih Karakter</label>
        <div class="avatar-grid">
          ${AVATARS.filter((a) => !a.unlockId)
            .map(
              (a) => `
            <button type="button" class="avatar-opt ${this.selectedAvatar === a.id ? 'selected' : ''}" data-avatar="${a.id}">
              <img class="pixel-img" src="${resolveIcon(`assets/chars/${a.id}_face.png`)}" alt="${a.label}" />
              <span>${a.label}</span>
            </button>`
            )
            .join('')}
        </div>

        <div class="mode-tabs" style="grid-template-columns:1fr 1fr;">
          <button type="button" class="mode-tab ${this.lobbyMode === 'solo' ? 'active' : ''}" data-mode="solo">🌱 Main Sendiri</button>
          <button type="button" class="mode-tab ${this.lobbyMode === 'host' ? 'active' : ''}" data-mode="host">💕 Buat Room Berdua</button>
        </div>

        <div class="lobby-section">
          <button id="ov-start-btn" class="cozy-btn ${this.lobbyMode === 'host' ? 'primary' : 'green'}" style="width:100%" ${this.lobbyBusy ? 'disabled' : ''}>
            ${
              this.lobbyBusy
                ? '⏳ Menyiapkan Desa...'
                : this.lobbyMode === 'host'
                  ? '💕 Buat Room & Mulai Desa Baru'
                  : '🌱 Mulai Desa Baru (Slot ' + (this.selectedSaveSlot + 1) + ')'
            }
          </button>
          ${this.lobbyError ? `<div class="lobby-error">${this.escapeHtml(this.lobbyError)}</div>` : ''}
        </div>
      `;
    } else {
      // Join room screen
      cardHtml = `
        <div class="lobby-subhead">
          <button id="ov-lobby-back" class="cozy-btn sm">← Kembali</button>
          <h2>🔑 Gabung Room Pasangan</h2>
        </div>

        <div style="margin-bottom:10px;">
          <label class="field-label" for="ov-name-in">Nama Karaktermu</label>
          <input id="ov-name-in" class="cozy-input" maxlength="16" placeholder="Mis. Nadia / Sayang" value="${this.escapeHtml(this.playerName)}" />
        </div>

        <label class="field-label">Pilih Karakter</label>
        <div class="avatar-grid">
          ${AVATARS.filter((a) => !a.unlockId)
            .map(
              (a) => `
            <button type="button" class="avatar-opt ${this.selectedAvatar === a.id ? 'selected' : ''}" data-avatar="${a.id}">
              <img class="pixel-img" src="${resolveIcon(`assets/chars/${a.id}_face.png`)}" alt="${a.label}" />
              <span>${a.label}</span>
            </button>`
            )
            .join('')}
        </div>

        <div class="lobby-section">
          <label class="field-label" for="ov-code-in">Kode Room dari Pasangan</label>
          <input id="ov-code-in" class="cozy-input" style="text-transform:uppercase;letter-spacing:1.2px;margin-bottom:10px;" placeholder="Contoh: MAWAR-42" value="${this.escapeHtml(this.joinCodeInput)}" />
          <button id="ov-start-btn" class="cozy-btn primary" style="width:100%" ${this.lobbyBusy ? 'disabled' : ''}>
            ${this.lobbyBusy ? '⏳ Menghubungkan...' : '🔑 Gabung ke Desa Pasangan'}
          </button>
          ${this.lobbyError ? `<div class="lobby-error">${this.escapeHtml(this.lobbyError)}</div>` : ''}
        </div>
      `;
    }

    this.lobbyLayer.innerHTML = `
      <div class="lobby-backdrop title-backdrop pointer-auto">
        ${sceneBackdrop}
        <div class="cozy-panel lobby-card ${this.lobbyScreen === 'title' ? 'title-card' : ''}">
          ${cardHtml}
        </div>
      </div>
    `;

    // Bind Title Screen buttons
    this.lobbyLayer.querySelector('#ov-title-continue')?.addEventListener('click', () => {
      if (!latestSlot) return;
      audio.unlock();
      audio.playSfx('ui_ok');
      const finalName = this.playerName.trim() || latestSlot.hostName || 'Petani';
      this.controller.startSolo(finalName, latestSlot.hostAvatar || this.selectedAvatar, true, latestSlot.slot);
    });
    this.lobbyLayer.querySelector('#ov-title-load')?.addEventListener('click', () => {
      audio.unlock();
      audio.playSfx('slot');
      this.lobbyScreen = 'load';
      this.confirmDeleteSlot = null;
      this.lobbyError = '';
      this.renderLobby();
    });
    this.lobbyLayer.querySelector('#ov-title-new')?.addEventListener('click', () => {
      audio.unlock();
      audio.playSfx('slot');
      const firstEmpty = slots.find((s) => !s.exists);
      this.selectedSaveSlot = firstEmpty ? firstEmpty.slot : 0;
      this.lobbyMode = 'solo';
      this.lobbyScreen = 'new';
      this.lobbyError = '';
      this.renderLobby();
    });
    this.lobbyLayer.querySelector('#ov-title-join')?.addEventListener('click', () => {
      audio.unlock();
      audio.playSfx('slot');
      this.lobbyMode = 'join';
      this.lobbyScreen = 'join';
      this.lobbyError = '';
      this.renderLobby();
    });
    this.lobbyLayer.querySelector('#ov-title-layout')?.addEventListener('click', () => {
      audio.unlock();
      this.openLayoutEditor();
    });
    this.lobbyLayer.querySelector('#ov-title-audio')?.addEventListener('click', () => {
      audio.unlock();
      audio.toggleMute();
      this.renderLobby();
    });

    // Back button
    this.lobbyLayer.querySelector('#ov-lobby-back')?.addEventListener('click', () => {
      audio.playSfx('slot');
      this.lobbyScreen = 'title';
      this.confirmDeleteSlot = null;
      this.lobbyError = '';
      this.renderLobby();
    });

    // Load Game slot actions
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-new-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSaveSlot = Number(b.dataset.newSlot) as 0 | 1 | 2;
        this.lobbyMode = 'solo';
        this.lobbyScreen = 'new';
        this.renderLobby();
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-load-solo]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.unlock();
        audio.playSfx('ui_ok');
        const slot = Number(b.dataset.loadSolo) as 0 | 1 | 2;
        const info = slots[slot];
        const finalName = this.playerName.trim() || info?.hostName || 'Petani';
        this.controller.startSolo(finalName, info?.hostAvatar || this.selectedAvatar, true, slot);
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-load-host]').forEach((b) => {
      b.addEventListener('click', async () => {
        audio.unlock();
        audio.playSfx('ui_ok');
        const slot = Number(b.dataset.loadHost) as 0 | 1 | 2;
        const info = slots[slot];
        const finalName = this.playerName.trim() || info?.hostName || 'Petani';
        this.lobbyBusy = true;
        this.lobbyError = '';
        this.renderLobby();
        try {
          await this.controller.startHost(finalName, info?.hostAvatar || this.selectedAvatar, true, undefined, slot);
          this.lobbyBusy = false;
        } catch (err) {
          this.lobbyBusy = false;
          this.lobbyError = err instanceof Error ? err.message : 'Gagal membuat room.';
          this.renderLobby();
        }
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-del-ask]').forEach((b) => {
      b.addEventListener('click', () => {
        this.confirmDeleteSlot = Number(b.dataset.delAsk) as 0 | 1 | 2;
        this.renderLobby();
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-del-cancel]').forEach((b) => {
      b.addEventListener('click', () => {
        this.confirmDeleteSlot = null;
        this.renderLobby();
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-del-confirm]').forEach((b) => {
      b.addEventListener('click', () => {
        const slot = Number(b.dataset.delConfirm) as 0 | 1 | 2;
        deleteSaveSlot(slot);
        this.confirmDeleteSlot = null;
        audio.playSfx('ui_no');
        this.showToast(`🗑️ Slot ${slot + 1} dihapus.`);
        this.renderLobby();
      });
    });

    // New / Join form bindings
    const nameIn = this.lobbyLayer.querySelector('#ov-name-in') as HTMLInputElement | null;
    if (nameIn) {
      nameIn.addEventListener('input', () => {
        this.playerName = nameIn.value;
      });
    }
    const codeIn = this.lobbyLayer.querySelector('#ov-code-in') as HTMLInputElement | null;
    if (codeIn) {
      codeIn.addEventListener('input', () => {
        this.joinCodeInput = codeIn.value.toUpperCase();
      });
    }
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-pick-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSaveSlot = Number(b.dataset.pickSlot) as 0 | 1 | 2;
        this.renderLobby();
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-avatar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedAvatar = btn.dataset.avatar!;
        this.renderLobby();
      });
    });
    this.lobbyLayer.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.lobbyMode = btn.dataset.mode as 'host' | 'join' | 'solo';
        this.lobbyError = '';
        this.renderLobby();
      });
    });

    const startBtn = this.lobbyLayer.querySelector('#ov-start-btn') as HTMLButtonElement | null;
    if (startBtn) {
      startBtn.addEventListener('click', async () => {
        audio.unlock();
        audio.playSfx('ui_ok');
        const finalName = this.playerName.trim() || AVATARS.find((a) => a.id === this.selectedAvatar)?.label || 'Petani';
        this.playerName = finalName;
        this.savePrefs();
        this.lobbyError = '';

        if (this.lobbyScreen === 'new' && this.lobbyMode === 'solo') {
          this.controller.startSolo(finalName, this.selectedAvatar, false, this.selectedSaveSlot);
          return;
        }

        this.lobbyBusy = true;
        this.renderLobby();
        try {
          if (this.lobbyScreen === 'new' && this.lobbyMode === 'host') {
            await this.controller.startHost(finalName, this.selectedAvatar, false, undefined, this.selectedSaveSlot);
          } else {
            await this.controller.joinRoom(this.joinCodeInput, finalName, this.selectedAvatar);
          }
          this.lobbyBusy = false;
        } catch (err) {
          this.lobbyBusy = false;
          this.lobbyError = err instanceof Error ? err.message : 'Gagal terhubung ke room.';
          this.renderLobby();
        }
      });
    }
  }

  private renderHud() {
    const world = this.controller.world;
    const me = this.controller.getLocalPlayer();
    if (!world || !me) return;

    const partner = this.controller.getPartner();
    const energyPct = Math.max(0, Math.min(100, Math.round((me.energy / me.maxEnergy) * 100)));
    const waterPct = Math.max(0, Math.min(100, Math.round((me.waterLevel / me.maxWater) * 100)));
    const curHp = me.hp ?? 100;
    const maxHp = me.maxHp ?? 100;
    const hpPct = Math.max(0, Math.min(100, Math.round((curHp / Math.max(1, maxHp)) * 100)));
    const showHp = me.map === 'mine' || curHp < maxHp;
    const hasPicnicBuff = me.picnicBuffDay === world.day;
    const hasCoffeeBuff = me.coffeeBuffDay === world.day && world.minutes < (me.coffeeBuffUntil || 0);
    const hasHighFiveBuff = me.highFivedDay === world.day && world.minutes < (me.highFiveBuffUntil || 0);
    const buffIcons = `${hasCoffeeBuff ? '☕' : ''}${hasHighFiveBuff ? '🙌' : ''}${hasPicnicBuff ? '🧺' : ''}`;
    const buffTextParts: string[] = [];
    if (hasCoffeeBuff) buffTextParts.push('☕ +28%');
    if (hasHighFiveBuff) buffTextParts.push('🙌 +18%');
    if (hasPicnicBuff) buffTextParts.push('🧺 +15%');
    const activeSlot = me.inventory[me.selectedSlot];
    const activeDef = activeSlot ? ITEM_BY_ID[activeSlot.itemId] : null;
    const isCoop = this.controller.net.role !== 'solo';
    const isReconnecting = this.netStatus.includes('Menyambung');

    const cday = getCalendarDay(world.day);
    const bdays = getBirthdayVillagers(world.day);
    const ev = getCalendarEvent(world.day);
    const dayTag = bdays.length > 0 ? ` 🎂` : ev ? ` ✨` : '';

    const questNotifCount =
      (world.quests || []).filter((q) => canCompleteQuest(world, me, q)).length +
      (world.quests || []).filter((q) => q.status === 'available').length;

    const storyStatus = evaluateStoryChapterStatus(world);
    const storyNotif = storyStatus.readyToClaim ? 1 : 0;
    const isIndoorFrozen = this.controller.isIndoorTimeFrozen();
    const curFatigue = me.fatigue || 0;
    const hasHorse = Boolean(world.horse?.owned);
    const canRideNow = hasHorse && world.horse.isAdult && me.map !== 'house' && me.map !== 'mine' && me.map !== 'greenhouse';

    const mailCount = (world.mailGifts || []).filter((m) => !m.claimed).length;
    const letterCount = world.couple?.loveLetters?.length || 0;
    const coupleNotif = mailCount > 0 ? mailCount : letterCount;
    const coupleBadge =
      mailCount > 0
        ? `<span class="badge-dot">${mailCount}</span>`
        : world.couple?.married
          ? '💍'
          : letterCount > 0
            ? `<span class="badge-dot">${letterCount}</span>`
            : '';
    const drawerNotif = this.chatUnread + coupleNotif + storyNotif;

    // Live Boss HP Bar in Gua Tambang (Floor 5 Raja Slime Kristal / Floor 10 Penjaga Api Purba)
    const activeBoss =
      me.map === 'mine'
        ? (world.mineMonsters || []).find((m) => m.hp > 0 && MONSTER_DEFS[m.kind]?.isBoss)
        : undefined;
    this.root.classList.toggle('has-boss', Boolean(activeBoss));
    const bossDef = activeBoss ? MONSTER_DEFS[activeBoss.kind] : null;
    const bossHpPct = activeBoss ? Math.max(0, Math.min(100, Math.round((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100))) : 0;
    const bossBarHtml =
      activeBoss && bossDef
        ? `
          <div class="boss-bar-wrap">
            <div class="boss-bar-card">
              <div class="boss-bar-head">
                <span>${activeBoss.kind === 'flam_boss' ? '🔥' : '👑'} ${this.escapeHtml(bossDef.name)}</span>
                <span>${activeBoss.hp} / ${activeBoss.maxHp} HP</span>
              </div>
              <div class="boss-bar-track">
                <div class="boss-bar-fill ${activeBoss.kind === 'flam_boss' ? 'fire' : 'slime'}" style="width:${bossHpPct}%"></div>
              </div>
            </div>
          </div>
        `
        : '';

    const getToolLevel = (itemId?: string) => {
      if (!itemId) return 0;
      if (itemId === 'hoe' || itemId === 'watering_can' || itemId === 'axe' || itemId === 'pickaxe') {
        return me.toolLevels?.[itemId] || 0;
      }
      return 0;
    };
    const activeTier = getToolLevel(activeDef?.id);
    const activeTierLabel = activeTier > 0 ? ` [${TOOL_TIER_NAMES[activeTier]}]` : '';
    const activeQualLabel = getQualityLabel(activeSlot?.quality);

    const partnerChip = isCoop
      ? isReconnecting
        ? `<button id="ov-copy-room" class="cozy-pill partner-badge pointer-auto reconnecting" title="${this.escapeHtml(this.netStatus)}">
             <span class="partner-dot wait"></span>
             <span>🔄 ${this.escapeHtml(this.netStatus)}</span>
           </button>`
        : partner
          ? `<button id="ov-copy-room" class="cozy-pill partner-badge pointer-auto" title="Klik untuk salin kode room">
               <span class="partner-dot"></span>
               <span>💕 ${this.escapeHtml(partner.name)} • ${getMapTitle(partner.map, world)}</span>
             </button>`
          : `<button id="ov-copy-room" class="cozy-pill partner-badge pointer-auto" title="Klik untuk salin link/kode undangan">
               <span class="partner-dot wait"></span>
               <span>💌 Room: <b>${this.escapeHtml(this.roomCode)}</b> (Salin)</span>
             </button>`
      : '';

    const mobilePartnerChip = isCoop
      ? isReconnecting
        ? `<button id="ov-copy-room-m" class="cozy-pill partner-badge-m pointer-auto" title="${this.escapeHtml(this.netStatus)}">
             <span class="partner-dot wait"></span>
             <span class="partner-name-m">🔄 Sync</span>
           </button>`
        : partner
          ? `<button id="ov-copy-room-m" class="cozy-pill partner-badge-m pointer-auto" title="Pasangan di ${getMapTitle(partner.map, world)} (Klik salin room)">
               <span class="partner-dot"></span>
               <span class="partner-name-m">${this.escapeHtml(partner.name)}</span>
             </button>`
          : `<button id="ov-copy-room-m" class="cozy-pill partner-badge-m pointer-auto" title="Salin kode room ${this.escapeHtml(this.roomCode)}">
               <span class="partner-dot wait"></span>
               <span class="partner-name-m">${this.escapeHtml(this.roomCode)}</span>
             </button>`
      : '';

    const audioLabelMobile = audio.isMuted()
      ? '🔇 Suara: Mati'
      : audio.getStatus().playingBgm
        ? '🔊 Suara: ♪ Aktif'
        : '🔊 Suara: Aktif';

    const mobileDrawerHtml = this.mobileMenuOpen
      ? `
        <div class="cozy-panel mobile-drawer pointer-auto">
          <div class="mobile-drawer-loc">
            <span>📍 ${getMapTitle(me.map, world)}${isIndoorFrozen ? ' • ⏸️ Santai' : ''}${buffTextParts.length > 0 ? ` • ${buffTextParts.join(' ')}` : ''}</span>
            ${partner ? `<span class="mobile-drawer-sub">💕 ${this.escapeHtml(partner.name)} di ${getMapTitle(partner.map, world)}</span>` : ''}
          </div>
          <button id="ov-btn-story-m" class="mobile-drawer-item">
            <span>📖 Kisah Desa &amp; Rapor</span>
            <span>${storyStatus.readyToClaim ? `<span class="badge-dot">!</span>` : `Bab ${storyStatus.chapter}`}</span>
          </button>
          ${
            canRideNow
              ? `<button id="ov-btn-horse-m" class="mobile-drawer-item">
                   <span>🐎 ${me.ridingHorse ? 'Turun Kuda' : `Naiki ${this.escapeHtml(world.horse.name)}`}</span>
                 </button>`
              : ''
          }
          <button id="ov-btn-chat-m" class="mobile-drawer-item">
            <span>💬 Obrolan Cepat</span>
            <span>${this.chatUnread > 0 ? `<span class="badge-dot">${this.chatUnread}</span>` : this.chatOpen ? '✔' : ''}</span>
          </button>
          <button id="ov-btn-map-m" class="mobile-drawer-item">
            <span>🗺️ Peta Mini</span>
            <span>${this.minimapOpen ? '✔ Aktif' : ''}</span>
          </button>
          <button id="ov-btn-couple-m" class="mobile-drawer-item">
            <span>💕 Buku Kita &amp; Polaroid</span>
            <span>${coupleBadge}</span>
          </button>
          <button id="ov-btn-craft-m" class="mobile-drawer-item">
            <span>🔨 Rakit &amp; Mesin</span>
          </button>
          <button id="ov-btn-layout-m" class="mobile-drawer-item">
            <span>🎛️ Atur Tombol Layar</span>
          </button>
          <button id="ov-btn-mute-m" class="mobile-drawer-item">${audioLabelMobile}</button>
          <button id="ov-btn-menu-m" class="mobile-drawer-item">
            <span>⚙️ Pengaturan &amp; Simpan</span>
          </button>
          ${
            isCoop
              ? `<button id="ov-copy-room-drawer" class="mobile-drawer-item">
                   <span>💌 Salin Room (${this.escapeHtml(this.roomCode)})</span>
                 </button>`
              : ''
          }
        </div>
      `
      : '';

    const isHoldingHands = Boolean(me.holdingHandsWith);

    this.hudLayer.innerHTML = `
      <div class="hud-top">
        <div class="cozy-pill hud-stats pointer-auto">
          <span class="hud-full">${seasonEmoji(world.season)} ${this.escapeHtml(world.season)} Th.${world.year || 1} • Hari ${cday}${dayTag}</span>
          <span class="hud-compact">${seasonEmoji(world.season)} H${cday}${dayTag} ${weatherEmoji(world.weather)}</span>
          <span class="hud-divider hud-full"></span>
          <span class="hud-full">${getWeatherLabel(world.weather)}</span>
          <span class="hud-divider"></span>
          <span id="ov-hud-clock" title="${isIndoorFrozen ? 'Waktu Santai: jam berhenti saat di dalam rumah!' : 'Waktu Desa'}">${isIndoorFrozen ? '⏸️' : '🕒'} ${formatClock(world.minutes)}</span>
          <span class="hud-divider"></span>
          <span class="gold-text">💰 ${world.gold}g</span>
          <span class="hud-divider hud-map-sep"></span>
          <span class="hud-map-loc">📍 ${getMapTitle(me.map, world)}${buffIcons ? ` ${buffIcons}` : ''}</span>
          <span class="hud-divider hud-mobile-only"></span>
          <span class="mini-gauge hud-mobile-only" title="Energi: ${me.energy}/${me.maxEnergy}${curFatigue > 0 ? ` • Lelah: ${curFatigue}%` : ''}">
            <span>${curFatigue >= 60 ? '😓' : '⚡'}</span><span class="mini-gauge-bar"><span class="mini-gauge-fill energy" style="width:${energyPct}%"></span></span><span class="mini-gauge-val">${me.energy}</span>
          </span>
          ${
            showHp
              ? `<span class="mini-gauge hud-mobile-only" title="HP: ${curHp}/${maxHp}">
                   <span>❤️</span><span class="mini-gauge-bar"><span class="mini-gauge-fill hp" style="width:${hpPct}%"></span></span><span class="mini-gauge-val">${curHp}</span>
                 </span>`
              : `<span class="mini-gauge hud-mobile-only" title="Air Penyiram: ${me.waterLevel}/${me.maxWater}">
                   <span>💧</span><span class="mini-gauge-bar"><span class="mini-gauge-fill water" style="width:${waterPct}%"></span></span><span class="mini-gauge-val">${me.waterLevel}</span>
                 </span>`
          }
        </div>

        <div class="hud-actions hud-desktop-actions pointer-auto">
          ${partnerChip}
          <button id="ov-btn-story" class="cozy-btn sm ${storyStatus.readyToClaim ? 'primary' : ''}" title="📖 Alur Cerita Utama, 4 Cahaya, Power Berry & Rapor Desa 0-100%">
            📖 Kisah ${storyStatus.readyToClaim ? `<span class="badge-dot">!</span>` : ''}
          </button>
          <button id="ov-btn-chat" class="cozy-btn sm" title="Obrolan Cepat & Balon Chat (T)">
            💬 ${this.chatUnread > 0 ? `<span class="badge-dot">${this.chatUnread}</span>` : ''}
          </button>
          <button id="ov-btn-map" class="cozy-btn sm" title="Peta Mini (N)">🗺️</button>
          <button id="ov-btn-couple" class="cozy-btn sm" title="Surat, Polaroid, Bingkisan Pos, Peliharaan & Gaya (L)">💕 Kita ${coupleBadge}</button>
          <button id="ov-btn-craft" class="cozy-btn sm" title="Merakit Sprinkler, Sarang Lebah, Kopi, Mesin Benang & Peti (K)">🔨 Rakit</button>
          <button id="ov-btn-board" class="cozy-btn sm" title="Quest, Warga, Keahlian & Kalender (Q)">
            📋 Desa ${questNotifCount > 0 ? `<span class="badge-dot">${questNotifCount}</span>` : ''}
          </button>
          <button id="ov-btn-bag" class="cozy-btn sm" title="Tas & Cincin (I)">🎒 Tas</button>
          <button id="ov-btn-mute" class="cozy-btn sm" title="Suara (M)">${audio.isMuted() ? '🔇' : audio.getStatus().playingBgm ? '🔊 ♪' : '🔊'}</button>
          <button id="ov-btn-menu" class="cozy-btn sm" title="Pengaturan, Tata Tombol & Simpan">⚙️</button>
        </div>

        <div class="hud-mobile-actions pointer-auto">
          ${mobilePartnerChip}
          <button id="ov-btn-bag-m" class="cozy-btn icon-m" title="Tas">🎒</button>
          <button id="ov-btn-board-m" class="cozy-btn icon-m" title="Desa, Quest, Keahlian & Kalender">
            📋${questNotifCount > 0 ? `<span class="corner-badge">${questNotifCount}</span>` : ''}
          </button>
          <button id="ov-btn-drawer-m" class="cozy-btn icon-m ${this.mobileMenuOpen ? 'active' : ''}" title="Menu Lainnya">
            ${this.mobileMenuOpen ? '✕' : '☰'}${!this.mobileMenuOpen && drawerNotif > 0 ? `<span class="corner-badge pink">${drawerNotif}</span>` : ''}
          </button>
          ${mobileDrawerHtml}
        </div>
      </div>

      ${bossBarHtml}

      <div class="cozy-pill hud-gauges pointer-auto">
        ${
          showHp
            ? `<div class="gauge-col" title="HP: ${curHp}/${maxHp}">
                 <span>❤️</span>
                 <div class="gauge-track"><div class="gauge-fill-hp" style="height:${hpPct}%"></div></div>
                 <span>${curHp}</span>
               </div>`
            : ''
        }
        <div class="gauge-col" title="Energi: ${me.energy}/${me.maxEnergy} (${world.powerBerries.length}/10 Power Berry)">
          <span>⚡</span>
          <div class="gauge-track"><div class="gauge-fill-energy" style="height:${energyPct}%"></div></div>
          <span>${me.energy}</span>
        </div>
        ${
          curFatigue > 0
            ? `<div class="gauge-col" title="Kelelahan (Harvest Moon): ${curFatigue}% — Makan / ke Onsen agar segar!">
                 <span>${curFatigue >= 70 ? '🥶' : '😓'}</span>
                 <div class="gauge-track"><div class="gauge-fill-fatigue" style="height:${curFatigue}%"></div></div>
                 <span>${curFatigue}</span>
               </div>`
            : ''
        }
        <div class="gauge-col" title="Air Penyiram: ${me.waterLevel}/${me.maxWater}">
          <span>💧</span>
          <div class="gauge-track"><div class="gauge-fill-water" style="height:${waterPct}%"></div></div>
          <span>${me.waterLevel}</span>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hud-subbar">
          <div class="cozy-pill active-item-tag ${this.itemTagVisible ? 'mobile-flash' : ''}">
            ${
              activeDef
                ? `<img class="pixel-img" src="${resolveIcon(activeDef.icon)}" alt="" /><span>${this.escapeHtml(activeDef.name)}${activeTierLabel}${activeQualLabel}${activeDef.id === 'watering_can' ? ` (${me.waterLevel}/${me.maxWater})` : ''}</span>`
                : '<span>Tangan Kosong</span>'
            }
          </div>
          <div class="cozy-pill emote-strip pointer-auto ${this.mobileEmotesOpen ? 'mobile-open' : ''}">
            <button class="emote-btn" data-emote="heart" title="Kirim cinta">❤️</button>
            <button class="emote-btn" data-emote="smile" title="Senyum">😊</button>
            <button class="emote-btn" data-emote="wave" title="Panggil pasangan">👋</button>
            <button class="emote-btn" data-emote="sleep" title="Ajak tidur">💤</button>
            <span class="emote-sep"></span>
            <button class="emote-btn" data-paction="hug" title="Peluk Pasangan (+8⚡)">🤗</button>
            <button class="emote-btn" data-paction="highfive" title="Tos Semangat (+18% Lari)">🙌</button>
            <button class="emote-btn ${isHoldingHands ? 'active-pill' : ''}" data-paction="hold_hands" title="${isHoldingHands ? 'Lepas Gandengan' : 'Gandeng Tangan'}">🤝</button>
            ${
              canRideNow
                ? `<button class="emote-btn ${me.ridingHorse ? 'active-pill' : ''}" id="ov-btn-horse-ride" title="${me.ridingHorse ? 'Turun dari Kuda' : `Panggil & Naiki ${this.escapeHtml(world.horse.name)} (+60% lari!)`}">🐎</button>`
                : ''
            }
            <button class="emote-btn" id="ov-btn-polaroid" title="Ambil Foto Polaroid Kenangan 📸">📸</button>
            ${partner ? `<button id="ov-btn-gift" class="emote-btn" style="width:auto;padding:0 7px;font-size:11px;font-weight:700;" title="Hadiahkan item yang dipegang (G)">💝 Beri</button>` : ''}
          </div>
        </div>

        <div class="cozy-pill hotbar pointer-auto">
          ${Array.from({ length: 9 })
            .map((_, idx) => {
              const slot = me.inventory[idx];
              const def = slot ? ITEM_BY_ID[slot.itemId] : null;
              const tlv = getToolLevel(def?.id);
              return `
                <button class="inv-slot ${me.selectedSlot === idx ? 'selected' : ''}" data-slot="${idx}" title="${def ? this.escapeHtml(`${def.name}${getQualityLabel(slot?.quality)}`) : `Slot ${idx + 1}`}">
                  <span class="inv-num">${idx + 1}</span>
                  ${tlv > 0 ? `<span class="tier-badge t${tlv}">+${tlv}</span>` : ''}
                  ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
                  ${qualityStarHtml(slot?.quality)}
                  ${slot && slot.qty > 1 ? `<span class="inv-qty">${slot.qty}</span>` : ''}
                </button>`;
            })
            .join('')}
        </div>
      </div>
    `;

    this.hudLayer.querySelector('#ov-btn-story')?.addEventListener('click', () => this.openModal('story'));
    this.hudLayer.querySelector('#ov-btn-story-m')?.addEventListener('click', () => this.openModal('story'));
    this.hudLayer.querySelector('#ov-btn-horse-ride')?.addEventListener('click', () => {
      if (me.ridingHorse) this.controller.toggleRideHorse();
      else this.controller.whistleHorse();
    });
    this.hudLayer.querySelector('#ov-btn-horse-m')?.addEventListener('click', () => {
      this.mobileMenuOpen = false;
      if (me.ridingHorse) this.controller.toggleRideHorse();
      else this.controller.whistleHorse();
    });
    this.hudLayer.querySelector('#ov-btn-chat')?.addEventListener('click', () => this.toggleChat());
    this.hudLayer.querySelector('#ov-btn-map')?.addEventListener('click', () => this.toggleMinimap());
    this.hudLayer.querySelector('#ov-btn-couple')?.addEventListener('click', () => this.openModal('couple'));
    this.hudLayer.querySelector('#ov-btn-craft')?.addEventListener('click', () => this.openModal('craft'));
    this.hudLayer.querySelector('#ov-btn-board')?.addEventListener('click', () => this.openModal('board'));
    this.hudLayer.querySelector('#ov-btn-bag')?.addEventListener('click', () => this.openModal('inventory'));
    this.hudLayer.querySelector('#ov-btn-mute')?.addEventListener('click', () => {
      audio.toggleMute();
      this.renderHud();
    });
    this.hudLayer.querySelector('#ov-btn-menu')?.addEventListener('click', () => this.openModal('menu'));
    this.hudLayer.querySelector('#ov-copy-room')?.addEventListener('click', () => this.copyRoomInvite());

    // Mobile compact HUD buttons & quick drawer
    this.hudLayer.querySelector('#ov-btn-bag-m')?.addEventListener('click', () => this.openModal('inventory'));
    this.hudLayer.querySelector('#ov-btn-board-m')?.addEventListener('click', () => this.openModal('board'));
    this.hudLayer.querySelector('#ov-copy-room-m')?.addEventListener('click', () => this.copyRoomInvite());
    this.hudLayer.querySelector('#ov-btn-drawer-m')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      this.mobileMenuOpen = !this.mobileMenuOpen;
      if (this.mobileMenuOpen) this.mobileEmotesOpen = false;
      this.renderHud();
    });
    this.hudLayer.querySelector('#ov-btn-chat-m')?.addEventListener('click', () => this.toggleChat());
    this.hudLayer.querySelector('#ov-btn-map-m')?.addEventListener('click', () => this.toggleMinimap());
    this.hudLayer.querySelector('#ov-btn-couple-m')?.addEventListener('click', () => this.openModal('couple'));
    this.hudLayer.querySelector('#ov-btn-craft-m')?.addEventListener('click', () => this.openModal('craft'));
    this.hudLayer.querySelector('#ov-btn-layout-m')?.addEventListener('click', () => this.openLayoutEditor());
    this.hudLayer.querySelector('#ov-btn-mute-m')?.addEventListener('click', () => {
      audio.toggleMute();
      this.renderHud();
    });
    this.hudLayer.querySelector('#ov-btn-menu-m')?.addEventListener('click', () => this.openModal('menu'));
    this.hudLayer.querySelector('#ov-copy-room-drawer')?.addEventListener('click', () => {
      this.mobileMenuOpen = false;
      this.renderHud();
      this.copyRoomInvite();
    });

    this.hudLayer.querySelector('#ov-btn-gift')?.addEventListener('click', () => {
      if (this.mobileEmotesOpen) {
        this.mobileEmotesOpen = false;
        this.renderHud();
      }
      this.sceneGetter()?.triggerGift();
    });

    this.hudLayer.querySelector('#ov-btn-polaroid')?.addEventListener('click', () => {
      audio.unlock();
      if (this.mobileEmotesOpen) {
        this.mobileEmotesOpen = false;
        this.renderHud();
      }
      this.captureAndSavePolaroid();
    });

    this.hudLayer.querySelectorAll<HTMLButtonElement>('[data-paction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        if (this.mobileEmotesOpen) {
          this.mobileEmotesOpen = false;
          this.renderHud();
        }
        this.controller.requestPartnerAction(btn.dataset.paction as PartnerActionKind);
      });
    });

    this.hudLayer.querySelectorAll<HTMLButtonElement>('[data-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        if (this.mobileEmotesOpen) {
          this.mobileEmotesOpen = false;
          this.renderHud();
        }
        this.controller.sendEmote(btn.dataset.emote as EmoteId);
      });
    });

    this.hudLayer.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        this.mobileMenuOpen = false;
        this.mobileEmotesOpen = false;
        this.flashItemTag();
        this.controller.selectSlot(Number(btn.dataset.slot));
      });
    });
  }

  private renderDialogue() {
    if (!this.dialogue) {
      this.dialogueLayer.innerHTML = '';
      return;
    }

    const d = this.dialogue;
    const world = this.controller.world;
    const me = this.controller.getLocalPlayer();
    const heldSlot = me ? me.inventory[me.selectedSlot] : null;
    const heldDef = heldSlot ? ITEM_BY_ID[heldSlot.itemId] : null;
    const canGiftNpc = Boolean(
      d.npcId &&
        world &&
        heldDef &&
        heldDef.category !== 'tool' &&
        !world.friendships?.[d.npcId]?.giftedToday
    );

    const liveHearts = d.npcId && world ? getNpcHearts(world, d.npcId) : d.hearts;

    this.dialogueLayer.innerHTML = `
      <div class="cozy-panel dialogue-box pointer-auto">
        ${d.face ? `<img class="pixel-img dialogue-face" src="${resolveIcon(`assets/chars/${d.face}.png`)}" alt="" />` : ''}
        <div class="dialogue-body">
          <div class="dialogue-meta">
            <span class="dialogue-speaker" style="margin:0;">${this.escapeHtml(d.speaker)}</span>
            ${d.subtitle ? `<span style="font-size:11px;color:var(--ink-muted);font-weight:600;">• ${this.escapeHtml(d.subtitle)}</span>` : ''}
            ${typeof liveHearts === 'number' ? `<span style="font-size:11px;letter-spacing:1px;">${renderHearts(liveHearts)}</span>` : ''}
            ${d.isBirthday ? `<span class="mini-pill pink">🎂 Ulang Tahun!</span>` : ''}
          </div>
          <div class="dialogue-text">${this.escapeHtml(d.text)}</div>
          <div class="dialogue-actions">
            ${
              d.completableQuestId
                ? `<button id="ov-dlg-quest" class="cozy-btn sm green">🎉 Selesaikan: ${this.escapeHtml(d.completableQuestTitle || 'Quest')}</button>`
                : ''
            }
            ${
              d.canShop
                ? `<button id="ov-dlg-shop" class="cozy-btn sm">🏪 Buka Toko</button>`
                : ''
            }
            ${
              canGiftNpc && heldDef
                ? `<button id="ov-dlg-gift" class="cozy-btn sm">
                    <img class="pixel-img" style="width:16px;height:16px;" src="${resolveIcon(heldDef.icon)}" alt="" />
                    🎁 Beri ${this.escapeHtml(heldDef.name)}
                   </button>`
                : ''
            }
            <button id="ov-dlg-close" class="cozy-btn sm primary">Tutup</button>
          </div>
        </div>
      </div>
    `;

    this.dialogueLayer.querySelector('#ov-dlg-shop')?.addEventListener('click', () => {
      this.dialogue = null;
      this.renderDialogue();
      this.openModal('shop');
    });
    this.dialogueLayer.querySelector('#ov-dlg-quest')?.addEventListener('click', () => {
      if (d.completableQuestId) {
        this.controller.requestCompleteQuest(d.completableQuestId);
      }
    });
    this.dialogueLayer.querySelector('#ov-dlg-gift')?.addEventListener('click', () => {
      if (d.npcId) {
        this.controller.requestGiftNpc(d.npcId);
      }
    });
    this.dialogueLayer.querySelector('#ov-dlg-close')?.addEventListener('click', () => {
      this.dialogue = null;
      this.renderDialogue();
      this.syncInputLock();
    });
  }

  private renderModal() {
    const world = this.controller.world;
    const me = this.controller.getLocalPlayer();
    if (!this.activeModal || !world || !me) {
      this.modalLayer.innerHTML = '';
      return;
    }

    const prevScroll = this.modalLayer.querySelector('.modal-scroll')?.scrollTop || 0;

    if (this.activeModal === 'shop') {
      this.renderShopModal(world, me);
    } else if (this.activeModal === 'shipping') {
      this.renderShippingModal(world, me);
    } else if (this.activeModal === 'inventory') {
      this.renderInventoryModal(me);
    } else if (this.activeModal === 'board') {
      this.renderBoardModal(world, me);
    } else if (this.activeModal === 'community_hall') {
      this.renderCommunityHallModal(world, me);
    } else if (this.activeModal === 'kitchen') {
      this.renderKitchenModal(me);
    } else if (this.activeModal === 'craft') {
      this.renderCraftModal(me);
    } else if (this.activeModal === 'chest') {
      this.renderChestModal(world, me);
    } else if (this.activeModal === 'barn') {
      this.renderBarnModal(world);
    } else if (this.activeModal === 'blacksmith') {
      this.renderBlacksmithModal(world, me);
    } else if (this.activeModal === 'artisan') {
      this.renderArtisanModal(me);
    } else if (this.activeModal === 'couple') {
      this.renderCoupleModal(world, me);
    } else if (this.activeModal === 'mine') {
      this.renderMineModal(world);
    } else if (this.activeModal === 'festival') {
      this.renderFestivalModal(world);
    } else if (this.activeModal === 'museum') {
      this.renderMuseumModal(world, me);
    } else if (this.activeModal === 'guild') {
      this.renderGuildModal(world);
    } else if (this.activeModal === 'island_boat') {
      this.renderIslandBoatModal(world, me);
    } else if (this.activeModal === 'house_decor') {
      this.renderHouseDecorModal(world, me);
    } else if (this.activeModal === 'story') {
      this.renderStoryModal(world);
    } else if (this.activeModal === 'tv') {
      this.renderTvModal(world);
    } else if (this.activeModal === 'sprites') {
      this.renderSpritesModal(world, me);
    } else if (this.activeModal === 'goddess') {
      this.renderGoddessModal(world, me);
    } else if (this.activeModal === 'chicken_sumo') {
      this.renderChickenSumoModal(world);
    } else if (this.activeModal === 'summary') {
      this.renderSummaryModal(world);
    } else if (this.activeModal === 'menu') {
      this.renderMenuModal(world);
    }

    const nextScrollEl = this.modalLayer.querySelector('.modal-scroll');
    if (nextScrollEl && prevScroll > 0) {
      nextScrollEl.scrollTop = prevScroll;
    }
  }

  private renderBoardModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const activeQuests = (world.quests || []).filter((q) => q.status === 'active');
    const availableQuests = (world.quests || []).filter((q) => q.status === 'available');
    const todayCal = getCalendarDay(world.day);
    const selDay = this.selectedCalDay ?? todayCal;

    const renderQuestTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Progres quest dibagi bersama pasangan! Selesaikan pesanan warga untuk hadiah uang bersama & keakraban ❤️
      </div>

      <div style="font-weight:800;font-size:13px;margin:6px 0;">📌 Quest Aktif (${activeQuests.length})</div>
      ${
        activeQuests.length === 0
          ? `<p style="font-size:12px;color:var(--ink-muted);padding:8px 0;">Belum ada quest aktif. Ambil pesanan dari warga di bawah!</p>`
          : activeQuests
              .map((q) => {
                const giver = VILLAGER_BY_ID[q.giverNpcId];
                const cur = q.kind === 'delivery' && q.itemId ? countItem(me, q.itemId) : q.progress;
                const ready = canCompleteQuest(world, me, q);
                const pct = Math.min(100, Math.round((cur / q.targetQty) * 100));
                const itemDef = q.itemId ? ITEM_BY_ID[q.itemId] : null;
                return `
                  <div class="quest-card ${ready ? 'ready' : ''}">
                    <div class="quest-head">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        ${giver ? `<img class="pixel-img" style="width:28px;height:28px;border-radius:6px;border:1px solid var(--wood-dark);" src="${resolveIcon(`assets/chars/${giver.face}.png`)}" alt="" />` : ''}
                        <div style="min-width:0;">
                          <div style="font-weight:800;font-size:13px;">${this.escapeHtml(q.title)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);">Dari ${this.escapeHtml(giver?.name || 'Desa')} • Hadiah <b class="gold-text">+${q.rewardGold}g</b> & <b>+${q.rewardFriendship}❤️</b></div>
                        </div>
                      </div>
                      ${
                        ready && q.kind !== 'delivery'
                          ? `<button class="cozy-btn sm green" data-complete-q="${q.id}">🎉 Klaim</button>`
                          : ready
                            ? `<span class="mini-pill green">Siap antar!</span>`
                            : `<span class="mini-pill">${Math.min(cur, q.targetQty)}/${q.targetQty}</span>`
                      }
                    </div>
                    <div style="font-size:12px;">${this.escapeHtml(q.description)}</div>
                    <div class="quest-prog"><div class="quest-prog-fill" style="width:${pct}%"></div></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--ink-muted);">
                      <span>${itemDef ? `Butuh: ${itemDef.name} (${cur}/${q.targetQty})` : `Progres: ${cur}/${q.targetQty}`}</span>
                      <span>${ready && q.kind === 'delivery' ? `Temui ${giver?.name} di Alun-Alun!` : q.expiresOnDay ? `Berlaku s/d Hari ${getCalendarDay(q.expiresOnDay)}` : 'Quest Desa'}</span>
                    </div>
                  </div>
                `;
              })
              .join('')
      }

      <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">📬 Papan Pesanan Warga (${availableQuests.length})</div>
      ${
        availableQuests.length === 0
          ? `<p style="font-size:12px;color:var(--ink-muted);padding:8px 0;">Semua pesanan hari ini sudah diambil. Cek lagi besok pagi ya!</p>`
          : availableQuests
              .map((q) => {
                const giver = VILLAGER_BY_ID[q.giverNpcId];
                const itemDef = q.itemId ? ITEM_BY_ID[q.itemId] : null;
                return `
                  <div class="quest-card">
                    <div class="quest-head">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        ${giver ? `<img class="pixel-img" style="width:28px;height:28px;border-radius:6px;border:1px solid var(--wood-dark);" src="${resolveIcon(`assets/chars/${giver.face}.png`)}" alt="" />` : ''}
                        <div style="min-width:0;">
                          <div style="font-weight:800;font-size:13px;">${this.escapeHtml(q.title)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(giver?.name || '')} • ${itemDef ? `${q.targetQty}× ${itemDef.name}` : ''} • <b class="gold-text">+${q.rewardGold}g</b></div>
                        </div>
                      </div>
                      <button class="cozy-btn sm primary" data-accept-q="${q.id}">Ambil</button>
                    </div>
                    <div style="font-size:12px;color:var(--ink-muted);">${this.escapeHtml(q.description)}</div>
                  </div>
                `;
              })
              .join('')
      }
      <div style="margin-top:8px;text-align:center;font-size:11px;color:var(--ink-muted);">
        🏆 Total quest terselesaikan bersama: <b>${world.completedQuestCount || 0}</b>
      </div>
    `;

    const renderVillagersTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Warga berjalan hidup mengikuti jadwal harian di Alun-Alun, Pantai Selatan, & Hutan Rahasia! Sapa setiap hari (+20❤️) dan beri hadiah favoritnya!
      </div>
      ${VILLAGERS.map((v) => {
        const fr = world.friendships?.[v.id];
        const hearts = getNpcHearts(world, v.id);
        const pts = fr?.points || 0;
        const sched = getVillagerScheduleTarget(v, world.minutes, world);
        const isBday = v.birthday === todayCal;
        const knownLoves = fr?.knownLoves || [];
        const knownLikes = fr?.knownLikes || [];
        return `
          <div class="villager-card">
            <img class="pixel-img villager-face" src="${resolveIcon(`assets/chars/${v.face}.png`)}" alt="${this.escapeHtml(v.name)}" />
            <div class="villager-info">
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px;">
                <div>
                  <span style="font-weight:800;font-size:13px;">${this.escapeHtml(v.name)}</span>
                  <span style="font-size:11px;color:var(--ink-muted);"> • ${this.escapeHtml(v.title)}</span>
                </div>
                <span style="font-size:11px;letter-spacing:1px;" title="${pts}/500 poin">${renderHearts(hearts)}</span>
              </div>
              <div style="font-size:11px;color:var(--ink-muted);margin:3px 0 5px;">${this.escapeHtml(v.bio)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px;">
                <span class="mini-pill blue">📍 ${this.escapeHtml(mapDisplayName(sched.map))} • ${this.escapeHtml(sched.place)}</span>
                <span class="mini-pill ${isBday ? 'pink' : ''}">🎂 Hari ${v.birthday}${isBday ? ' (Hari ini!)' : ''}</span>
                <span class="mini-pill ${fr?.talkedToday ? 'green' : ''}">${fr?.talkedToday ? '✔ Disapa' : '○ Belum disapa'}</span>
                <span class="mini-pill ${fr?.giftedToday ? 'green' : ''}">${fr?.giftedToday ? '🎁 Sudah hadiah' : '○ Hadiah'}</span>
              </div>
              <div style="font-size:11px;color:var(--ink-muted);display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
                ${
                  knownLoves.length > 0 || knownLikes.length > 0
                    ? `${knownLoves.length > 0 ? `<span>💕 Favorit: ${knownLoves.map((id) => ITEM_BY_ID[id]?.name || id).join(', ')}</span>` : ''}${knownLikes.length > 0 ? `<span>• 😊 Suka: ${knownLikes.map((id) => ITEM_BY_ID[id]?.name || id).join(', ')}</span>` : ''}`
                    : `<span>💡 Beri hadiah saat mengobrol untuk mengetahui barang kesukaannya.</span>`
                }
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;

    const renderSkillsTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Asah 5 keahlianmu lewat kerja nyata di kebun, gua tambang, kolam/laut, hutan, & pertarungan! Naik level membuka resep canggih, peluang panen <b>⭐/🌟</b>, & bonus Max HP!
      </div>
      ${SKILL_DEFS.map((sk) => {
        const prog = me.skills?.[sk.id] || { xp: 0, level: 1 };
        const lv = prog?.level || 1;
        const curXp = typeof prog?.xp === 'number' ? prog.xp : 0;
        const nextXp = getXpForNextLevel(lv);
        const pct = nextXp === null ? 100 : Math.min(100, Math.round((curXp / Math.max(1, nextXp)) * 100));
        return `
          <div class="skill-card">
            <div class="skill-head">
              <div style="font-weight:800;font-size:13px;">${sk.icon} ${this.escapeHtml(sk.name)}</div>
              <div style="display:flex;align-items:center;gap:5px;">
                <span class="mini-pill amber">Lv.${lv}/10</span>
                <span style="font-size:11px;color:var(--ink-muted);font-weight:700;">${nextXp === null ? 'MAKS ✨' : `${curXp}/${nextXp} XP`}</span>
              </div>
            </div>
            <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(sk.description)}</div>
            <div class="skill-bar"><div class="skill-bar-fill" style="width:${pct}%"></div></div>
            <div class="skill-perks">
              ${sk.milestones
                .map(
                  (m) => `
                  <div class="skill-perk-row ${lv >= m.level ? 'done' : ''}">
                    ${lv >= m.level ? '✅' : '🔒'} <b>Lv.${m.level}:</b> ${this.escapeHtml(m.perk)}
                  </div>`
                )
                .join('')}
            </div>
          </div>`;
      }).join('')}
    `;

    const renderCalendarTab = () => {
      const selBdays = VILLAGERS.filter((v) => v.birthday === selDay);
      const selEvent = CALENDAR_EVENTS.find((e) => e.day === selDay);
      return `
        <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
          Kalender <b>${this.escapeHtml(world.season)}</b> (28 Hari). Beri hadiah di hari ulang tahun warga untuk bonus <b>2× poin pertemanan</b>!
        </div>
        <div class="cal-weekdays">
          <span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span><span>Min</span>
        </div>
        <div class="cal-grid">
          ${Array.from({ length: 28 }, (_, i) => i + 1)
            .map((d) => {
              const bd = VILLAGERS.find((v) => v.birthday === d);
              const ev = CALENDAR_EVENTS.find((e) => e.day === d);
              return `
                <button class="cal-cell ${d === todayCal ? 'today' : ''} ${d === selDay ? 'selected' : ''}" data-cday="${d}">
                  <span class="cal-day">${d}</span>
                  ${
                    bd
                      ? `<img class="pixel-img" src="${resolveIcon(`assets/chars/${bd.face}.png`)}" title="Ulang Tahun ${this.escapeHtml(bd.name)}" alt="" />`
                      : ev
                        ? `<span style="font-size:16px;">${d === 14 ? '🌸' : '🏮'}</span>`
                        : `<span style="height:22px;"></span>`
                  }
                </button>`;
            })
            .join('')}
        </div>
        <div style="margin-top:10px;padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:12px;">
          <div style="font-weight:800;margin-bottom:3px;">📅 ${this.escapeHtml(world.season)} • Hari ${selDay} ${selDay === todayCal ? '(Hari Ini)' : ''}</div>
          ${
            selBdays.length > 0
              ? selBdays
                  .map(
                    (b) => `<div>🎂 <b>Ulang Tahun ${this.escapeHtml(b.name)}</b> (${this.escapeHtml(b.title)}) — Beri hadiah hari ini untuk bonus 2× ❤️!</div>`
                  )
                  .join('')
              : ''
          }
          ${
            selEvent
              ? `<div>✨ <b>${this.escapeHtml(selEvent.title)}</b> — ${this.escapeHtml(selEvent.description)}</div>`
              : ''
          }
          ${
            selBdays.length === 0 && !selEvent
              ? `<div style="color:var(--ink-muted);">Hari berkebun yang tenang di Our Village 🌱</div>`
              : ''
          }
        </div>
      `;
    };

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>📋 Papan Desa & Keahlian</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="mode-tabs four" style="margin-bottom:10px;">
            <button class="mode-tab ${this.boardTab === 'quests' ? 'active' : ''}" data-btab="quests">📋 Quest</button>
            <button class="mode-tab ${this.boardTab === 'villagers' ? 'active' : ''}" data-btab="villagers">❤️ Warga</button>
            <button class="mode-tab ${this.boardTab === 'skills' ? 'active' : ''}" data-btab="skills">🎓 Skill</button>
            <button class="mode-tab ${this.boardTab === 'calendar' ? 'active' : ''}" data-btab="calendar">📅 Kalender</button>
          </div>
          <div class="modal-scroll">
            ${
              this.boardTab === 'quests'
                ? renderQuestTab()
                : this.boardTab === 'villagers'
                  ? renderVillagersTab()
                  : this.boardTab === 'skills'
                    ? renderSkillsTab()
                    : renderCalendarTab()
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-btab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.boardTab = b.dataset.btab as BoardTab;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-accept-q]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestAcceptQuest(b.dataset.acceptQ!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-complete-q]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestCompleteQuest(b.dataset.completeQ!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cday]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedCalDay = Number(b.dataset.cday);
        this.renderModal();
      });
    });
  }

  // ---------- v5: Balai Desa (Community Hall 4 Bundles) ----------
  private renderCommunityHallModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const activeBundle = COMMUNITY_BUNDLES.find((b) => b.id === this.bundleTab) || COMMUNITY_BUNDLES[0];
    const doneCountAll = COMMUNITY_BUNDLES.filter((b) => (world.bundles?.[b.id]?.length || 0) >= b.slots.length).length;
    const doneSlots = world.bundles?.[activeBundle.id] || [];
    const bundleComplete = doneSlots.length >= activeBundle.slots.length;
    const progPct = Math.round((doneSlots.length / activeBundle.slots.length) * 100);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🏛️ Balai Desa (Bundel)</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="mini-pill ${doneCountAll === 4 ? 'green' : 'amber'}">🏆 ${doneCountAll}/4 Tuntas</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Sumbangkan hasil panen, tambang, ikan, & kuliner bersama pasangan untuk membuka <b>Rumah Kaca</b>, <b>Hutan Rahasia & Onsen</b>, <b>Bibit Pohon Buah</b>, & <b>+10⚡ Max Energi</b>!
          </div>
          <div class="mode-tabs four" style="margin-bottom:10px;">
            ${COMMUNITY_BUNDLES.map((b) => {
              const cnt = world.bundles?.[b.id]?.length || 0;
              const full = cnt >= b.slots.length;
              return `<button class="mode-tab ${this.bundleTab === b.id ? 'active' : ''}" data-brm="${b.id}">
                ${b.icon} ${cnt}/${b.slots.length}${full ? '✔' : ''}
              </button>`;
            }).join('')}
          </div>
          <div class="modal-scroll">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
              <span style="font-weight:800;font-size:14px;">${activeBundle.icon} ${this.escapeHtml(activeBundle.name)}</span>
              <span class="mini-pill ${bundleComplete ? 'green' : 'amber'}">${doneSlots.length}/${activeBundle.slots.length} Slot</span>
            </div>
            <div class="skill-bar" style="margin-bottom:10px;"><div class="skill-bar-fill" style="width:${progPct}%"></div></div>

            ${activeBundle.slots
              .map((slot) => {
                const isDone = doneSlots.includes(slot.id);
                const minQ = slot.minQuality || 0;
                const have = countItemWithMinQuality(me, slot.acceptedItemIds, minQ);
                const canGive = !isDone && have >= slot.qty;
                return `
                  <div class="bundle-card ${isDone ? 'done' : canGive ? 'ready' : ''}">
                    <div class="bundle-icons">
                      ${slot.acceptedItemIds
                        .slice(0, 2)
                        .map((id) => {
                          const it = ITEM_BY_ID[id];
                          return it ? `<img class="pixel-img" src="${resolveIcon(it.icon)}" alt="${this.escapeHtml(it.name)}" />` : '';
                        })
                        .join('')}
                    </div>
                    <div class="shop-info">
                      <div class="shop-name">
                        ${this.escapeHtml(slot.label)}
                        ${minQ === 1 ? `<span class="mini-pill amber" style="margin-left:4px;">⭐ Perak+</span>` : ''}
                      </div>
                      <div class="shop-desc">
                        ${isDone ? '✔ Sudah disumbangkan bersama!' : `Di tasmu: ${have}/${slot.qty} siap sumbang`}
                      </div>
                    </div>
                    ${
                      isDone
                        ? `<span class="mini-pill green">✔ Tuntas</span>`
                        : `<button class="cozy-btn sm ${canGive ? 'green' : ''}" data-cbundle="${activeBundle.id}" data-cslot="${slot.id}" ${canGive ? '' : 'disabled'}>🏛️ Sumbang</button>`
                    }
                  </div>`;
              })
              .join('')}

            <div class="bundle-reward-box">
              <b>🎁 Hadiah Menuntaskan Bundel Ini:</b><br/>
              ${this.escapeHtml(activeBundle.rewardTitle)}
              ${bundleComplete ? `<div style="margin-top:4px;color:#166534;font-weight:800;">✅ Hadiah Bundel Ini Sudah Terbuka!</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-brm]').forEach((b) => {
      b.addEventListener('click', () => {
        this.bundleTab = b.dataset.brm as BundleRoomId;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cbundle]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestContributeBundle(b.dataset.cbundle as BundleRoomId, b.dataset.cslot!);
      });
    });
  }

  private renderShopModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const farmLv = getSkillLevel(me, 'farming');
    const canTrees = Boolean(world.fruitTreesUnlocked || farmLv >= 4);
    const seasonalStock = getSeasonalShopItems(world.season, {
      fruitTreesUnlocked: world.fruitTreesUnlocked,
      farmingLevel: farmLv,
    });
    const sellable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.category !== 'weapon' && x.def.sellPrice > 0);
    const hasDiscount = getNpcHearts(world, 'pak_budi') >= 3;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🏪 Toko Benih Pak Budi</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <span class="mini-pill amber">${seasonEmoji(world.season)} Stok ${this.escapeHtml(world.season)}</span>
            ${hasDiscount ? `<span class="mini-pill green">🎉 Diskon Persahabatan (3❤️) -10%</span>` : ''}
            ${canTrees ? `<span class="mini-pill green">🍎 Bibit Pohon Buah Terbuka!</span>` : `<span class="mini-pill">🔒 Pohon Buah: Bundel Ikan / Bertani Lv.4</span>`}
          </div>
          <div style="display:flex;gap:6px;margin-bottom:10px;">
            <button class="mode-tab ${this.shopTab === 'buy' ? 'active' : ''}" data-stab="buy" style="flex:1;">🌱 Beli Benih & Bekal</button>
            <button class="mode-tab ${this.shopTab === 'sell' ? 'active' : ''}" data-stab="sell" style="flex:1;">💰 Jual Barang</button>
          </div>
          <div class="modal-scroll">
            ${
              this.shopTab === 'buy'
                ? seasonalStock
                    .map((it) => {
                      const price = getShopBuyPrice(world, it.id);
                      return `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(it.icon)}" alt="${this.escapeHtml(it.name)}" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(it.name)} <span class="gold-text">(${price}g)</span></div>
                      <div class="shop-desc">${this.escapeHtml(it.description)}</div>
                    </div>
                    <button class="cozy-btn sm green" data-buy="${it.id}" data-qty="1" ${world.gold < price ? 'disabled' : ''}>+1</button>
                    <button class="cozy-btn sm" data-buy="${it.id}" data-qty="5" ${world.gold < price * 5 ? 'disabled' : ''}>+5</button>
                  </div>`;
                    })
                    .join('')
                : sellable.length === 0
                  ? `<p style="text-align:center;color:var(--ink-muted);font-size:13px;padding:24px 0;">Belum ada hasil panen, ikan, atau barang di tas untuk dijual.</p>`
                  : sellable
                      .map(({ slot, idx, def }) => {
                        const unit = getItemSellPrice(def!.id, slot!.quality);
                        const qTag = getQualityLabel(slot!.quality);
                        return `
                    <div class="shop-row">
                      <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                      <div class="shop-info">
                        <div class="shop-name">${this.escapeHtml(def!.name)}${qTag} ×${slot!.qty}</div>
                        <div class="shop-desc">Harga jual: <b>${unit}g</b> / buah</div>
                      </div>
                      <button class="cozy-btn sm" data-sell="${idx}" data-qty="1">Jual 1</button>
                      <button class="cozy-btn sm primary" data-sell="${idx}" data-qty="${slot!.qty}">Semua</button>
                    </div>`;
                      })
                      .join('')
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.shopTab = b.dataset.stab as 'buy' | 'sell';
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestBuy(b.dataset.buy!, Number(b.dataset.qty)));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestSell(Number(b.dataset.sell), Number(b.dataset.qty)));
    });
  }

  private renderRecipeCards(
    me: NonNullable<ReturnType<GameController['getLocalPlayer']>>,
    recipes: RecipeDef[],
    actionAttr: string,
    btnLabel: string
  ): string {
    return recipes
      .map((rec) => {
        const out = ITEM_BY_ID[rec.outputId];
        if (!out) return '';
        const skillOk = hasRecipeSkill(me, rec);
        const ok = canMakeRecipe(me, rec);
        const skDef = rec.reqSkill ? SKILL_BY_ID[rec.reqSkill] : null;
        return `
          <div class="recipe-card ${ok ? 'ready' : ''}">
            <div class="recipe-head">
              <img class="pixel-img" src="${resolveIcon(out.icon)}" alt="${this.escapeHtml(out.name)}" />
              <div class="shop-info">
                <div class="shop-name">
                  ${this.escapeHtml(out.name)}${rec.outputQty > 1 ? ` ×${rec.outputQty}` : ''}
                  ${out.energyRestore ? `<span class="mini-pill green" style="margin-left:4px;">⚡+${out.energyRestore}</span>` : ''}
                  ${out.hpRestore ? `<span class="mini-pill pink" style="margin-left:4px;">❤️+${out.hpRestore}</span>` : ''}
                  ${out.sellPrice > 0 ? `<span class="gold-text" style="font-size:11px;margin-left:4px;">💰${out.sellPrice}g</span>` : ''}
                </div>
                <div class="shop-desc">${this.escapeHtml(out.description)}</div>
              </div>
              <button class="cozy-btn sm ${ok ? 'green' : ''}" ${actionAttr}="${rec.id}" ${ok ? '' : 'disabled'}>${skillOk ? btnLabel : '🔒 Kunci'}</button>
            </div>
            <div class="recipe-ings">
              ${
                rec.reqSkill && rec.reqLevel
                  ? `<span class="ing-pill ${skillOk ? 'ok' : 'miss'}">${skillOk ? '✅' : '🔒'} ${skDef?.icon || ''} ${skDef?.name || rec.reqSkill} Lv.${rec.reqLevel}</span>`
                  : ''
              }
              ${rec.ingredients
                .map((ing) => {
                  const isAnyFish = ing.itemId === 'ANY_FISH';
                  const def = isAnyFish ? ITEM_BY_ID['fish_mas'] : ITEM_BY_ID[ing.itemId];
                  const have = countItem(me, ing.itemId);
                  const enough = have >= ing.qty;
                  const label = isAnyFish ? 'Ikan Apa Saja' : def?.name || ing.itemId;
                  return `
                    <span class="ing-pill ${enough ? 'ok' : 'miss'}">
                      ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="" />` : ''}
                      ${this.escapeHtml(label)} ${have}/${ing.qty}
                    </span>`;
                })
                .join('')}
            </div>
          </div>`;
      })
      .join('');
  }

  private renderKitchenModal(me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const world = this.controller.world;
    const tvUnlocked = new Set(world?.tvUnlockedRecipes || []);
    const tvRecipeIds = new Set(TV_COOKING_SHOWS.map((e) => e.recipeId));
    const availableRecipes = COOKING_RECIPES.filter((r) => !tvRecipeIds.has(r.id) || tvUnlocked.has(r.id));
    const lockedTvCount = TV_COOKING_SHOWS.filter((e) => !tvUnlocked.has(e.recipeId)).length;
    const hasSeasoning = Boolean(world?.tvOwnedItems?.includes('tv_seasoning'));

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🍳 Dapur Kita</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Masak hasil panen &amp; ikan segar menjadi hidangan hangat!${hasSeasoning ? ' <b style="color:#1b7a4a;">🧂 Set Bumbu TV Aktif (+25% ⚡/❤️)!</b>' : ''}
            ${lockedTvCount > 0 ? ` <br/>📺 Tonton <b>Ch.2 Acara Masak TV</b> di rumah untuk membuka ${lockedTvCount} resep rahasia tambahan!` : ''}
          </div>
          <div class="modal-scroll">
            ${this.renderRecipeCards(me, availableRecipes, 'data-cook', '🍳 Masak')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cook]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestCook(b.dataset.cook!));
    });
  }

  private renderCraftModal(me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🔨 Merakit Benda Kebun</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Rakit <b>Sprinkler</b> otomatis, <b>Peti Bersama</b> untuk berbagi barang berdua, <b>Pagar</b>, & <b>Lentera</b> yang menyala saat senja!
          </div>
          <div class="modal-scroll">
            ${this.renderRecipeCards(me, CRAFTING_RECIPES, 'data-craft', '🔨 Rakit')}
            <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:11px;color:var(--ink-muted);">
              💡 <b>Tip:</b> Pilih benda rakitan di Hotbar lalu tekan <b>Spasi</b> atau klik petak kosong di Kebun Kita untuk memasangnya. Gunakan Kapak/Beliung untuk mengambilnya kembali!
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-craft]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestCraft(b.dataset.craft!));
    });
  }

  private renderChestModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const key = this.activeChestKey;
    const chest = key ? world.chests?.[key] : null;
    if (!key || !chest) {
      this.openModal(null);
      return;
    }

    const depositable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool');

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🧰 Peti Bersama</h2>
            <div style="display:flex;gap:5px;align-items:center;">
              <button class="cozy-btn sm" id="ov-chest-sort" title="Rapikan & gabungkan tumpukan di peti">✨ Urutkan</button>
              <button class="cozy-btn sm green" id="ov-chest-qstack" title="Tumpuk otomatis item yang sudah ada di peti">📥 Tumpuk Cepat</button>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Peti ini bisa dibuka kamu &amp; pasangan kapan saja! Klik slot di peti untuk mengambil barang ke tasmu, atau klik <b>📥 Tumpuk Cepat</b> untuk memindahkan barang sejenis secara instan.
          </div>
          <div class="modal-scroll">
            <div style="font-weight:800;font-size:12px;margin-bottom:5px;">📦 Isi Peti (${chest.filter(Boolean).length}/${chest.length} terisi)</div>
            <div class="chest-grid">
              ${chest
                .map((slot, idx) => {
                  const def = slot ? ITEM_BY_ID[slot.itemId] : null;
                  return `
                    <button class="inv-slot" data-cwithdraw="${idx}" data-cqty="${slot?.qty || 0}" ${slot ? '' : 'disabled'} title="${def ? `Ambil ${this.escapeHtml(def.name)}${getQualityLabel(slot?.quality)} ×${slot!.qty}` : 'Kosong'}">
                      ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
                      ${qualityStarHtml(slot?.quality)}
                      ${slot && slot.qty > 1 ? `<span class="inv-qty">${slot.qty}</span>` : ''}
                    </button>`;
                })
                .join('')}
            </div>

            <div style="font-weight:800;font-size:12px;margin-bottom:6px;">🎒 Simpan dari Tasmu</div>
            ${
              depositable.length === 0
                ? `<p style="text-align:center;color:var(--ink-muted);font-size:12px;padding:12px 0;">Tidak ada barang di tas untuk disimpan (alat tetap di tas pribadimu).</p>`
                : depositable
                    .map(
                      ({ slot, idx, def }) => `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(def!.name)}${getQualityLabel(slot!.quality)} ×${slot!.qty}</div>
                      <div class="shop-desc">${this.escapeHtml(def!.description)}</div>
                    </div>
                    <button class="cozy-btn sm" data-cdep="${idx}" data-qty="1">Simpan 1</button>
                    <button class="cozy-btn sm green" data-cdep="${idx}" data-qty="${slot!.qty}">Semua</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-chest-sort')?.addEventListener('click', () => {
      this.controller.requestSortInventory(key);
    });
    this.modalLayer.querySelector('#ov-chest-qstack')?.addEventListener('click', () => {
      this.controller.requestQuickStackChest(key);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cwithdraw]').forEach((b) => {
      b.addEventListener('click', () => {
        const qty = Number(b.dataset.cqty);
        if (qty > 0) this.controller.requestChestWithdraw(key, Number(b.dataset.cwithdraw), qty);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cdep]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestChestDeposit(key, Number(b.dataset.cdep), Number(b.dataset.qty));
      });
    });
  }

  public startFishing(data: { fishId: string; tx: number; ty: number; usedBait?: boolean }) {
    this.stopFishing();
    const fish = FISH_BY_ID[data.fishId];
    const diff = fish?.difficulty || 1;
    const me = this.controller.getLocalPlayer();
    const world = this.controller.world;
    const fishLv = me ? getSkillLevel(me, 'fishing') : 1;
    const bundleBonus = world?.fruitTreesUnlocked ? 5 : 0;
    const baseWidth = Math.min(48, Math.max(19, 34 - diff * 4 + (fishLv - 1) * 2.2 + bundleBonus));
    const barWidth = world?.iridiumRodUnlocked ? Math.min(58, Math.round(baseWidth * 1.2)) : baseWidth;
    const usedBait = Boolean(data.usedBait);

    const session: FishingSession = {
      fishId: data.fishId,
      usedBait,
      phase: 'waiting',
      waitTimer: null,
      rafId: null,
      holding: false,
      barPos: 50 - barWidth / 2,
      barVel: 0,
      barWidth,
      fishPos: 50,
      fishTarget: 35 + Math.random() * 30,
      fishRetargetAt: 0,
      progress: 30,
      lastTs: performance.now(),
    };
    this.fishingSession = session;
    this.renderFishingWaiting();
    this.syncInputLock();

    const waitMs = usedBait ? 520 + Math.random() * 520 : 1100 + Math.random() * 1100;
    session.waitTimer = window.setTimeout(() => {
      if (this.fishingSession !== session) return;
      session.phase = 'reeling';
      session.lastTs = performance.now();
      session.fishRetargetAt = session.lastTs + 800;
      audio.playSfx('bite');
      this.renderFishingReeling();
      this.runFishingLoop();
    }, waitMs);
  }

  public stopFishing() {
    if (!this.fishingSession) return;
    if (this.fishingSession.waitTimer !== null) {
      window.clearTimeout(this.fishingSession.waitTimer);
    }
    if (this.fishingSession.rafId !== null) {
      window.cancelAnimationFrame(this.fishingSession.rafId);
    }
    this.fishingSession = null;
    this.fishingLayer.innerHTML = '';
    this.syncInputLock();
  }

  private renderFishingWaiting() {
    const curMap = this.controller.getLocalPlayer()?.map;
    const locTitle =
      curMap === 'island'
        ? 'Memancing di Pulau Kenangan'
        : curMap === 'beach'
          ? 'Memancing di Pantai Selatan'
          : 'Memancing di Kolam';
    const hasBait = Boolean(this.fishingSession?.usedBait);
    const hasIridium = Boolean(this.controller.world?.iridiumRodUnlocked);
    this.fishingLayer.innerHTML = `
      <div class="fishing-backdrop pointer-auto">
        <div class="cozy-panel fishing-card">
          <h3 style="margin:0 0 4px;">🎣 ${locTitle}</h3>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;">
            ${hasBait ? `<span class="mini-pill green">🪱 Umpan Aktif (2× Lebih Cepat!)</span>` : ''}
            ${hasIridium ? `<span class="mini-pill amber">✨ Pancing Iridium (+20% Zona!)</span>` : ''}
          </div>
          <div class="fish-bobber-wrap">
            <div class="fish-bobber">🛟</div>
            <div style="font-size:13px;font-weight:700;color:var(--ink-muted);">Menunggu ikan menyambar kail...</div>
          </div>
          <button id="ov-fish-cancel" class="cozy-btn sm">Batal</button>
        </div>
      </div>
    `;
    this.fishingLayer.querySelector('#ov-fish-cancel')?.addEventListener('click', () => {
      this.stopFishing();
      this.showToast('Kail ditarik kembali.');
    });
  }

  private renderFishingReeling() {
    const s = this.fishingSession;
    if (!s) return;
    const itemDef = ITEM_BY_ID[s.fishId];
    const iconUrl = resolveIcon(itemDef?.icon || 'assets/items/fish_mas.png');

    this.fishingLayer.innerHTML = `
      <div class="fishing-backdrop pointer-auto">
        <div class="cozy-panel fishing-card">
          <div style="font-weight:800;font-size:16px;color:var(--rose-dark);margin-bottom:2px;">❗ Ikan Menyambar!</div>
          <div style="font-size:12px;color:var(--ink-muted);">Tahan <b>Spasi</b> atau tombol di bawah agar ikan tetap di zona hijau!</div>
          <div class="fish-water-track">
            <div id="ov-fish-zone" class="fish-catch-zone" style="left:${s.barPos}%;width:${s.barWidth}%;"></div>
            <img id="ov-fish-icon" class="pixel-img fish-marker" src="${iconUrl}" alt="" style="left:${s.fishPos}%;" />
          </div>
          <div class="fish-prog-track">
            <div id="ov-fish-prog" class="fish-prog-fill" style="width:${s.progress}%;"></div>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="ov-fish-hold" class="cozy-btn primary fish-hold-btn" style="flex:1;">🎣 TAHAN UNTUK TARIK</button>
            <button id="ov-fish-cancel" class="cozy-btn sm">✕</button>
          </div>
        </div>
      </div>
    `;

    const holdBtn = this.fishingLayer.querySelector('#ov-fish-hold') as HTMLButtonElement | null;
    if (holdBtn) {
      holdBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.fishingSession) this.fishingSession.holding = true;
      });
      const release = () => {
        if (this.fishingSession) this.fishingSession.holding = false;
      };
      holdBtn.addEventListener('pointerup', release);
      holdBtn.addEventListener('pointerleave', release);
      holdBtn.addEventListener('pointercancel', release);
    }
    this.fishingLayer.querySelector('#ov-fish-cancel')?.addEventListener('click', () => {
      this.stopFishing();
      this.showToast('Kail ditarik kembali.');
    });
  }

  private runFishingLoop() {
    const s = this.fishingSession;
    if (!s || s.phase !== 'reeling') return;

    const fishDef = FISH_BY_ID[s.fishId];
    const diff = fishDef?.difficulty || 1;
    const zoneEl = this.fishingLayer.querySelector('#ov-fish-zone') as HTMLDivElement | null;
    const fishEl = this.fishingLayer.querySelector('#ov-fish-icon') as HTMLImageElement | null;
    const progEl = this.fishingLayer.querySelector('#ov-fish-prog') as HTMLDivElement | null;

    const step = (ts: number) => {
      if (this.fishingSession !== s) return;
      const dt = Math.min(0.05, Math.max(0.004, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      // Catch bar physics: holding pushes right, releasing glides left
      const accel = s.holding ? 145 : -125;
      s.barVel = Math.max(-72, Math.min(72, s.barVel + accel * dt));
      s.barPos += s.barVel * dt;
      const maxPos = 100 - s.barWidth;
      if (s.barPos <= 0) {
        s.barPos = 0;
        s.barVel = Math.max(0, -s.barVel * 0.25);
      } else if (s.barPos >= maxPos) {
        s.barPos = maxPos;
        s.barVel = Math.min(0, -s.barVel * 0.25);
      }

      // Fish AI: cozy smooth swimming with occasional darts based on difficulty
      if (ts >= s.fishRetargetAt) {
        const span = 18 + diff * 14;
        const next = Math.max(8, Math.min(92, s.fishPos + (Math.random() * 2 - 1) * span));
        s.fishTarget = next;
        s.fishRetargetAt = ts + Math.max(520, 1450 - diff * 210) + Math.random() * 550;
      }
      const fishSpeed = 18 + diff * 11;
      const fdx = s.fishTarget - s.fishPos;
      if (Math.abs(fdx) > 0.4) {
        s.fishPos += Math.sign(fdx) * Math.min(Math.abs(fdx), fishSpeed * dt);
      }

      const caughtInside = s.fishPos >= s.barPos - 2.5 && s.fishPos <= s.barPos + s.barWidth + 2.5;
      s.progress = Math.max(0, Math.min(100, s.progress + (caughtInside ? 28 : -13) * dt));

      if (zoneEl) {
        zoneEl.style.left = `${s.barPos}%`;
        zoneEl.classList.toggle('locked', caughtInside);
      }
      if (fishEl) {
        fishEl.style.left = `${s.fishPos}%`;
      }
      if (progEl) {
        progEl.style.width = `${s.progress}%`;
      }

      if (s.progress >= 100) {
        const wonFishId = s.fishId;
        const usedBait = s.usedBait;
        this.stopFishing();
        this.controller.requestCatchFish(wonFishId, usedBait);
        return;
      }
      if (s.progress <= 0) {
        this.stopFishing();
        audio.playSfx('ui_no');
        this.showToast('Ikan berhasil lolos! Coba pancing lagi ya 🐟');
        return;
      }

      s.rafId = window.requestAnimationFrame(step);
    };

    s.rafId = window.requestAnimationFrame(step);
  }

  private renderShippingModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const queued = Object.entries(world.shippingBin).filter(([, q]) => q > 0);
    const estGold = queued.reduce((acc, [rawKey, q]) => {
      const { itemId, quality } = parseShippingKey(rawKey);
      return acc + getItemSellPrice(itemId, quality) * q;
    }, 0);
    const shippable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.category !== 'weapon' && x.def.sellPrice > 0);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>📦 Kotak Kirim</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Barang di Kotak Kirim akan terjual otomatis saat kalian tidur malam ini!
            ${
              queued.length > 0
                ? `<div style="margin-top:4px;color:var(--ink);font-weight:700;">Di dalam kotak: ${queued
                    .map(([rawKey, q]) => {
                      const { itemId, quality } = parseShippingKey(rawKey);
                      return `${ITEM_BY_ID[itemId]?.name || itemId}${getQualityLabel(quality)} ×${q}`;
                    })
                    .join(', ')} (Est. <span class="gold-text">+${estGold}g</span>)</div>`
                : ''
            }
          </div>
          <div class="modal-scroll">
            ${
              shippable.length === 0
                ? `<p style="text-align:center;color:var(--ink-muted);font-size:13px;padding:20px 0;">Tasmu belum memiliki hasil panen, ikan, atau bahan untuk dikirim.</p>`
                : shippable
                    .map(({ slot, idx, def }) => {
                      const unit = getItemSellPrice(def!.id, slot!.quality);
                      const qTag = getQualityLabel(slot!.quality);
                      return `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(def!.name)}${qTag} ×${slot!.qty}</div>
                      <div class="shop-desc">Nilai jual: <b>${unit}g</b> / buah</div>
                    </div>
                    <button class="cozy-btn sm" data-ship="${idx}" data-qty="1">Kirim 1</button>
                    <button class="cozy-btn sm green" data-ship="${idx}" data-qty="${slot!.qty}">Semua</button>
                  </div>`;
                    })
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestShip(Number(b.dataset.ship), Number(b.dataset.qty)));
    });
  }

  private renderInventoryModal(me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const inspectIdx = this.swapFromSlot !== null ? this.swapFromSlot : me.selectedSlot;
    const selSlot = me.inventory[inspectIdx];
    const selDef = selSlot ? ITEM_BY_ID[selSlot.itemId] : null;
    const rings: [string | null, string | null] = me.rings || [null, null];

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🎒 Tas ${this.escapeHtml(me.name)} <span class="mini-pill">${me.inventory.length} Slot</span></h2>
            <div style="display:flex;gap:5px;align-items:center;">
              <button class="cozy-btn sm" id="ov-bag-sort" title="Rapikan isi tas (slot 1–9 hotbar tetap terjaga!)">✨ Urutkan</button>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>

          <div class="ring-equip-bar">
            <span class="ring-bar-label">💍 Cincin Aktif:</span>
            ${([0, 1] as const)
              .map((rIdx) => {
                const rid = rings[rIdx];
                const rDef = rid ? ITEM_BY_ID[rid] : null;
                return `
                  <button class="ring-slot-chip ${rDef ? 'equipped' : ''}" data-unequip-ring="${rIdx}" ${rDef ? '' : 'disabled'} title="${rDef ? `${this.escapeHtml(rDef.name)} — Klik untuk melepas ke tas` : `Slot Cincin ${rIdx + 1} kosong`}">
                    ${
                      rDef
                        ? `<img class="pixel-img" src="${resolveIcon(rDef.icon)}" alt="" /><span>${this.escapeHtml(rDef.name)}</span><span class="ring-x">✕</span>`
                        : `<span style="opacity:0.65;">Slot Cincin ${rIdx + 1}</span>`
                    }
                  </button>`;
              })
              .join('')}
          </div>

          <div style="font-size:11px;color:var(--ink-muted);margin-bottom:8px;">
            Klik slot untuk melihat detail, lalu klik slot lain untuk menukar posisi (slot 1–9 muncul di Hotbar bawah).
          </div>
          <div class="modal-scroll">
            <div class="bag-grid">
              ${me.inventory
                .map((slot, idx) => {
                  const def = slot ? ITEM_BY_ID[slot.itemId] : null;
                  const isHighlighted = this.swapFromSlot === idx || (this.swapFromSlot === null && me.selectedSlot === idx);
                  return `
                    <button class="inv-slot ${isHighlighted ? 'selected' : ''}" data-bslot="${idx}" title="${def ? this.escapeHtml(`${def.name}${getQualityLabel(slot?.quality)}`) : `Slot ${idx + 1}`}">
                      ${idx < 9 ? `<span class="inv-num">${idx + 1}</span>` : ''}
                      ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
                      ${qualityStarHtml(slot?.quality)}
                      ${slot && slot.qty > 1 ? `<span class="inv-qty">${slot.qty}</span>` : ''}
                    </button>`;
                })
                .join('')}
            </div>

            ${
              selDef
                ? `<div style="margin-top:12px;padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                      <img class="pixel-img" style="width:32px;height:32px;flex-shrink:0;" src="${resolveIcon(selDef.icon)}" alt="" />
                      <div style="min-width:0;">
                        <div style="font-weight:800;font-size:13px;">${this.escapeHtml(selDef.name)}${getQualityLabel(selSlot?.quality)}${selSlot && selSlot.qty > 1 ? ` ×${selSlot.qty}` : ''}</div>
                        <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(selDef.description)}${selDef.sellPrice > 0 ? ` • Nilai ${getItemSellPrice(selDef.id, selSlot?.quality)}g` : ''}</div>
                      </div>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      ${
                        selDef.category === 'ring'
                          ? `<button class="cozy-btn sm primary" data-equip-ring="0">💍 Pasang Slot 1</button>
                             <button class="cozy-btn sm green" data-equip-ring="1">💍 Pasang Slot 2</button>`
                          : ''
                      }
                      ${
                        selDef.energyRestore || selDef.hpRestore
                          ? `<button id="ov-eat-btn" class="cozy-btn sm green">🍽️ Pakai (${selDef.energyRestore ? `+${selDef.energyRestore}⚡` : ''}${selDef.energyRestore && selDef.hpRestore ? ' ' : ''}${selDef.hpRestore ? `+${selDef.hpRestore}❤️` : ''})</button>`
                          : ''
                      }
                    </div>
                  </div>`
                : `<div style="margin-top:12px;padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:12px;color:var(--ink-muted);text-align:center;">
                    Slot kosong. Pilih item di atas untuk melihat info atau memindahkannya.
                  </div>`
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-bag-sort')?.addEventListener('click', () => {
      this.swapFromSlot = null;
      this.controller.requestSortInventory();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-unequip-ring]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestUnequipRing(Number(b.dataset.unequipRing) as 0 | 1);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-equip-ring]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestEquipRing(inspectIdx, Number(b.dataset.equipRing) as 0 | 1);
        this.swapFromSlot = null;
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-bslot]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.bslot);
        if (this.swapFromSlot === null) {
          this.swapFromSlot = idx;
          if (idx < 9) this.controller.selectSlot(idx);
          this.renderModal();
        } else if (this.swapFromSlot === idx) {
          this.swapFromSlot = null;
          this.renderModal();
        } else {
          this.controller.swapInventorySlots(this.swapFromSlot, idx);
          this.swapFromSlot = null;
          this.renderModal();
        }
      });
    });
    this.modalLayer.querySelector('#ov-eat-btn')?.addEventListener('click', () => {
      this.controller.requestEat(inspectIdx);
      this.swapFromSlot = null;
    });
  }

  private renderSummaryModal(world: WorldState) {
    const sum = world.daySummary;
    if (!sum) {
      this.openModal(null);
      return;
    }
    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card" style="text-align:center;">
          <div class="modal-header" style="justify-content:center;">
            <h2>🌙 Ringkasan ${this.escapeHtml(sum.season)} • Hari ${getCalendarDay(sum.dayFinished)}</h2>
          </div>
          ${
            sum.passedOut
              ? `<div style="margin-bottom:10px;padding:8px;border-radius:8px;background:#fde2e4;font-size:12px;font-weight:700;color:#8c1d30;">
                  Kalian ketiduran lewat jam 02:00! Energi pagi ini hanya pulih setengah.
                </div>`
              : `<div style="margin-bottom:10px;font-size:13px;color:var(--ink-muted);">Tidur nyenyak di Rumah Kita. Semua tanaman yang disiram telah tumbuh! 🌱</div>`
          }
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-bottom:10px;">
            ${sum.tomorrowWeather ? `<span class="mini-pill blue">Cuaca pagi ini: ${getWeatherLabel(sum.tomorrowWeather)}</span>` : ''}
            ${sum.seasonChangedTo ? `<span class="mini-pill amber">${seasonEmoji(sum.seasonChangedTo)} Musim baru: ${this.escapeHtml(sum.seasonChangedTo)}!</span>` : ''}
          </div>
          ${
            sum.eventNote
              ? `<div class="mini-pill pink" style="margin-bottom:10px;padding:6px 10px;justify-content:center;">${this.escapeHtml(sum.eventNote)}</div>`
              : ''
          }
          <div class="modal-scroll" style="text-align:left;margin-bottom:12px;">
            ${
              sum.entries.length === 0
                ? `<p style="text-align:center;color:var(--ink-muted);font-size:13px;padding:12px 0;">Tidak ada barang di Kotak Kirim hari ini.</p>`
                : sum.entries
                    .map((en) => {
                      const def = ITEM_BY_ID[en.itemId];
                      return `<div class="shop-row">
                        ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="" />` : ''}
                        <div class="shop-info"><div class="shop-name">${this.escapeHtml(def?.name || en.itemId)}${getQualityLabel(en.quality)} ×${en.qty}</div></div>
                        <div class="gold-text" style="font-weight:800;">+${en.qty * en.unitPrice}g</div>
                      </div>`;
                    })
                    .join('')
            }
            <div style="display:flex;justify-content:space-between;padding:10px 8px;border-top:2px solid var(--wood-light);font-weight:800;font-size:15px;">
              <span>Total Penghasilan Hari Ini</span>
              <span class="gold-text">+${sum.totalGold}g</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:2px 8px;font-size:13px;color:var(--ink-muted);">
              <span>Uang Bersama Sekarang</span>
              <b>${world.gold}g</b>
            </div>
          </div>
          <button id="ov-sum-ok" class="cozy-btn primary" style="width:100%;">☀️ Bangun di ${this.escapeHtml(world.season)} • Hari ${getCalendarDay(world.day)}</button>
        </div>
      </div>
    `;
    this.modalLayer.querySelector('#ov-sum-ok')?.addEventListener('click', () => {
      this.controller.requestConfirmSummary();
    });
  }

  private renderMenuModal(world: WorldState) {
    const isHost = this.controller.isHostAuthority();
    const musPct = Math.round(audio.getMusicVolume() * 100);
    const sfxPct = Math.round(audio.getSfxVolume() * 100);
    const st = audio.getStatus();
    const statusText = st.muted
      ? '🔇 Suara Dibisukan'
      : st.error
        ? `⚠️ ${st.error}`
        : st.loadingBgm
          ? '⏳ Memuat musik...'
          : st.playingBgm
            ? `▶ ${st.trackLabel}${world.weather === 'hujan' ? ' + 🌧️' : ''}`
            : `♪ ${st.trackLabel}`;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>⚙️ Pengaturan Our Village v6 <span class="mini-pill">Slot ${this.controller.activeSaveSlot + 1}</span></h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="modal-scroll" style="display:flex;flex-direction:column;gap:10px;">
            <div class="audio-box">
              <div class="audio-head">
                <div style="font-weight:800;font-size:13px;">🎵 Musik &amp; Efek Suara</div>
                <span id="ov-audio-status" class="mini-pill ${st.muted ? '' : st.error ? 'pink' : st.playingBgm ? 'green' : 'amber'}">
                  ${this.escapeHtml(statusText)}
                </span>
              </div>
              <label class="slider-row">
                <span>🎶 Musik</span>
                <input id="ov-vol-music" class="cozy-range" type="range" min="0" max="100" value="${musPct}" />
                <span id="ov-vol-music-val">${musPct}%</span>
              </label>
              <label class="slider-row">
                <span>🔔 Efek SFX</span>
                <input id="ov-vol-sfx" class="cozy-range" type="range" min="0" max="100" value="${sfxPct}" />
                <span id="ov-vol-sfx-val">${sfxPct}%</span>
              </label>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <button id="ov-menu-mute" class="cozy-btn sm" style="flex:1;">
                  ${audio.isMuted() ? '🔇 Nyalakan Suara' : '🔊 Bisukan'}
                </button>
                <button id="ov-next-track" class="cozy-btn sm">🎵 Ganti Lagu</button>
                <button id="ov-test-sfx" class="cozy-btn sm green">🔔 Tes SFX</button>
              </div>
            </div>

            <div class="audio-box">
              <div class="audio-head">
                <div style="font-weight:800;font-size:13px;">📱 Kontrol &amp; Kustomisasi Tombol Layar</div>
                <span class="mini-pill amber">${this.touchControlMode === 'joystick' ? '🕹️ Joystick Halus' : '✚ D-Pad Klasik'}</span>
              </div>
              <div style="display:flex;gap:6px;margin-bottom:6px;">
                <button id="ov-touch-joy" class="cozy-btn sm ${this.touchControlMode === 'joystick' ? 'primary' : ''}" style="flex:1;">🕹️ Joystick 360°</button>
                <button id="ov-touch-dpad" class="cozy-btn sm ${this.touchControlMode === 'dpad' ? 'primary' : ''}" style="flex:1;">✚ D-Pad 4 Arah</button>
              </div>
              <button id="ov-open-layout-editor" class="cozy-btn sm green" style="width:100%;">
                🎛️ Atur Posisi, Ukuran &amp; Transparansi Tombol Layar
              </button>
            </div>

            <div style="padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:12px;line-height:1.55;">
              <b>Kontrol Cepat &amp; Peta Our Village v6:</b><br/>
              • <b>WASD / Panah</b>: Jalan &nbsp;• <b>Spasi / Pakai</b>: Pakai Alat (<b>Tahan 0.5 detik</b> untuk Charge AoE!)<br/>
              • <b>E / Enter / Aksi</b>: Sapa Warga / Museum / Guild / Perahu / Dekorasi Rumah / Festival / Tidur<br/>
              • <b>1–9</b>: Hotbar &nbsp;• <b>T</b>: Obrolan &nbsp;• <b>N</b>: Peta Mini &nbsp;• <b>K</b>: Rakit &nbsp;• <b>L</b>: Buku Kita &amp; Polaroid &nbsp;• <b>Q</b>: Desa &amp; Skill<br/>
              • <b>🗺️ 8 Area</b>: Kebun Kita ↔ Rumah (Lv.1–3) ↔ Rumah Kaca ↔ Hutan &amp; Onsen ↔ Pantai &amp; Perahu ↔ <b>🏝️ Pulau Kenangan</b> ↔ Desa (Museum &amp; Guild) ↔ Gua Tambang 10 Lt. (Boss Lt.5 &amp; 10!)
            </div>

            ${
              this.roomCode
                ? `<div style="padding:10px;border-radius:8px;background:#ffeef3;border:1px solid var(--rose);font-size:12px;">
                    <b>Status Co-op:</b> ${this.escapeHtml(this.netStatus)}<br/>
                    <b>Kode Room:</b> <code>${this.escapeHtml(this.roomCode)}</code>
                  </div>`
                : ''
            }

            ${
              isHost
                ? `
              <button id="ov-save-now" class="cozy-btn green">💾 Simpan ke Slot ${this.controller.activeSaveSlot + 1} Sekarang</button>
              <div style="display:flex;gap:8px;">
                <button id="ov-export" class="cozy-btn" style="flex:1;">⬇️ Ekspor Save (.json)</button>
                <label class="cozy-btn" style="flex:1;cursor:pointer;">
                  ⬆️ Impor Save
                  <input id="ov-import" type="file" accept=".json,application/json" style="display:none;" />
                </label>
              </div>
            `
                : `<div style="font-size:12px;color:var(--ink-muted);">Progres kebun disimpan otomatis oleh perangkat Host.</div>`
            }

            <button id="ov-back-lobby" class="cozy-btn" style="margin-top:4px;">🏠 Kembali ke Layar Judul</button>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-open-layout-editor')?.addEventListener('click', () => {
      this.openLayoutEditor();
    });
    this.modalLayer.querySelector('#ov-touch-joy')?.addEventListener('click', () => {
      this.setTouchControlMode('joystick');
      this.showToast('🕹️ Kontrol HP diubah ke Joystick Halus 360°!');
      this.renderModal();
    });
    this.modalLayer.querySelector('#ov-touch-dpad')?.addEventListener('click', () => {
      this.setTouchControlMode('dpad');
      this.showToast('✚ Kontrol HP diubah ke D-Pad Klasik!');
      this.renderModal();
    });

    const musSlider = this.modalLayer.querySelector('#ov-vol-music') as HTMLInputElement | null;
    const musVal = this.modalLayer.querySelector('#ov-vol-music-val');
    musSlider?.addEventListener('input', () => {
      audio.unlock();
      const v = Number(musSlider.value);
      audio.setMusicVolume(v / 100);
      if (musVal) musVal.textContent = `${v}%`;
    });

    const sfxSlider = this.modalLayer.querySelector('#ov-vol-sfx') as HTMLInputElement | null;
    const sfxVal = this.modalLayer.querySelector('#ov-vol-sfx-val');
    sfxSlider?.addEventListener('input', () => {
      audio.unlock();
      const v = Number(sfxSlider.value);
      audio.setSfxVolume(v / 100);
      if (sfxVal) sfxVal.textContent = `${v}%`;
    });

    this.modalLayer.querySelector('#ov-menu-mute')?.addEventListener('click', () => {
      audio.toggleMute();
      this.renderHud();
      this.renderModal();
    });

    this.modalLayer.querySelector('#ov-next-track')?.addEventListener('click', () => {
      const label = audio.previewNextTrack();
      this.showToast(`🎵 Memutar: ${label}`);
      this.updateAudioStatusUI();
    });

    this.modalLayer.querySelector('#ov-test-sfx')?.addEventListener('click', () => {
      audio.unlock();
      if (audio.isMuted()) audio.toggleMute();
      const samples: [SfxName, string][] = [
        ['harvest', 'Panen Segar 🌾'],
        ['coin', 'Koin Emas 💰'],
        ['water', 'Siram Air 💧'],
        ['catch', 'Dapat Ikan 🎣'],
        ['cook', 'Masakan Dapur 🍳'],
        ['bird', 'Kicau Pagi 🐦'],
      ];
      const [sfx, label] = samples[this.testSfxIdx % samples.length];
      this.testSfxIdx++;
      audio.playSfx(sfx);
      this.showToast(`🔔 Tes Suara: ${label}`);
      this.updateAudioStatusUI();
    });

    this.modalLayer.querySelector('#ov-save-now')?.addEventListener('click', () => {
      if (this.controller.saveNow()) {
        audio.playSfx('ui_ok');
        this.showToast(`Progres Our Village tersimpan di Slot ${this.controller.activeSaveSlot + 1}! 💾`);
      }
    });
    this.modalLayer.querySelector('#ov-export')?.addEventListener('click', () => {
      const blob = new Blob([serializeWorld(world)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `our-village-hari-${world.day}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('File save berhasil diunduh!');
    });
    this.modalLayer.querySelector('#ov-import')?.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = deserializeWorld(text);
      if (!parsed) {
        this.showToast('File save tidak valid.');
        return;
      }
      this.controller.importWorldSave(parsed);
      this.openModal(null);
    });
    this.modalLayer.querySelector('#ov-back-lobby')?.addEventListener('click', () => {
      this.stopFishing();
      this.stopFestivalGame();
      this.stopMinimapTimer();
      this.controller.returnToTitle();
      this.activeModal = null;
      this.activeChestKey = null;
      this.dialogue = null;
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
      this.chatOpen = false;
      this.minimapOpen = false;
      this.hudLayer.innerHTML = '';
      this.chatLayer.innerHTML = '';
      this.minimapLayer.innerHTML = '';
      this.modalLayer.innerHTML = '';
      this.dialogueLayer.innerHTML = '';
      (this.root.querySelector('#ov-touch') as HTMLElement).style.display = 'none';
      this.lobbyScreen = 'title';
      this.renderLobby();
      this.syncInputLock();
    });
  }

  // ---------- v4 & v7: Kandang Ternak Klasik Harvest Moon (Kuda, Domba, Sikat, Lonceng, Inkubator & Adu Ayam!) ----------
  private renderBarnModal(world: WorldState) {
    const me = this.controller.getLocalPlayer();
    const animals = world.animals || [];
    const full = animals.length >= MAX_ANIMALS;
    const anyGrazing = animals.some((a) => a.grazingOutside);
    const hungryCount = animals.filter((a) => !a.fedToday && !a.grazingOutside).length;
    const fodderHave = me ? countItem(me, 'fodder') : 0;
    const eggHave = me ? countItem(me, 'egg') : 0;
    const hasChicken = animals.some((a) => a.kind === 'chicken');
    const horse = world.horse;

    const render5H = (h: number) => '❤️'.repeat(h) + '🤍'.repeat(Math.max(0, 5 - h));

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🐄 Kandang &amp; Peternakan Klasik</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="modal-scroll">
            <div class="hm-bar-strip">
              <button class="cozy-btn sm ${hungryCount > 0 ? 'primary' : ''}" id="ov-barn-feed" ${animals.length === 0 ? 'disabled' : ''}>
                🌾 Beri Pakan ${hungryCount > 0 ? `(${hungryCount})` : '✓'} · Jerami: ${fodderHave}
              </button>
              <button class="cozy-btn sm ${anyGrazing ? 'green' : ''}" id="ov-barn-bell" ${animals.length === 0 ? 'disabled' : ''}>
                🔔 ${anyGrazing ? 'Masuk Kandang' : 'Lonceng Merumput'}
              </button>
              <button class="cozy-btn sm" id="ov-barn-sumo" ${hasChicken ? '' : 'disabled'} title="${hasChicken ? 'Ikut Mini-Game Adu Ayam untuk gelar Ayam Juara & Power Berry!' : 'Pelihara minimal 1 Ayam untuk ikut Adu Ayam!'}">
                🐓 Adu Ayam ${world.chickenSumoWon ? '🏆' : ''}
              </button>
            </div>

            <div class="hm-section-card">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <img class="pixel-img" style="width:36px;height:36px;" src="${resolveIcon('assets/animals/horse_face.png')}" alt="Kuda" />
                <div style="flex:1;min-width:150px;">
                  <div style="font-weight:800;font-size:13px;">
                    🐎 ${horse?.owned ? `${this.escapeHtml(horse.name)} ${horse.isAdult ? '(Kuda Dewasa · +60% Lari!)' : `(Anak Kuda · ${horse.daysOld}/3h)`}` : `Adopsi Anak Kuda Pribadi (${HORSE_ADOPT_COST}g)`}
                  </div>
                  <div style="font-size:11px;color:var(--ink-muted);">
                    ${
                      horse?.owned
                        ? `${render5H(horse.hearts)} ${horse.brushedToday ? '• ✨ Sudah disikat' : horse.isAdult ? '• Siap ditunggangi keliling desa!' : '• Sikat tiap hari agar makin cepat dewasa!'}`
                        : 'Rawat & sikat Anak Kuda hingga dewasa, lalu tunggangi ngebut (+60%) keliling desa & panggil pakai Peluit Kuda!'
                    }
                  </div>
                </div>
                ${
                  horse?.owned
                    ? `<div style="display:flex;gap:5px;flex-wrap:wrap;">
                         <button class="cozy-btn sm" id="ov-horse-brush">🧴 Sikat</button>
                         ${horse.isAdult ? `<button class="cozy-btn sm green" id="ov-horse-ride">${me?.ridingHorse ? '⬇️ Turun' : '🐎 Naiki'}</button>` : ''}
                       </div>`
                    : `<div style="display:flex;gap:5px;align-items:center;">
                         <input id="ov-horse-name" class="cozy-input" style="width:96px;padding:4px 7px;font-size:11px;" maxlength="14" placeholder="Nama: Bayu" />
                         <button class="cozy-btn sm primary" id="ov-horse-adopt" ${world.gold < HORSE_ADOPT_COST ? 'disabled' : ''}>Adopsi</button>
                       </div>`
                }
              </div>
            </div>

            <div class="hm-section-card" style="background:#fffdf4;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div>
                  <div style="font-weight:800;font-size:12px;">🥚 Inkubator Telur (Menetas Gratis 2 Hari!)</div>
                  <div style="font-size:11px;color:var(--ink-muted);">
                    ${
                      world.incubator?.active
                        ? `🐣 Sedang mengerami telur${world.incubator.chickName ? ` "${this.escapeHtml(world.incubator.chickName)}"` : ''} — menetas <b>${world.incubator.daysLeft} hari</b> lagi!`
                        : `Masukkan 1× Telur Segar (punya: ${eggHave}) untuk menetaskan anak ayam baru tanpa biaya!`
                    }
                  </div>
                </div>
                ${
                  world.incubator?.active
                    ? `<span class="mini-pill amber">⏳ ${world.incubator.daysLeft}h</span>`
                    : `<button class="cozy-btn sm green" id="ov-barn-incubate" ${full || eggHave <= 0 ? 'disabled' : ''}>🥚 Erami Telur</button>`
                }
              </div>
            </div>

            <div style="font-weight:800;font-size:13px;margin:10px 0 6px;">🐾 Hewan di Padang Rumput (${animals.length}/${MAX_ANIMALS})</div>
            ${
              animals.length === 0
                ? `<p style="font-size:12px;color:var(--ink-muted);padding:6px 0 12px;">Belum ada hewan ternak. Adopsi Ayam, Sapi, Domba, atau Babi di bawah!</p>`
                : animals
                    .map((a) => {
                      const def = ANIMAL_BY_KIND[a.kind];
                      const prod = ITEM_BY_ID[def.productId];
                      return `
                        <div class="shop-row">
                          <img class="pixel-img" src="${resolveIcon(def.face)}" alt="${this.escapeHtml(a.name)}" />
                          <div class="shop-info">
                            <div class="shop-name">
                              ${a.isChampion ? '🏆 ' : ''}${this.escapeHtml(a.name)}
                              <span style="font-size:11px;color:var(--ink-muted);">(${def.name}${a.isAdult === false ? ' · Anak 🐣' : ''})</span>
                            </div>
                            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">
                              <span class="mini-pill">${render5H(a.hearts)}</span>
                              ${a.productReady && a.isAdult !== false ? `<span class="mini-pill green">✨ ${this.escapeHtml(prod?.name || 'Siap panen')}!</span>` : ''}
                              ${a.grazingOutside ? `<span class="mini-pill green">🌿 Merumput</span>` : a.fedToday !== false ? `<span class="mini-pill">🌾 Kenyang</span>` : `<span class="mini-pill amber">🍽️ Lapar</span>`}
                              ${a.brushedToday ? `<span class="mini-pill pink">✨ Disikat</span>` : ''}
                            </div>
                          </div>
                          <div style="display:flex;gap:4px;">
                            <button class="cozy-btn sm" data-brush-ani="${a.id}" title="Sikat bulu (+❤️)">🧴</button>
                            <button class="cozy-btn sm ${a.productReady && a.isAdult !== false ? 'green' : ''}" data-pet-ani="${a.id}">
                              ${a.productReady && a.isAdult !== false ? '🧺 Panen' : '💕 Elus'}
                            </button>
                          </div>
                        </div>`;
                    })
                    .join('')
            }

            <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">🛒 Tambah Hewan Ternak Baru</div>
            <input id="ov-ani-name" class="cozy-input" maxlength="14" placeholder="Nama hewan (opsional, mis. Ciko / Momo / Woli)" style="margin-bottom:8px;" />
            ${ANIMAL_CATALOG.map(
              (a) => `
              <div class="shop-row">
                <img class="pixel-img" src="${resolveIcon(a.face)}" alt="${this.escapeHtml(a.name)}" />
                <div class="shop-info">
                  <div class="shop-name">${this.escapeHtml(a.name)} <span class="gold-text">(${a.price}g)</span></div>
                  <div class="shop-desc">${this.escapeHtml(a.description)}</div>
                </div>
                <button class="cozy-btn sm primary" data-buy-ani="${a.kind}" ${full || world.gold < a.price ? 'disabled' : ''}>Adopsi</button>
              </div>`
            ).join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-barn-feed')?.addEventListener('click', () => this.controller.feedAllAnimals());
    this.modalLayer.querySelector('#ov-barn-bell')?.addEventListener('click', () => this.controller.toggleGrazeBell());
    this.modalLayer.querySelector('#ov-barn-sumo')?.addEventListener('click', () => this.openModal('chicken_sumo'));
    this.modalLayer.querySelector('#ov-horse-adopt')?.addEventListener('click', () => {
      const nIn = this.modalLayer.querySelector('#ov-horse-name') as HTMLInputElement | null;
      this.controller.adoptHorse(nIn?.value || 'Bayu');
    });
    this.modalLayer.querySelector('#ov-horse-brush')?.addEventListener('click', () => this.controller.brushHorse());
    this.modalLayer.querySelector('#ov-horse-ride')?.addEventListener('click', () => {
      this.controller.toggleRideHorse();
      this.openModal(null);
    });
    this.modalLayer.querySelector('#ov-barn-incubate')?.addEventListener('click', () => {
      const nameIn = this.modalLayer.querySelector('#ov-ani-name') as HTMLInputElement | null;
      this.controller.startIncubator(nameIn?.value || '');
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-brush-ani]').forEach((b) => {
      b.addEventListener('click', () => this.controller.brushAnimal(b.dataset.brushAni!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-pet-ani]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestPetAnimal(b.dataset.petAni!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-buy-ani]').forEach((b) => {
      b.addEventListener('click', () => {
        const nameIn = this.modalLayer.querySelector('#ov-ani-name') as HTMLInputElement | null;
        this.controller.requestBuyAnimal(b.dataset.buyAni as AnimalKind, nameIn?.value || '');
      });
    });
  }

  private renderArtisanModal(me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const kind = this.activeArtisanKind;
    const meta: Record<ArtisanKind, { title: string; desc: string; btn: string }> = {
      furnace: {
        title: '🔥 Tungku Peleburan',
        desc: 'Lebur Bijih Tembaga, Besi, Emas, & Iridium dari Gua Tambang menjadi Batangan logam untuk Upgrade Alat di Bengkel Kang Joko!',
        btn: '🔥 Lebur',
      },
      mayo: {
        title: '🥚 Mesin Mayones',
        desc: 'Olah Telur Segar dari Ayam Kampung menjadi Mayones Krim bernilai 175g!',
        btn: '⚙️ Olah',
      },
      cheese: {
        title: '🧀 Mesin Keju',
        desc: 'Olah Susu Murni dari Sapi Perah menjadi Keju Desa bernilai 290g (juga bahan Omelet Keju)!',
        btn: '⚙️ Olah',
      },
      jam: {
        title: '🍓 Mesin Selai Buah',
        desc: 'Olah buah segar hasil kebun menjadi Selai Buah Kebun harum bernilai 240g!',
        btn: '⚙️ Olah',
      },
      loom: {
        title: '🧶 Mesin Benang Wol',
        desc: 'Pintal Wol Domba Lembut menjadi Benang Wol Halus bernilai 340g khas Harvest Moon!',
        btn: '🧶 Pintal',
      },
      coffee_maker: {
        title: '☕ Mesin Seduh Kopi',
        desc: 'Seduh 2× Biji Kopi Tropis menjadi Kopi Hangat (+28% kecepatan lari & +30⚡ energi)!',
        btn: '☕ Seduh',
      },
    };
    const info = meta[kind];
    const filtered = ARTISAN_RECIPES.filter((r) => getArtisanKindForRecipe(r.id) === kind);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>${info.title}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">${info.desc}</div>
          <div class="modal-scroll">
            ${this.renderRecipeCards(me, filtered, 'data-artisan', info.btn)}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-artisan]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestArtisan(b.dataset.artisan!));
    });
  }

  // ---------- v4 & v7: Bengkel Kang Joko (Tool Mastery EXP + Tier 4 Mystrile + Rumah & Pedang) ----------
  private renderBlacksmithModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const tools: { id: UpgradeableToolId; perk: string }[] = [
      { id: 'hoe', perk: 'Lv.1: 3 petak • Lv.2: 5 petak • Lv.3: 3×3 • Lv.4 💎 Mystrile: 3×5!' },
      { id: 'watering_can', perk: 'Siram 3/5/9/15 petak sekaligus + kapasitas air 30/45/60/80!' },
      { id: 'pickaxe', perk: 'Hancurkan batu & bijih Gua Tambang 2×–5× lebih cepat!' },
      { id: 'axe', perk: 'Tebang pohon & kayu keras hutan 2×–5× lebih cepat!' },
    ];

    const renderToolsTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Tingkatkan alatmu hingga <b>Lv.4 💎 Mystrile</b>! Sering memakai alat mengisi <b>Tool Mastery EXP</b> — saat 100%, dapat <b>Diskon -20% emas</b>!
      </div>
      ${tools
        .map(({ id, perk }) => {
          const def = ITEM_BY_ID[id];
          const lv = me.toolLevels?.[id] || 0;
          const xp = Math.min(TOOL_MASTERY_MAX_XP, me.toolXp?.[id] || 0);
          const masteryFull = xp >= TOOL_MASTERY_MAX_XP;
          const isMax = lv >= 4;
          const next = !isMax ? TOOL_UPGRADE_COSTS[lv] : null;
          const finalGold = next ? (masteryFull ? Math.round(next.gold * 0.8) : next.gold) : 0;
          const barDef = next ? ITEM_BY_ID[next.barId] : null;
          const haveBars = next ? countItem(me, next.barId) : 0;
          const canBuy = Boolean(next && world.gold >= finalGold && haveBars >= next.barQty);
          return `
            <div class="recipe-card ${canBuy ? 'ready' : ''}">
              <div class="recipe-head">
                <img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />
                <div class="shop-info">
                  <div class="shop-name">
                    ${this.escapeHtml(def.name)}
                    <span class="mini-pill ${lv > 0 ? 'amber' : ''}" style="margin-left:4px;">Lv.${lv} ${TOOL_TIER_NAMES[lv]}</span>
                  </div>
                  <div class="shop-desc">${perk}</div>
                  ${
                    !isMax
                      ? `<div class="tool-xp-row">
                           <span>Mastery ${xp}%${masteryFull ? ' · ✨ Diskon -20%!' : ''}</span>
                           <div class="tool-xp-bar"><div class="tool-xp-fill" style="width:${xp}%"></div></div>
                         </div>`
                      : ''
                  }
                </div>
                ${
                  isMax
                    ? `<span class="mini-pill green">💎 Mystrile Maks</span>`
                    : `<button class="cozy-btn sm ${canBuy ? 'green' : ''}" data-upg-tool="${id}" ${canBuy ? '' : 'disabled'}>⚒️ Upgrade</button>`
                }
              </div>
              ${
                next
                  ? `<div class="recipe-ings">
                      <span class="ing-pill ${haveBars >= next.barQty ? 'ok' : 'miss'}">
                        ${barDef ? `<img class="pixel-img" src="${resolveIcon(barDef.icon)}" alt="" />` : ''}
                        ${this.escapeHtml(barDef?.name || next.barId)} ${haveBars}/${next.barQty}
                      </span>
                      <span class="ing-pill ${world.gold >= finalGold ? 'ok' : 'miss'}">💰 ${world.gold}/${finalGold}g${masteryFull ? ' (-20%)' : ''}</span>
                      <span class="mini-pill">→ ${next.label}</span>
                    </div>`
                  : ''
              }
            </div>`;
        })
        .join('')}

      <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">⚔️ Tempa Pedang Gua Tambang</div>
      ${SWORD_FORGE_CATALOG.map((sw) => {
        const itDef = ITEM_BY_ID[sw.id];
        const barDef = ITEM_BY_ID[sw.barId];
        const extraDef = sw.extraId ? ITEM_BY_ID[sw.extraId] : null;
        const owned = countItem(me, sw.id) > 0;
        const haveBar = countItem(me, sw.barId);
        const haveExtra = sw.extraId ? countItem(me, sw.extraId) : 0;
        const canForge =
          !owned &&
          world.gold >= sw.gold &&
          haveBar >= sw.barQty &&
          (!sw.extraId || !sw.extraQty || haveExtra >= sw.extraQty);
        return `
          <div class="recipe-card ${canForge ? 'ready' : ''}">
            <div class="recipe-head">
              ${itDef ? `<img class="pixel-img" src="${resolveIcon(itDef.icon)}" alt="${this.escapeHtml(itDef.name)}" />` : ''}
              <div class="shop-info">
                <div class="shop-name">
                  ${this.escapeHtml(itDef?.name || sw.id)}
                  <span class="mini-pill pink" style="margin-left:4px;">⚔️ ${sw.damage} DMG</span>
                </div>
                <div class="shop-desc">${this.escapeHtml(sw.description)}</div>
              </div>
              ${
                owned
                  ? `<span class="mini-pill green">✔ Dimiliki</span>`
                  : `<button class="cozy-btn sm ${canForge ? 'green' : ''}" data-craft-sword="${sw.id}" ${canForge ? '' : 'disabled'}>⚔️ Tempa</button>`
              }
            </div>
            ${
              !owned
                ? `<div class="recipe-ings">
                    <span class="ing-pill ${haveBar >= sw.barQty ? 'ok' : 'miss'}">
                      ${barDef ? `<img class="pixel-img" src="${resolveIcon(barDef.icon)}" alt="" />` : ''}
                      ${this.escapeHtml(barDef?.name || sw.barId)} ${haveBar}/${sw.barQty}
                    </span>
                    ${
                      sw.extraId && sw.extraQty
                        ? `<span class="ing-pill ${haveExtra >= sw.extraQty ? 'ok' : 'miss'}">
                             ${extraDef ? `<img class="pixel-img" src="${resolveIcon(extraDef.icon)}" alt="" />` : ''}
                             ${this.escapeHtml(extraDef?.name || sw.extraId)} ${haveExtra}/${sw.extraQty}
                           </span>`
                        : ''
                    }
                    <span class="ing-pill ${world.gold >= sw.gold ? 'ok' : 'miss'}">💰 ${world.gold}/${sw.gold}g</span>
                  </div>`
                : ''
            }
          </div>`;
      }).join('')}
    `;

    const woodHave = countItem(me, 'wood');
    const stoneHave = countItem(me, 'stone');
    const hardwoodHave = countItem(me, 'hardwood');
    const ironBarHave = countItem(me, 'bar_iron');
    const canUpgHouseLv2 =
      world.houseLevel < 2 &&
      world.gold >= HOUSE_UPGRADE_COST.gold &&
      woodHave >= HOUSE_UPGRADE_COST.wood &&
      stoneHave >= HOUSE_UPGRADE_COST.stone;
    const canUpgHouseLv3 =
      world.houseLevel === 2 &&
      world.gold >= HOUSE_LV3_UPGRADE_COST.gold &&
      woodHave >= HOUSE_LV3_UPGRADE_COST.wood &&
      hardwoodHave >= HOUSE_LV3_UPGRADE_COST.hardwood &&
      ironBarHave >= HOUSE_LV3_UPGRADE_COST.bar_iron;
    const axeLv = me.toolLevels?.axe || 0;
    const canUnlockForest = !world.forestUnlocked && axeLv >= 2 && world.gold >= FOREST_MANUAL_UNLOCK_COST;

    const renderHouseTab = () => `
      <div class="recipe-card ${canUpgHouseLv2 || canUpgHouseLv3 ? 'ready' : ''}" style="margin-bottom:10px;">
        <div class="recipe-head">
          <span style="font-size:28px;width:34px;text-align:center;">${world.houseLevel >= 2 ? '🏰' : '🏡'}</span>
          <div class="shop-info">
            <div class="shop-name">
              ${
                world.houseLevel >= 3
                  ? '🏰 Mansion Kita (Lv.3 Maksimal!)'
                  : world.houseLevel === 2
                    ? '🏰 Perluas ke Mansion Kita (Lv.3 — 20×15)'
                    : '🏡 Perluas ke Villa Kita (Lv.2 — 16×12)'
              }
            </div>
            <div class="shop-desc">
              ${
                world.houseLevel >= 3
                  ? 'Rumah mewah 20×15 dengan ruang tamu megah! Kunjungi 🎨 Gaya & Dekorasi di dalam rumah untuk ganti Wallpaper & Lantai.'
                  : world.houseLevel === 2
                    ? 'Perluas Villa menjadi Mansion 20×15 super lega lengkap dengan ruang keluarga & sudut koleksi untuk berdua!'
                    : 'Memperluas ruangan Rumah Kita dari 12×10 menjadi 16×12 dengan ruang dekorasi lebih lega untuk berdua!'
              }
            </div>
          </div>
          ${
            world.houseLevel >= 3
              ? `<span class="mini-pill green">✨ Lv.3 Maks</span>`
              : world.houseLevel === 2
                ? `<button id="ov-upg-house" class="cozy-btn sm ${canUpgHouseLv3 ? 'green' : ''}" ${canUpgHouseLv3 ? '' : 'disabled'}>🏰 Bangun Lv.3</button>`
                : `<button id="ov-upg-house" class="cozy-btn sm ${canUpgHouseLv2 ? 'green' : ''}" ${canUpgHouseLv2 ? '' : 'disabled'}>🏡 Bangun Lv.2</button>`
          }
        </div>
        ${
          world.houseLevel < 2
            ? `<div class="recipe-ings">
                <span class="ing-pill ${world.gold >= HOUSE_UPGRADE_COST.gold ? 'ok' : 'miss'}">💰 ${world.gold}/${HOUSE_UPGRADE_COST.gold}g</span>
                <span class="ing-pill ${woodHave >= HOUSE_UPGRADE_COST.wood ? 'ok' : 'miss'}">🪵 Kayu ${woodHave}/${HOUSE_UPGRADE_COST.wood}</span>
                <span class="ing-pill ${stoneHave >= HOUSE_UPGRADE_COST.stone ? 'ok' : 'miss'}">🪨 Batu ${stoneHave}/${HOUSE_UPGRADE_COST.stone}</span>
              </div>`
            : world.houseLevel === 2
              ? `<div class="recipe-ings">
                  <span class="ing-pill ${world.gold >= HOUSE_LV3_UPGRADE_COST.gold ? 'ok' : 'miss'}">💰 ${world.gold}/${HOUSE_LV3_UPGRADE_COST.gold}g</span>
                  <span class="ing-pill ${woodHave >= HOUSE_LV3_UPGRADE_COST.wood ? 'ok' : 'miss'}">🪵 Kayu ${woodHave}/${HOUSE_LV3_UPGRADE_COST.wood}</span>
                  <span class="ing-pill ${hardwoodHave >= HOUSE_LV3_UPGRADE_COST.hardwood ? 'ok' : 'miss'}">🪵 Kayu Keras ${hardwoodHave}/${HOUSE_LV3_UPGRADE_COST.hardwood}</span>
                  <span class="ing-pill ${ironBarHave >= HOUSE_LV3_UPGRADE_COST.bar_iron ? 'ok' : 'miss'}">⛓️ Batang Besi ${ironBarHave}/${HOUSE_LV3_UPGRADE_COST.bar_iron}</span>
                </div>`
              : ''
        }
      </div>

      ${
        !world.forestUnlocked
          ? `<div class="recipe-card ${canUnlockForest ? 'ready' : ''}" style="margin-bottom:12px;">
              <div class="recipe-head">
                <span style="font-size:26px;width:34px;text-align:center;">🌲</span>
                <div class="shop-info">
                  <div class="shop-name">Buka Jembatan Hutan Rahasia & Onsen</div>
                  <div class="shop-desc">Singkirkan batu penghalang utara kebun via Kapak Besi Lv.2 + ${FOREST_MANUAL_UNLOCK_COST}g (atau gratis lewat Bundel Tambang di Balai Desa!).</div>
                </div>
                <button id="ov-unlock-forest" class="cozy-btn sm ${canUnlockForest ? 'green' : ''}" ${canUnlockForest ? '' : 'disabled'}>🌲 Buka</button>
              </div>
              <div class="recipe-ings">
                <span class="ing-pill ${axeLv >= 2 ? 'ok' : 'miss'}">🪓 Kapak Lv.${axeLv}/2</span>
                <span class="ing-pill ${world.gold >= FOREST_MANUAL_UNLOCK_COST ? 'ok' : 'miss'}">💰 ${world.gold}/${FOREST_MANUAL_UNLOCK_COST}g</span>
              </div>
            </div>`
          : ''
      }

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">🛋️ Toko Furnitur Rumah Kita</div>
      <div style="font-size:11px;color:var(--ink-muted);margin-bottom:8px;">
        Beli furnitur lalu pilih di Hotbar saat berada <b>di dalam Rumah Kita</b> untuk mendekorasi ruangan berdua!
      </div>
      ${FURNITURE_SHOP_ITEMS.map((it) => {
        const price = getShopBuyPrice(world, it.id);
        return `
          <div class="shop-row">
            <img class="pixel-img" src="${resolveIcon(it.icon)}" alt="${this.escapeHtml(it.name)}" />
            <div class="shop-info">
              <div class="shop-name">${this.escapeHtml(it.name)} <span class="gold-text">(${price}g)</span></div>
              <div class="shop-desc">${this.escapeHtml(it.description)}</div>
            </div>
            <button class="cozy-btn sm green" data-buy-furn="${it.id}" ${world.gold < price ? 'disabled' : ''}>Beli</button>
          </div>`;
      }).join('')}
    `;

    const smeltRecipes = ARTISAN_RECIPES.filter((r) => getArtisanKindForRecipe(r.id) === 'furnace');
    const renderSmeltTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Gunakan Tungku Peleburan Kang Joko untuk mengubah Bijih Tambang (termasuk Iridium!) menjadi Batangan Logam siap tempa!
      </div>
      ${this.renderRecipeCards(me, smeltRecipes, 'data-artisan', '🔥 Lebur')}
    `;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>⚒️ Bengkel Kang Joko</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="mode-tabs" style="margin-bottom:10px;">
            <button class="mode-tab ${this.blacksmithTab === 'tools' ? 'active' : ''}" data-bstab="tools">⚒️ Alat & Pedang</button>
            <button class="mode-tab ${this.blacksmithTab === 'house' ? 'active' : ''}" data-bstab="house">🏡 Rumah & Hutan</button>
            <button class="mode-tab ${this.blacksmithTab === 'smelt' ? 'active' : ''}" data-bstab="smelt">🔥 Tungku</button>
          </div>
          <div class="modal-scroll">
            ${this.blacksmithTab === 'tools' ? renderToolsTab() : this.blacksmithTab === 'house' ? renderHouseTab() : renderSmeltTab()}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-bstab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.blacksmithTab = b.dataset.bstab as BlacksmithTab;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-upg-tool]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestUpgradeTool(b.dataset.upgTool as UpgradeableToolId));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-craft-sword]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestCraftSword(b.dataset.craftSword!));
    });
    this.modalLayer.querySelector('#ov-upg-house')?.addEventListener('click', () => {
      this.controller.requestUpgradeHouse();
    });
    this.modalLayer.querySelector('#ov-unlock-forest')?.addEventListener('click', () => {
      this.controller.requestUnlockForestManual();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-buy-furn]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestBuy(b.dataset.buyFurn!, 1));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-artisan]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestArtisan(b.dataset.artisan!));
    });
  }

  // ---------- v4/v5/v6: Buku Kita (Surat & Bingkisan Pos, Polaroid, Kenangan, Peliharaan, Pernikahan & Gaya) ----------
  private renderCoupleModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const couple = world.couple;
    const draftPet: PetKind = this.selectedPetDraft || couple.petKind || 'cat';
    const hasRing = countItem(me, 'wedding_ring') > 0;
    const canMarry = !couple.married && (hasRing || world.gold >= WEDDING_RING_PRICE);
    const unclaimedMail = (world.mailGifts || []).filter((m) => !m.claimed);
    const polaroids = couple.polaroids || [];

    const renderLettersTab = () => `
      ${
        unclaimedMail.length > 0
          ? `<div style="font-weight:800;font-size:13px;margin-bottom:6px;">🎁 Bingkisan Pos Warga &amp; Peliharaan (${unclaimedMail.length})</div>
             <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
               ${unclaimedMail
                 .map((mail) => {
                   const it = ITEM_BY_ID[mail.itemId];
                   return `
                   <div class="shop-row" style="background:#fff4f7;border-color:var(--rose);">
                     ${it ? `<img class="pixel-img" src="${resolveIcon(it.icon)}" alt="" />` : '<span style="font-size:22px;">🎁</span>'}
                     <div class="shop-info">
                       <div class="shop-name">Dari ${this.escapeHtml(mail.fromName)} • ${mail.qty}× ${this.escapeHtml(it?.name || mail.itemId)}</div>
                       <div class="shop-desc">${this.escapeHtml(mail.text)}</div>
                     </div>
                     <button class="cozy-btn sm green" data-claim-mail="${mail.id}">🎁 Ambil</button>
                   </div>`;
                 })
                 .join('')}
             </div>`
          : ''
      }

      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Tinggalkan pesan manis di Kotak Pos Kita! Surat otomatis tersinkron ke pasangan saat bermain berdua 💌
      </div>
      <textarea id="ov-letter-in" class="cozy-input" rows="2" maxlength="180" placeholder="Tulis pesan cinta untuk pasanganmu hari ini..." style="resize:none;margin-bottom:6px;font-family:inherit;"></textarea>
      <button id="ov-letter-send" class="cozy-btn primary" style="width:100%;margin-bottom:12px;">💌 Kirim Surat Cinta</button>

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">📬 Kotak Surat Kita (${couple.loveLetters.length})</div>
      ${
        couple.loveLetters.length === 0
          ? `<p style="text-align:center;color:var(--ink-muted);font-size:12px;padding:12px 0;">Belum ada surat cinta. Jadilah yang pertama menulis pesan manis 💕</p>`
          : couple.loveLetters
              .map(
                (ll) => `
                <div class="letter-card">
                  <div class="letter-head">
                    <span>💌 Dari ${this.escapeHtml(ll.fromName)}</span>
                    <span>${this.escapeHtml(ll.season)} • Hari ${getCalendarDay(ll.day)}</span>
                  </div>
                  <div class="letter-body">${this.escapeHtml(ll.text)}</div>
                </div>`
              )
              .join('')
      }
    `;

    const renderPolaroidsTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Abadikan momen spesial di kebun, Pantai, atau <b>🌅 Mercusuar Pulau Kenangan</b> ke Album Polaroid berdua!
      </div>
      <div style="display:flex;gap:6px;margin-bottom:12px;">
        <input id="ov-pol-cap" class="cozy-input" maxlength="64" placeholder="Tulis keterangan foto (opsional)..." style="flex:1;" />
        <button id="ov-pol-snap" class="cozy-btn sm primary">📸 Jepret!</button>
      </div>
      ${
        polaroids.length === 0
          ? `<div style="text-align:center;padding:24px 10px;border:1.5px dashed var(--wood-light);border-radius:10px;color:var(--ink-muted);font-size:12px;">
               📷 Album Polaroid masih kosong.<br/>Klik <b>📸 Jepret!</b> di atas atau ikon 📸 di bar bawah untuk menyimpan foto kenangan pertama kalian!
             </div>`
          : `<div class="polaroid-grid">
               ${polaroids
                 .map(
                   (p) => `
                 <div class="polaroid-card">
                   <img class="polaroid-img" src="${p.dataUrl}" alt="${this.escapeHtml(p.caption)}" />
                   <div class="polaroid-cap">${this.escapeHtml(p.caption)}</div>
                   <div class="polaroid-meta">
                     <span>📍 ${this.escapeHtml(mapDisplayName(p.map))} • ${this.escapeHtml(p.season)} H${getCalendarDay(p.day)}</span>
                     <a class="polaroid-dl" href="${p.dataUrl}" download="our-village-${p.id}.jpg" title="Unduh Foto">⬇️</a>
                   </div>
                 </div>`
                 )
                 .join('')}
             </div>`
      }
    `;

    const renderMemoriesTab = () => `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <span class="mini-pill green">🌾 Panen: ${world.totalHarvested || 0}</span>
        <span class="mini-pill blue">🎣 Ikan: ${world.totalFishCaught || 0}</span>
        <span class="mini-pill amber">⛏️ Tambang: ${world.totalMined || 0}</span>
        <span class="mini-pill pink">⚔️ Monster: ${world.totalMonstersSlain || 0}</span>
        <span class="mini-pill blue">🏛️ Museum: ${(world.museumDonated || []).length}/16</span>
        <span class="mini-pill pink">📋 Quest: ${world.completedQuestCount || 0}</span>
      </div>
      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">📖 Linimasa Kenangan Kita (${couple.memories.length})</div>
      ${[...couple.memories]
        .reverse()
        .map(
          (m) => `
          <div class="memory-item">
            <div class="memory-icon">${m.icon}</div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:13px;">${this.escapeHtml(m.title)}</div>
              <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(m.season)} • Hari ${getCalendarDay(m.day)} (Hari ke-${m.day})</div>
            </div>
          </div>`
        )
        .join('')}
    `;

    const renderRomanceTab = () => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
        <div style="font-weight:800;font-size:13px;">🐾 Peliharaan Utama Kebun Kita</div>
        <button id="ov-pet-follow" class="cozy-btn sm ${me.petFollowing ? 'green' : ''}">
          ${me.petFollowing ? '🐾 Sedang Mengikuti ✔' : '🐾 Ajak Jalan-Jalan'}
        </button>
      </div>
      <div class="pet-grid">
        ${PET_CATALOG.map(
          (p) => `
          <button type="button" class="pet-opt ${draftPet === p.kind ? 'selected' : ''}" data-pet-kind="${p.kind}">
            <img class="pixel-img" src="${resolveIcon(p.face)}" alt="${this.escapeHtml(p.label)}" />
            <span>${this.escapeHtml(p.label)}</span>
          </button>`
        ).join('')}
      </div>
      <div style="display:flex;gap:6px;margin-bottom:12px;">
        <input id="ov-pet-name" class="cozy-input" maxlength="16" placeholder="Nama peliharaan" value="${this.escapeHtml(couple.petName || 'Miko')}" style="flex:1;" />
        <button id="ov-save-pet" class="cozy-btn sm green">🐾 Simpan</button>
      </div>

      <div class="recipe-card ${!couple.secondPetAdopted && world.gold >= 450 ? 'ready' : ''}" style="margin-bottom:14px;">
        <div class="recipe-head">
          <img class="pixel-img" src="${resolveIcon('assets/animals/dog_face.png')}" alt="Bobi" />
          <div class="shop-info">
            <div class="shop-name">
              🐶 ${couple.secondPetAdopted ? `Anak Anjing: ${this.escapeHtml(couple.secondPetName || 'Bobi')}` : 'Adopsi Peliharaan Ke-2 (Anak Anjing!)'}
            </div>
            <div class="shop-desc">
              ${
                couple.secondPetAdopted
                  ? 'Tinggal ceria di Kebun Kita & kadang membawakan bingkisan pagi ke Kotak Pos!'
                  : 'Adopsi anak anjing lucu (450g) untuk menemani peliharaan utamamu di Kebun Kita!'
              }
            </div>
          </div>
        </div>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <input id="ov-dog-name" class="cozy-input" maxlength="14" placeholder="Nama anjing (mis. Bobi)" value="${this.escapeHtml(couple.secondPetName || 'Bobi')}" style="flex:1;" />
          <button id="ov-adopt-dog" class="cozy-btn sm ${couple.secondPetAdopted ? '' : 'green'}" ${!couple.secondPetAdopted && world.gold < 450 ? 'disabled' : ''}>
            ${couple.secondPetAdopted ? '✏️ Ubah Nama' : '🐶 Adopsi (450g)'}
          </button>
        </div>
      </div>

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">💍 Cincin Persatuan &amp; Upacara Pernikahan</div>
      ${
        couple.married
          ? `<div class="wedding-banner">
              <div style="font-size:28px;margin-bottom:4px;">💍💐💕</div>
              <div style="font-weight:800;font-size:15px;color:var(--rose-dark);">Resmi Menikah di Our Village!</div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">
                Dirayakan pada Hari ke-${couple.marriedDay || world.day} • Bonus permanen <b>+15⚡ Maks Energi</b> aktif untuk kalian berdua!
              </div>
            </div>`
          : `<div class="wedding-banner">
              <img class="pixel-img" style="width:36px;height:36px;margin-bottom:4px;" src="${resolveIcon('assets/items/wedding_ring.png')}" alt="" />
              <div style="font-weight:800;font-size:14px;color:var(--rose-dark);">Rayakan Upacara Pernikahan Berdua</div>
              <div style="font-size:12px;color:var(--ink-muted);margin:4px 0 10px;">
                Berbagi Cincin Persatuan memberi bonus permanen <b>+15⚡ Maks Energi</b> untuk kalian berdua &amp; <b>+50❤️</b> ke seluruh warga desa!
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;">
                ${
                  !hasRing
                    ? `<button id="ov-buy-ring" class="cozy-btn sm" ${world.gold < WEDDING_RING_PRICE ? 'disabled' : ''}>💍 Beli Cincin (${WEDDING_RING_PRICE}g)</button>`
                    : `<span class="mini-pill green">✔ Cincin Persatuan di Tas!</span>`
                }
                <button id="ov-do-wedding" class="cozy-btn sm primary" ${canMarry ? '' : 'disabled'}>
                  💐 Rayakan Pernikahan ${hasRing ? '(Pakai Cincin)' : `(${WEDDING_RING_PRICE}g)`}
                </button>
              </div>
            </div>`
      }
    `;

    const picnicActive = me.picnicBuffDay === world.day;
    const renderStyleTab = () => `
      <div style="padding:9px 11px;border-radius:9px;background:#fff4f7;border:1.5px solid var(--rose);margin-bottom:10px;font-size:12px;">
        <b>🧺 Piknik Romantis Berdua</b> ${picnicActive ? `<span class="mini-pill green" style="margin-left:4px;">✔ Buff +15% Lari Aktif!</span>` : ''}<br/>
        <span style="color:var(--ink-muted);">Bawa 1 makanan/buah ke selimut piknik di <b>Pantai Selatan</b> atau <b>Hutan Rahasia</b>, atau kunjungi <b>🌅 Mercusuar Sunset Pulau Kenangan</b> bersama pasangan!</span>
      </div>

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">👗 Ganti Kostum &amp; Penampilan</div>
      <div style="font-size:11px;color:var(--ink-muted);margin-bottom:8px;">
        Ganti karakter kapan saja! Selesaikan tantangan Gua Tambang, Hutan Rahasia, Balai Desa, &amp; Piknik untuk membuka 4 kostum spesial ✨
      </div>
      <div class="avatar-grid">
        ${AVATARS.map((a) => {
          const unlocked = isAvatarUnlocked(a, world);
          const isCur = me.avatar === a.id;
          return `
            <button type="button" class="avatar-opt ${isCur ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-ch-av="${a.id}" title="${unlocked ? `Pakai ${this.escapeHtml(a.label)}` : `🔒 ${this.escapeHtml(a.unlockHint || 'Terkunci')}`}">
              <img class="pixel-img" src="${resolveIcon(`assets/chars/${a.id}_face.png`)}" alt="${this.escapeHtml(a.label)}" />
              <span>${unlocked ? '' : '🔒 '}${this.escapeHtml(a.label)}</span>
            </button>`;
        }).join('')}
      </div>
      <div style="font-size:11px;color:var(--ink-muted);line-height:1.45;">
        ${AVATARS.filter((a) => a.unlockId)
          .map((a) => `${isAvatarUnlocked(a, world) ? '✅' : '🔒'} <b>${this.escapeHtml(a.label)}</b>: ${this.escapeHtml(a.unlockHint || '')}`)
          .join('<br/>')}
      </div>
    `;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>💕 Buku Kita ${couple.married ? '💍' : ''}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="couple-quick-bar">
            <button class="cozy-btn sm" data-cp-act="hug">🤗 Peluk</button>
            <button class="cozy-btn sm" data-cp-act="highfive">🙌 Tos</button>
            <button class="cozy-btn sm ${me.holdingHandsWith ? 'primary' : ''}" data-cp-act="hold_hands">🤝 ${me.holdingHandsWith ? 'Lepas' : 'Gandeng'}</button>
            <button class="cozy-btn sm green" id="ov-cp-quick-pol">📸 Foto</button>
          </div>
          <div class="mode-tabs five" style="margin-bottom:10px;">
            <button class="mode-tab ${this.coupleTab === 'letters' ? 'active' : ''}" data-ctab="letters">💌 Surat${unclaimedMail.length > 0 ? ` (${unclaimedMail.length})` : ''}</button>
            <button class="mode-tab ${this.coupleTab === 'polaroids' ? 'active' : ''}" data-ctab="polaroids">📸 Foto (${polaroids.length})</button>
            <button class="mode-tab ${this.coupleTab === 'memories' ? 'active' : ''}" data-ctab="memories">📖 Kenangan</button>
            <button class="mode-tab ${this.coupleTab === 'romance' ? 'active' : ''}" data-ctab="romance">🐾 &amp; 💍</button>
            <button class="mode-tab ${this.coupleTab === 'style' ? 'active' : ''}" data-ctab="style">👗 Gaya</button>
          </div>
          <div class="modal-scroll">
            ${
              this.coupleTab === 'letters'
                ? renderLettersTab()
                : this.coupleTab === 'polaroids'
                  ? renderPolaroidsTab()
                  : this.coupleTab === 'memories'
                    ? renderMemoriesTab()
                    : this.coupleTab === 'romance'
                      ? renderRomanceTab()
                      : renderStyleTab()
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-ctab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.coupleTab = b.dataset.ctab as CoupleTab;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-cp-act]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestPartnerAction(b.dataset.cpAct as PartnerActionKind);
      });
    });
    this.modalLayer.querySelector('#ov-cp-quick-pol')?.addEventListener('click', () => {
      this.captureAndSavePolaroid();
      this.coupleTab = 'polaroids';
    });
    this.modalLayer.querySelector('#ov-pol-snap')?.addEventListener('click', () => {
      const capIn = this.modalLayer.querySelector('#ov-pol-cap') as HTMLInputElement | null;
      this.captureAndSavePolaroid(capIn?.value || '');
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-claim-mail]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestClaimMailGift(b.dataset.claimMail!);
      });
    });
    this.modalLayer.querySelector('#ov-letter-send')?.addEventListener('click', () => {
      const inp = this.modalLayer.querySelector('#ov-letter-in') as HTMLTextAreaElement | null;
      if (inp && inp.value.trim()) {
        this.controller.requestSendLoveLetter(inp.value);
      } else {
        this.showToast('Tulis pesan cinta dulu ya 💌');
      }
    });
    this.modalLayer.querySelector('#ov-pet-follow')?.addEventListener('click', () => {
      this.controller.requestTogglePetFollow();
    });
    this.modalLayer.querySelector('#ov-adopt-dog')?.addEventListener('click', () => {
      const nameIn = this.modalLayer.querySelector('#ov-dog-name') as HTMLInputElement | null;
      this.controller.requestAdoptSecondPet(nameIn?.value || 'Bobi');
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-pet-kind]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedPetDraft = b.dataset.petKind as PetKind;
        const found = PET_CATALOG.find((p) => p.kind === this.selectedPetDraft);
        const nameIn = this.modalLayer.querySelector('#ov-pet-name') as HTMLInputElement | null;
        if (found && nameIn && PET_CATALOG.some((p) => p.defaultName === nameIn.value.trim())) {
          nameIn.value = found.defaultName;
        }
        this.renderModal();
      });
    });
    this.modalLayer.querySelector('#ov-save-pet')?.addEventListener('click', () => {
      const nameIn = this.modalLayer.querySelector('#ov-pet-name') as HTMLInputElement | null;
      this.controller.requestChangePet(draftPet, nameIn?.value || '');
    });
    this.modalLayer.querySelector('#ov-buy-ring')?.addEventListener('click', () => {
      this.controller.requestBuy('wedding_ring', 1);
    });
    this.modalLayer.querySelector('#ov-do-wedding')?.addEventListener('click', () => {
      this.controller.requestCelebrateWedding();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-ch-av]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestChangeAvatar(b.dataset.chAv!);
      });
    });
  }

  // ---------- v5/v6: Lift Gua Tambang Progresif (Lantai 1..10 + Co-op Bosses Lt.5 & Lt.10) ----------
  private renderMineModal(world: WorldState) {
    const maxUnlocked = world.maxMineFloorUnlocked || 1;
    const claimed = world.mineChestClaimedFloors || [];
    const floors = [
      { fl: 1, title: 'Lantai 1 — Gua Permukaan', desc: 'Batu, Bijih Tembaga & Slime Hijau', badge: '🪨 Tembaga' },
      { fl: 2, title: 'Lantai 2 — Lorong Tembaga', desc: 'Tembaga melimpah & Slime Hijau', badge: '🪨 Tembaga' },
      { fl: 3, title: 'Lantai 3 — Ruang Besi', desc: 'Bijih Besi, Topaz & Kelelawar Biru', badge: '⛏️ Besi' },
      { fl: 4, title: 'Lantai 4 — Gua Kristal', desc: 'Bijih Besi, Permata Kecubung & Slime Es', badge: '💜 Kecubung' },
      { fl: 5, title: 'Lantai 5 — Sarang Raja Slime 👑', desc: 'MINI-BOSS Raja Slime Kristal + Peti Pedang Baja!', badge: claimed.includes(5) ? '👑 Boss' : '👑 Boss & 🎁' },
      { fl: 6, title: 'Lantai 6 — Lorong Emas', desc: 'Bijih Emas, Delima & Slime Es', badge: '✨ Emas' },
      { fl: 7, title: 'Lantai 7 — Gua Tengkorak', desc: 'Bijih Emas melimpah & Tengkorak Gua', badge: '💀 Emas' },
      { fl: 8, title: 'Lantai 8 — Ruang Zamrud', desc: 'Emas, Zamrud & Tengkorak Gua', badge: '💚 Zamrud' },
      { fl: 9, title: 'Lantai 9 — Jurang Iridium', desc: 'Bijih Iridium Langka & Roh Api!', badge: '💜 Iridium' },
      { fl: 10, title: 'Lantai 10 — Singgasana Penjaga Api 🔥', desc: 'FINAL CO-OP BOSS Penjaga Api Purba + Peti Katana Bintang!', badge: claimed.includes(10) ? '🔥 Final Boss' : '🔥 Boss & 🎁' },
    ];

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>⛏️ Lift Gua Tambang (1–${MAX_MINE_FLOOR})</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="mini-pill amber">🔓 Terbuka: Lt.${maxUnlocked}/${MAX_MINE_FLOOR}</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Pecahkan batu &amp; kalahkan monster (dan Boss Lt.5/Lt.10!) untuk menemukan <b>🪜 Tangga Turun</b> dan membuka lantai lebih dalam! (Tertambang: <b>${world.totalMined || 0}</b> • Monster: <b>${world.totalMonstersSlain || 0}</b>)
          </div>
          <div class="modal-scroll">
            ${floors
              .map((f) => {
                const locked = f.fl > maxUnlocked;
                return `
                <button class="mine-floor-btn ${world.mineFloor === f.fl ? 'current' : ''} ${locked ? 'locked' : ''}" data-mfloor="${f.fl}" ${locked ? 'disabled' : ''}>
                  <div>
                    <div style="font-weight:800;font-size:13px;">${locked ? '🔒 ' : ''}${f.title} ${world.mineFloor === f.fl ? '📍' : ''}</div>
                    <div style="font-size:11px;color:var(--ink-muted);">${locked ? `Temukan Tangga Turun di Lantai ${maxUnlocked} untuk membuka lantai ini.` : f.desc}</div>
                  </div>
                  <span class="mini-pill ${locked ? '' : f.fl === 5 || f.fl === 10 ? 'pink' : 'amber'}">${locked ? '🔒 Kunci' : f.badge}</span>
                </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-mfloor]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.disabled) return;
        this.controller.requestChangeMineFloor(Number(b.dataset.mfloor));
        this.openModal(null);
      });
    });
  }

  // ---------- v6 Pillar 2: 4 Distinct Seasonal Festivals (Spring Egg Hunt, Summer Soup, Autumn Grange, Winter Secret Santa) ----------
  private renderFestivalModal(world: WorldState) {
    const me = this.controller.getLocalPlayer();
    const info = getFestivalInfo(world.day);
    const sf = getSeasonalFestivalForWorld(world);
    const doneToday = world.couple?.festivalDoneOnDay === world.day;
    const fs = this.festivalSession;

    let bodyHtml = '';
    if (sf.mode === 'egg_hunt') {
      bodyHtml =
        fs && fs.running
          ? `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px;font-weight:800;font-size:14px;">
            <span id="ov-fest-score">🥚 Skor: ${fs.score}</span>
            <span id="ov-fest-time">⏱️ ${fs.timeLeft}d</span>
          </div>
          <div id="ov-fest-stage" class="fest-stage flower"></div>
          <div style="font-size:11px;color:var(--ink-muted);">Ketuk Telur Bunga yang bermunculan secepat mungkin! Telur Emas 🌟 bernilai +2 poin!</div>`
          : fs && fs.finished
            ? `
          <div class="wedding-banner" style="margin:10px 0;">
            <div style="font-size:32px;margin-bottom:4px;">🎉🥚🌸✨</div>
            <div style="font-weight:800;font-size:18px;color:var(--rose-dark);">Skor Berburu Telur: ${fs.score} Poin!</div>
            <div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">Warga desa bersorak merayakan Festival Musim Semi!</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="ov-fest-start" class="cozy-btn green" style="flex:1;">🔁 Main Lagi</button>
            <button id="ov-fest-done" class="cozy-btn primary" style="flex:1;">Selesai</button>
          </div>`
            : `
          <div class="fest-stage flower" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#341d12;padding:14px;">
            <div style="font-size:38px;">🌸🥚🌷🌟</div>
            <div style="font-weight:800;font-size:14px;">Berburu Telur Bunga Musim Semi!</div>
            <div style="font-size:12px;opacity:0.9;">Ketuk telur warna-warni selama 20 detik untuk memenangkan Emas &amp; Trofi Festival!</div>
          </div>
          <button id="ov-fest-start" class="cozy-btn primary" style="width:100%;">🥚 Mulai Berburu Telur (20 Detik)!</button>`;
    } else if (sf.mode === 'village_soup') {
      const donated = world.festivalSoupDonated || {};
      const entries = Object.entries(donated);
      const soupScore = scoreVillageSoup(donated);
      const ingredients = me
        ? me.inventory
            .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
            .filter((x) => x.slot && x.def && ['crop', 'food', 'fish'].includes(x.def.category))
        : [];
      bodyHtml = `
        <div class="fest-soup-box">
          <div style="font-size:30px;">🍲✨🔥</div>
          <div style="font-weight:800;font-size:14px;">Kuali Sup Besar Desa (${entries.length} Bahan Masuk)</div>
          <div style="font-size:12px;color:var(--ink-muted);margin:4px 0;">
            ${
              entries.length === 0
                ? 'Belum ada bahan di dalam kuali. Masukkan hasil panen/ikan/masakan terbaikmu!'
                : entries
                    .map(([pid, d]) => {
                      const pname = world.players[pid]?.name || 'Petani';
                      const it = ITEM_BY_ID[d.itemId];
                      return `<span class="mini-pill amber">${this.escapeHtml(pname)}: ${this.escapeHtml(it?.name || d.itemId)}${getQualityLabel(d.quality)}</span>`;
                    })
                    .join(' ')
            }
          </div>
          <div style="font-size:12px;font-weight:800;color:var(--leaf-dark);margin-top:4px;">
            Perkiraan Skor Cita Rasa: ⭐ ${soupScore} / 30 ${soupScore >= 16 ? '(Lezat Luar Biasa!)' : ''}
          </div>
        </div>

        <div style="text-align:left;font-weight:800;font-size:12px;margin:8px 0 5px;">🎒 Pilih 1 Bahan dari Tas untuk Kuali Sup:</div>
        <div class="modal-scroll" style="max-height:170px;text-align:left;margin-bottom:8px;">
          ${
            ingredients.length === 0
              ? `<div style="font-size:12px;color:var(--ink-muted);text-align:center;padding:12px 0;">Belum ada panen/ikan/masakan di tas. Kamu tetap bisa mencicipi Sup Desa!</div>`
              : ingredients
                  .map(
                    ({ slot, idx, def }) => `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(def!.name)}${getQualityLabel(slot!.quality)} ×${slot!.qty}</div>
                      <div class="shop-desc">Nilai rasa: ${getItemSellPrice(def!.id, slot!.quality)}g</div>
                    </div>
                    <button class="cozy-btn sm green" data-soup-slot="${idx}">🍲 Masukkan</button>
                  </div>`
                  )
                  .join('')
          }
        </div>
        <button id="ov-soup-judge" class="cozy-btn primary" style="width:100%;">
          🥄 Cicipi &amp; Nilai Sup Bersama (Skor ${Math.max(8, soupScore)})!
        </button>
      `;
    } else if (sf.mode === 'grange_display') {
      const gSlots = world.festivalGrangeSlots || [null, null, null, null, null, null];
      const gScore = scoreGrangeDisplay(gSlots);
      const displayable = me
        ? me.inventory
            .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
            .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.category !== 'weapon' && x.def.sellPrice > 0)
        : [];
      bodyHtml = `
        <div style="font-weight:800;font-size:13px;margin-bottom:6px;">
          🏆 Meja Pameran Hasil Kebun — Perkiraan Nilai: <span class="gold-text">${gScore} / 100 Poin</span>
        </div>
        <div class="grange-grid">
          ${gSlots
            .map((sl, idx) => {
              const def = sl ? ITEM_BY_ID[sl.itemId] : null;
              const isSel = this.selectedGrangeSlot === idx;
              return `
                <button class="inv-slot grange-slot ${isSel ? 'selected' : ''}" data-gslot="${idx}" title="${def ? `${this.escapeHtml(def.name)} — Klik untuk ambil kembali` : `Klik untuk memilih slot pajangan ${idx + 1}`}">
                  <span class="inv-num">${idx + 1}</span>
                  ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="" />` : '<span style="font-size:12px;opacity:0.45;">+</span>'}
                  ${qualityStarHtml(sl?.quality)}
                </button>`;
            })
            .join('')}
        </div>
        <div style="font-size:11px;color:var(--ink-muted);margin:6px 0;">
          ${
            this.selectedGrangeSlot !== null
              ? `<b>Slot Pajangan #${this.selectedGrangeSlot + 1} dipilih!</b> Pilih barang di bawah untuk dipajang:`
              : 'Klik slot kosong di atas untuk memajang barang (atau klik barang terpajang untuk mengambilnya kembali).'
          }
        </div>
        ${
          this.selectedGrangeSlot !== null
            ? `<div class="modal-scroll" style="max-height:150px;text-align:left;margin-bottom:8px;">
                 ${
                   displayable.length === 0
                     ? `<div style="font-size:12px;color:var(--ink-muted);text-align:center;padding:10px;">Tidak ada barang di tas untuk dipajang.</div>`
                     : displayable
                         .map(
                           ({ slot, idx, def }) => `
                         <div class="shop-row">
                           <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="" />
                           <div class="shop-info">
                             <div class="shop-name">${this.escapeHtml(def!.name)}${getQualityLabel(slot!.quality)}</div>
                             <div class="shop-desc">Kategori: ${def!.category} • ${getItemSellPrice(def!.id, slot!.quality)}g</div>
                           </div>
                           <button class="cozy-btn sm green" data-gput="${idx}">🏆 Pajang</button>
                         </div>`
                         )
                         .join('')
                 }
               </div>`
            : ''
        }
        <button id="ov-grange-judge" class="cozy-btn primary" style="width:100%;">
          ⚖️ Mulai Penjurian Pameran (${Math.max(10, Math.round(gScore / 3))} Poin Hadiah)!
        </button>
      `;
    } else {
      // Winter Secret Santa!
      const recipient = VILLAGERS[(world.year || 1) % VILLAGERS.length];
      const giftables = me
        ? me.inventory
            .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
            .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.category !== 'weapon')
        : [];
      bodyHtml = `
        <div class="wedding-banner" style="margin-bottom:10px;background:linear-gradient(135deg,#e0f2fe,#fdf2f8);border-color:#7dd3fc;">
          <img class="pixel-img" style="width:44px;height:44px;margin-bottom:4px;border-radius:8px;border:2px solid var(--wood-dark);" src="${resolveIcon(`assets/chars/${recipient.face}.png`)}" alt="" />
          <div style="font-weight:800;font-size:14px;color:#0c4a6e;">🎁 Penerima Kado Rahasiamu: ${this.escapeHtml(recipient.name)}!</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:3px;">
            ${this.escapeHtml(recipient.title)} • Suka: ${recipient.loves.map((id) => ITEM_BY_ID[id]?.name || id).join(', ')}
          </div>
        </div>
        <div style="text-align:left;font-weight:800;font-size:12px;margin-bottom:5px;">🎒 Pilih Hadiah untuk ${this.escapeHtml(recipient.name)}:</div>
        <div class="modal-scroll" style="max-height:160px;text-align:left;margin-bottom:8px;">
          ${
            giftables.length === 0
              ? `<div style="font-size:12px;color:var(--ink-muted);text-align:center;padding:10px;">Tas belum punya kado — gunakan tombol Kado Desa di bawah!</div>`
              : giftables
                  .slice(0, 12)
                  .map(
                    ({ slot, idx, def }) => `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(def!.name)}${getQualityLabel(slot!.quality)} ×${slot!.qty}</div>
                    </div>
                    <button class="cozy-btn sm primary" data-santa-slot="${idx}">🎁 Berikan</button>
                  </div>`
                  )
                  .join('')
          }
        </div>
        <button id="ov-santa-default" class="cozy-btn green" style="width:100%;">
          ❄️ Tukar Kado Bintang Musim Dingin (+Hadiah Misterius!)
        </button>
      `;
    }

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card" style="text-align:center;">
          <div class="modal-header">
            <h2>${sf.icon} ${this.escapeHtml(sf.name)}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-bottom:6px;">
            <span class="mini-pill ${info.isOfficialDay ? 'pink' : 'amber'}">${info.isOfficialDay ? '✨ Hari Festival Resmi (Hadiah 2×!)' : '🎪 Mode Latihan Musiman'}</span>
            ${doneToday ? `<span class="mini-pill green">✔ Hadiah hari ini sudah diklaim</span>` : ''}
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">${this.escapeHtml(sf.description)}</div>
          ${bodyHtml}
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-fest-done')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-fest-start')?.addEventListener('click', () => {
      this.startFestivalGame(world);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-soup-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestFestivalSoupDonate(Number(b.dataset.soupSlot));
      });
    });
    this.modalLayer.querySelector('#ov-soup-judge')?.addEventListener('click', () => {
      const sc = Math.max(8, scoreVillageSoup(world.festivalSoupDonated || {}));
      this.controller.requestCompleteFestival(sc);
      this.openModal(null);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-gslot]').forEach((b) => {
      b.addEventListener('click', () => {
        const gIdx = Number(b.dataset.gslot);
        const cur = (world.festivalGrangeSlots || [])[gIdx];
        if (cur) {
          this.controller.requestFestivalGrangeSet(gIdx, -1);
          this.selectedGrangeSlot = null;
        } else {
          this.selectedGrangeSlot = gIdx;
          this.renderModal();
        }
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-gput]').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.selectedGrangeSlot === null) return;
        this.controller.requestFestivalGrangeSet(this.selectedGrangeSlot, Number(b.dataset.gput));
        this.selectedGrangeSlot = null;
      });
    });
    this.modalLayer.querySelector('#ov-grange-judge')?.addEventListener('click', () => {
      const sc = Math.max(10, Math.round(scoreGrangeDisplay(world.festivalGrangeSlots || []) / 3));
      this.controller.requestCompleteFestival(sc);
      this.openModal(null);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-santa-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        const recipient = VILLAGERS[(world.year || 1) % VILLAGERS.length];
        this.controller.requestGiftNpc(recipient.id, Number(b.dataset.santaSlot));
        this.controller.requestCompleteFestival(20);
        this.openModal(null);
      });
    });
    this.modalLayer.querySelector('#ov-santa-default')?.addEventListener('click', () => {
      this.controller.requestCompleteFestival(16);
      this.openModal(null);
    });
  }

  private startFestivalGame(world: WorldState) {
    this.stopFestivalGame();
    const session: FestivalSession = {
      running: true,
      finished: false,
      score: 0,
      timeLeft: 20,
      tickTimer: null,
      spawnTimer: null,
    };
    this.festivalSession = session;
    this.renderFestivalModal(world);

    const spawnOne = () => {
      if (this.festivalSession !== session || !session.running) return;
      const stage = this.modalLayer.querySelector('#ov-fest-stage') as HTMLDivElement | null;
      if (!stage) return;

      const isBonus = Math.random() < 0.22;
      const icons = isBonus ? ['🌟', '🐣'] : ['🥚', '🌸', '🌷', '🎀'];
      const icon = icons[Math.floor(Math.random() * icons.length)];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fest-item ${isBonus ? 'bonus' : ''}`;
      btn.textContent = icon;
      const maxX = Math.max(20, stage.clientWidth - 46);
      const maxY = Math.max(20, stage.clientHeight - 46);
      btn.style.left = `${8 + Math.random() * (maxX - 8)}px`;
      btn.style.top = `${8 + Math.random() * (maxY - 8)}px`;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!session.running || btn.disabled) return;
        btn.disabled = true;
        session.score += isBonus ? 2 : 1;
        audio.playSfx(isBonus ? 'catch' : 'harvest', 0.85);
        const scEl = this.modalLayer.querySelector('#ov-fest-score');
        if (scEl) scEl.textContent = `🥚 Skor: ${session.score}`;
        btn.remove();
      });

      stage.appendChild(btn);
      window.setTimeout(() => {
        if (btn.parentNode) btn.remove();
      }, 1650);
    };

    spawnOne();
    spawnOne();

    session.spawnTimer = window.setInterval(spawnOne, 540);
    session.tickTimer = window.setInterval(() => {
      if (this.festivalSession !== session) return;
      session.timeLeft -= 1;
      const tEl = this.modalLayer.querySelector('#ov-fest-time');
      if (tEl) tEl.textContent = `⏱️ ${Math.max(0, session.timeLeft)}d`;
      if (session.timeLeft <= 0) {
        if (session.tickTimer !== null) window.clearInterval(session.tickTimer);
        if (session.spawnTimer !== null) window.clearInterval(session.spawnTimer);
        session.tickTimer = null;
        session.spawnTimer = null;
        session.running = false;
        session.finished = true;
        const finalScore = session.score;
        this.controller.requestCompleteFestival(finalScore);
        if (this.controller.world && this.activeModal === 'festival') {
          this.renderFestivalModal(this.controller.world);
        }
      }
    }, 1000);
  }

  // ---------- v6 Pillar 1: Museum Koleksi Desa (16 Items + 4 Milestones) ----------
  private renderMuseumModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const donated = new Set(world.museumDonated || []);
    const claimed = new Set(world.museumClaimedMilestones || []);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🏛️ Museum Koleksi Desa</h2>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="mini-pill blue">✨ ${donated.size} / ${MUSEUM_ITEMS.length} Terkumpul</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Cangkul <b>titik tanah berkilau ✨</b>, tambang permata, &amp; pancing ikan langka untuk disumbangkan ke Museum Desa! Buka 4 hadiah legendaris!
          </div>
          <div class="modal-scroll">
            <div class="museum-grid">
              ${MUSEUM_ITEMS.map((mi) => {
                const it = ITEM_BY_ID[mi.itemId];
                const isDone = donated.has(mi.itemId);
                const haveInBag = !isDone && countItem(me, mi.itemId) > 0;
                return `
                  <div class="museum-tile ${isDone ? 'done' : haveInBag ? 'ready' : 'missing'}" title="${this.escapeHtml(`${it?.name || mi.itemId} — ${mi.hint}`)}">
                    <img class="pixel-img ${isDone || haveInBag ? '' : 'silhouette'}" src="${resolveIcon(it?.icon || 'assets/items/artifact_fossil.png')}" alt="" />
                    <div class="museum-name">${isDone || haveInBag ? this.escapeHtml(it?.name || mi.itemId) : '???'}</div>
                    ${
                      isDone
                        ? `<span class="mini-pill green" style="font-size:9px;padding:1px 5px;">✔ Dipajang</span>`
                        : haveInBag
                          ? `<button class="cozy-btn sm green" style="padding:2px 6px;font-size:10px;" data-mus-donate="${mi.itemId}">🎁 Sumbang</button>`
                          : `<div class="museum-hint">${this.escapeHtml(mi.hint)}</div>`
                    }
                  </div>`;
              }).join('')}
            </div>

            <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">🏆 Hadiah Tonggak Museum</div>
            ${MUSEUM_MILESTONES.map((ms) => {
              const isClaimed = claimed.has(ms.count);
              const canClaim = !isClaimed && donated.size >= ms.count;
              return `
                <div class="bundle-card ${isClaimed ? 'done' : canClaim ? 'ready' : ''}">
                  <div style="flex:1;min-width:0;">
                    <div style="font-weight:800;font-size:13px;">${this.escapeHtml(ms.title)}</div>
                    <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(ms.rewardText)}</div>
                  </div>
                  ${
                    isClaimed
                      ? `<span class="mini-pill green">✔ Diklaim</span>`
                      : `<button class="cozy-btn sm ${canClaim ? 'primary' : ''}" data-mus-claim="${ms.count}" ${canClaim ? '' : 'disabled'}>
                           ${canClaim ? '🎁 Klaim!' : `${donated.size}/${ms.count}`}
                         </button>`
                  }
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-mus-donate]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestDonateMuseum(b.dataset.musDonate!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-mus-claim]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestClaimMuseumMilestone(Number(b.dataset.musClaim)));
    });
  }

  // ---------- v6 Pillar 4: Papan Guild Petualang (4 Monster Hunt Goals & Rings) ----------
  private renderGuildModal(world: WorldState) {
    const kills = world.monsterKills || {};
    const claimed = new Set(world.guildClaimedIds || []);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🛡️ Papan Guild Petualang</h2>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="mini-pill pink">⚔️ Total: ${world.totalMonstersSlain || 0}</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">
            Kalahkan monster &amp; Boss di <b>Gua Tambang</b> untuk mendapatkan <b>💍 Cincin Ajaib</b> (bisa dipasang di 2 Slot Cincin Tas!) dan Mahkota Raja Gua!
          </div>
          <div class="modal-scroll">
            ${GUILD_GOALS.map((g) => {
              const cur = g.monsterKinds.reduce((sum, mk) => sum + (kills[mk] || 0), 0);
              const pct = Math.min(100, Math.round((cur / Math.max(1, g.target)) * 100));
              const isDone = claimed.has(g.id);
              const canClaim = !isDone && cur >= g.target;
              const rew = ITEM_BY_ID[g.rewardItemId];
              return `
                <div class="skill-card" style="${canClaim ? 'border-color:#d97706;background:#fffbeb;' : isDone ? 'border-color:var(--leaf);background:#ecfdf5;' : ''}">
                  <div class="skill-head">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${rew ? `<img class="pixel-img" style="width:26px;height:26px;" src="${resolveIcon(rew.icon)}" alt="" />` : ''}
                      <div>
                        <div style="font-weight:800;font-size:13px;">${this.escapeHtml(g.title)}</div>
                        <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(g.description)}</div>
                      </div>
                    </div>
                    ${
                      isDone
                        ? `<span class="mini-pill green">✔ Selesai</span>`
                        : `<button class="cozy-btn sm ${canClaim ? 'green' : ''}" data-guild-claim="${g.id}" ${canClaim ? '' : 'disabled'}>
                             ${canClaim ? '🏆 Klaim!' : `${Math.min(cur, g.target)}/${g.target}`}
                           </button>`
                    }
                  </div>
                  <div class="skill-bar"><div class="skill-bar-fill" style="width:${pct}%"></div></div>
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-guild-claim]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestClaimGuild(b.dataset.guildClaim!));
    });
  }

  // ---------- v6 Pillar 1: Perahu & Pelayaran Pulau Kenangan ----------
  private renderIslandBoatModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const repaired = Boolean(world.boatRepaired);
    const onIsland = me.map === 'island';
    const woodHave = countItem(me, 'wood');
    const hwHave = countItem(me, 'hardwood');
    const barHave = countItem(me, 'bar_iron');
    const canRepairMats =
      woodHave >= BOAT_REPAIR_COST.wood &&
      hwHave >= BOAT_REPAIR_COST.hardwood &&
      barHave >= BOAT_REPAIR_COST.bar_iron;
    const canRepairGold = world.gold >= BOAT_REPAIR_COST.goldShortcut;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card" style="text-align:center;">
          <div class="modal-header">
            <h2>⛵ ${repaired ? 'Pelayaran Pulau Kenangan' : 'Perbaiki Perahu Kayu'}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          ${
            repaired
              ? `
            <div class="wedding-banner" style="background:linear-gradient(135deg,#e0f7fa,#fff8e1);border-color:#38bdf8;margin-bottom:12px;">
              <div style="font-size:38px;margin-bottom:4px;">🏝️⛵🌅</div>
              <div style="font-weight:800;font-size:15px;color:#0e7490;">
                ${onIsland ? 'Siap Kembali ke Pantai Selatan?' : 'Siap Berlayar ke Pulau Kenangan?'}
              </div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:5px;">
                ${
                  onIsland
                    ? 'Perahu layar siap mengantarmu pulang ke Pantai Selatan & Kebun Kita!'
                    : 'Tanah subur tropis segala musim (Nanas, Kopi, Mangga!), Kelapa & Bintang Laut pantai, serta <b>🌅 Mercusuar Sunset</b> romantis menunggu!'
                }
              </div>
            </div>
            <button id="ov-sail-now" class="cozy-btn primary" style="width:100%;">
              ⛵ ${onIsland ? 'Berlayar Pulang ke Pantai Selatan' : 'Berlayar ke Pulau Kenangan!'}
            </button>
          `
              : `
            <div class="wedding-banner" style="margin-bottom:12px;">
              <div style="font-size:36px;margin-bottom:4px;">🔧⛵🏝️</div>
              <div style="font-weight:800;font-size:14px;">Perahu menuju Pulau Kenangan rusak!</div>
              <div style="font-size:12px;color:var(--ink-muted);margin:5px 0 8px;">
                Perbaiki lambung perahu dengan bahan kayu &amp; besi, atau minta tukang kapal memperbaikinya cepat dengan Emas!
              </div>
              <div class="recipe-ings" style="justify-content:center;">
                <span class="ing-pill ${woodHave >= BOAT_REPAIR_COST.wood ? 'ok' : 'miss'}">🪵 Kayu ${woodHave}/${BOAT_REPAIR_COST.wood}</span>
                <span class="ing-pill ${hwHave >= BOAT_REPAIR_COST.hardwood ? 'ok' : 'miss'}">🪵 Kayu Keras ${hwHave}/${BOAT_REPAIR_COST.hardwood}</span>
                <span class="ing-pill ${barHave >= BOAT_REPAIR_COST.bar_iron ? 'ok' : 'miss'}">⛓️ Batang Besi ${barHave}/${BOAT_REPAIR_COST.bar_iron}</span>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button id="ov-boat-mats" class="cozy-btn green" ${canRepairMats ? '' : 'disabled'}>🔧 Perbaiki Pakai Bahan</button>
              <button id="ov-boat-gold" class="cozy-btn primary" ${canRepairGold ? '' : 'disabled'}>💰 Perbaiki Cepat (${BOAT_REPAIR_COST.goldShortcut}g • Saldo: ${world.gold}g)</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-boat-mats')?.addEventListener('click', () => {
      this.controller.requestRepairBoat(false);
    });
    this.modalLayer.querySelector('#ov-boat-gold')?.addEventListener('click', () => {
      this.controller.requestRepairBoat(true);
    });
    this.modalLayer.querySelector('#ov-sail-now')?.addEventListener('click', () => {
      this.openModal(null);
      this.controller.requestSailIsland(onIsland ? 'beach' : 'island');
    });
  }

  // ---------- v6 Pillar 3: Gaya & Dekorasi Rumah (Wallpaper, Lantai, Mansion Lv.3 & Pindah Furnitur) ----------
  private renderHouseDecorModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const curWall = world.houseWallStyle || 'warm';
    const curFloor = world.houseFloorStyle || 'wood';
    const placedFurn = Object.entries(world.houseFurniture || {});

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🎨 Gaya &amp; Dekorasi Rumah (Lv.${world.houseLevel || 1})</h2>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="modal-scroll">
            <div style="font-weight:800;font-size:13px;margin-bottom:6px;">🖼️ Wallpaper Dinding</div>
            <div class="style-swatch-grid">
              ${HOUSE_WALL_STYLES.map((w) => {
                const active = curWall === w.id;
                const cantAfford = !active && w.price > 0 && world.gold < w.price;
                return `
                  <button class="style-swatch-btn ${active ? 'active' : ''}" data-set-wall="${w.id}" ${cantAfford ? 'disabled' : ''}>
                    <span class="swatch-dot" style="background:${w.color};"></span>
                    <div class="swatch-name">${this.escapeHtml(w.name)}</div>
                    <span class="mini-pill ${active ? 'green' : w.price === 0 ? '' : 'amber'}">${active ? '✔ Dipakai' : w.price === 0 ? 'Gratis' : `${w.price}g`}</span>
                  </button>`;
              }).join('')}
            </div>

            <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">🪵 Gaya Lantai</div>
            <div class="style-swatch-grid">
              ${HOUSE_FLOOR_STYLES.map((f) => {
                const active = curFloor === f.id;
                const cantAfford = !active && f.price > 0 && world.gold < f.price;
                return `
                  <button class="style-swatch-btn ${active ? 'active' : ''}" data-set-floor="${f.id}" ${cantAfford ? 'disabled' : ''}>
                    <span class="swatch-dot" style="background:${f.color};"></span>
                    <div class="swatch-name">${this.escapeHtml(f.name)}</div>
                    <span class="mini-pill ${active ? 'green' : f.price === 0 ? '' : 'amber'}">${active ? '✔ Dipakai' : f.price === 0 ? 'Gratis' : `${f.price}g`}</span>
                  </button>`;
              }).join('')}
            </div>

            ${
              world.houseLevel === 2
                ? `<div class="recipe-card" style="margin-top:12px;">
                     <div class="recipe-head">
                       <span style="font-size:24px;">🏰</span>
                       <div class="shop-info">
                         <div class="shop-name">Upgrade ke Mansion Kita (Lv.3 — 20×15)</div>
                         <div class="shop-desc">Butuh ${HOUSE_LV3_UPGRADE_COST.gold}g, ${HOUSE_LV3_UPGRADE_COST.wood} Kayu, ${HOUSE_LV3_UPGRADE_COST.hardwood} Kayu Keras, &amp; ${HOUSE_LV3_UPGRADE_COST.bar_iron} Batang Besi.</div>
                       </div>
                       <button id="ov-decor-lv3" class="cozy-btn sm green">🏰 Upgrade</button>
                     </div>
                   </div>`
                : ''
            }

            <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">🛋️ Furnitur Terpasang (${placedFurn.length})</div>
            <div style="font-size:11px;color:var(--ink-muted);margin-bottom:6px;">
              Ambil furnitur ke tas kapan saja untuk menata ulang dekorasi ruangan ${this.escapeHtml(me.name)} &amp; pasangan!
            </div>
            ${
              placedFurn.length === 0
                ? `<div style="font-size:12px;color:var(--ink-muted);text-align:center;padding:10px 0;">Belum ada furnitur terpasang. Beli di Bengkel Kang Joko lalu pilih dari Hotbar di dalam rumah!</div>`
                : placedFurn
                    .map(([k, f]) => {
                      const it = ITEM_BY_ID[f.itemId];
                      return `
                        <div class="shop-row">
                          ${it ? `<img class="pixel-img" src="${resolveIcon(it.icon)}" alt="" />` : ''}
                          <div class="shop-info">
                            <div class="shop-name">${this.escapeHtml(it?.name || f.itemId)}</div>
                            <div class="shop-desc">Posisi petak (${k})</div>
                          </div>
                          <button class="cozy-btn sm" data-pick-furn="${k}">📦 Ambil ke Tas</button>
                        </div>`;
                    })
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-set-wall]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestSetHouseStyle(b.dataset.setWall as HouseWallStyle, undefined);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-set-floor]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestSetHouseStyle(undefined, b.dataset.setFloor as HouseFloorStyle);
      });
    });
    this.modalLayer.querySelector('#ov-decor-lv3')?.addEventListener('click', () => {
      this.controller.requestUpgradeHouse();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-pick-furn]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.requestPickupFurniture(b.dataset.pickFurn!);
      });
    });
  }

  // ---------- v7: 📖 Jurnal Kisah Desa, 4 Cahaya, Rapor Desa 0–100%, & 10 Power Berry ----------
  private renderStoryModal(world: WorldState) {
    const status = evaluateStoryChapterStatus(world);
    const rating = computeFarmRating(world);
    const lightsLit = new Set(world.story?.lightsLit || []);
    const completed = new Set(world.story?.completedChapters || []);
    const berriesFound = new Set(world.powerBerries || []);
    const activeMeta = STORY_CHAPTERS.find((c) => c.chapter === status.chapter) || STORY_CHAPTERS[0];

    const renderChapterTab = () => `
      <div class="lights-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <span style="font-weight:800;font-size:12.5px;">✨ Empat Cahaya Warisan Kakek</span>
          <span class="mini-pill ${lightsLit.size >= 4 ? 'green' : 'amber'}">${lightsLit.size}/4 Menyala</span>
        </div>
        <div class="lights-grid">
          ${VILLAGE_LIGHTS.map((l) => {
            const on = lightsLit.has(l.id);
            return `
              <div class="light-orb ${on ? 'lit' : ''}" title="${this.escapeHtml(l.desc)}">
                <div class="light-orb-icon">${l.icon}</div>
                <div class="light-orb-name">${this.escapeHtml(l.name)}</div>
                <div class="light-orb-state">${on ? '✨ Menyala' : `Bab ${l.chapter}`}</div>
              </div>`;
          }).join('')}
        </div>
      </div>

      ${
        status.epilogueUnlocked
          ? `<div class="wedding-banner" style="background:linear-gradient(135deg,#fff8db,#ffe4f1);border-color:#f59e0b;margin:10px 0;">
               <div style="font-size:28px;">🎆🏮✨</div>
               <div style="font-weight:900;font-size:14px;color:var(--wood-dark);">${this.escapeHtml(status.title)}</div>
               <div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">${this.escapeHtml(status.subtitle)}</div>
               <div style="font-size:11.5px;color:#166534;font-weight:700;margin-top:5px;">
                 Mode Bebas Abadi aktif — teruskan bertani, kumpulkan 10 Power Berry (${berriesFound.size}/10), &amp; kejar Rapor Desa 100%!
               </div>
             </div>`
          : `<div class="hm-section-card story-active-card">
               <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">
                 <div>
                   <span class="mini-pill amber">Bab Aktif ${status.chapter}/5</span>
                   <div style="font-weight:900;font-size:14.5px;margin-top:3px;">${activeMeta.icon} ${this.escapeHtml(status.title)}</div>
                   <div style="font-size:11.5px;color:var(--ink-muted);">${this.escapeHtml(status.subtitle)}</div>
                 </div>
               </div>
               <div class="story-obj-list">
                 ${status.objectives
                   .map(
                     (o) => `
                   <div class="story-obj-row ${o.done ? 'done' : ''}">
                     <span>${o.done ? '✅' : '⬜'} ${this.escapeHtml(o.label)}</span>
                     <span class="mini-pill ${o.done ? 'green' : ''}">${this.escapeHtml(o.progressText)}</span>
                   </div>`
                   )
                   .join('')}
               </div>
               <div style="font-size:11px;color:var(--ink-muted);margin-top:7px;">
                 🎁 <b>Hadiah Bab ${status.chapter}:</b> ${this.escapeHtml(activeMeta.rewardText)}
               </div>
               ${
                 status.readyToClaim
                   ? `<button id="ov-story-claim" class="cozy-btn primary" style="width:100%;margin-top:9px;">
                        ${status.chapter === 5 ? '🎆 Nyalakan Mercusuar & Rayakan Malam Lentera!' : `✨ Tuntaskan Bab ${status.chapter} & Tonton Adegan!`}
                      </button>`
                   : `<div style="font-size:11px;color:var(--ink-muted);margin-top:7px;font-style:italic;">
                        🌱 Selesaikan langkah di atas sesuai ritme santaimu — tidak ada batas waktu!
                      </div>`
               }
             </div>`
      }

      ${
        world.story?.choiceNotes?.length
          ? `<div class="hm-section-card" style="background:#fff9f0;">
               <div style="font-weight:800;font-size:12px;margin-bottom:4px;">💌 Catatan Janji &amp; Kenanganmu</div>
               <div style="display:flex;flex-wrap:wrap;gap:4px;">
                 ${world.story.choiceNotes.map((n) => `<span class="mini-pill pink">🌸 ${this.escapeHtml(n)}</span>`).join('')}
               </div>
             </div>`
          : ''
      }

      <div style="font-weight:800;font-size:13px;margin:10px 0 6px;">🎬 Arsip Bab &amp; Putar Ulang Adegan</div>
      <div class="story-archive-list">
        <div class="shop-row">
          <img class="pixel-img" src="${resolveIcon('assets/items/grandpa_letter.png')}" alt="Prolog" />
          <div class="shop-info">
            <div class="shop-name">📜 Prolog: Surat Wasiat Kakek</div>
            <div class="shop-desc">Hari pertama tiba di Kebun Senja Our Village bersama Miko &amp; warga.</div>
          </div>
          <button class="cozy-btn sm" data-replay-cs="story_prolog">🎬 Putar</button>
        </div>
        ${STORY_CHAPTERS.map((ch) => {
          const isDone = completed.has(ch.chapter);
          const isCur = !status.epilogueUnlocked && status.chapter === ch.chapter;
          return `
            <div class="shop-row" style="${isDone ? 'border-color:var(--leaf);background:#f2fdf6;' : isCur ? 'border-color:#f59e0b;background:#fffbeb;' : 'opacity:0.74;'}">
              <div style="font-size:22px;width:30px;text-align:center;">${ch.icon}</div>
              <div class="shop-info">
                <div class="shop-name">
                  ${this.escapeHtml(ch.title)}
                  ${isDone ? `<span class="mini-pill green" style="margin-left:4px;">✔ Selesai</span>` : isCur ? `<span class="mini-pill amber" style="margin-left:4px;">Aktif</span>` : `<span class="mini-pill" style="margin-left:4px;">🔒 Bab ${ch.chapter}</span>`}
                </div>
                <div class="shop-desc">${this.escapeHtml(ch.summary)}</div>
              </div>
              ${
                isDone
                  ? `<button class="cozy-btn sm" data-replay-cs="${ch.cutsceneId}">🎬 Putar</button>`
                  : ''
              }
            </div>`;
        }).join('')}
      </div>
    `;

    const renderRatingTab = () => `
      <div class="rating-hero">
        <div class="rating-score-badge">${rating.totalPct}%</div>
        <div style="flex:1;min-width:160px;">
          <div style="font-size:11px;font-weight:800;color:var(--ink-muted);text-transform:uppercase;letter-spacing:0.4px;">Evaluasi Warisan Kakek</div>
          <div style="font-size:15px;font-weight:900;color:var(--wood-dark);margin:2px 0;">${this.escapeHtml(rating.rankTitle)}</div>
          <div class="skill-bar" style="margin-top:5px;"><div class="skill-bar-fill" style="width:${rating.totalPct}%"></div></div>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--ink-muted);margin:8px 0;">
        Terinspirasi dari Evaluasi Kakek di <i>Harvest Moon</i> — raih 100% dengan menuntaskan kisah, kebun, ternak, warga, museum, Power Berry, &amp; rumah tangga!
      </div>
      ${rating.categories
        .map((cat) => {
          const pct = Math.min(100, Math.round((cat.score / Math.max(1, cat.max)) * 100));
          return `
            <div class="skill-card" style="padding:8px 10px;">
              <div class="skill-head">
                <span style="font-weight:800;font-size:12.5px;">${this.escapeHtml(cat.label)}</span>
                <span style="font-size:11.5px;font-weight:800;color:var(--wood-dark);">${cat.score} / ${cat.max} poin</span>
              </div>
              <div class="skill-bar" style="margin:4px 0;"><div class="skill-bar-fill" style="width:${pct}%"></div></div>
              <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(cat.detail)}</div>
            </div>`;
        })
        .join('')}
    `;

    const renderBerriesTab = () => `
      <div class="hm-section-card" style="background:linear-gradient(135deg,#fff1f5,#fffbeb);border-color:#f472b6;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img class="pixel-img" style="width:36px;height:36px;" src="${resolveIcon('assets/items/power_berry.png')}" alt="Power Berry" />
          <div style="flex:1;">
            <div style="font-weight:900;font-size:14px;">🍓 Koleksi Power Berry (${berriesFound.size}/10)</div>
            <div style="font-size:11.5px;color:var(--ink-muted);">
              Setiap Power Berry menaikkan <b>+15 Max Energi ⚡</b> secara permanen! Bonus saat ini: <b style="color:#15803d;">+${berriesFound.size * 15}⚡</b>
            </div>
          </div>
        </div>
      </div>
      ${POWER_BERRIES.map((pb, idx) => {
        const found = berriesFound.has(pb.id);
        return `
          <div class="shop-row" style="${found ? 'border-color:var(--leaf);background:#ecfdf5;' : ''}">
            <img class="pixel-img" style="${found ? '' : 'filter:grayscale(1) opacity(0.45);'}" src="${resolveIcon('assets/items/power_berry.png')}" alt="" />
            <div class="shop-info">
              <div class="shop-name">#${idx + 1} ${this.escapeHtml(pb.name)} ${found ? `<span class="mini-pill green" style="margin-left:4px;">✔ Ditemukan</span>` : ''}</div>
              <div class="shop-desc">${found ? '✨ Kekuatan permanen (+15 Max⚡) telah menyatu denganmu!' : `🔍 ${this.escapeHtml(pb.hint)}`}</div>
            </div>
          </div>`;
      }).join('')}
    `;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>📖 Jurnal Kisah Desa</h2>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="mini-pill amber">⭐ Rapor ${rating.totalPct}%</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="mode-tabs" style="margin-bottom:10px;">
            <button class="mode-tab ${this.storyTab === 'chapter' ? 'active' : ''}" data-stab="chapter">📖 Alur Cerita</button>
            <button class="mode-tab ${this.storyTab === 'rating' ? 'active' : ''}" data-stab="rating">📈 Rapor ${rating.totalPct}%</button>
            <button class="mode-tab ${this.storyTab === 'berries' ? 'active' : ''}" data-stab="berries">🍓 Berry (${berriesFound.size}/10)</button>
          </div>
          <div class="modal-scroll">
            ${
              this.storyTab === 'chapter'
                ? renderChapterTab()
                : this.storyTab === 'rating'
                  ? renderRatingTab()
                  : renderBerriesTab()
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.storyTab = b.dataset.stab as 'chapter' | 'rating' | 'berries';
        this.renderModal();
      });
    });
    this.modalLayer.querySelector('#ov-story-claim')?.addEventListener('click', () => {
      this.controller.completeStoryChapter(status.chapter);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-replay-cs]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.replayCs!;
        this.openStoryCutscene(id);
      });
    });
  }

  // ---------- v7: 📺 TV Rumah Interaktif (4 Saluran Klasik Harvest Moon) ----------
  private renderTvModal(world: WorldState) {
    const ownedTv = new Set(world.tvOwnedItems || []);
    const pendingTv = new Set((world.tvPendingOrders || []).map((d) => d.itemId));
    const unlockedRecipes = new Set(world.tvUnlockedRecipes || []);
    const tomorrowW = world.tomorrowWeather || 'cerah';
    const featuredTipIdx = (Math.max(1, world.day) - 1) % TV_SECRET_TIPS.length;

    const tomorrowAdvice =
      tomorrowW === 'hujan'
        ? '🌧️ Besok turun hujan! Semua tanaman di Kebun Kita akan tersiram otomatis. Sebaiknya ternak tetap di dalam kandang ya!'
        : tomorrowW === 'salju'
          ? '❄️ Besok turun salju lembut! Cocok untuk memancing, menambang di Gua, atau menanam di Rumah Kaca & Pulau Kenangan.'
          : '☀️ Besok cuaca cerah bersahabat! Cocok membunyikan 🔔 Lonceng Merumput agar ternak makan rumput segar gratis!';

    const renderChannelBody = () => {
      if (this.tvChannel === 1) {
        return `
          <div class="tv-screen">
            <div class="tv-scanline" aria-hidden="true"></div>
            <div class="tv-ch-badge">CH 1 • RAMALAN CUACA DESA</div>
            <div class="tv-weather-hero">
              <div style="font-size:44px;line-height:1;">${weatherEmoji(tomorrowW)}</div>
              <div>
                <div style="font-size:11px;opacity:0.85;">Prakiraan Cuaca Besok (Hari ${getCalendarDay(world.day + 1)})</div>
                <div style="font-size:20px;font-weight:900;">${this.escapeHtml(getWeatherLabel(tomorrowW))}</div>
                <div style="font-size:11px;opacity:0.9;">Hari Ini: ${weatherEmoji(world.weather)} ${this.escapeHtml(getWeatherLabel(world.weather))} • ${seasonEmoji(world.season)} ${this.escapeHtml(world.season)}</div>
              </div>
            </div>
            <div class="tv-ticker">${tomorrowAdvice}</div>
          </div>
          <div style="font-size:11.5px;color:var(--ink-muted);margin-top:8px;text-align:center;">
            ⏳ <b>Jam Desa Berhenti Santai</b> selama kamu berada di dalam Rumah Kita — bebas menonton TV, memasak, &amp; menata rumah!
          </div>`;
      }

      if (this.tvChannel === 2) {
        return `
          <div class="tv-screen tv-screen-compact">
            <div class="tv-ch-badge">CH 2 • DAPUR RAHASIA DESA (${unlockedRecipes.size}/${TV_COOKING_SHOWS.length} Resep)</div>
            <div style="font-size:12px;">Tonton setiap episode untuk membuka resep spesial Harvest Moon di <b>🍳 Dapur Kita</b>!</div>
          </div>
          <div style="margin-top:8px;">
            ${TV_COOKING_SHOWS.map((ep) => {
              const unlocked = unlockedRecipes.has(ep.recipeId);
              const rec = COOKING_RECIPES.find((r) => r.id === ep.recipeId);
              const out = rec ? ITEM_BY_ID[rec.outputId] : null;
              return `
                <div class="recipe-card ${unlocked ? '' : 'ready'}" style="${unlocked ? 'background:#ecfdf5;border-color:var(--leaf);' : ''}">
                  <div class="recipe-head">
                    ${out ? `<img class="pixel-img" src="${resolveIcon(out.icon)}" alt="" />` : ''}
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(ep.title)}</div>
                      <div class="shop-desc">${this.escapeHtml(ep.hostText)}</div>
                    </div>
                    ${
                      unlocked
                        ? `<span class="mini-pill green">✔ Tercatat</span>`
                        : `<button class="cozy-btn sm primary" data-tv-cook="${ep.recipeId}">📺 Catat Resep</button>`
                    }
                  </div>
                  <div style="font-size:11px;color:var(--ink-muted);margin-top:4px;">💡 ${this.escapeHtml(ep.tip)}</div>
                </div>`;
            }).join('')}
          </div>`;
      }

      if (this.tvChannel === 3) {
        const feat = TV_SECRET_TIPS[featuredTipIdx];
        return `
          <div class="tv-screen tv-screen-compact">
            <div class="tv-ch-badge">CH 3 • BINTANG TIPS &amp; RAHASIA DESA</div>
            <div style="font-weight:800;font-size:13.5px;margin:4px 0 2px;">✨ Tayangan Hari Ini: ${this.escapeHtml(feat.title)}</div>
            <div style="font-size:12px;line-height:1.45;">${this.escapeHtml(feat.text)}</div>
          </div>
          <div style="font-weight:800;font-size:12.5px;margin:10px 0 6px;">📚 Semua Arsip Rahasia Harvest Moon Our Village</div>
          ${TV_SECRET_TIPS.map(
            (t, idx) => `
            <div class="hm-section-card" style="${idx === featuredTipIdx ? 'border-color:#f59e0b;background:#fffbeb;' : ''}">
              <div style="font-weight:800;font-size:12.5px;">${this.escapeHtml(t.title)}</div>
              <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${this.escapeHtml(t.text)}</div>
            </div>`
          ).join('')}`;
      }

      return `
        <div class="tv-screen tv-screen-compact">
          <div class="tv-ch-badge">CH 4 • TV SHOPPING NETWORK (${ownedTv.size}/${TV_SHOP_CATALOG.length})</div>
          <div style="font-size:12px;">Pesan perlengkapan eksklusif dari layar TV! Pesananmu akan <b>diantar kurir desa besok pagi</b> saat bangun tidur 📦✨</div>
        </div>
        <div style="margin-top:8px;">
          ${TV_SHOP_CATALOG.map((it) => {
            const isOwned = ownedTv.has(it.id);
            const isPending = pendingTv.has(it.id);
            const canBuy = !isOwned && !isPending && world.gold >= it.price;
            return `
              <div class="shop-row" style="${isOwned ? 'background:#ecfdf5;border-color:var(--leaf);' : isPending ? 'background:#fffbeb;border-color:#f59e0b;' : ''}">
                <img class="pixel-img" src="${resolveIcon(it.icon)}" alt="${this.escapeHtml(it.name)}" />
                <div class="shop-info">
                  <div class="shop-name">
                    ${this.escapeHtml(it.name)}
                    <span class="mini-pill amber" style="margin-left:4px;">${this.escapeHtml(it.perkLabel)}</span>
                  </div>
                  <div class="shop-desc">${this.escapeHtml(it.desc)}</div>
                </div>
                ${
                  isOwned
                    ? `<span class="mini-pill green">✔ Dimiliki</span>`
                    : isPending
                      ? `<span class="mini-pill amber">📦 Besok Pagi</span>`
                      : `<button class="cozy-btn sm ${canBuy ? 'primary' : ''}" data-tv-buy="${it.id}" ${canBuy ? '' : 'disabled'}>📞 ${it.price}g</button>`
                }
              </div>`;
          }).join('')}
        </div>`;
    };

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>📺 TV Rumah Kita</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="mode-tabs four" style="margin-bottom:10px;">
            <button class="mode-tab ${this.tvChannel === 1 ? 'active' : ''}" data-tv-ch="1">⛅ Cuaca</button>
            <button class="mode-tab ${this.tvChannel === 2 ? 'active' : ''}" data-tv-ch="2">🍳 Masak</button>
            <button class="mode-tab ${this.tvChannel === 3 ? 'active' : ''}" data-tv-ch="3">💡 Rahasia</button>
            <button class="mode-tab ${this.tvChannel === 4 ? 'active' : ''}" data-tv-ch="4">🛒 Belanja</button>
          </div>
          <div class="modal-scroll">
            ${renderChannelBody()}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-tv-ch]').forEach((b) => {
      b.addEventListener('click', () => {
        this.tvChannel = Number(b.dataset.tvCh) as 1 | 2 | 3 | 4;
        audio.playSfx('slot', 0.6);
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-tv-cook]').forEach((b) => {
      b.addEventListener('click', () => this.controller.watchTvRecipe(b.dataset.tvCook!));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-tv-buy]').forEach((b) => {
      b.addEventListener('click', () => this.controller.buyTvItem(b.dataset.tvBuy!));
    });
  }

  // ---------- v7: 🧚 Pondok Kurcaci Kebun (3 Harvest Sprites AI Helpers) ----------
  private renderSpritesModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const giftable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.category !== 'weapon');

    if (
      this.selectedSpriteGiftSlot === null ||
      !giftable.some((g) => g.idx === this.selectedSpriteGiftSlot)
    ) {
      this.selectedSpriteGiftSlot = giftable[0]?.idx ?? null;
    }

    const selectedGift = giftable.find((g) => g.idx === this.selectedSpriteGiftSlot) || null;
    const render5Hearts = (h: number) => '❤️'.repeat(h) + '🤍'.repeat(Math.max(0, 5 - h));

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🧚 Pondok Kurcaci Kebun</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Sahabat kecil warisan Kakek! Beri hadiah hingga <b>1❤️</b> agar mereka mau membantu pekerjaan Kebun setiap pagi (<b>3❤️</b> hadiah 🍓 Power Berry!). Semakin sering bekerja, Skill mereka naik hingga Lv.5!
          </div>
          <div class="modal-scroll">
            <div class="hm-section-card" style="background:#fffdf4;">
              <div style="font-weight:800;font-size:12px;margin-bottom:5px;">
                🎁 Pilih Hadiah dari Tasmu ${selectedGift ? `(${this.escapeHtml(selectedGift.def!.name)} ×${selectedGift.slot!.qty})` : ''}
              </div>
              ${
                giftable.length === 0
                  ? `<div style="font-size:11px;color:var(--ink-muted);">Tasmu belum punya hadiah (panen, madu, kue, roti, beri, atau bunga).</div>`
                  : `<div class="sprite-gift-strip">
                      ${giftable
                        .map(
                          (g) => `
                        <button class="sprite-gift-chip ${g.idx === this.selectedSpriteGiftSlot ? 'selected' : ''}" data-sg-slot="${g.idx}" title="${this.escapeHtml(g.def!.name)}">
                          <img class="pixel-img" src="${resolveIcon(g.def!.icon)}" alt="" />
                          <span>${this.escapeHtml(g.def!.name)}</span>
                          <small>×${g.slot!.qty}</small>
                        </button>`
                        )
                        .join('')}
                     </div>`
              }
            </div>

            ${HARVEST_SPRITES.map((spDef) => {
              const st = world.sprites?.[spDef.id] || { id: spDef.id, points: 0, giftedToday: false, contractDays: 0, skillLevel: 1, skillXp: 0 };
              const hearts = getSpriteHearts(world, spDef.id);
              const canHire = hearts >= 1;
              const isLoved = selectedGift ? spDef.loves.includes(selectedGift.slot!.itemId) : false;
              const favNames = spDef.loves
                .slice(0, 3)
                .map((id) => ITEM_BY_ID[id]?.name || id)
                .join(', ');
              return `
                <div class="villager-card" style="border-left:4px solid ${spDef.color};">
                  <img class="pixel-img villager-face" src="${resolveIcon(spDef.face)}" alt="${this.escapeHtml(spDef.name)}" />
                  <div class="villager-info">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                      <span style="font-weight:900;font-size:13.5px;">${this.escapeHtml(spDef.name)}</span>
                      <span style="font-size:11px;" title="${st.points}/250 poin">${render5Hearts(hearts)}</span>
                    </div>
                    <div style="font-size:11.5px;font-weight:700;color:var(--wood-dark);margin:2px 0;">${this.escapeHtml(spDef.jobLabel)}</div>
                    <div style="font-size:11px;color:var(--ink-muted);margin-bottom:5px;">${this.escapeHtml(spDef.bio)}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">
                      <span class="mini-pill amber">⭐ Skill Lv.${st.skillLevel}/5</span>
                      <span class="mini-pill ${st.contractDays > 0 ? 'green' : ''}">${st.contractDays > 0 ? `✨ Bertugas ${st.contractDays} hari` : '🏡 Sedang Santai'}</span>
                      <span class="mini-pill ${st.giftedToday ? 'green' : ''}">${st.giftedToday ? '✔ Sudah diberi hadiah' : `💕 Suka: ${this.escapeHtml(favNames)}`}</span>
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:5px;">
                      <button class="cozy-btn sm ${isLoved ? 'primary' : ''}" data-sp-gift="${spDef.id}" ${st.giftedToday || !selectedGift ? 'disabled' : ''}>
                        🎁 ${isLoved ? 'Beri Favorit 💕' : 'Beri Hadiah'}
                      </button>
                      <button class="cozy-btn sm green" data-sp-hire="${spDef.id}" data-sp-days="3" ${canHire ? '' : 'disabled'}>🤝 Ajak 3 Hari</button>
                      <button class="cozy-btn sm green" data-sp-hire="${spDef.id}" data-sp-days="7" ${canHire ? '' : 'disabled'}>🤝 Ajak 7 Hari</button>
                    </div>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-sg-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSpriteGiftSlot = Number(b.dataset.sgSlot);
        audio.playSfx('slot', 0.45);
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-sp-gift]').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.selectedSpriteGiftSlot === null) return;
        this.controller.giftSprite(b.dataset.spGift as SpriteId, this.selectedSpriteGiftSlot);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-sp-hire]').forEach((b) => {
      b.addEventListener('click', () => {
        this.controller.hireSprite(b.dataset.spHire as SpriteId, Number(b.dataset.spDays) as 3 | 7);
      });
    });
  }

  // ---------- v7: ✨ Kolam & Altar Dewi Panen (Harvest Goddess Offerings) ----------
  private renderGoddessModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const count = world.goddessOfferings || 0;
    const offeredToday = Boolean(world.goddessOfferedToday);
    const hasPb = (world.powerBerries || []).includes('pb_goddess');
    const hasCrystal = Boolean(world.story?.foundLanternCrystal);

    const offerable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter(
        (x) =>
          x.slot &&
          x.def &&
          ['crop', 'food', 'fish', 'resource'].includes(x.def.category) &&
          x.def.sellPrice > 0
      );

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>✨ Altar Dewi Panen</h2>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="mini-pill blue">✨ ${count}× Persembahan</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="modal-scroll">
            <div class="goddess-banner">
              <img class="pixel-img goddess-face" src="${resolveIcon('assets/chars/Spirit_face.png')}" alt="Dewi Panen" />
              <div style="flex:1;min-width:160px;">
                <div style="font-weight:900;font-size:14px;color:#0f5132;">Ta-daaa~! Aku Dewi Panen Our Village ✨</div>
                <div style="font-size:11.5px;color:#1e3a2f;margin-top:2px;">
                  Persembahkan hasil panen, bunga, madu, atau ikan segar setiap hari — energimu akan pulih 100%, semua kelelahan hilang, dan hadiah langka menantimu!
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">
                  <span class="mini-pill ${hasPb ? 'green' : 'amber'}">🍓 3×: Power Berry (${hasPb ? '✔' : `${Math.min(3, count)}/3`})</span>
                  <span class="mini-pill ${hasCrystal ? 'green' : 'blue'}">💎 5×: Kristal Lentera (${hasCrystal ? '✔' : `${Math.min(5, count)}/5`})</span>
                  <span class="mini-pill">🌱 Tiap 2×: +2 Benih Bonus</span>
                </div>
              </div>
            </div>

            ${
              offeredToday
                ? `<div class="hm-section-card" style="text-align:center;background:#ecfdf5;border-color:var(--leaf);margin-top:10px;">
                     <b>✨ Dewi Panen sudah menerima persembahanmu hari ini!</b><br/>
                     <span style="font-size:11.5px;color:var(--ink-muted);">Datang lagi besok untuk mempersembahkan hasil kebun terbaikmu ya~ 🌸</span>
                   </div>`
                : `<div style="font-weight:800;font-size:12.5px;margin:10px 0 6px;">🎁 Pilih Persembahan dari Tasmu (1× / hari)</div>
                   ${
                     offerable.length === 0
                       ? `<p style="font-size:12px;color:var(--ink-muted);text-align:center;padding:14px 0;">Bawa hasil panen, bunga, madu, makanan, kayu, atau ikan di tasmu untuk dipersembahkan ke Dewi Panen ✨</p>`
                       : offerable
                           .map(
                             ({ slot, idx, def }) => `
                         <div class="shop-row">
                           <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                           <div class="shop-info">
                             <div class="shop-name">${this.escapeHtml(def!.name)}${getQualityLabel(slot!.quality)} ×${slot!.qty}</div>
                             <div class="shop-desc">Pulihkan ⚡ Energi penuh + 0 Kelelahan (+1 progres Dewi Panen)</div>
                           </div>
                           <button class="cozy-btn sm green" data-god-offer="${idx}">✨ Persembahkan</button>
                         </div>`
                           )
                           .join('')
                   }`
            }
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-god-offer]').forEach((b) => {
      b.addEventListener('click', () => this.controller.offerGoddess(Number(b.dataset.godOffer)));
    });
  }

  // ---------- v7: 🐓 Mini-Game Festival Adu Ayam (Chicken Sumo Classic Harvest Moon) ----------
  private renderChickenSumoModal(world: WorldState) {
    const chickens = (world.animals || []).filter((a) => a.kind === 'chicken');
    if (!this.selectedSumoChickenId || !chickens.some((c) => c.id === this.selectedSumoChickenId)) {
      this.selectedSumoChickenId = chickens[0]?.id || null;
    }
    const chosen = chickens.find((c) => c.id === this.selectedSumoChickenId) || chickens[0] || null;
    const s = this.sumoSession;

    let bodyHtml = '';
    if (!chosen) {
      bodyHtml = `
        <div style="text-align:center;padding:18px 8px;">
          <div style="font-size:40px;">🐣</div>
          <div style="font-weight:800;font-size:14px;margin:6px 0;">Kamu belum punya Ayam di Kandang!</div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:12px;">Adopsi minimal 1 Ayam Kampung di Kandang Ternak untuk ikut Festival Adu Ayam (Chicken Sumo)!</div>
          <button id="ov-sumo-back" class="cozy-btn primary">← Kembali ke Kandang</button>
        </div>`;
    } else if (!s) {
      bodyHtml = `
        <div class="hm-section-card" style="text-align:center;background:linear-gradient(135deg,#fffbeb,#ffedd5);border-color:#f59e0b;">
          <div style="font-size:34px;margin-bottom:2px;">🐓 ⚔️ 🐓</div>
          <div style="font-weight:900;font-size:15px;">Arena Sumo Ayam Klasik Our Village!</div>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">
            Tap tombol <b>📣 SEMANGATI!</b> (atau tekan <b>Spasi</b>) secepat mungkin untuk mendorong <b>Jagoan Pak Budi</b> keluar garis!
            Ayam dengan <b>❤️ lebih banyak</b> punya dorongan lebih kuat!
          </div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin-top:8px;">
            <span class="mini-pill amber">🏆 Gelar Ayam Juara (Telur 🌟 Emas!)</span>
            <span class="mini-pill green">💰 +300g</span>
            <span class="mini-pill pink">🍓 Power Berry Juara</span>
          </div>
        </div>
        <div style="font-weight:800;font-size:12.5px;margin:10px 0 6px;">Pilih Ayam Jagoanmu:</div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
          ${chickens
            .map(
              (c) => `
            <button class="shop-row sumo-pick-btn ${c.id === chosen.id ? 'selected' : ''}" data-sumo-pick="${c.id}" style="width:100%;text-align:left;cursor:pointer;">
              <img class="pixel-img" src="${resolveIcon('assets/animals/chicken_face.png')}" alt="" />
              <div class="shop-info">
                <div class="shop-name">${c.isChampion ? '🏆 ' : ''}${this.escapeHtml(c.name)}</div>
                <div class="shop-desc">${'❤️'.repeat(c.hearts)}${'🤍'.repeat(Math.max(0, 5 - c.hearts))} • Tenaga Dorong +${Math.round(9 + c.hearts * 1.4)}</div>
              </div>
              <span class="mini-pill ${c.id === chosen.id ? 'green' : ''}">${c.id === chosen.id ? '✔ Dipilih' : 'Pilih'}</span>
            </button>`
            )
            .join('')}
        </div>
        <button id="ov-sumo-start" class="cozy-btn primary" style="width:100%;font-size:14px;">🐓 Mulai Pertandingan Sumo!</button>
      `;
    } else if (s.running) {
      const pct = Math.max(0, Math.min(100, Math.round((s.pos + 100) / 2)));
      bodyHtml = `
        <div class="sumo-ring">
          <div class="sumo-zone-label left">⚠️ KALAH</div>
          <div class="sumo-zone-label right">🏆 MENANG!</div>
          <div class="sumo-center-line"></div>
          <div class="sumo-fighters" id="ov-sumo-fighters" style="left:${pct}%;">
            <div class="sumo-bird player" title="${this.escapeHtml(s.chickenName)}">
              <img class="pixel-img" src="${resolveIcon('assets/animals/chicken_face.png')}" alt="" />
              <span>${this.escapeHtml(s.chickenName)}</span>
            </div>
            <div class="sumo-vs">💥</div>
            <div class="sumo-bird rival" title="Jagoan Pak Budi">
              <img class="pixel-img" src="${resolveIcon('assets/animals/chicken_face.png')}" alt="" style="transform:scaleX(-1);filter:hue-rotate(-30deg) saturate(1.4);" />
              <span>Rival</span>
            </div>
          </div>
        </div>
        <div class="sumo-gauge">
          <div class="sumo-gauge-fill" id="ov-sumo-bar" style="width:${pct}%;"></div>
        </div>
        <div style="text-align:center;font-size:12px;font-weight:800;color:var(--wood-dark);margin:6px 0;" id="ov-sumo-status">
          Dorong lawan ke kanan! Tap cepat atau tekan SPASI!
        </div>
        <button id="ov-sumo-cheer" class="cozy-btn primary sumo-cheer-btn" style="width:100%;">
          📣 SEMANGATI ${this.escapeHtml(s.chickenName.toUpperCase())}! (TAP / SPASI)
        </button>
      `;
    } else {
      bodyHtml = `
        <div class="wedding-banner" style="background:${s.won ? 'linear-gradient(135deg,#fff8db,#dcfce7)' : 'linear-gradient(135deg,#fff1f2,#fef3c7)'};border-color:${s.won ? '#16a34a' : '#f59e0b'};text-align:center;">
          <div style="font-size:44px;">${s.won ? '🏆🐓✨' : '🐓💦'}</div>
          <div style="font-weight:900;font-size:16px;margin:4px 0;">
            ${s.won ? `SELAMAT! ${this.escapeHtml(s.chickenName)} MENJADI JUARA!` : `${this.escapeHtml(s.chickenName)} Terdorong Keluar Arena!`}
          </div>
          <div style="font-size:12px;color:var(--ink-muted);">
            ${
              s.won
                ? `🎉 ${this.escapeHtml(s.chickenName)} kini bergelar 🏆 Ayam Juara (rutin bertelur 🌟 Emas), hadiah +300g & Power Berry telah diterima!`
                : 'Jangan menyerah! Elus & sikat ayammu biar hatinya penuh ❤️, lalu coba tap lebih cepat!'
            }
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button id="ov-sumo-retry" class="cozy-btn green" style="flex:1;">🔄 Main Lagi</button>
          <button id="ov-sumo-back" class="cozy-btn primary" style="flex:1;">🐄 Kembali ke Kandang</button>
        </div>
      `;
    }

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🐓 Festival Adu Ayam (Chicken Sumo)</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="modal-scroll">
            ${bodyHtml}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => {
      this.stopChickenSumo();
      this.openModal(null);
    });
    this.modalLayer.querySelector('#ov-sumo-back')?.addEventListener('click', () => {
      this.stopChickenSumo();
      this.openModal('barn');
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-sumo-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSumoChickenId = b.dataset.sumoPick!;
        audio.playSfx('slot', 0.5);
        this.renderModal();
      });
    });
    this.modalLayer.querySelector('#ov-sumo-start')?.addEventListener('click', () => {
      if (!chosen) return;
      this.startChickenSumo(chosen.id, chosen.name, chosen.hearts);
    });
    this.modalLayer.querySelector('#ov-sumo-retry')?.addEventListener('click', () => {
      this.stopChickenSumo();
      this.renderModal();
    });
    this.modalLayer.querySelector('#ov-sumo-cheer')?.addEventListener('click', () => {
      this.cheerChickenSumo();
    });
  }

  private startChickenSumo(animalId: string, chickenName: string, hearts: number) {
    this.stopChickenSumo();
    const session = {
      running: true,
      finished: false,
      won: false,
      pos: 0,
      timer: null as number | null,
      animalId,
      chickenName,
      hearts,
    };
    this.sumoSession = session;
    audio.playSfx('emote', 0.8);
    if (this.controller.world) this.renderChickenSumoModal(this.controller.world);

    session.timer = window.setInterval(() => {
      if (this.sumoSession !== session || !session.running) return;
      const rivalPush = Math.max(1.0, 2.3 - session.hearts * 0.16 + Math.random() * 1.1);
      session.pos = Math.max(-100, session.pos - rivalPush);
      this.updateChickenSumoDom();
      if (session.pos <= -100) {
        if (session.timer !== null) clearInterval(session.timer);
        session.timer = null;
        session.running = false;
        session.finished = true;
        session.won = false;
        audio.playSfx('ui_no');
        if (this.controller.world && this.activeModal === 'chicken_sumo') {
          this.renderChickenSumoModal(this.controller.world);
        }
      }
    }, 140);
  }

  private cheerChickenSumo() {
    const s = this.sumoSession;
    if (!s || !s.running) return;
    const push = 9.5 + s.hearts * 1.4;
    s.pos = Math.min(100, s.pos + push);
    audio.playSfx('slot', 0.65);
    this.updateChickenSumoDom();
    if (s.pos >= 100) {
      if (s.timer !== null) clearInterval(s.timer);
      s.timer = null;
      s.running = false;
      s.finished = true;
      s.won = true;
      this.controller.winChickenSumo(s.animalId);
      if (this.controller.world && this.activeModal === 'chicken_sumo') {
        this.renderChickenSumoModal(this.controller.world);
      }
    }
  }

  private updateChickenSumoDom() {
    const s = this.sumoSession;
    if (!s) return;
    const pct = Math.max(0, Math.min(100, Math.round((s.pos + 100) / 2)));
    const fighters = this.modalLayer.querySelector('#ov-sumo-fighters') as HTMLElement | null;
    if (fighters) fighters.style.left = `${pct}%`;
    const bar = this.modalLayer.querySelector('#ov-sumo-bar') as HTMLElement | null;
    if (bar) bar.style.width = `${pct}%`;
    const st = this.modalLayer.querySelector('#ov-sumo-status');
    if (st) {
      st.textContent =
        s.pos > 55
          ? '🔥 Sedikit lagi menang! Terus dorong!'
          : s.pos < -45
            ? '⚠️ Hati-hati terdorong! Tap lebih cepat!'
            : '💥 Pertarungan sengit! Tap cepat atau tekan SPASI!';
    }
  }

  private escapeHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
