import { audio } from './audio';
import { TILE_SIZE, getMapDef } from './maps';
import { CoopNet } from './net';
import type {
  ActionResult,
  AnimalKind,
  BundleRoomId,
  ChatMessage,
  DialoguePayload,
  Direction,
  EmoteId,
  HouseFloorStyle,
  HouseWallStyle,
  MapId,
  ModalType,
  NetMessage,
  PartnerActionKind,
  PetKind,
  PlayerProfile,
  PolaroidPhoto,
  SpriteId,
  UpgradeableToolId,
  WorldState,
} from './types';
import {
  acceptQuest,
  addPolaroidPhoto,
  adoptHorse,
  adoptSecondPet,
  attackMineMonsters,
  boilSpaEggAtOnsen,
  brushAnimal,
  brushHorse,
  buyAnimal,
  buyFromShop,
  buyTvShopItem,
  catchFish,
  celebrateWedding,
  changeMineFloor,
  changePet,
  changePlayerAvatar,
  chestDeposit,
  chestWithdraw,
  claimGuildReward,
  claimMailGift,
  claimMuseumMilestone,
  clearDaySummary,
  completeFestival,
  completeQuest,
  completeStoryChapter,
  contributeBundle,
  cookRecipe,
  craftRecipe,
  craftSword,
  createInitialWorld,
  damagePlayerInMine,
  descendMineFloor,
  doLighthouseSunset,
  doRomanticPicnic,
  donateFestivalSoup,
  donateToMuseum,
  eatSlot,
  ensurePlayerInWorld,
  equipRing,
  feedAllAnimals,
  giftHarvestSprite,
  giftItemToNpc,
  giftItemToPartner,
  healInOnsen,
  hireHarvestSprite,
  interactAt,
  loadWorldFromSlot,
  markStoryCutsceneSeen,
  migrateWorldState,
  offerToHarvestGoddess,
  openMineChest,
  performPartnerAction,
  petAnimal,
  petCat,
  pickupHouseFurniture,
  processArtisan,
  quickStackToChest,
  recordMapVisit,
  repairIslandBoat,
  saveWorldToSlot,
  sellToShop,
  sendLoveLetter,
  setFestivalGrangeSlot,
  setHouseStyle,
  shipItem,
  sortPlayerOrChest,
  startIncubator,
  talkToNpc,
  tickWorldClock,
  toggleGrazeBell,
  togglePetFollow,
  toggleRideHorse,
  toggleSleep,
  unequipRing,
  unlockForestManual,
  upgradeHouse,
  upgradeTool,
  useActiveItemAt,
  useBombInMine,
  useChargedToolAt,
  watchTvCookingShow,
  whistleHorse,
  winChickenSumo,
} from './worldLogic';

export interface ModalOpenOptions {
  chestKey?: string;
  artisanKind?: 'furnace' | 'mayo' | 'cheese' | 'jam' | 'coffee_maker' | 'loom';
}

export interface UIHooks {
  onWorldUpdate: (world: WorldState) => void;
  onClockTick: (world: WorldState) => void;
  onToast: (text: string) => void;
  onDialogue: (payload: DialoguePayload) => void;
  onOpenModal: (modal: ModalType | null, opts?: ModalOpenOptions) => void;
  onStartFishing: (data: { fishId: string; tx: number; ty: number; usedBait?: boolean }) => void;
  onNetStatus: (status: string, connected: boolean, roomCode: string) => void;
  onEmote: (playerId: string, emote: EmoteId) => void;
  onChat?: (msg: ChatMessage) => void;
  onEffect: (effect: NonNullable<ActionResult['effect']>) => void;
  onSwing: (playerId: string, itemId: string, dir: Direction, tx: number, ty: number) => void;
  onTransition?: (label: string) => void;
  onStoryCutscene?: (cutsceneId: string) => void;
}

export class GameController {
  public world: WorldState | null = null;
  public localPlayerId: string;
  public hostId: string;
  public net: CoopNet;
  public hooks: UIHooks;
  public active = false;
  public activeSaveSlot: 0 | 1 | 2 = 0;
  public chatMessages: ChatMessage[] = [];

  private lastMoveSend = 0;
  private lastClockSync = 0;
  private clockAccumulator = 0;
  private isPausedModal = false;

  constructor(hooks: UIHooks) {
    this.hooks = hooks;
    this.localPlayerId = this.getOrCreateLocalId();
    this.hostId = this.localPlayerId;
    this.net = new CoopNet({
      onStatus: (status) => this.hooks.onNetStatus(status, this.net.connected, this.net.roomCode),
      onReconnecting: (attempt, max) => {
        this.hooks.onNetStatus(`🔄 Menyambung ulang (${attempt}/${max})...`, false, this.net.roomCode);
      },
      onPartnerConnected: () => {
        this.hooks.onNetStatus(`Terhubung di room ${this.net.roomCode} 💕`, true, this.net.roomCode);
        if (this.net.role === 'guest' && this.pendingProfile) {
          this.net.send({
            type: 'hello',
            playerId: this.localPlayerId,
            name: this.pendingProfile.name,
            avatar: this.pendingProfile.avatar,
          });
        }
      },
      onPartnerDisconnected: () => {
        this.hooks.onNetStatus('Pasangan keluar dari room.', false, this.net.roomCode);
        this.hooks.onToast('Pasangan terputus dari room — mencoba sambung ulang 🔄');
        if (this.net.role === 'host' && this.world) {
          // Clear any guest inBed flag so host isn't stuck waiting forever
          for (const p of Object.values(this.world.players)) {
            if (p.id !== this.localPlayerId) {
              delete this.world.players[p.id];
            } else {
              p.holdingHandsWith = null;
            }
          }
          this.notifyWorld();
        }
      },
      onMessage: (msg) => this.handleNetMessage(msg),
      onError: (err) => this.hooks.onToast(err),
    });
  }

  private pendingProfile: { name: string; avatar: string } | null = null;

  private getOrCreateLocalId(): string {
    try {
      const saved = sessionStorage.getItem('our_village_pid');
      if (saved) return saved;
      const id = 'p_' + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('our_village_pid', id);
      return id;
    } catch {
      return 'p_' + Math.random().toString(36).slice(2, 10);
    }
  }

