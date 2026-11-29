import { resolveIcon } from '../data/iconData';
import { audio, type SfxName } from '../game/audio';
import {
  ANIMAL_BY_KIND,
  ANIMAL_CATALOG,
  ARTISAN_RECIPES,
  AVATARS,
  CALENDAR_EVENTS,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  FISH_BY_ID,
  FURNITURE_SHOP_ITEMS,
  ITEM_BY_ID,
  PET_CATALOG,
  TOOL_TIER_NAMES,
  TOOL_UPGRADE_COSTS,
  VILLAGERS,
  VILLAGER_BY_ID,
  getSeasonalShopItems,
} from '../game/catalog';
import { GameController, type ModalOpenOptions, getMapTitle } from '../game/GameController';
import type { VillageScene } from '../game/PhaserScene';
import type {
  AnimalKind,
  DialoguePayload,
  Direction,
  EmoteId,
  ModalType,
  PetKind,
  RecipeDef,
  SeasonId,
  UpgradeableToolId,
  WorldState,
} from '../game/types';
import {
  HOUSE_UPGRADE_COST,
  MAX_ANIMALS,
  WEDDING_RING_PRICE,
  canCompleteQuest,
  canMakeRecipe,
  countItem,
  deserializeWorld,
  formatClock,
  getArtisanKindForRecipe,
  getBirthdayVillagers,
  getCalendarDay,
  getCalendarEvent,
  getFestivalInfo,
  getNpcHearts,
  getShopBuyPrice,
  getVillagerScheduleTarget,
  getWeatherLabel,
  loadWorldFromStorage,
  serializeWorld,
} from '../game/worldLogic';

