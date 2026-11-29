import { resolveIcon } from '../data/iconData';
import { audio, type SfxName } from '../game/audio';
import {
  ANIMAL_BY_KIND,
  ANIMAL_CATALOG,
  ARTISAN_RECIPES,
  AVATARS,
  CALENDAR_EVENTS,
  COMMUNITY_BUNDLES,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  FISH_BY_ID,
  FURNITURE_SHOP_ITEMS,
  ITEM_BY_ID,
  PET_CATALOG,
  QUICK_CHAT_PRESETS,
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
  ItemQuality,
  MapId,
  ModalType,
  PetKind,
  RecipeDef,
  SeasonId,
  UpgradeableToolId,
  WorldState,
} from '../game/types';
import {
  FOREST_MANUAL_UNLOCK_COST,
  HOUSE_UPGRADE_COST,
  MAX_ANIMALS,
  MAX_MINE_FLOOR,
  WEDDING_RING_PRICE,
  canCompleteQuest,
  canMakeRecipe,
  countItem,
  countItemWithMinQuality,
  deserializeWorld,
  formatClock,
  getArtisanKindForRecipe,
  getBirthdayVillagers,
  getCalendarDay,
  getCalendarEvent,
  getFestivalInfo,
  getItemSellPrice,
  getNpcHearts,
  getQualityLabel,
  getShopBuyPrice,
  getSkillLevel,
  getVillagerScheduleTarget,
  getWeatherLabel,
  getXpForNextLevel,
  hasRecipeSkill,
  loadWorldFromStorage,
  serializeWorld,
} from '../game/worldLogic';