  public isHostAuthority(): boolean {
    return this.net.role === 'solo' || this.net.role === 'host';
  }

  public getLocalPlayer(): PlayerProfile | null {
    if (!this.world) return null;
    return this.world.players[this.localPlayerId] || null;
  }

  public getPartner(): PlayerProfile | null {
    if (!this.world) return null;
    for (const p of Object.values(this.world.players)) {
      if (p.id !== this.localPlayerId) return p;
    }
    return null;
  }

  public setModalOpen(open: boolean) {
    this.isPausedModal = open;
  }

  private persistWorld(): boolean {
    if (!this.world) return false;
    return saveWorldToSlot(this.world, this.activeSaveSlot);
  }

  public startSolo(name: string, avatar: string, loadSaved: boolean, slot: 0 | 1 | 2 = 0) {
    this.net.destroy();
    this.activeSaveSlot = slot;
    this.hostId = this.localPlayerId;
    const saved = loadSaved ? loadWorldFromSlot(slot) : null;
    if (saved) {
      this.world = saved;
      // Re-bind first saved player to local ID if needed
      if (!this.world.players[this.localPlayerId]) {
        const firstKey = Object.keys(this.world.players)[0];
        if (firstKey) {
          const p = this.world.players[firstKey];
          delete this.world.players[firstKey];
          p.id = this.localPlayerId;
          p.name = name || p.name;
          p.avatar = avatar || p.avatar;
          this.world.players[this.localPlayerId] = p;
        } else {
          ensurePlayerInWorld(this.world, this.localPlayerId, name, avatar);
        }
      } else {
        this.world.players[this.localPlayerId].name = name || this.world.players[this.localPlayerId].name;
        this.world.players[this.localPlayerId].avatar = avatar || this.world.players[this.localPlayerId].avatar;
      }
      // Remove stale partner entries in solo mode
      for (const k of Object.keys(this.world.players)) {
        if (k !== this.localPlayerId) delete this.world.players[k];
      }
    } else {
      this.world = createInitialWorld(this.localPlayerId, name, avatar);
    }
    this.active = true;
    this.persistWorld();
    this.syncMusic();
    this.hooks.onNetStatus('Mode Sendiri', false, '');
    this.notifyWorld();
    if (!loadSaved && this.world && !this.world.story.prologSeen) {
      setTimeout(() => {
        if (this.active && this.world && !this.world.story.prologSeen) {
          this.hooks.onStoryCutscene?.('story_prolog');
        }
      }, 360);
    }
  }

  public async startHost(
    name: string,
    avatar: string,
    loadSaved: boolean,
    preferredCode?: string,
    slot: 0 | 1 | 2 = 0
  ): Promise<string> {
    this.startSolo(name, avatar, loadSaved, slot);
    const code = await this.net.hostRoom(preferredCode);
    this.hooks.onNetStatus(`Room ${code} • Menunggu pasangan`, false, code);
    this.hooks.onToast(`Room ${code} dibuat! Bagikan kodenya ke pasanganmu 💌`);
    return code;
  }

  public returnToTitle() {
    if (this.world && this.isHostAuthority()) {
      this.persistWorld();
    }
    this.net.destroy();
    this.active = false;
    this.world = null;
    this.chatMessages = [];
    this.hooks.onOpenModal(null);
    this.hooks.onNetStatus('', false, '');
  }