type ActiveModal = null | ModalType | 'inventory' | 'menu' | 'craft';
type BoardTab = 'quests' | 'villagers' | 'calendar';
type BlacksmithTab = 'tools' | 'house' | 'smelt';
type CoupleTab = 'letters' | 'memories' | 'romance';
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
  private itemTagVisible = false;
  private itemTagTimer: number | null = null;

  private toastEl!: HTMLDivElement;
  private toastTimer: number | null = null;
  private hudLayer!: HTMLDivElement;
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
      this.selectedAvatar = localStorage.getItem('our_village_avatar') || 'Boy';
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
      <div id="ov-touch" class="touch-controls">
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

  private bindTouchControls() {
    const touchRoot = this.root.querySelector('#ov-touch') as HTMLElement;
    touchRoot.style.display = 'none';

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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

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
            ${AVATARS.map(
              (a) => `
              <button type="button" class="avatar-opt ${this.selectedAvatar === a.id ? 'selected' : ''}" data-avatar="${a.id}">
                <img class="pixel-img" src="${resolveIcon(`assets/chars/${a.id}_face.png`)}" alt="${a.label}" />
                <span>${a.label}</span>
              </button>`
            ).join('')}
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

    const getToolLevel = (itemId?: string) => {
      if (!itemId) return 0;
      if (itemId === 'hoe' || itemId === 'watering_can' || itemId === 'axe' || itemId === 'pickaxe') {
        return me.toolLevels?.[itemId] || 0;
      }
      return 0;
    };
    const activeTier = getToolLevel(activeDef?.id);
    const activeTierLabel = activeTier > 0 ? ` [${TOOL_TIER_NAMES[activeTier]}]` : '';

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
            <span>📍 ${getMapTitle(me.map, world)}</span>
            ${partner ? `<span class="mobile-drawer-sub">💕 ${this.escapeHtml(partner.name)} di ${getMapTitle(partner.map, world)}</span>` : ''}
          </div>
          <button id="ov-btn-couple-m" class="mobile-drawer-item">
            <span>💕 Buku Kita</span>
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
          <span class="hud-map-loc">📍 ${getMapTitle(me.map, world)}</span>
          <span class="hud-divider hud-mobile-only"></span>
          <span class="mini-gauge hud-mobile-only" title="Energi: ${me.energy}/${me.maxEnergy}">
            <span>⚡</span><span class="mini-gauge-bar"><span class="mini-gauge-fill energy" style="width:${energyPct}%"></span></span><span class="mini-gauge-val">${me.energy}</span>
          </span>
          <span class="mini-gauge hud-mobile-only" title="Air Penyiram: ${me.waterLevel}/${me.maxWater}">
            <span>💧</span><span class="mini-gauge-bar"><span class="mini-gauge-fill water" style="width:${waterPct}%"></span></span><span class="mini-gauge-val">${me.waterLevel}</span>
          </span>
        </div>

        <div class="hud-actions hud-desktop-actions pointer-auto">
          ${partnerChip}
          <button id="ov-btn-couple" class="cozy-btn sm" title="Surat Cinta, Buku Kenangan, Peliharaan & Pernikahan (L)">💕 Kita ${coupleBadge}</button>
          <button id="ov-btn-craft" class="cozy-btn sm" title="Merakit Sprinkler, Peti Bersama, Tungku & Mesin Artisan (K)">🔨 Rakit</button>
          <button id="ov-btn-board" class="cozy-btn sm" title="Quest, Warga & Kalender (Q)">
            📋 Desa ${questNotifCount > 0 ? `<span class="badge-dot">${questNotifCount}</span>` : ''}
          </button>
          <button id="ov-btn-bag" class="cozy-btn sm" title="Tas (I)">🎒 Tas</button>
          <button id="ov-btn-mute" class="cozy-btn sm" title="Suara (M)">${audio.isMuted() ? '🔇' : audio.getStatus().playingBgm ? '🔊 ♪' : '🔊'}</button>
          <button id="ov-btn-menu" class="cozy-btn sm" title="Menu, Musik & Simpan">⚙️</button>
        </div>

        <div class="hud-mobile-actions pointer-auto">
          ${mobilePartnerChip}
          <button id="ov-btn-bag-m" class="cozy-btn icon-m" title="Tas">🎒</button>
          <button id="ov-btn-board-m" class="cozy-btn icon-m" title="Desa, Quest & Kalender">
            📋${questNotifCount > 0 ? `<span class="corner-badge">${questNotifCount}</span>` : ''}
          </button>
          <button id="ov-btn-drawer-m" class="cozy-btn icon-m ${this.mobileMenuOpen ? 'active' : ''}" title="Menu Lainnya">
            ${this.mobileMenuOpen ? '✕' : '☰'}${!this.mobileMenuOpen && letterCount > 0 ? `<span class="corner-badge pink">${letterCount}</span>` : ''}
          </button>
          ${mobileDrawerHtml}
        </div>
      </div>

      <div class="cozy-pill hud-gauges pointer-auto">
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
                ? `<img class="pixel-img" src="${resolveIcon(activeDef.icon)}" alt="" /><span>${this.escapeHtml(activeDef.name)}${activeTierLabel}${activeDef.id === 'watering_can' ? ` (${me.waterLevel}/${me.maxWater})` : ''}</span>`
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
                <button class="inv-slot ${me.selectedSlot === idx ? 'selected' : ''}" data-slot="${idx}" title="${def ? this.escapeHtml(def.name) : `Slot ${idx + 1}`}">
                  <span class="inv-num">${idx + 1}</span>
                  ${tlv > 0 ? `<span class="tier-badge t${tlv}">+${tlv}</span>` : ''}
                  ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
                  ${slot && slot.qty > 1 ? `<span class="inv-qty">${slot.qty}</span>` : ''}
                </button>`;
            })
            .join('')}
        </div>
      </div>
    `;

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
        Sapa warga setiap hari (+20❤️) dan beri hadiah kesukaannya! Di <b>2❤️</b> warga memberi bonus spesial, dan <b>3❤️ Pak Budi</b> membuka diskon toko 10%!
      </div>
      ${VILLAGERS.map((v) => {
        const fr = world.friendships?.[v.id];
        const hearts = getNpcHearts(world, v.id);
        const pts = fr?.points || 0;
        const sched = getVillagerScheduleTarget(v, world.minutes);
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
                <span class="mini-pill">📍 ${this.escapeHtml(sched.place)}</span>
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
            <h2>📋 Papan Desa & Warga</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="mode-tabs" style="margin-bottom:10px;">
            <button class="mode-tab ${this.boardTab === 'quests' ? 'active' : ''}" data-btab="quests">📋 Quest</button>
            <button class="mode-tab ${this.boardTab === 'villagers' ? 'active' : ''}" data-btab="villagers">❤️ Warga (6)</button>
            <button class="mode-tab ${this.boardTab === 'calendar' ? 'active' : ''}" data-btab="calendar">📅 Kalender</button>
          </div>
          <div class="modal-scroll">
            ${this.boardTab === 'quests' ? renderQuestTab() : this.boardTab === 'villagers' ? renderVillagersTab() : renderCalendarTab()}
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

  private renderShopModal(world: WorldState, me: NonNullable<ReturnType<GameController['getLocalPlayer']>>) {
    const seasonalStock = getSeasonalShopItems(world.season);
    const sellable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.sellPrice > 0);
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
                      .map(
                        ({ slot, idx, def }) => `
                    <div class="shop-row">
                      <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                      <div class="shop-info">
                        <div class="shop-name">${this.escapeHtml(def!.name)} ×${slot!.qty}</div>
                        <div class="shop-desc">Harga jual: ${def!.sellPrice}g / buah</div>
                      </div>
                      <button class="cozy-btn sm" data-sell="${idx}" data-qty="1">Jual 1</button>
                      <button class="cozy-btn sm primary" data-sell="${idx}" data-qty="${slot!.qty}">Semua</button>
                    </div>`
                      )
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
        const ok = canMakeRecipe(me, rec);
        return `
          <div class="recipe-card ${ok ? 'ready' : ''}">
            <div class="recipe-head">
              <img class="pixel-img" src="${resolveIcon(out.icon)}" alt="${this.escapeHtml(out.name)}" />
              <div class="shop-info">
                <div class="shop-name">
                  ${this.escapeHtml(out.name)}${rec.outputQty > 1 ? ` ×${rec.outputQty}` : ''}
                  ${out.energyRestore ? `<span class="mini-pill green" style="margin-left:4px;">⚡+${out.energyRestore}</span>` : ''}
                  ${out.sellPrice > 0 ? `<span class="gold-text" style="font-size:11px;margin-left:4px;">💰${out.sellPrice}g</span>` : ''}
                </div>
                <div class="shop-desc">${this.escapeHtml(out.description)}</div>
              </div>
              <button class="cozy-btn sm ${ok ? 'green' : ''}" ${actionAttr}="${rec.id}" ${ok ? '' : 'disabled'}>${btnLabel}</button>
            </div>
            <div class="recipe-ings">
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
                    <button class="inv-slot" data-cwithdraw="${idx}" data-cqty="${slot?.qty || 0}" ${slot ? '' : 'disabled'} title="${def ? `Ambil ${this.escapeHtml(def.name)} ×${slot!.qty}` : 'Kosong'}">
                      ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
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
                      <div class="shop-name">${this.escapeHtml(def!.name)} ×${slot!.qty}</div>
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

  public startFishing(data: { fishId: string; tx: number; ty: number }) {
    this.stopFishing();
    const fish = FISH_BY_ID[data.fishId];
    const diff = fish?.difficulty || 1;
    const barWidth = Math.max(19, 36 - diff * 4);

    const session: FishingSession = {
      fishId: data.fishId,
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

    const waitMs = 1100 + Math.random() * 1100;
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
    this.fishingLayer.innerHTML = `
      <div class="fishing-backdrop pointer-auto">
        <div class="cozy-panel fishing-card">
          <h3 style="margin:0 0 4px;">🎣 ${isOcean ? 'Memancing di Pantai Selatan' : 'Memancing di Kolam'}</h3>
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
        this.stopFishing();
        this.controller.requestCatchFish(wonFishId);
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
    const estGold = queued.reduce((acc, [id, q]) => acc + (ITEM_BY_ID[id]?.sellPrice || 0) * q, 0);
    const shippable = me.inventory
      .map((slot, idx) => ({ slot, idx, def: slot ? ITEM_BY_ID[slot.itemId] : null }))
      .filter((x) => x.slot && x.def && x.def.category !== 'tool' && x.def.sellPrice > 0);

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>📦 Kotak Kirim</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Barang di Kotak Kirim akan terjual otomatis saat kalian tidur malam ini!
            ${queued.length > 0 ? `<div style="margin-top:4px;color:var(--ink);font-weight:700;">Di dalam kotak: ${queued.map(([id, q]) => `${ITEM_BY_ID[id]?.name} ×${q}`).join(', ')} (Est. <span class="gold-text">+${estGold}g</span>)</div>` : ''}
          </div>
          <div class="modal-scroll">
            ${
              shippable.length === 0
                ? `<p style="text-align:center;color:var(--ink-muted);font-size:13px;padding:20px 0;">Tasmu belum memiliki hasil panen, ikan, atau bahan untuk dikirim.</p>`
                : shippable
                    .map(
                      ({ slot, idx, def }) => `
                  <div class="shop-row">
                    <img class="pixel-img" src="${resolveIcon(def!.icon)}" alt="${this.escapeHtml(def!.name)}" />
                    <div class="shop-info">
                      <div class="shop-name">${this.escapeHtml(def!.name)} ×${slot!.qty}</div>
                      <div class="shop-desc">Nilai jual: ${def!.sellPrice}g / buah</div>
                    </div>
                    <button class="cozy-btn sm" data-ship="${idx}" data-qty="1">Kirim 1</button>
                    <button class="cozy-btn sm green" data-ship="${idx}" data-qty="${slot!.qty}">Semua</button>
                  </div>`
                    )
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
                    <button class="inv-slot ${isHighlighted ? 'selected' : ''}" data-bslot="${idx}" title="${def ? this.escapeHtml(def.name) : `Slot ${idx + 1}`}">
                      ${idx < 9 ? `<span class="inv-num">${idx + 1}</span>` : ''}
                      ${def ? `<img class="pixel-img" src="${resolveIcon(def.icon)}" alt="${this.escapeHtml(def.name)}" />` : ''}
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
                        <div style="font-weight:800;font-size:13px;">${this.escapeHtml(selDef.name)}${selSlot && selSlot.qty > 1 ? ` ×${selSlot.qty}` : ''}</div>
                        <div style="font-size:11px;color:var(--ink-muted);">${this.escapeHtml(selDef.description)}</div>
                      </div>
                    </div>
                    ${selDef.energyRestore ? `<button id="ov-eat-btn" class="cozy-btn sm green">🍽️ Makan (+${selDef.energyRestore}⚡)</button>` : ''}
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
                        <div class="shop-info"><div class="shop-name">${this.escapeHtml(def?.name || en.itemId)} ×${en.qty}</div></div>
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
            <h2>⚙️ Menu Our Village</h2>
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

            <div style="padding:10px;border-radius:8px;background:#fff9eb;border:1px solid var(--wood-light);font-size:12px;line-height:1.55;">
              <b>Kontrol Cepat & Peta Our Village v4:</b><br/>
              • <b>WASD / Panah</b>: Jalan &nbsp;• <b>Spasi / Klik Petak</b>: Pakai Alat / Pancing / Tambang / Pasang<br/>
              • <b>E / Enter / Klik</b>: Sapa Warga / Elus Hewan / Kandang / Bengkel / Tungku / Festival / Tidur<br/>
              • <b>1–9</b>: Hotbar (<b>4</b>: Beliung, <b>6</b>: Joran) &nbsp;• <b>K</b>: Rakit &nbsp;• <b>L</b>: Buku Kita &nbsp;• <b>Q</b>: Desa &nbsp;• <b>I</b>: Tas<br/>
              • <b>🗺️ 5 Area</b>: Kebun Kita ↔ Rumah Kita ↔ Pantai Selatan (Selatan) ↔ Desa (Timur) ↔ Gua Tambang (Utara Desa)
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
      this.controller.saveNow();
      this.controller.net.destroy();
      this.controller.active = false;
      this.activeModal = null;
      this.activeChestKey = null;
      this.dialogue = null;
      this.mobileMenuOpen = false;
      this.mobileEmotesOpen = false;
      this.hudLayer.innerHTML = '';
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
    `;

    const woodHave = countItem(me, 'wood');
    const stoneHave = countItem(me, 'stone');
    const canUpgHouse =
      world.houseLevel < 2 &&
      world.gold >= HOUSE_UPGRADE_COST.gold &&
      woodHave >= HOUSE_UPGRADE_COST.wood &&
      stoneHave >= HOUSE_UPGRADE_COST.stone;

    const renderHouseTab = () => `
      <div class="recipe-card ${canUpgHouse ? 'ready' : ''}" style="margin-bottom:12px;">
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
        Gunakan Tungku Peleburan Kang Joko untuk mengubah Bijih Tambang menjadi Batangan Logam siap tempa!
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
            <button class="mode-tab ${this.blacksmithTab === 'tools' ? 'active' : ''}" data-bstab="tools">⚒️ Upgrade Alat</button>
            <button class="mode-tab ${this.blacksmithTab === 'house' ? 'active' : ''}" data-bstab="house">🏡 Rumah & Furnitur</button>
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
    this.modalLayer.querySelector('#ov-upg-house')?.addEventListener('click', () => {
      this.controller.requestUpgradeHouse();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-buy-furn]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestBuy(b.dataset.buyFurn!, 1));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-artisan]').forEach((b) => {
      b.addEventListener('click', () => this.controller.requestArtisan(b.dataset.artisan!));
    });
  }

  // ---------- v4 Pillar 3: Buku Kita, Surat Cinta, Peliharaan & Pernikahan ----------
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
                Dirayakan pada Hari ke-${couple.marriedDay || world.day} • Bonus permanen <b>+15⚡ Maks Energi (115⚡)</b> aktif untuk kalian berdua!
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

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>💕 Buku Kita ${couple.married ? '💍' : ''}</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div class="mode-tabs" style="margin-bottom:10px;">
            <button class="mode-tab ${this.coupleTab === 'letters' ? 'active' : ''}" data-ctab="letters">💌 Surat (${couple.loveLetters.length})</button>
            <button class="mode-tab ${this.coupleTab === 'memories' ? 'active' : ''}" data-ctab="memories">📖 Kenangan</button>
            <button class="mode-tab ${this.coupleTab === 'romance' ? 'active' : ''}" data-ctab="romance">🐾 & 💍 Kita</button>
          </div>
          <div class="modal-scroll">
            ${this.coupleTab === 'letters' ? renderLettersTab() : this.coupleTab === 'memories' ? renderMemoriesTab() : renderRomanceTab()}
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
  }

  // ---------- v4 Pillar 2: Tangga Gua Tambang (Lantai 1..5) ----------
  private renderMineModal(world: WorldState) {
    const floors = [
      { fl: 1, title: 'Lantai 1 — Gua Permukaan', desc: 'Batu Tambang & Bijih Tembaga (mudah ditambang)', badge: '🪨 Tembaga' },
      { fl: 2, title: 'Lantai 2 — Lorong Tembaga', desc: 'Tembaga melimpah & mulai muncul Bijih Besi', badge: '⛏️ Besi' },
      { fl: 3, title: 'Lantai 3 — Ruang Kristal', desc: 'Bijih Besi, Permata Topaz & Kecubung berkilau', badge: '💜 Kecubung' },
      { fl: 4, title: 'Lantai 4 — Terowongan Emas', desc: 'Bijih Besi, Bijih Emas & Permata Delima', badge: '✨ Emas' },
      { fl: 5, title: 'Lantai 5 — Dasar Permata', desc: 'Bijih Emas melimpah, Delima & Zamrud paling langka!', badge: '💚 Zamrud' },
    ];

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="cozy-panel modal-card">
          <div class="modal-header">
            <h2>⛏️ Tangga Gua Tambang</h2>
            <button class="cozy-btn sm" id="ov-m-close">✕</button>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            Pilih lantai tujuan (1–5). Setiap berpindah lantai, batu, bijih, dan permata baru akan muncul! (Total tertambang: <b>${world.totalMined || 0}</b>)
          </div>
          <div class="modal-scroll">
            ${floors
              .map(
                (f) => `
                <button class="mine-floor-btn ${world.mineFloor === f.fl ? 'current' : ''}" data-mfloor="${f.fl}">
                  <div>
                    <div style="font-weight:800;font-size:13px;">${f.title} ${world.mineFloor === f.fl ? '📍' : ''}</div>
                    <div style="font-size:11px;color:var(--ink-muted);">${f.desc}</div>
                  </div>
                  <span class="mini-pill amber">${f.badge}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#ov-m-close')?.addEventListener('click', () => this.openModal(null));
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-mfloor]').forEach((b) => {
      b.addEventListener('click', () => {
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