type ActiveModal = null | ModalType | 'inventory' | 'menu' | 'craft';
type BoardTab = 'quests' | 'villagers' | 'skills' | 'calendar';
type BlacksmithTab = 'tools' | 'house' | 'smelt';
type CoupleTab = 'letters' | 'memories' | 'romance' | 'style';
type ArtisanKind = 'furnace' | 'mayo' | 'cheese' | 'jam';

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
  return '❤️'.repeat(hearts) + '🤍'.repeat(Math.max(0, 5 - hearts));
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

  private lobbyMode: 'host' | 'join' | 'solo' = 'host';
  private playerName = '';
  private selectedAvatar = 'Boy';
  private joinCodeInput = '';
  private useSavedGame = true;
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
  private touchControlMode: 'joystick' | 'dpad' = 'joystick';
  private itemTagVisible = false;
  private itemTagTimer: number | null = null;

  private toastEl!: HTMLDivElement;
  private toastTimer: number | null = null;
  private hudLayer!: HTMLDivElement;
  private chatLayer!: HTMLDivElement;
  private minimapLayer!: HTMLDivElement;
  private modalLayer!: HTMLDivElement;
  private fishingLayer!: HTMLDivElement;
  private lobbyLayer!: HTMLDivElement;
  private dialogueLayer!: HTMLDivElement;

  constructor(root: HTMLElement, controller: GameController, sceneGetter: () => VillageScene | null) {
    this.root = root;
    this.controller = controller;
    this.sceneGetter = sceneGetter;

    try {
      this.playerName = localStorage.getItem('our_village_name') || '';
      const savedAv = localStorage.getItem('our_village_avatar') || 'Boy';
      const starterAv = AVATARS.find((a) => a.id === savedAv && !a.unlockId);
      this.selectedAvatar = starterAv ? starterAv.id : 'Boy';
      const savedTouch = localStorage.getItem('our_village_touch_mode');
      if (savedTouch === 'dpad' || savedTouch === 'joystick') {
        this.touchControlMode = savedTouch;
      }
    } catch {
      // ignore
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam) {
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
        <div class="joystick-zone" id="ov-joystick" aria-label="Joystick">
          <div class="joystick-knob" id="ov-joystick-knob"></div>
        </div>
        <div class="dpad">
          <div></div><button class="touch-btn" data-dir="up">▲</button><div></div>
          <button class="touch-btn" data-dir="left">◀</button><div></div><button class="touch-btn" data-dir="right">▶</button>
          <div></div><button class="touch-btn" data-dir="down">▼</button><div></div>
        </div>
        <div class="action-pad">
          <button class="touch-btn act-mini" id="ov-touch-emote" title="Emote &amp; Hadiah">😊</button>
          <button class="touch-btn act-circle" id="ov-touch-act">Aksi</button>
          <button class="touch-btn act-circle primary" id="ov-touch-use">Pakai</button>
        </div>
      </div>
      <div id="ov-dialogue"></div>
      <div id="ov-modal"></div>
      <div id="ov-fishing"></div>
      <div id="ov-lobby"></div>
      <div id="ov-toast" class="cozy-pill toast-box"></div>
    `;

    this.hudLayer = this.root.querySelector('#ov-hud') as HTMLDivElement;
    this.minimapLayer = this.root.querySelector('#ov-minimap') as HTMLDivElement;
    this.chatLayer = this.root.querySelector('#ov-chat') as HTMLDivElement;
    this.dialogueLayer = this.root.querySelector('#ov-dialogue') as HTMLDivElement;
    this.modalLayer = this.root.querySelector('#ov-modal') as HTMLDivElement;
    this.fishingLayer = this.root.querySelector('#ov-fishing') as HTMLDivElement;
    this.lobbyLayer = this.root.querySelector('#ov-lobby') as HTMLDivElement;
    this.toastEl = this.root.querySelector('#ov-toast') as HTMLDivElement;

    this.bindTouchControls();
    this.bindGlobalShortcuts();
    audio.onStateChange(() => this.updateAudioStatusUI());
    this.renderLobby();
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

  private setTouchControlMode(mode: 'joystick' | 'dpad') {
    this.touchControlMode = mode;
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement | null;
    if (touchRoot) {
      touchRoot.classList.toggle('mode-joystick', mode === 'joystick');
      touchRoot.classList.toggle('mode-dpad', mode === 'dpad');
    }
    this.sceneGetter()?.setVirtualVector(0, 0);
    try {
      localStorage.setItem('our_village_touch_mode', mode);
    } catch {
      // ignore
    }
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

    const useBtn = this.root.querySelector('#ov-touch-use') as HTMLButtonElement;
    useBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      this.sceneGetter()?.triggerUse();
    });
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

      if (e.code === 'Escape') {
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

      if (this.activeModal || this.dialogue) return;

      if (e.key >= '1' && e.key <= '9') {
        this.controller.selectSlot(Number(e.key) - 1);
      } else if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        this.openModal('inventory');
      } else if (e.code === 'KeyK') {
        this.openModal('craft');
      } else if (e.code === 'KeyL') {
        this.openModal('couple');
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
    const busy = this.activeModal !== null || this.dialogue !== null || this.fishingSession !== null;
    const blocked = !this.controller.active || busy;
    this.controller.setModalOpen(busy);
    this.sceneGetter()?.setInputBlocked(blocked);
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
    this.activeModal = modal;
    this.swapFromSlot = null;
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
      clockEl.textContent = `🕒 ${formatClock(world.minutes)}`;
    }
  }

  public onWorldUpdate(_world: WorldState) {
    if (!this.controller.active) return;
    this.lobbyLayer.innerHTML = '';
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement;
    touchRoot.style.display = '';
    this.renderHud();
    if (this.activeModal && !(this.activeModal === 'festival' && this.festivalSession?.running)) {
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
    const hasSave = Boolean(loadWorldFromStorage());
    if (!hasSave) this.useSavedGame = false;

    this.lobbyLayer.innerHTML = `
      <div class="lobby-backdrop pointer-auto">
        <div class="cozy-panel lobby-card">
          <div class="lobby-title">
            <h1>🌸 Our Village</h1>
            <p>Simulasi berkebun & hidup berdua ala Stardew Valley</p>
          </div>

          <div style="margin-bottom: 12px;">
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

          <div class="mode-tabs">
            <button type="button" class="mode-tab ${this.lobbyMode === 'host' ? 'active' : ''}" data-mode="host">💕 Buat Room</button>
            <button type="button" class="mode-tab ${this.lobbyMode === 'join' ? 'active' : ''}" data-mode="join">🔑 Gabung Room</button>
            <button type="button" class="mode-tab ${this.lobbyMode === 'solo' ? 'active' : ''}" data-mode="solo">🌱 Main Sendiri</button>
          </div>

          <div class="lobby-section">
            ${
              this.lobbyMode === 'host'
                ? `
              <div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px;">
                Buat room online gratis, lalu kirim <b>kode room</b> ke pasanganmu agar bisa berkebun bersama di satu desa!
              </div>
              ${
                hasSave
                  ? `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin-bottom:10px;cursor:pointer;">
                      <input type="checkbox" id="ov-load-save" ${this.useSavedGame ? 'checked' : ''} />
                      Lanjutkan kebun tersimpan
                    </label>`
                  : ''
              }
              <button id="ov-start-btn" class="cozy-btn primary" style="width:100%" ${this.lobbyBusy ? 'disabled' : ''}>
                ${this.lobbyBusy ? '⏳ Membuat Room...' : '💕 Buat Room & Mulai Bermain'}
              </button>
            `
                : this.lobbyMode === 'join'
                  ? `
              <label class="field-label" for="ov-code-in">Kode Room dari Pasangan</label>
              <input id="ov-code-in" class="cozy-input" style="text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;" placeholder="Contoh: MAWAR-42" value="${this.escapeHtml(this.joinCodeInput)}" />
              <button id="ov-start-btn" class="cozy-btn primary" style="width:100%" ${this.lobbyBusy ? 'disabled' : ''}>
                ${this.lobbyBusy ? '⏳ Menghubungkan...' : '🔑 Gabung ke Desa Pasangan'}
              </button>
            `
                  : `
              <div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px;">
                Main santai sendiri terlebih dahulu. Kebun yang tersimpan bisa tetap kamu buka sebagai Room berdua kapan saja!
              </div>
              ${
                hasSave
                  ? `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin-bottom:10px;cursor:pointer;">
                      <input type="checkbox" id="ov-load-save" ${this.useSavedGame ? 'checked' : ''} />
                      Lanjutkan kebun tersimpan
                    </label>`
                  : ''
              }
              <button id="ov-start-btn" class="cozy-btn green" style="width:100%">
                🌱 Mulai Berkebun
              </button>
            `
            }
            ${this.lobbyError ? `<div class="lobby-error">${this.escapeHtml(this.lobbyError)}</div>` : ''}
          </div>
        </div>
      </div>
    `;

    const nameIn = this.lobbyLayer.querySelector('#ov-name-in') as HTMLInputElement;
    nameIn.addEventListener('input', () => {
      this.playerName = nameIn.value;
    });

    const codeIn = this.lobbyLayer.querySelector('#ov-code-in') as HTMLInputElement | null;
    if (codeIn) {
      codeIn.addEventListener('input', () => {
        this.joinCodeInput = codeIn.value.toUpperCase();
      });
    }

    const saveChk = this.lobbyLayer.querySelector('#ov-load-save') as HTMLInputElement | null;
    if (saveChk) {
      saveChk.addEventListener('change', () => {
        this.useSavedGame = saveChk.checked;
      });
    }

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

    const startBtn = this.lobbyLayer.querySelector('#ov-start-btn') as HTMLButtonElement;
    startBtn.addEventListener('click', async () => {
      audio.unlock();
      audio.playSfx('ui_ok');
      const finalName = this.playerName.trim() || AVATARS.find((a) => a.id === this.selectedAvatar)?.label || 'Petani';
      this.playerName = finalName;
      this.savePrefs();
      this.lobbyError = '';

      if (this.lobbyMode === 'solo') {
        this.controller.startSolo(finalName, this.selectedAvatar, this.useSavedGame);
        return;
      }

      this.lobbyBusy = true;
      this.renderLobby();
      try {
        if (this.lobbyMode === 'host') {
          await this.controller.startHost(finalName, this.selectedAvatar, this.useSavedGame);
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
    const activeSlot = me.inventory[me.selectedSlot];
    const activeDef = activeSlot ? ITEM_BY_ID[activeSlot.itemId] : null;
    const isCoop = this.controller.net.role !== 'solo';

    const cday = getCalendarDay(world.day);
    const bdays = getBirthdayVillagers(world.day);
    const ev = getCalendarEvent(world.day);
    const dayTag = bdays.length > 0 ? ` 🎂` : ev ? ` ✨` : '';

    const questNotifCount =
      (world.quests || []).filter((q) => canCompleteQuest(world, me, q)).length +
      (world.quests || []).filter((q) => q.status === 'available').length;

    const letterCount = world.couple?.loveLetters?.length || 0;
    const coupleBadge = world.couple?.married ? '💍' : letterCount > 0 ? `<span class="badge-dot">${letterCount}</span>` : '';
    const drawerNotif = this.chatUnread + letterCount;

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
      ? partner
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
      ? partner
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
            <span>📍 ${getMapTitle(me.map, world)}${hasPicnicBuff ? ' • 🧺 +15% Lari' : ''}</span>
            ${partner ? `<span class="mobile-drawer-sub">💕 ${this.escapeHtml(partner.name)} di ${getMapTitle(partner.map, world)}</span>` : ''}
          </div>
          <button id="ov-btn-chat-m" class="mobile-drawer-item">
            <span>💬 Obrolan Cepat</span>
            <span>${this.chatUnread > 0 ? `<span class="badge-dot">${this.chatUnread}</span>` : this.chatOpen ? '✔' : ''}</span>
          </button>
          <button id="ov-btn-map-m" class="mobile-drawer-item">
            <span>🗺️ Peta Mini</span>
            <span>${this.minimapOpen ? '✔ Aktif' : ''}</span>
          </button>
          <button id="ov-btn-couple-m" class="mobile-drawer-item">
            <span>💕 Buku Kita &amp; Gaya</span>
            <span>${coupleBadge}</span>
          </button>
          <button id="ov-btn-craft-m" class="mobile-drawer-item">
            <span>🔨 Rakit &amp; Mesin</span>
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

    this.hudLayer.innerHTML = `
      <div class="hud-top">
        <div class="cozy-pill hud-stats pointer-auto">
          <span class="hud-full">${seasonEmoji(world.season)} ${this.escapeHtml(world.season)} Th.${world.year || 1} • Hari ${cday}${dayTag}</span>
          <span class="hud-compact">${seasonEmoji(world.season)} H${cday}${dayTag} ${weatherEmoji(world.weather)}</span>
          <span class="hud-divider hud-full"></span>
          <span class="hud-full">${getWeatherLabel(world.weather)}</span>
          <span class="hud-divider"></span>
          <span id="ov-hud-clock">🕒 ${formatClock(world.minutes)}</span>
          <span class="hud-divider"></span>
          <span class="gold-text">💰 ${world.gold}g</span>
          <span class="hud-divider hud-map-sep"></span>
          <span class="hud-map-loc">📍 ${getMapTitle(me.map, world)}${hasPicnicBuff ? ' 🧺' : ''}</span>
          <span class="hud-divider hud-mobile-only"></span>
          <span class="mini-gauge hud-mobile-only" title="Energi: ${me.energy}/${me.maxEnergy}">
            <span>⚡</span><span class="mini-gauge-bar"><span class="mini-gauge-fill energy" style="width:${energyPct}%"></span></span><span class="mini-gauge-val">${me.energy}</span>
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
          <button id="ov-btn-chat" class="cozy-btn sm" title="Obrolan Cepat & Balon Chat (T)">
            💬 ${this.chatUnread > 0 ? `<span class="badge-dot">${this.chatUnread}</span>` : ''}
          </button>
          <button id="ov-btn-map" class="cozy-btn sm" title="Peta Mini (N)">🗺️</button>
          <button id="ov-btn-couple" class="cozy-btn sm" title="Surat Cinta, Buku Kenangan, Gaya & Pernikahan (L)">💕 Kita ${coupleBadge}</button>
          <button id="ov-btn-craft" class="cozy-btn sm" title="Merakit Sprinkler, Bom, Peti Bersama & Mesin (K)">🔨 Rakit</button>
          <button id="ov-btn-board" class="cozy-btn sm" title="Quest, Warga, Keahlian & Kalender (Q)">
            📋 Desa ${questNotifCount > 0 ? `<span class="badge-dot">${questNotifCount}</span>` : ''}
          </button>
          <button id="ov-btn-bag" class="cozy-btn sm" title="Tas (I)">🎒 Tas</button>
          <button id="ov-btn-mute" class="cozy-btn sm" title="Suara (M)">${audio.isMuted() ? '🔇' : audio.getStatus().playingBgm ? '🔊 ♪' : '🔊'}</button>
          <button id="ov-btn-menu" class="cozy-btn sm" title="Menu, Musik & Simpan">⚙️</button>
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
        <div class="gauge-col" title="Energi: ${me.energy}/${me.maxEnergy}">
          <span>⚡</span>
          <div class="gauge-track"><div class="gauge-fill-energy" style="height:${energyPct}%"></div></div>
          <span>${me.energy}</span>
        </div>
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
    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🍳 Dapur Kita</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Masak hasil panen & ikan segar menjadi hidangan hangat! Hidangan memulihkan energi lebih besar dan sangat disukai warga desa 💕
          </div>
          <div class="modal-scroll">
            ${this.renderRecipeCards(me, COOKING_RECIPES, 'data-cook', '🍳 Masak')}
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
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Peti ini bisa dibuka kamu & pasangan kapan saja! Klik slot di peti untuk mengambil barang ke tasmu.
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
    const barWidth = Math.min(48, Math.max(19, 34 - diff * 4 + (fishLv - 1) * 2.2 + bundleBonus));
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
    const isOcean = this.controller.getLocalPlayer()?.map === 'beach';
    const hasBait = Boolean(this.fishingSession?.usedBait);
    this.fishingLayer.innerHTML = `
      <div class="fishing-backdrop pointer-auto">
        <div class="cozy-panel fishing-card">
          <h3 style="margin:0 0 4px;">🎣 ${isOcean ? 'Memancing di Pantai Selatan' : 'Memancing di Kolam'}</h3>
          ${hasBait ? `<span class="mini-pill green">🪱 Umpan Aktif (2× Lebih Cepat!)</span>` : ''}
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

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🎒 Tas ${this.escapeHtml(me.name)}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">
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
                ? `<div style="margin-top:12px;padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);display:flex;align-items:center;justify-content:space-between;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                      <img class="pixel-img" style="width:32px;height:32px;flex-shrink:0;" src="${resolveIcon(selDef.icon)}" alt="" />
                      <div style="min-width:0;">
                        <div style="font-weight:800;font-size:13px;">${this.escapeHtml(selDef.name)}${getQualityLabel(selSlot?.quality)}${selSlot && selSlot.qty > 1 ? ` ×${selSlot.qty}` : ''}</div>
                        <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(selDef.description)}${selDef.sellPrice > 0 ? ` • Nilai ${getItemSellPrice(selDef.id, selSlot?.quality)}g` : ''}</div>
                      </div>
                    </div>
                    ${
                      selDef.energyRestore || selDef.hpRestore
                        ? `<button id="ov-eat-btn" class="cozy-btn sm green">🍽️ Pakai (${selDef.energyRestore ? `+${selDef.energyRestore}⚡` : ''}${selDef.energyRestore && selDef.hpRestore ? ' ' : ''}${selDef.hpRestore ? `+${selDef.hpRestore}❤️` : ''})</button>`
                        : ''
                    }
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
            <h2>⚙️ Menu Our Village v5</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="modal-scroll" style="display:flex;flex-direction:column;gap:10px;">
            <div class="audio-box">
              <div class="audio-head">
                <div style="font-weight:800;font-size:13px;">🎵 Musik & Efek Suara</div>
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
                <div style="font-weight:800;font-size:13px;">📱 Kontrol Sentuh HP</div>
                <span class="mini-pill amber">${this.touchControlMode === 'joystick' ? '🕹️ Joystick Halus' : '✚ D-Pad Klasik'}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button id="ov-touch-joy" class="cozy-btn sm ${this.touchControlMode === 'joystick' ? 'primary' : ''}" style="flex:1;">🕹️ Joystick 360°</button>
                <button id="ov-touch-dpad" class="cozy-btn sm ${this.touchControlMode === 'dpad' ? 'primary' : ''}" style="flex:1;">✚ D-Pad 4 Arah</button>
              </div>
            </div>

            <div style="padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:12px;line-height:1.55;">
              <b>Kontrol Cepat & Peta Our Village v5:</b><br/>
              • <b>WASD / Panah</b>: Jalan &nbsp;• <b>Spasi / Klik</b>: Pakai Alat / Pedang / Bom / Pancing / Pupuk<br/>
              • <b>E / Enter / Klik</b>: Sapa Warga / Balai Desa / Kandang / Bengkel / Piknik / Peti Harta / Tidur<br/>
              • <b>1–9</b>: Hotbar &nbsp;• <b>T</b>: Obrolan &nbsp;• <b>N</b>: Peta Mini &nbsp;• <b>K</b>: Rakit &nbsp;• <b>L</b>: Buku Kita &nbsp;• <b>Q</b>: Desa & Skill<br/>
              • <b>🗺️ 7 Area</b>: Kebun Kita ↔ Rumah Kita ↔ Rumah Kaca ↔ Hutan & Onsen (Utara) ↔ Pantai (Selatan) ↔ Desa & Balai Desa (Timur) ↔ Gua Tambang 10 Lt. (Utara Desa)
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
              <button id="ov-save-now" class="cozy-btn green">💾 Simpan Progres Sekarang</button>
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

            <button id="ov-back-lobby" class="cozy-btn" style="margin-top:4px;">🏠 Kembali ke Menu Utama</button>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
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
        this.showToast('Progres Our Village tersimpan! 💾');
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
      this.controller.saveNow();
      this.controller.net.destroy();
      this.controller.active = false;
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
      this.renderLobby();
      this.syncInputLock();
    });
  }

  // ---------- v4 Pillar 1: Kandang Ternak & Mesin Artisan ----------
  private renderBarnModal(world: WorldState) {
    const animals = world.animals || [];
    const full = animals.length >= MAX_ANIMALS;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>🐄 Kandang Ternak Kita</h2>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="gold-text" style="font-weight:800;">💰 ${world.gold}g</span>
              <button class="cozy-btn sm" id="ov-m-close">✕</button>
            </div>
          </div>
          <div class="modal-scroll">
            <div style="font-weight:800;font-size:13px;margin-bottom:6px;">🐾 Hewan di Padang Rumput (${animals.length}/${MAX_ANIMALS})</div>
            ${
              animals.length === 0
                ? `<p style="font-size:12px;color:var(--ink-muted);padding:6px 0 12px;">Belum ada hewan ternak. Adopsi Ayam, Sapi, atau Babi di bawah agar menghasilkan Telur, Susu & Truffle setiap pagi!</p>`
                : animals
                    .map((a) => {
                      const def = ANIMAL_BY_KIND[a.kind];
                      const prod = ITEM_BY_ID[def.productId];
                      return `
                        <div class="shop-row">
                          <img class="pixel-img" src="${resolveIcon(def.face)}" alt="${this.escapeHtml(a.name)}" />
                          <div class="shop-info">
                            <div class="shop-name">${this.escapeHtml(a.name)} <span style="font-size:11px;color:var(--ink-muted);">(${def.name})</span></div>
                            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">
                              <span class="mini-pill">${renderHearts(a.hearts)}</span>
                              ${a.productReady ? `<span class="mini-pill green">✨ ${this.escapeHtml(prod?.name || 'Siap panen')}!</span>` : ''}
                              ${a.pettedToday ? `<span class="mini-pill pink">✔ Dielus</span>` : ''}
                            </div>
                          </div>
                          <button class="cozy-btn sm ${a.productReady ? 'green' : ''}" data-pet-ani="${a.id}">
                            ${a.productReady ? '🧺 Panen' : '💕 Elus'}
                          </button>
                        </div>`;
                    })
                    .join('')
            }

            <div style="font-weight:800;font-size:13px;margin:12px 0 6px;">🛒 Tambah Hewan Ternak Baru</div>
            <input id="ov-ani-name" class="cozy-input" maxlength="14" placeholder="Nama hewan (opsional, mis. Ciko / Momo / Truf)" style="margin-bottom:8px;" />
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
            <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:11px;color:var(--ink-muted);">
              💡 <b>Tip:</b> Kamu juga bisa langsung klik / tekan <b>E</b> saat dekat hewan di padang rumput sebelah timur rumah! Rakit <b>Mesin Mayones, Keju & Selai</b> di menu 🔨 Rakit (K).
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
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
        desc: 'Lebur Bijih Tembaga, Besi, & Emas dari Gua Tambang menjadi Batangan logam untuk Upgrade Alat di Bengkel Kang Joko!',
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

  // ---------- v4 Pillar 2: Bengkel Kang Joko (Upgrade Alat, Rumah & Furnitur) ----------
  private renderBlacksmithModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const tools: { id: UpgradeableToolId; perk: string }[] = [
      { id: 'hoe', perk: 'Lv.1: 3 petak • Lv.2: 5 petak • Lv.3: 3×3 petak sekaligus!' },
      { id: 'watering_can', perk: 'Siram 3/5/9 petak sekaligus + kapasitas air 30/45/60!' },
      { id: 'pickaxe', perk: 'Hancurkan batu & bijih Gua Tambang 2×–4× lebih cepat!' },
      { id: 'axe', perk: 'Tebang pohon & tunggul kebun 2×–4× lebih cepat!' },
    ];

    const renderToolsTab = () => `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        Tingkatkan alatmu dengan Batangan Tembaga, Besi, & Emas hasil leburan dari <b>Gua Tambang</b>!
      </div>
      ${tools
        .map(({ id, perk }) => {
          const def = ITEM_BY_ID[id];
          const lv = me.toolLevels?.[id] || 0;
          const isMax = lv >= 3;
          const next = !isMax ? TOOL_UPGRADE_COSTS[lv] : null;
          const barDef = next ? ITEM_BY_ID[next.barId] : null;
          const haveBars = next ? countItem(me, next.barId) : 0;
          const canBuy = Boolean(next && world.gold >= next.gold && haveBars >= next.barQty);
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
                </div>
                ${
                  isMax
                    ? `<span class="mini-pill green">✨ Maks</span>`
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
                      <span class="ing-pill ${world.gold >= next.gold ? 'ok' : 'miss'}">💰 ${world.gold}/${next.gold}g</span>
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
    const canUpgHouse =
      world.houseLevel < 2 &&
      world.gold >= HOUSE_UPGRADE_COST.gold &&
      woodHave >= HOUSE_UPGRADE_COST.wood &&
      stoneHave >= HOUSE_UPGRADE_COST.stone;
    const axeLv = me.toolLevels?.axe || 0;
    const canUnlockForest = !world.forestUnlocked && axeLv >= 2 && world.gold >= FOREST_MANUAL_UNLOCK_COST;

    const renderHouseTab = () => `
      <div class="recipe-card ${canUpgHouse ? 'ready' : ''}" style="margin-bottom:10px;">
        <div class="recipe-head">
          <span style="font-size:28px;width:34px;text-align:center;">🏡</span>
          <div class="shop-info">
            <div class="shop-name">Perluas ke Villa Kita (Lv.2)</div>
            <div class="shop-desc">Memperluas ruangan Rumah Kita dari 12×10 menjadi 16×12 dengan ruang dekorasi lebih lega untuk berdua!</div>
          </div>
          ${
            world.houseLevel >= 2
              ? `<span class="mini-pill green">✔ Lv.2 Aktif</span>`
              : `<button id="ov-upg-house" class="cozy-btn sm ${canUpgHouse ? 'green' : ''}" ${canUpgHouse ? '' : 'disabled'}>🏡 Bangun</button>`
          }
        </div>
        ${
          world.houseLevel < 2
            ? `<div class="recipe-ings">
                <span class="ing-pill ${world.gold >= HOUSE_UPGRADE_COST.gold ? 'ok' : 'miss'}">💰 ${world.gold}/${HOUSE_UPGRADE_COST.gold}g</span>
                <span class="ing-pill ${woodHave >= HOUSE_UPGRADE_COST.wood ? 'ok' : 'miss'}">🪵 Kayu ${woodHave}/${HOUSE_UPGRADE_COST.wood}</span>
                <span class="ing-pill ${stoneHave >= HOUSE_UPGRADE_COST.stone ? 'ok' : 'miss'}">🪨 Batu ${stoneHave}/${HOUSE_UPGRADE_COST.stone}</span>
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

  // ---------- v4/v5: Buku Kita (Surat Cinta, Kenangan, Pernikahan & Gaya/Piknik) ----------
  private renderCoupleModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const couple = world.couple;
    const draftPet: PetKind = this.selectedPetDraft || couple.petKind || 'cat';
    const hasRing = countItem(me, 'wedding_ring') > 0;
    const canMarry = !couple.married && (hasRing || world.gold >= WEDDING_RING_PRICE);

    const renderLettersTab = () => `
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

    const renderMemoriesTab = () => `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <span class="mini-pill green">🌾 Panen: ${world.totalHarvested || 0}</span>
        <span class="mini-pill blue">🎣 Ikan: ${world.totalFishCaught || 0}</span>
        <span class="mini-pill amber">⛏️ Tambang: ${world.totalMined || 0}</span>
        <span class="mini-pill pink">⚔️ Monster: ${world.totalMonstersSlain || 0}</span>
        <span class="mini-pill">🐄 Ternak: ${(world.animals || []).length}</span>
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
      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">🐾 Pilih Peliharaan Kebun Kita</div>
      <div class="pet-grid">
        ${PET_CATALOG.map(
          (p) => `
          <button type="button" class="pet-opt ${draftPet === p.kind ? 'selected' : ''}" data-pet-kind="${p.kind}">
            <img class="pixel-img" src="${resolveIcon(p.face)}" alt="${this.escapeHtml(p.label)}" />
            <span>${this.escapeHtml(p.label)}</span>
          </button>`
        ).join('')}
      </div>
      <div style="display:flex;gap:6px;margin-bottom:14px;">
        <input id="ov-pet-name" class="cozy-input" maxlength="16" placeholder="Nama peliharaan" value="${this.escapeHtml(couple.petName || 'Miko')}" style="flex:1;" />
        <button id="ov-save-pet" class="cozy-btn sm green">🐾 Simpan</button>
      </div>

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">💍 Cincin Persatuan & Upacara Pernikahan</div>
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
                Berbagi Cincin Persatuan memberi bonus permanen <b>+15⚡ Maks Energi</b> untuk kalian berdua & <b>+50❤️</b> ke seluruh warga desa!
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
        <span style="color:var(--ink-muted);">Bawa 1 makanan/buah ke selimut piknik di <b>Pantai Selatan</b> atau <b>Hutan Rahasia</b> lalu tekan <b>E</b> untuk menikmati Piknik (+15% kecepatan jalan seharian, +25⚡, +30❤️ & membuka Kostum Busana Pesta!).</span>
      </div>

      <div style="font-weight:800;font-size:13px;margin-bottom:6px;">👗 Ganti Kostum & Penampilan</div>
      <div style="font-size:11px;color:var(--ink-muted);margin-bottom:8px;">
        Ganti karakter kapan saja! Selesaikan tantangan Gua Tambang, Hutan Rahasia, Balai Desa, & Piknik untuk membuka 4 kostum spesial ✨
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
          <div class="mode-tabs four" style="margin-bottom:10px;">
            <button class="mode-tab ${this.coupleTab === 'letters' ? 'active' : ''}" data-ctab="letters">💌 Surat</button>
            <button class="mode-tab ${this.coupleTab === 'memories' ? 'active' : ''}" data-ctab="memories">📖 Kenangan</button>
            <button class="mode-tab ${this.coupleTab === 'romance' ? 'active' : ''}" data-ctab="romance">🐾 & 💍</button>
            <button class="mode-tab ${this.coupleTab === 'style' ? 'active' : ''}" data-ctab="style">👗 Gaya</button>
          </div>
          <div class="modal-scroll">
            ${
              this.coupleTab === 'letters'
                ? renderLettersTab()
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
    this.modalLayer.querySelector('#ov-letter-send')?.addEventListener('click', () => {
      const inp = this.modalLayer.querySelector('#ov-letter-in') as HTMLTextAreaElement | null;
      if (inp && inp.value.trim()) {
        this.controller.requestSendLoveLetter(inp.value);
      } else {
        this.showToast('Tulis pesan cinta dulu ya 💌');
      }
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

  // ---------- v5: Lift Gua Tambang Progresif (Lantai 1..10 + Peti Harta) ----------
  private renderMineModal(world: WorldState) {
    const maxUnlocked = world.maxMineFloorUnlocked || 1;
    const claimed = world.mineChestClaimedFloors || [];
    const floors = [
      { fl: 1, title: 'Lantai 1 — Gua Permukaan', desc: 'Batu, Bijih Tembaga & Slime Hijau', badge: '🪨 Tembaga' },
      { fl: 2, title: 'Lantai 2 — Lorong Tembaga', desc: 'Tembaga melimpah & Slime Hijau', badge: '🪨 Tembaga' },
      { fl: 3, title: 'Lantai 3 — Ruang Besi', desc: 'Bijih Besi, Topaz & Kelelawar Biru', badge: '⛏️ Besi' },
      { fl: 4, title: 'Lantai 4 — Gua Kristal', desc: 'Bijih Besi, Permata Kecubung & Slime Es', badge: '💜 Kecubung' },
      { fl: 5, title: 'Lantai 5 — Ruang Harta I 🎁', desc: 'Emas, Zamrud & Peti Pedang Baja (38 DMG)!', badge: claimed.includes(5) ? '✔ Peti' : '🎁 Peti!' },
      { fl: 6, title: 'Lantai 6 — Lorong Emas', desc: 'Bijih Emas, Delima & Slime Es', badge: '✨ Emas' },
      { fl: 7, title: 'Lantai 7 — Gua Tengkorak', desc: 'Bijih Emas melimpah & Tengkorak Gua', badge: '💀 Emas' },
      { fl: 8, title: 'Lantai 8 — Ruang Zamrud', desc: 'Emas, Zamrud & Tengkorak Gua', badge: '💚 Zamrud' },
      { fl: 9, title: 'Lantai 9 — Jurang Iridium', desc: 'Bijih Iridium Langka & Roh Api!', badge: '💜 Iridium' },
      { fl: 10, title: 'Lantai 10 — Dasar Legenda 👑', desc: 'Iridium melimpah & Peti Katana Bintang (58 DMG)!', badge: claimed.includes(10) ? '✔ Peti' : '👑 Peti!' },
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
            Pecahkan batu & kalahkan monster untuk menemukan <b>🪜 Tangga Turun</b> dan membuka lantai lebih dalam! (Tertambang: <b>${world.totalMined || 0}</b> • Monster: <b>${world.totalMonstersSlain || 0}</b>)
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

  // ---------- v4 Pillar 4: Panggung Festival Desa & Mini-Game Interaktif ----------
  private renderFestivalModal(world: WorldState) {
    const info = getFestivalInfo(world.day);
    const doneToday = world.couple?.festivalDoneOnDay === world.day;
    const fs = this.festivalSession;

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card" style="text-align:center;">
          <div class="modal-header">
            <h2>${info.title}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-bottom:6px;">
            <span class="mini-pill ${info.isOfficialDay ? 'pink' : 'amber'}">${info.isOfficialDay ? '✨ Festival Resmi (Hadiah 2×!)' : '🎪 Mode Latihan Harian'}</span>
            ${doneToday ? `<span class="mini-pill green">✔ Hadiah hari ini sudah diklaim</span>` : ''}
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:6px;">${info.subtitle}</div>

          ${
            fs && fs.running
              ? `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px;font-weight:800;font-size:14px;">
              <span id="ov-fest-score">⭐ Skor: ${fs.score}</span>
              <span id="ov-fest-time">⏱️ ${fs.timeLeft}d</span>
            </div>
            <div id="ov-fest-stage" class="fest-stage ${info.theme}"></div>
            <div style="font-size:11px;color:var(--ink-muted);">Klik / ketuk secepat mungkin! Item berkilau emas bernilai +2 poin ✨</div>
          `
              : fs && fs.finished
                ? `
            <div class="wedding-banner" style="margin:10px 0;">
              <div style="font-size:32px;margin-bottom:4px;">🎉${info.theme === 'lantern' ? '🏮' : '🌸'}✨</div>
              <div style="font-weight:800;font-size:18px;color:var(--rose-dark);">Skor Akhir: ${fs.score} Poin!</div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">
                Terima kasih sudah meramaikan panggung Alun-Alun Desa Our Village!
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button id="ov-fest-start" class="cozy-btn green" style="flex:1;">🔁 Main Lagi</button>
              <button id="ov-fest-done" class="cozy-btn primary" style="flex:1;">Selesai</button>
            </div>
          `
                : `
            <div class="fest-stage ${info.theme}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:${info.theme === 'lantern' ? '#fff7d6' : '#341d12'};padding:14px;">
              <div style="font-size:38px;">${info.theme === 'lantern' ? '🏮✨🏮' : '🌸🍓🌷'}</div>
              <div style="font-weight:800;font-size:14px;">Siap merayakan bersama warga desa?</div>
              <div style="font-size:12px;opacity:0.9;">Klik kelopak bunga / lentera yang bermunculan selama 18 detik!</div>
            </div>
            <button id="ov-fest-start" class="cozy-btn primary" style="width:100%;">🎪 Mulai Mini-Game (18 Detik)!</button>
          `
          }
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-fest-done')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelector('#ov-fest-start')?.addEventListener('click', () => {
      this.startFestivalGame(world);
    });
  }

  private startFestivalGame(world: WorldState) {
    this.stopFestivalGame();
    const info = getFestivalInfo(world.day);
    const session: FestivalSession = {
      running: true,
      finished: false,
      score: 0,
      timeLeft: 18,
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
      const icons =
        info.theme === 'lantern'
          ? isBonus
            ? ['🌟', '💛']
            : ['🏮', '✨', '🕯️']
          : isBonus
            ? ['🍓', '🌟']
            : ['🌸', '🌷', '🌼', '🌺'];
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
        if (scEl) scEl.textContent = `⭐ Skor: ${session.score}`;
        btn.remove();
      });

      stage.appendChild(btn);
      window.setTimeout(() => {
        if (btn.parentNode) btn.remove();
      }, 1650);
    };

    // Spawn 2 immediately so players have instant fun!
    spawnOne();
    spawnOne();

    session.spawnTimer = window.setInterval(spawnOne, 560);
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

  private escapeHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