  public async joinRoom(code: string, name: string, avatar: string): Promise<void> {
    audio.unlock();
    this.pendingProfile = { name: name.trim() || 'Pasangan', avatar };
    this.active = false;
    await this.net.joinRoom(code);

    // Wait for initial snapshot from host
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Host tidak merespons. Coba gabung ulang.')), 10000);
      const check = setInterval(() => {
        if (this.world && this.world.players[this.localPlayerId]) {
          clearInterval(check);
          clearTimeout(deadline);
          resolve();
        }
      }, 100);
    });

    this.active = true;
    this.syncMusic();
    this.notifyWorld();
  }

  public importWorldSave(world: WorldState) {
    if (!this.isHostAuthority()) {
      this.hooks.onToast('Hanya Host yang bisa memuat save.');
      return;
    }
    const local = this.getLocalPlayer();
    const myName = local?.name || 'Petani';
    const myAvatar = local?.avatar || 'Boy';
    const partner = this.getPartner();

    this.world = migrateWorldState(world);
    if (!this.world.players[this.localPlayerId]) {
      const firstKey = Object.keys(this.world.players)[0];
      if (firstKey) {
        const p = this.world.players[firstKey];
        delete this.world.players[firstKey];
        p.id = this.localPlayerId;
        this.world.players[this.localPlayerId] = p;
      } else {
        ensurePlayerInWorld(this.world, this.localPlayerId, myName, myAvatar);
      }
    }
    if (partner) {
      ensurePlayerInWorld(this.world, partner.id, partner.name, partner.avatar);
    }
    this.persistWorld();
    this.syncMusic();
    this.broadcastSnapshot();
    this.notifyWorld();
    this.hooks.onToast('Progres kebun berhasil dimuat! 🌱');
  }

  public saveNow(): boolean {
    if (!this.world || !this.isHostAuthority()) return false;
    return this.persistWorld();
  }

  public syncMusic() {
    if (!this.world) return;
    const map = this.getLocalPlayer()?.map || 'farm';
    audio.setMapMusic(map, this.world.weather, this.world.season, this.world.minutes);
  }

  public isIndoorTimeFrozen(): boolean {
    if (!this.world) return false;
    const players = Object.values(this.world.players || {});
    if (players.length === 0) return false;
    return players.every((p) => p.map === 'house' || p.map === 'greenhouse');
  }

  public tick(deltaMs: number) {
    if (!this.active || !this.world) return;

    // Host advances in-game clock: 10 in-game minutes every 7 real seconds (~1.43 min/s)
    // Harvest Moon Indoor Time Freeze: pause clock peacefully when all players are inside House or Greenhouse!
    const pauseClock =
      Boolean(this.world.daySummary) ||
      this.isIndoorTimeFrozen() ||
      (this.net.role === 'solo' && this.isPausedModal);
    if (this.isHostAuthority() && !pauseClock) {
      this.clockAccumulator += (deltaMs / 1000) * (10 / 7);
      if (this.clockAccumulator >= 1) {
        const whole = Math.floor(this.clockAccumulator);
        this.clockAccumulator -= whole;
        const summary = tickWorldClock(this.world, whole);
        if (summary) {
          audio.playSfx('sleep');
          this.persistWorld();
          this.broadcastSnapshot();
          this.hooks.onOpenModal('summary');
          this.notifyWorld();
          return;
        }
        const now = performance.now();
        if (now - this.lastClockSync > 2000) {
          this.lastClockSync = now;
          this.syncMusic();
          this.broadcastSnapshot();
          this.hooks.onClockTick(this.world);
        }
      }
    }
  }

  public updateLocalMovement(map: MapId, x: number, y: number, dir: Direction, moving: boolean) {
    const p = this.getLocalPlayer();
    if (!p || !this.world) return;
    const mapChanged = p.map !== map;
    p.map = map;
    p.x = x;
    p.y = y;
    p.dir = dir;
    p.moving = moving;

    if (mapChanged) {
      if ((map === 'house' || map === 'mine' || map === 'greenhouse') && p.ridingHorse) {
        p.ridingHorse = false;
      }
      if (this.isHostAuthority() && recordMapVisit(this.world, map)) {
        this.persistWorld();
        this.broadcastSnapshot();
      }
      this.syncMusic();
      if (map === 'farm' && this.world.weather === 'cerah' && this.world.minutes < 720) {
        audio.playSfx('bird', 0.45);
      }
      this.notifyWorld();
    }

    const now = performance.now();
    if (this.net.connected && (mapChanged || now - this.lastMoveSend > 55)) {
      this.lastMoveSend = now;
      this.net.send({
        type: 'move',
        playerId: this.localPlayerId,
        map: p.map,
        x: Math.round(p.x),
        y: Math.round(p.y),
        dir: p.dir,
        moving: p.moving,
        selectedSlot: p.selectedSlot,
      });
    }
  }

  public selectSlot(slotIndex: number) {
    const p = this.getLocalPlayer();
    if (!p) return;
    const next = Math.max(0, Math.min(8, slotIndex));
    if (p.selectedSlot !== next) {
      audio.playSfx('slot', 0.55);
    }
    p.selectedSlot = next;
    if (this.net.connected) {
      this.net.send({
        type: 'move',
        playerId: this.localPlayerId,
        map: p.map,
        x: Math.round(p.x),
        y: Math.round(p.y),
        dir: p.dir,
        moving: p.moving,
        selectedSlot: p.selectedSlot,
      });
    }
    this.notifyWorld();
  }

  public swapInventorySlots(a: number, b: number) {
    const p = this.getLocalPlayer();
    if (!p || a === b || a < 0 || b < 0 || a >= p.inventory.length || b >= p.inventory.length) return;
    const tmp = p.inventory[a];
    p.inventory[a] = p.inventory[b];
    p.inventory[b] = tmp;
    this.notifyWorld();
    if (this.isHostAuthority()) this.broadcastSnapshot();
  }

  public sendEmote(emote: EmoteId) {
    audio.playSfx('emote');
    this.hooks.onEmote(this.localPlayerId, emote);
    if (this.net.connected) {
      this.net.send({ type: 'emote', playerId: this.localPlayerId, emote });
    }
  }

  public sendChat(rawText: string) {
    const text = rawText.trim().slice(0, 80);
    if (!text || !this.world) return;
    audio.playSfx('ui_ok', 0.55);
    this.pushChatMessage(this.localPlayerId, text);
    if (this.net.connected) {
      this.net.send({ type: 'chat', playerId: this.localPlayerId, text });
    }
  }

  private pushChatMessage(playerId: string, text: string) {
    const senderName = this.world?.players[playerId]?.name || 'Petani';
    const msg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: playerId,
      senderName,
      text,
      ts: Date.now(),
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 24) this.chatMessages.shift();
    this.hooks.onChat?.(msg);
  }

  public requestUseTile(map: MapId, tx: number, ty: number) {
    const p = this.getLocalPlayer();
    if (!p || !this.world) return;
    const heldItemId = p.inventory[p.selectedSlot]?.itemId;
    if (heldItemId) {
      this.hooks.onSwing(this.localPlayerId, heldItemId, p.dir, tx, ty);
      if (this.net.connected) {
        this.net.send({ type: 'swing', playerId: this.localPlayerId, itemId: heldItemId, dir: p.dir, tx, ty });
      }
    }
    if (this.isHostAuthority()) {
      const res = useActiveItemAt(this.world, this.localPlayerId, map, tx, ty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'use_tile', playerId: this.localPlayerId, map, tx, ty, selectedSlot: p.selectedSlot });
    }
  }

  public requestInteract(map: MapId, tx: number, ty: number, nearCat: boolean) {
    const p = this.getLocalPlayer();
    if (!p || !this.world) return;
    if (nearCat) {
      if (this.isHostAuthority()) {
        const res = petCat(this.world, map, tx, ty);
        this.applyActionFeedback(this.localPlayerId, res);
        this.broadcastSnapshot();
        this.notifyWorld();
      } else {
        const res = petCat(this.world, map, tx, ty);
        this.applyActionFeedback(this.localPlayerId, res);
        this.sendEmote('heart');
      }
      return;
    }

    if (this.isHostAuthority()) {
      const res = interactAt(this.world, this.localPlayerId, map, tx, ty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (this.world.daySummary) this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'interact', playerId: this.localPlayerId, map, tx, ty, selectedSlot: p.selectedSlot });
    }
  }

  public requestBuy(itemId: string, qty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = buyFromShop(this.world, this.localPlayerId, itemId, qty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'buy', playerId: this.localPlayerId, itemId, qty });
    }
  }

  public requestSell(slotIndex: number, qty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = sellToShop(this.world, this.localPlayerId, slotIndex, qty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'sell', playerId: this.localPlayerId, slotIndex, qty });
    }
  }

  public requestShip(slotIndex: number, qty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = shipItem(this.world, this.localPlayerId, slotIndex, qty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'ship', playerId: this.localPlayerId, slotIndex, qty });
    }
  }

  public requestEat(slotIndex: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = eatSlot(this.world, this.localPlayerId, slotIndex);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'eat', playerId: this.localPlayerId, slotIndex });
    }
  }

  public requestGiftPartner() {
    const me = this.getLocalPlayer();
    const partner = this.getPartner();
    if (!me || !this.world) return;
    if (!partner) {
      this.hooks.onToast('Hadiah hanya bisa diberikan saat main berdua dengan pasangan 💝');
      return;
    }
    if (partner.map !== me.map || Math.hypot(partner.x - me.x, partner.y - me.y) > TILE_SIZE * 2.5) {
      this.hooks.onToast(`Dekati ${partner.name} dulu untuk memberikan hadiah 💝`);
      return;
    }
    if (this.isHostAuthority()) {
      const res = giftItemToPartner(this.world, this.localPlayerId, partner.id, me.selectedSlot);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'gift', playerId: this.localPlayerId, targetId: partner.id, slotIndex: me.selectedSlot });
    }
  }

  public requestTalkNpc(npcId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = talkToNpc(this.world, this.localPlayerId, npcId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'talk_npc', playerId: this.localPlayerId, npcId });
    }
  }

  public requestGiftNpc(npcId: string, slotIndex?: number) {
    const me = this.getLocalPlayer();
    if (!this.world || !me) return;
    const idx = slotIndex !== undefined ? slotIndex : me.selectedSlot;
    if (this.isHostAuthority()) {
      const res = giftItemToNpc(this.world, this.localPlayerId, npcId, idx);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'gift_npc', playerId: this.localPlayerId, npcId, slotIndex: idx });
    }
  }

  public requestAcceptQuest(questId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = acceptQuest(this.world, questId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'accept_quest', playerId: this.localPlayerId, questId });
    }
  }

  public requestCompleteQuest(questId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = completeQuest(this.world, this.localPlayerId, questId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'complete_quest', playerId: this.localPlayerId, questId });
    }
  }

  public requestCatchFish(fishId: string, usedBait = false) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = catchFish(this.world, this.localPlayerId, fishId, usedBait);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'catch_fish', playerId: this.localPlayerId, fishId, usedBait });
    }
  }

  public requestCook(recipeId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = cookRecipe(this.world, this.localPlayerId, recipeId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'cook', playerId: this.localPlayerId, recipeId });
    }
  }

  public requestCraft(recipeId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = craftRecipe(this.world, this.localPlayerId, recipeId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'craft', playerId: this.localPlayerId, recipeId });
    }
  }

  public requestChestDeposit(chestKey: string, slotIndex: number, qty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = chestDeposit(this.world, this.localPlayerId, chestKey, slotIndex, qty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'chest_deposit', playerId: this.localPlayerId, chestKey, slotIndex, qty });
    }
  }

  public requestChestWithdraw(chestKey: string, chestSlotIndex: number, qty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = chestWithdraw(this.world, this.localPlayerId, chestKey, chestSlotIndex, qty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'chest_withdraw', playerId: this.localPlayerId, chestKey, chestSlotIndex, qty });
    }
  }

  public requestArtisan(recipeId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = processArtisan(this.world, this.localPlayerId, recipeId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'artisan', playerId: this.localPlayerId, recipeId });
    }
  }

  public requestBuyAnimal(kind: AnimalKind, name: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = buyAnimal(this.world, this.localPlayerId, kind, name);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'buy_animal', playerId: this.localPlayerId, kind, name });
    }
  }

  public requestPetAnimal(animalId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = petAnimal(this.world, this.localPlayerId, animalId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'pet_animal', playerId: this.localPlayerId, animalId });
    }
  }

  public requestUpgradeTool(toolId: UpgradeableToolId) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = upgradeTool(this.world, this.localPlayerId, toolId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'upgrade_tool', playerId: this.localPlayerId, toolId });
    }
  }

  public requestUpgradeHouse() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = upgradeHouse(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'upgrade_house', playerId: this.localPlayerId });
    }
  }

  public requestChangeMineFloor(floor: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = changeMineFloor(this.world, floor, Math.random, true);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'change_mine_floor', playerId: this.localPlayerId, floor });
    }
  }

  public requestDescendMine() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = descendMineFloor(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'descend_mine', playerId: this.localPlayerId });
    }
  }

  public requestOpenMineChest() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = openMineChest(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'open_mine_chest', playerId: this.localPlayerId });
    }
  }

  public requestAttackMonster(tx: number, ty: number, weaponId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = attackMineMonsters(this.world, this.localPlayerId, tx, ty, weaponId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'attack_monster', playerId: this.localPlayerId, tx, ty, weaponId });
    }
  }

  public requestPlayerHit(damage: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = damagePlayerInMine(this.world, this.localPlayerId, damage);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'player_hit', playerId: this.localPlayerId, damage });
    }
  }

  public requestUseBomb(tx: number, ty: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = useBombInMine(this.world, this.localPlayerId, tx, ty);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'use_bomb', playerId: this.localPlayerId, tx, ty });
    }
  }

  public requestCraftSword(swordId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = craftSword(this.world, this.localPlayerId, swordId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'craft_sword', playerId: this.localPlayerId, swordId });
    }
  }

  public requestContributeBundle(bundleId: BundleRoomId, slotId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = contributeBundle(this.world, this.localPlayerId, bundleId, slotId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'contribute_bundle', playerId: this.localPlayerId, bundleId, slotId });
    }
  }

  public requestUnlockForestManual() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = unlockForestManual(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'unlock_forest_manual', playerId: this.localPlayerId });
    }
  }

  public requestOnsenHeal() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = healInOnsen(this.world, this.localPlayerId);
      if (res.ok && res.worldChanged) {
        this.applyActionFeedback(this.localPlayerId, res);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'onsen_heal', playerId: this.localPlayerId });
    }
  }

  public requestDoPicnic() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = doRomanticPicnic(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'do_picnic', playerId: this.localPlayerId });
    }
  }

  public requestChangeAvatar(avatar: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = changePlayerAvatar(this.world, this.localPlayerId, avatar);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'change_avatar', playerId: this.localPlayerId, avatar });
    }
  }

  public requestSendLoveLetter(text: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = sendLoveLetter(this.world, this.localPlayerId, text);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'send_love_letter', playerId: this.localPlayerId, text });
    }
  }

  public requestChangePet(petKind: PetKind, petName: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = changePet(this.world, petKind, petName);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'change_pet', playerId: this.localPlayerId, petKind, petName });
    }
  }

  public requestCelebrateWedding() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = celebrateWedding(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'celebrate_wedding', playerId: this.localPlayerId });
    }
  }

  public requestCompleteFestival(score: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = completeFestival(this.world, this.localPlayerId, score);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'complete_festival', playerId: this.localPlayerId, score });
    }
  }

  public requestChargeUseTile(map: MapId, tx: number, ty: number, dir: Direction) {
    if (!this.world) return;
    const p = this.getLocalPlayer();
    if (!p) return;
    if (this.isHostAuthority()) {
      const res = useChargedToolAt(this.world, this.localPlayerId, map, tx, ty, dir);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'charge_use_tile', playerId: this.localPlayerId, map, tx, ty, dir, selectedSlot: p.selectedSlot });
    }
  }

  public requestEquipRing(slotIndex: number, ringSlot: 0 | 1) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = equipRing(this.world, this.localPlayerId, slotIndex, ringSlot);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'equip_ring', playerId: this.localPlayerId, slotIndex, ringSlot });
    }
  }

  public requestUnequipRing(ringSlot: 0 | 1) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = unequipRing(this.world, this.localPlayerId, ringSlot);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'unequip_ring', playerId: this.localPlayerId, ringSlot });
    }
  }

  public requestDonateMuseum(itemId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = donateToMuseum(this.world, this.localPlayerId, itemId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'donate_museum', playerId: this.localPlayerId, itemId });
    }
  }

  public requestClaimMuseumMilestone(milestone: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = claimMuseumMilestone(this.world, this.localPlayerId, milestone);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'claim_museum_milestone', playerId: this.localPlayerId, milestone });
    }
  }

  public requestClaimGuild(goalId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = claimGuildReward(this.world, this.localPlayerId, goalId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'claim_guild', playerId: this.localPlayerId, goalId });
    }
  }

  public requestRepairBoat(useGoldShortcut = false) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = repairIslandBoat(this.world, this.localPlayerId, useGoldShortcut);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'repair_boat', playerId: this.localPlayerId, useGoldShortcut });
    }
  }

  public requestSailIsland(toMap: 'island' | 'beach') {
    if (!this.world) return;
    const p = this.getLocalPlayer();
    if (!p) return;
    if (toMap === 'island' && !this.world.boatRepaired) {
      this.hooks.onToast('⛵ Perbaiki Perahu dulu sebelum berlayar ke Pulau Kenangan!');
      return;
    }
    this.hooks.onTransition?.(toMap === 'island' ? '⛵ Berlayar menuju Pulau Kenangan...' : '⛵ Berlayar kembali ke Pantai Selatan...');
    const targetTx = toMap === 'island' ? 4 : 19;
    const targetTy = toMap === 'island' ? 10 : 12;
    p.map = toMap;
    p.x = targetTx * TILE_SIZE + TILE_SIZE / 2;
    p.y = targetTy * TILE_SIZE + TILE_SIZE / 2;
    p.dir = toMap === 'island' ? 'right' : 'up';
    p.holdingHandsWith = null;
    audio.playSfx('water');
    this.syncMusic();
    this.hooks.onOpenModal(null);
    if (this.isHostAuthority()) {
      this.broadcastSnapshot();
    } else {
      this.net.send({
        type: 'move',
        playerId: this.localPlayerId,
        map: p.map,
        x: p.x,
        y: p.y,
        dir: p.dir,
        moving: false,
        selectedSlot: p.selectedSlot,
      });
    }
    this.notifyWorld();
  }

  public requestLighthouseSunset() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = doLighthouseSunset(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'do_lighthouse_sunset', playerId: this.localPlayerId });
    }
  }

  public requestSetHouseStyle(wallStyle?: HouseWallStyle, floorStyle?: HouseFloorStyle) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = setHouseStyle(this.world, this.localPlayerId, wallStyle, floorStyle);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'set_house_style', playerId: this.localPlayerId, wallStyle, floorStyle });
    }
  }

  public requestPickupFurniture(key: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = pickupHouseFurniture(this.world, this.localPlayerId, key);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'pickup_furniture', playerId: this.localPlayerId, key });
    }
  }

  public requestSortInventory(chestKey?: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = sortPlayerOrChest(this.world, this.localPlayerId, chestKey);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'sort_inventory', playerId: this.localPlayerId, chestKey });
    }
  }

  public requestQuickStackChest(chestKey: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = quickStackToChest(this.world, this.localPlayerId, chestKey);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'quick_stack_chest', playerId: this.localPlayerId, chestKey });
    }
  }

  public requestPartnerAction(action: PartnerActionKind) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = performPartnerAction(this.world, this.localPlayerId, action);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'partner_action', playerId: this.localPlayerId, action });
    }
  }

  public requestSavePolaroid(photo: PolaroidPhoto) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = addPolaroidPhoto(this.world, photo);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'save_polaroid', playerId: this.localPlayerId, photo });
    }
  }

  public requestTogglePetFollow() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = togglePetFollow(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'toggle_pet_follow', playerId: this.localPlayerId });
    }
  }

  public requestAdoptSecondPet(petName: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = adoptSecondPet(this.world, petName);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'adopt_second_pet', playerId: this.localPlayerId, petName });
    }
  }

  public requestClaimMailGift(mailId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = claimMailGift(this.world, this.localPlayerId, mailId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'claim_mail_gift', playerId: this.localPlayerId, mailId });
    }
  }

  public requestFestivalSoupDonate(slotIndex: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = donateFestivalSoup(this.world, this.localPlayerId, slotIndex);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        if (res.message) this.net.send({ type: 'toast', text: res.message });
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'festival_soup_donate', playerId: this.localPlayerId, slotIndex });
    }
  }

  public requestFestivalGrangeSet(grangeIndex: number, slotIndex: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = setFestivalGrangeSlot(this.world, this.localPlayerId, grangeIndex, slotIndex);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'festival_grange_set', playerId: this.localPlayerId, grangeIndex, slotIndex });
    }
  }

  public requestConfirmSummary() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      clearDaySummary(this.world);
      this.persistWorld();
      this.syncMusic();
      if (this.world.weather === 'cerah') {
        audio.playSfx('bird', 0.6);
      }
      this.broadcastSnapshot();
      this.hooks.onOpenModal(null);
      this.notifyWorld();
    } else {
      this.net.send({ type: 'confirm_summary', playerId: this.localPlayerId });
      this.hooks.onOpenModal(null);
    }
  }

  // ---------- v7 Harvest Heritage: TV, Sprites, Goddess, Horse, Husbandry, Chicken Sumo, & Story ----------
  public watchTvRecipe(recipeId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = watchTvCookingShow(this.world, this.localPlayerId, recipeId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'watch_tv_recipe', playerId: this.localPlayerId, recipeId });
    }
  }

  public buyTvItem(tvItemId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = buyTvShopItem(this.world, this.localPlayerId, tvItemId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'buy_tv_shop', playerId: this.localPlayerId, tvItemId });
    }
  }

  public giftSprite(spriteId: SpriteId, slotIndex: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = giftHarvestSprite(this.world, this.localPlayerId, spriteId, slotIndex);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'gift_sprite', playerId: this.localPlayerId, spriteId, slotIndex });
    }
  }

  public hireSprite(spriteId: SpriteId, days: 3 | 7) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = hireHarvestSprite(this.world, this.localPlayerId, spriteId, days);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'hire_sprite', playerId: this.localPlayerId, spriteId, days });
    }
  }

  public offerGoddess(slotIndex: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = offerToHarvestGoddess(this.world, this.localPlayerId, slotIndex);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'offer_goddess', playerId: this.localPlayerId, slotIndex });
    }
  }

  public boilSpaEgg() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = boilSpaEggAtOnsen(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'boil_spa_egg', playerId: this.localPlayerId });
    }
  }

  public adoptHorse(name: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = adoptHorse(this.world, this.localPlayerId, name);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'adopt_horse', playerId: this.localPlayerId, name });
    }
  }

  public brushHorse() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = brushHorse(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'brush_horse', playerId: this.localPlayerId });
    }
  }

  public toggleRideHorse() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = toggleRideHorse(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'toggle_ride_horse', playerId: this.localPlayerId });
    }
  }

  public whistleHorse() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = whistleHorse(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'whistle_horse', playerId: this.localPlayerId });
    }
  }

  public brushAnimal(animalId: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = brushAnimal(this.world, this.localPlayerId, animalId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'brush_animal', playerId: this.localPlayerId, animalId });
    }
  }

  public feedAllAnimals() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = feedAllAnimals(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'feed_all_animals', playerId: this.localPlayerId });
    }
  }

  public toggleGrazeBell() {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = toggleGrazeBell(this.world, this.localPlayerId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'toggle_graze_bell', playerId: this.localPlayerId });
    }
  }

  public startIncubator(chickName?: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = startIncubator(this.world, this.localPlayerId, chickName);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'start_incubator', playerId: this.localPlayerId, chickName });
    }
  }

  public winChickenSumo(animalId?: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = winChickenSumo(this.world, this.localPlayerId, animalId);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'win_chicken_sumo', playerId: this.localPlayerId, animalId });
    }
  }

  public completeStoryChapter(chapter: number) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      const res = completeStoryChapter(this.world, this.localPlayerId, chapter);
      this.applyActionFeedback(this.localPlayerId, res);
      if (res.worldChanged) {
        this.persistWorld();
        this.broadcastSnapshot();
        this.notifyWorld();
      }
    } else {
      this.net.send({ type: 'complete_story_chapter', playerId: this.localPlayerId, chapter });
    }
  }

  public markCutsceneSeen(cutsceneId: string, choiceNote?: string) {
    if (!this.world) return;
    if (this.isHostAuthority()) {
      markStoryCutsceneSeen(this.world, cutsceneId, choiceNote);
      this.persistWorld();
      this.broadcastSnapshot();
      this.notifyWorld();
    } else {
      this.net.send({ type: 'mark_cutscene_seen', playerId: this.localPlayerId, cutsceneId, choiceNote });
    }
  }

  private applyActionFeedback(targetPlayerId: string, res: ActionResult) {
    if (res.effect) {
      this.hooks.onEffect(res.effect);
      if (this.isHostAuthority() && this.net.connected) {
        this.net.send({ type: 'effect', effect: res.effect });
      }
    }
    if (res.openStoryCutscene) {
      this.hooks.onStoryCutscene?.(res.openStoryCutscene);
      if (this.isHostAuthority() && this.net.connected) {
        this.net.send({ type: 'story_cutscene', cutsceneId: res.openStoryCutscene });
      }
    }
    if (targetPlayerId === this.localPlayerId) {
      if (res.sfx) audio.playSfx(res.sfx);
      if (res.message) this.hooks.onToast(res.message);
      if (res.dialogue) this.hooks.onDialogue(res.dialogue);
      if (res.openModal) {
        this.hooks.onOpenModal(res.openModal, { chestKey: res.chestKey, artisanKind: res.artisanKind });
      }
      if (res.startFishing) this.hooks.onStartFishing(res.startFishing);
    } else if (this.isHostAuthority() && this.net.connected) {
      this.net.send({ type: 'action_feedback', targetPlayerId, result: res });
    }
  }

  private broadcastSnapshot() {
    if (!this.world || !this.isHostAuthority() || !this.net.connected) return;
    this.net.send({ type: 'snapshot', world: this.world, hostId: this.localPlayerId });
  }

  private notifyWorld() {
    if (this.world) {
      this.hooks.onWorldUpdate(this.world);
    }
  }

  private handleNetMessage(msg: NetMessage) {
    if (msg.type === 'emote') {
      audio.playSfx('emote');
      this.hooks.onEmote(msg.playerId, msg.emote);
      return;
    }

    if (msg.type === 'chat') {
      audio.playSfx('ui_ok', 0.5);
      this.pushChatMessage(msg.playerId, msg.text);
      return;
    }

    if (msg.type === 'swing') {
      this.hooks.onSwing(msg.playerId, msg.itemId, msg.dir, msg.tx, msg.ty);
      return;
    }

    if (msg.type === 'effect') {
      this.hooks.onEffect(msg.effect);
      return;
    }

    if (msg.type === 'toast') {
      this.hooks.onToast(msg.text);
      return;
    }

    if (msg.type === 'action_feedback') {
      if (msg.targetPlayerId === this.localPlayerId) {
        this.applyActionFeedback(this.localPlayerId, msg.result);
      }
      return;
    }

    if (msg.type === 'snapshot') {
      if (!this.isHostAuthority()) {
        const hadSummary = Boolean(this.world?.daySummary);
        const prevLocal = this.world?.players[this.localPlayerId];
        this.hostId = msg.hostId;
        this.world = migrateWorldState(msg.world);
        const nextLocal = this.world.players[this.localPlayerId];
        if (prevLocal && nextLocal && !this.world.daySummary && prevLocal.map === nextLocal.map) {
          const dist = Math.hypot(prevLocal.x - nextLocal.x, prevLocal.y - nextLocal.y);
          if (dist < TILE_SIZE * 3) {
            nextLocal.x = prevLocal.x;
            nextLocal.y = prevLocal.y;
            nextLocal.dir = prevLocal.dir;
            nextLocal.moving = prevLocal.moving;
            nextLocal.selectedSlot = prevLocal.selectedSlot;
          }
        }
        if (this.world.daySummary && !hadSummary) {
          audio.playSfx('sleep');
          this.hooks.onOpenModal('summary');
        } else if (!this.world.daySummary && hadSummary) {
          this.hooks.onOpenModal(null);
          if (this.world.weather === 'cerah') audio.playSfx('bird', 0.6);
        }
        if (nextLocal) {
          this.syncMusic();
        }
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'move') {
      if (!this.world) return;
      const p = this.world.players[msg.playerId];
      if (p) {
        const mapChanged = p.map !== msg.map;
        p.map = msg.map;
        p.x = msg.x;
        p.y = msg.y;
        p.dir = msg.dir;
        p.moving = msg.moving;
        p.selectedSlot = msg.selectedSlot;
        if (mapChanged) this.notifyWorld();
      }
      return;
    }

    // Host-only authoritative handlers
    if (!this.isHostAuthority() || !this.world) return;

    if (msg.type === 'hello') {
      const joined = ensurePlayerInWorld(this.world, msg.playerId, msg.name, msg.avatar);
      this.hooks.onToast(`${joined.name} bergabung ke Our Village! 💕`);
      audio.playSfx('emote');
      this.broadcastSnapshot();
      this.notifyWorld();
      return;
    }

    if (msg.type === 'use_tile') {
      const gp = this.world.players[msg.playerId];
      if (gp) gp.selectedSlot = msg.selectedSlot;
      const res = useActiveItemAt(this.world, msg.playerId, msg.map, msg.tx, msg.ty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'interact') {
      const gp = this.world.players[msg.playerId];
      if (gp) gp.selectedSlot = msg.selectedSlot;
      const res = interactAt(this.world, msg.playerId, msg.map, msg.tx, msg.ty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (this.world.daySummary) {
          this.persistWorld();
          this.hooks.onOpenModal('summary');
        }
        if (gp?.inBed && !this.world.daySummary) {
          this.hooks.onToast(`${gp.name} sudah di kasur, menunggumu tidur 🛏️💕`);
        }
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'talk_npc') {
      const res = talkToNpc(this.world, msg.playerId, msg.npcId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'gift_npc') {
      const res = giftItemToNpc(this.world, msg.playerId, msg.npcId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'accept_quest') {
      const res = acceptQuest(this.world, msg.questId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'complete_quest') {
      const res = completeQuest(this.world, msg.playerId, msg.questId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'buy') {
      const res = buyFromShop(this.world, msg.playerId, msg.itemId, msg.qty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'sell') {
      const res = sellToShop(this.world, msg.playerId, msg.slotIndex, msg.qty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'ship') {
      const res = shipItem(this.world, msg.playerId, msg.slotIndex, msg.qty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'eat') {
      const res = eatSlot(this.world, msg.playerId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'gift') {
      const res = giftItemToPartner(this.world, msg.playerId, msg.targetId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'sleep_toggle') {
      const res = toggleSleep(this.world, msg.playerId, msg.inBed);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (this.world.daySummary) {
          this.persistWorld();
          this.hooks.onOpenModal('summary');
        }
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'catch_fish') {
      const res = catchFish(this.world, msg.playerId, msg.fishId, Boolean(msg.usedBait));
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'cook') {
      const res = cookRecipe(this.world, msg.playerId, msg.recipeId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'craft') {
      const res = craftRecipe(this.world, msg.playerId, msg.recipeId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'chest_deposit') {
      const res = chestDeposit(this.world, msg.playerId, msg.chestKey, msg.slotIndex, msg.qty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'chest_withdraw') {
      const res = chestWithdraw(this.world, msg.playerId, msg.chestKey, msg.chestSlotIndex, msg.qty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'artisan') {
      const res = processArtisan(this.world, msg.playerId, msg.recipeId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'buy_animal') {
      const res = buyAnimal(this.world, msg.playerId, msg.kind, msg.name);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'pet_animal') {
      const res = petAnimal(this.world, msg.playerId, msg.animalId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'upgrade_tool') {
      const res = upgradeTool(this.world, msg.playerId, msg.toolId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'upgrade_house') {
      const res = upgradeHouse(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'change_mine_floor') {
      const res = changeMineFloor(this.world, msg.floor, Math.random, true);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'descend_mine') {
      const res = descendMineFloor(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'open_mine_chest') {
      const res = openMineChest(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'attack_monster') {
      const res = attackMineMonsters(this.world, msg.playerId, msg.tx, msg.ty, msg.weaponId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'player_hit') {
      const res = damagePlayerInMine(this.world, msg.playerId, msg.damage);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'use_bomb') {
      const res = useBombInMine(this.world, msg.playerId, msg.tx, msg.ty);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'craft_sword') {
      const res = craftSword(this.world, msg.playerId, msg.swordId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'contribute_bundle') {
      const res = contributeBundle(this.world, msg.playerId, msg.bundleId, msg.slotId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'unlock_forest_manual') {
      const res = unlockForestManual(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'onsen_heal') {
      const res = healInOnsen(this.world, msg.playerId);
      if (res.ok && res.worldChanged) {
        this.applyActionFeedback(msg.playerId, res);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'do_picnic') {
      const res = doRomanticPicnic(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'change_avatar') {
      const res = changePlayerAvatar(this.world, msg.playerId, msg.avatar);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'send_love_letter') {
      const res = sendLoveLetter(this.world, msg.playerId, msg.text);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'change_pet') {
      const res = changePet(this.world, msg.petKind, msg.petName);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'celebrate_wedding') {
      const res = celebrateWedding(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'complete_festival') {
      const res = completeFestival(this.world, msg.playerId, msg.score);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'charge_use_tile') {
      const gp = this.world.players[msg.playerId];
      if (gp) gp.selectedSlot = msg.selectedSlot;
      const res = useChargedToolAt(this.world, msg.playerId, msg.map, msg.tx, msg.ty, msg.dir);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'equip_ring') {
      const res = equipRing(this.world, msg.playerId, msg.slotIndex, msg.ringSlot);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'unequip_ring') {
      const res = unequipRing(this.world, msg.playerId, msg.ringSlot);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'donate_museum') {
      const res = donateToMuseum(this.world, msg.playerId, msg.itemId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'claim_museum_milestone') {
      const res = claimMuseumMilestone(this.world, msg.playerId, msg.milestone);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'claim_guild') {
      const res = claimGuildReward(this.world, msg.playerId, msg.goalId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'repair_boat') {
      const res = repairIslandBoat(this.world, msg.playerId, msg.useGoldShortcut);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'do_lighthouse_sunset') {
      const res = doLighthouseSunset(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'set_house_style') {
      const res = setHouseStyle(this.world, msg.playerId, msg.wallStyle, msg.floorStyle);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'pickup_furniture') {
      const res = pickupHouseFurniture(this.world, msg.playerId, msg.key);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'sort_inventory') {
      const res = sortPlayerOrChest(this.world, msg.playerId, msg.chestKey);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'quick_stack_chest') {
      const res = quickStackToChest(this.world, msg.playerId, msg.chestKey);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'partner_action') {
      const res = performPartnerAction(this.world, msg.playerId, msg.action);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'save_polaroid') {
      const res = addPolaroidPhoto(this.world, msg.photo);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'toggle_pet_follow') {
      const res = togglePetFollow(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'adopt_second_pet') {
      const res = adoptSecondPet(this.world, msg.petName);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'claim_mail_gift') {
      const res = claimMailGift(this.world, msg.playerId, msg.mailId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'festival_soup_donate') {
      const res = donateFestivalSoup(this.world, msg.playerId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'festival_grange_set') {
      const res = setFestivalGrangeSlot(this.world, msg.playerId, msg.grangeIndex, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'story_cutscene') {
      this.hooks.onStoryCutscene?.(msg.cutsceneId);
      return;
    }

    if (msg.type === 'watch_tv_recipe') {
      const res = watchTvCookingShow(this.world, msg.playerId, msg.recipeId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'buy_tv_shop') {
      const res = buyTvShopItem(this.world, msg.playerId, msg.tvItemId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'gift_sprite') {
      const res = giftHarvestSprite(this.world, msg.playerId, msg.spriteId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'hire_sprite') {
      const res = hireHarvestSprite(this.world, msg.playerId, msg.spriteId, msg.days);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'offer_goddess') {
      const res = offerToHarvestGoddess(this.world, msg.playerId, msg.slotIndex);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'boil_spa_egg') {
      const res = boilSpaEggAtOnsen(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'adopt_horse') {
      const res = adoptHorse(this.world, msg.playerId, msg.name);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'brush_horse') {
      const res = brushHorse(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'toggle_ride_horse') {
      const res = toggleRideHorse(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'whistle_horse') {
      const res = whistleHorse(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'brush_animal') {
      const res = brushAnimal(this.world, msg.playerId, msg.animalId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'feed_all_animals') {
      const res = feedAllAnimals(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'toggle_graze_bell') {
      const res = toggleGrazeBell(this.world, msg.playerId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'start_incubator') {
      const res = startIncubator(this.world, msg.playerId, msg.chickName);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'win_chicken_sumo') {
      const res = winChickenSumo(this.world, msg.playerId, msg.animalId);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'complete_story_chapter') {
      const res = completeStoryChapter(this.world, msg.playerId, msg.chapter);
      this.applyActionFeedback(msg.playerId, res);
      if (res.worldChanged) {
        if (res.message) this.hooks.onToast(res.message);
        this.broadcastSnapshot();
        this.notifyWorld();
      }
      return;
    }

    if (msg.type === 'mark_cutscene_seen') {
      markStoryCutsceneSeen(this.world, msg.cutsceneId, msg.choiceNote);
      this.persistWorld();
      this.broadcastSnapshot();
      this.notifyWorld();
      return;
    }

    if (msg.type === 'confirm_summary') {
      clearDaySummary(this.world);
      this.persistWorld();
      this.syncMusic();
      if (this.world.weather === 'cerah') {
        audio.playSfx('bird', 0.6);
      }
      this.broadcastSnapshot();
      this.hooks.onOpenModal(null);
      this.notifyWorld();
    }
  }
}

export function getMapTitle(mapId: MapId, world?: WorldState | null): string {
  if (mapId === 'mine' && world) {
    return `Gua Tambang Lt.${world.mineFloor || 1}`;
  }
  return getMapDef(mapId, world)?.title || mapId;
}
