import Phaser from 'phaser';
import { resolveIcon } from '../data/iconData';
import { audio } from './audio';
import {
  AVATARS,
  CROP_BY_ID,
  FRUIT_TREES,
  HOUSE_FLOOR_STYLES,
  HOUSE_WALL_STYLES,
  ITEMS,
  ITEM_BY_ID,
  MONSTER_DEFS,
  VILLAGERS,
} from './catalog';
import type { GameController } from './GameController';
import { TILE_SIZE, getMapDef, isInBounds } from './maps';
import type {
  ActionResult,
  AnimalKind,
  Direction,
  EmoteId,
  FruitTreeKind,
  HouseFloorStyle,
  HouseWallStyle,
  MapId,
  MonsterKind,
  PetKind,
  PlayerProfile,
  VillagerDef,
} from './types';
import {
  findCompletableQuestForNpc,
  getCalendarDay,
  getFestivalInfo,
  getToolTargetTiles,
  getVillagerScheduleTarget,
  hasRing,
  isFurnitureWalkable,
  isTileSolid,
} from './worldLogic';

interface DynamicPlotVisual {
  soil: Phaser.GameObjects.Image;
  fert?: Phaser.GameObjects.Arc;
  crop?: Phaser.GameObjects.Sprite;
  ripeBounce?: Phaser.Tweens.Tween;
}

interface DynamicObstacleVisual {
  obj: Phaser.GameObjects.GameObject;
  kind: string;
}

interface DynamicPlacedVisual {
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Arc;
  glowInner?: Phaser.GameObjects.Arc;
  badge?: Phaser.GameObjects.Arc;
  kind: string;
}

interface DynamicFruitTreeVisual {
  container: Phaser.GameObjects.Container;
  fruitDots: Phaser.GameObjects.Arc[];
  stage: number;
  kind: FruitTreeKind;
  fruitReady: boolean;
  tween?: Phaser.Tweens.Tween;
}

interface DynamicMonsterVisual {
  id: string;
  kind: MonsterKind;
  spriteKey: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  aura?: Phaser.GameObjects.Arc;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  isBoss?: boolean;
  dir: Direction;
  patrolX: number;
  patrolY: number;
  nextPatrol: number;
  lastHp: number;
  hitFlashUntil: number;
}

interface DynamicAnimalVisual {
  id: string;
  kind: AnimalKind;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  targetX: number;
  targetY: number;
  nextMove: number;
}

interface DynamicSimpleVisual {
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Arc;
  tween?: Phaser.Tweens.Tween;
  tag: string;
}

interface WeatherDrop {
  u: number;
  v: number;
  speed: number;
  drift: number;
  size: number;
  phase: number;
  colorIdx: number;
}

interface ActorVisual {
  sprite: Phaser.GameObjects.Sprite;
  mountSprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  heldSprite: Phaser.GameObjects.Image;
  heldItemId: string | null;
  avatar: string;
  targetX: number;
  targetY: number;
  dir: Direction;
  moving: boolean;
  ridingHorse?: boolean;
  actionUntil: number;
  swinging: boolean;
  emote?: Phaser.GameObjects.Image;
  emoteTimer?: Phaser.Time.TimerEvent;
  chatText?: Phaser.GameObjects.Text;
  chatTimer?: Phaser.Time.TimerEvent;
}

interface VillagerActor {
  def: VillagerDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  dir: Direction;
  facingUntil: number;
  anchorKey: string;
  path: { tx: number; ty: number }[];
  goalTx: number;
  goalTy: number;
  nextStrollAt: number;
  moodUntil: number;
  moodEmoji: string;
}

const DIR_VEC: Record<Direction, [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

const IDLE_FRAME: Record<Direction, number> = { down: 0, up: 1, left: 2, right: 3 };
const ACTION_FRAME: Record<Direction, number> = { down: 16, up: 17, left: 18, right: 19 };
const ANIMAL_SHEETS = ['cat', 'cat_black', 'cat_white', 'dog', 'chicken', 'cow', 'pig', 'sheep', 'horse'] as const;
const MONSTER_SHEETS = ['Slime', 'Slime2', 'BlueBat', 'Skull', 'Flam', 'SlimeKing', 'FlamBoss'] as const;
const NPC_MOOD_EMOJIS = ['🎵', '🌸', '✨', '☕', '☀️', '🍃'];

export class VillageScene extends Phaser.Scene {
  public controller!: GameController;
  public currentMap: MapId = 'farm';

  private mapContainer!: Phaser.GameObjects.Container;
  private plotVisuals = new Map<string, DynamicPlotVisual>();
  private obstacleVisuals = new Map<string, DynamicObstacleVisual>();
  private placedVisuals = new Map<string, DynamicPlacedVisual>();
  private fruitTreeVisuals = new Map<string, DynamicFruitTreeVisual>();
  private animalVisuals = new Map<string, DynamicAnimalVisual>();
  private horseVisual: {
    sprite: Phaser.GameObjects.Sprite;
    shadow: Phaser.GameObjects.Ellipse;
    label: Phaser.GameObjects.Text;
  } | null = null;
  private spriteHelperVisuals = new Map<
    string,
    {
      sprite: Phaser.GameObjects.Sprite;
      shadow: Phaser.GameObjects.Ellipse;
      label: Phaser.GameObjects.Text;
      baseX: number;
      baseY: number;
      phase: number;
    }
  >();
  private mineNodeVisuals = new Map<string, DynamicSimpleVisual>();
  private monsterVisuals = new Map<string, DynamicMonsterVisual>();
  private mineStairContainer: Phaser.GameObjects.Container | null = null;
  private mineStairVisualKey = '';
  private mineChestVisual: DynamicSimpleVisual | null = null;
  private beachForageVisuals = new Map<string, DynamicSimpleVisual>();
  private forestNodeVisuals = new Map<string, DynamicSimpleVisual>();
  private forestForageVisuals = new Map<string, DynamicSimpleVisual>();
  private islandForageVisuals = new Map<string, DynamicSimpleVisual>();
  private artifactVisuals = new Map<string, DynamicSimpleVisual>();
  private furnitureVisuals = new Map<string, DynamicSimpleVisual>();
  private ambientGlows: { outer: Phaser.GameObjects.Arc; inner: Phaser.GameObjects.Arc; phase: number; color: number }[] = [];
  private villagers = new Map<string, VillagerActor>();
  private actors = new Map<string, ActorVisual>();

  private catSprite: Phaser.GameObjects.Sprite | null = null;
  private catShadow: Phaser.GameObjects.Ellipse | null = null;
  private catLabel: Phaser.GameObjects.Text | null = null;
  private secondPetSprite: Phaser.GameObjects.Sprite | null = null;
  private secondPetShadow: Phaser.GameObjects.Ellipse | null = null;
  private secondPetLabel: Phaser.GameObjects.Text | null = null;
  private secondPetTarget = { x: 9 * TILE_SIZE + 8, y: 10 * TILE_SIZE + 8 };
  private secondPetNextMove = 0;
  private currentPetKind: PetKind = 'cat';
  private catTarget = { x: 12 * TILE_SIZE + 8, y: 9 * TILE_SIZE + 8 };
  private catNextMove = 0;

  private ringGlowArc: Phaser.GameObjects.Arc | null = null;
  private handLinkText: Phaser.GameObjects.Text | null = null;

  private cursorGfx!: Phaser.GameObjects.Graphics;
  private weatherGfx!: Phaser.GameObjects.Graphics;
  private weatherDrops: WeatherDrop[] = [];
  private lightingOverlay!: Phaser.GameObjects.Rectangle;
  private fireflies: { gfx: Phaser.GameObjects.Rectangle; bx: number; by: number; ph: number }[] = [];

  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    enter: Phaser.Input.Keyboard.Key;
    g: Phaser.Input.Keyboard.Key;
  };
  private virtualDirs = new Set<Direction>();
  private virtualVec = { x: 0, y: 0 };
  private inputBlocked = false;
  private portalCooldown = 0;
  private stairCooldown = 0;
  private playerInvulnUntil = 0;
  private onsenHealAccum = 0;
  private onsenSteamAccum = 0;
  private magnetAccum = 0;
  private chargeHoldStartedAt: number | null = null;
  private chargeActive = false;
  private builtOnce = false;
  private builtHouseLevel: 1 | 2 | 3 = 1;
  private builtHouseWallStyle: HouseWallStyle = 'warm';
  private builtHouseFloorStyle: HouseFloorStyle = 'wood';
  private builtForestUnlocked = false;
  private builtGreenhouseUnlocked = false;
  private builtBoatRepaired = false;
  private builtSecondPetAdopted = false;
  private builtPetFollowing = false;
  private lastSyncedWorldRef: unknown = null;
  private loadProgressCb: ((pct: number, ready: boolean) => void) | null = null;

  constructor() {
    super('VillageScene');
  }

  public setController(controller: GameController) {
    this.controller = controller;
  }

  public setLoadProgressCallback(cb: (pct: number, ready: boolean) => void) {
    this.loadProgressCb = cb;
    if (this.builtOnce) {
      cb(100, true);
    }
  }

  public setInputBlocked(blocked: boolean) {
    this.inputBlocked = blocked;
    if (blocked) {
      this.virtualDirs.clear();
      this.virtualVec = { x: 0, y: 0 };
      this.chargeHoldStartedAt = null;
      this.chargeActive = false;
    }
  }

  public setVirtualDir(dir: Direction, pressed: boolean) {
    if (pressed) this.virtualDirs.add(dir);
    else this.virtualDirs.delete(dir);
  }

  public setVirtualVector(vx: number, vy: number) {
    this.virtualVec = {
      x: Math.max(-1, Math.min(1, vx)),
      y: Math.max(-1, Math.min(1, vy)),
    };
  }

  public setChargeHolding(holding: boolean) {
    if (this.inputBlocked || !this.controller?.active) {
      this.chargeHoldStartedAt = null;
      this.chargeActive = false;
      return;
    }
    if (holding) {
      if (this.chargeHoldStartedAt === null) {
        this.chargeHoldStartedAt = this.time.now;
      }
    } else {
      const heldMs = this.chargeHoldStartedAt !== null ? this.time.now - this.chargeHoldStartedAt : 0;
      const wasCharged = this.chargeActive || heldMs >= 420;
      this.chargeHoldStartedAt = null;
      this.chargeActive = false;
      if (wasCharged && this.canChargeHeldTool()) {
        this.triggerChargedUse();
      } else {
        this.triggerUse();
      }
    }
  }

  private canChargeHeldTool(): boolean {
    const local = this.controller?.getLocalPlayer();
    if (!local) return false;
    if (this.currentMap !== 'farm' && this.currentMap !== 'greenhouse' && this.currentMap !== 'island') return false;
    const heldId = local.inventory[local.selectedSlot]?.itemId;
    return heldId === 'hoe' || heldId === 'watering_can';
  }

  public triggerChargedUse() {
    if (!this.controller?.active) return;
    const local = this.controller.getLocalPlayer();
    const f = this.getFacingTile();
    if (!f || !local) return;
    this.playLocalSwing();
    this.controller.requestChargeUseTile(this.currentMap, f.tx, f.ty, local.dir);
  }

  public capturePolaroidSnapshot(): string | null {
    try {
      const src = this.game?.canvas;
      if (!src || src.width === 0 || src.height === 0) return null;
      const out = document.createElement('canvas');
      out.width = 320;
      out.height = 200;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      // Center-crop preserving aspect ratio 16:10
      const targetAspect = out.width / out.height;
      const srcAspect = src.width / src.height;
      let sx = 0, sy = 0, sw = src.width, sh = src.height;
      if (srcAspect > targetAspect) {
        sw = src.height * targetAspect;
        sx = (src.width - sw) / 2;
      } else {
        sh = src.width / targetAspect;
        sy = (src.height - sh) / 2;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  public getVillagerPositions(): { id: string; name: string; x: number; y: number }[] {
    const out: { id: string; name: string; x: number; y: number }[] = [];
    for (const va of this.villagers.values()) {
      out.push({ id: va.def.id, name: va.def.name, x: va.sprite.x, y: va.sprite.y });
    }
    return out;
  }

  preload() {
    this.load.on('progress', (val: number) => {
      this.loadProgressCb?.(Math.min(99, Math.round(val * 100)), false);
    });
    const sheets: [string, string][] = [
      ['floor', 'assets/tilesets/floor.png'],
      ['water', 'assets/tilesets/water.png'],
      ['nature', 'assets/tilesets/nature.png'],
      ['house', 'assets/tilesets/house.png'],
      ['element', 'assets/tilesets/element.png'],
      ['bed', 'assets/tilesets/bed.png'],
      ['interior_floor', 'assets/tilesets/interior_floor.png'],
      ['interior_wall', 'assets/tilesets/interior_wall.png'],
      ['desert', 'assets/tilesets/desert.png'],
      ['camp', 'assets/tilesets/camp.png'],
      ['interior_dungeon', 'assets/tilesets/interior_dungeon.png'],
      ['crops', 'assets/farm/crops.png'],
    ];
    for (const [key, url] of sheets) {
      this.load.spritesheet(key, url, { frameWidth: 16, frameHeight: 16 });
    }

    this.load.image('soil_dry', 'assets/farm/soil_dry.png');
    this.load.image('soil_wet', 'assets/farm/soil_wet.png');

    const charKeys = Array.from(
      new Set([
        ...AVATARS.map((a) => a.id),
        ...VILLAGERS.map((v) => v.sprite),
        'Villager',
        'Spirit',
        'SpriteBlue',
        'SpriteGreen',
        'SpriteRed',
      ])
    );
    for (const ck of charKeys) {
      this.load.spritesheet(`char_${ck}`, `assets/chars/${ck}.png`, { frameWidth: 16, frameHeight: 16 });
    }

    for (const ak of ANIMAL_SHEETS) {
      this.load.spritesheet(ak, `assets/animals/${ak}.png`, { frameWidth: 16, frameHeight: 16 });
    }

    for (const mk of MONSTER_SHEETS) {
      this.load.spritesheet(`mon_${mk}`, `assets/monsters/${mk}.png`, { frameWidth: 16, frameHeight: 16 });
    }

    for (const em of ['heart', 'smile', 'wave', 'sleep', 'cute'] as EmoteId[]) {
      this.load.image(`emote_${em}`, resolveIcon(`assets/emotes/${em}.png`));
    }

    for (const item of ITEMS) {
      this.load.image(`item_${item.id}`, resolveIcon(item.icon));
    }
    this.load.image('treasure_chest_icon', resolveIcon('assets/items/treasure_chest.png'));
  }

  create() {
    this.createCharacterAnimations();
    this.createMonsterAnimations();
    for (const ak of ANIMAL_SHEETS) {
      if (!this.anims.exists(`${ak}_idle`)) {
        this.anims.create({
          key: `${ak}_idle`,
          frames: this.anims.generateFrameNumbers(ak, { start: 0, end: 1 }),
          frameRate: 3,
          repeat: -1,
        });
      }
    }

    this.mapContainer = this.add.container(0, 0);
    this.cursorGfx = this.add.graphics().setDepth(9000);
    this.weatherGfx = this.add.graphics().setScrollFactor(0).setDepth(9450);
    this.weatherDrops = Array.from({ length: 64 }, () => ({
      u: Math.random(),
      v: Math.random(),
      speed: 0.65 + Math.random() * 0.55,
      drift: -0.18 - Math.random() * 0.14,
      size: 1 + Math.floor(Math.random() * 2),
      phase: Math.random() * Math.PI * 2,
      colorIdx: Math.floor(Math.random() * 3),
    }));

    // Camera-fixed twilight/sunset overlay
    this.lightingOverlay = this.add
      .rectangle(0, 0, 2000, 2000, 0x000000, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(9500);

    // Keyboard setup
    if (this.input.keyboard) {
      this.keys = {
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
        space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false),
        e: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false),
        enter: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER, false),
        g: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G, false),
      };

      this.keys.space.on('down', () => {
        if (this.inputBlocked) return;
        if (this.canChargeHeldTool()) {
          this.setChargeHolding(true);
        } else {
          this.triggerUse();
        }
      });
      this.keys.space.on('up', () => {
        if (this.chargeHoldStartedAt !== null) {
          this.setChargeHolding(false);
        }
      });
      this.keys.e.on('down', () => {
        if (!this.inputBlocked) this.triggerInteract();
      });
      this.keys.enter.on('down', () => {
        if (!this.inputBlocked) this.triggerInteract();
      });
      this.keys.g.on('down', () => {
        if (!this.inputBlocked && this.controller?.active) this.triggerGift();
      });
    }

    // Ring Glow Aura (tracks local player when Cincin Cahaya is equipped!)
    this.ringGlowArc = this.add
      .circle(0, 0, 38, 0xffe07d, 0.22)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9380)
      .setVisible(false);

    // Floating heart link when couple holds hands
    this.handLinkText = this.add
      .text(0, 0, '💕', { fontSize: '9px', resolution: 3 })
      .setOrigin(0.5)
      .setDepth(9390)
      .setVisible(false);

    // Direct canvas click/tap on nearby tile, villager, or farm animal -> face & interact/use!
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.inputBlocked || !this.controller?.active) return;
      const local = this.controller.getLocalPlayer();
      if (!local) return;
      const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const tx = Math.floor(wp.x / TILE_SIZE);
      const ty = Math.floor(wp.y / TILE_SIZE);
      const ptx = Math.floor(local.x / TILE_SIZE);
      const pty = Math.floor(local.y / TILE_SIZE);
      const dist = Math.hypot(tx - ptx, ty - pty);
      if (dist <= 2.4) {
        const dx = tx - ptx;
        const dy = ty - pty;
        let dir = local.dir;
        if (Math.abs(dx) >= Math.abs(dy) && (dx !== 0 || dy !== 0)) {
          dir = dx > 0 ? 'right' : 'left';
        } else if (dy !== 0) {
          dir = dy > 0 ? 'down' : 'up';
        }
        local.dir = dir;

        const npc = this.findVillagerNearPixel(wp.x, wp.y);
        if (npc) {
          this.faceVillagerTowardPlayer(npc.def.id, local);
          this.controller.requestTalkNpc(npc.def.id);
          return;
        }
        const animal = this.findFarmAnimalNearPixel(wp.x, wp.y);
        if (animal) {
          this.controller.requestPetAnimal(animal.id);
          return;
        }
        if (this.isCatAtTile(tx, ty)) {
          this.controller.requestInteract(this.currentMap, tx, ty, true);
          return;
        }
        this.playLocalSwing();
        this.controller.requestUseTile(this.currentMap, tx, ty);
      }
    });

    // Generate crisp procedural 16x16 golden sparkle glint texture for Sparkling Artifact Dig Spots!
    if (!this.textures.exists('artifact_glint')) {
      const gg = this.make.graphics({ x: 0, y: 0 }, false);
      gg.fillStyle(0x9a6b3e, 0.72);
      gg.fillEllipse(8, 12, 10, 4);
      gg.fillStyle(0xffe066, 0.95);
      gg.fillRect(7, 3, 2, 10);
      gg.fillRect(3, 7, 10, 2);
      gg.fillStyle(0xffffff, 1);
      gg.fillRect(7, 7, 2, 2);
      gg.fillStyle(0xffd166, 0.85);
      gg.fillRect(5, 5, 1, 1);
      gg.fillRect(10, 5, 1, 1);
      gg.fillRect(5, 10, 1, 1);
      gg.fillRect(10, 10, 1, 1);
      gg.generateTexture('artifact_glint', 16, 16);
      gg.destroy();
    }

    this.scale.on('resize', () => this.updateCameraZoom());
    this.buildMap('farm');
    this.builtOnce = true;
    this.updateCameraZoom();
    this.loadProgressCb?.(100, true);
  }

  private createCharacterAnimations() {
    const charKeys = Array.from(
      new Set([
        ...AVATARS.map((a) => a.id),
        ...VILLAGERS.map((v) => v.sprite),
        'Villager',
        'Spirit',
        'SpriteBlue',
        'SpriteGreen',
        'SpriteRed',
      ])
    );
    const dirs: { d: Direction; frames: number[] }[] = [
      { d: 'down', frames: [0, 4, 8, 12] },
      { d: 'up', frames: [1, 5, 9, 13] },
      { d: 'left', frames: [2, 6, 10, 14] },
      { d: 'right', frames: [3, 7, 11, 15] },
    ];
    for (const ck of charKeys) {
      for (const { d, frames } of dirs) {
        const key = `walk_${ck}_${d}`;
        if (!this.anims.exists(key)) {
          this.anims.create({
            key,
            frames: frames.map((frame) => ({ key: `char_${ck}`, frame })),
            frameRate: 7,
            repeat: -1,
          });
        }
      }
    }
  }

  private createMonsterAnimations() {
    const dirs: { d: Direction; frames: number[] }[] = [
      { d: 'down', frames: [0, 4, 8, 12] },
      { d: 'up', frames: [1, 5, 9, 13] },
      { d: 'left', frames: [2, 6, 10, 14] },
      { d: 'right', frames: [3, 7, 11, 15] },
    ];
    for (const mk of MONSTER_SHEETS) {
      for (const { d, frames } of dirs) {
        const key = `mon_walk_${mk}_${d}`;
        if (!this.anims.exists(key)) {
          this.anims.create({
            key,
            frames: frames.map((frame) => ({ key: `mon_${mk}`, frame })),
            frameRate: 6,
            repeat: -1,
          });
        }
      }
    }
  }

  private updateCameraZoom() {
    if (!this.cameras?.main) return;
    const w = this.scale.width;
    const h = this.scale.height;
    const zoom = Math.max(2, Math.min(4, Math.round(Math.min(w / 300, h / 210))));
    this.cameras.main.setZoom(zoom);
    this.lightingOverlay.setSize(w + 40, h + 40);
    this.applyCameraBounds();
  }

  private applyCameraBounds() {
    if (!this.cameras?.main) return;
    const def = getMapDef(this.currentMap, this.controller?.world);
    const worldW = def.width * TILE_SIZE;
    const worldH = def.height * TILE_SIZE;
    const zoom = this.cameras.main.zoom || 3;
    const viewW = this.scale.width / zoom;
    const viewH = this.scale.height / zoom;
    const padX = viewW > worldW ? (viewW - worldW) / 2 : 0;
    const padY = viewH > worldH ? (viewH - worldH) / 2 : 0;
    this.cameras.main.setBounds(-padX, -padY, worldW + padX * 2, worldH + padY * 2);
  }

  private addMapLabel(x: number, y: number, text: string, stroke = '#3a2414') {
    const t = this.add
      .text(x, y, text, {
        fontSize: '7px',
        fontFamily: 'monospace',
        color: '#fff8e8',
        stroke,
        strokeThickness: 2,
        resolution: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(8500);
    this.mapContainer.add(t);
    return t;
  }

  private addAmbientGlow(x: number, y: number, radius: number, color = 0xffb347) {
    const outer = this.add.circle(x, y, radius, color, 0.16).setDepth(9380).setBlendMode(Phaser.BlendModes.ADD);
    const inner = this.add.circle(x, y, radius * 0.48, 0xfff0b3, 0.28).setDepth(9381).setBlendMode(Phaser.BlendModes.ADD);
    this.ambientGlows.push({ outer, inner, phase: Math.random() * 6.28, color });
  }

  private findNpcPath(
    mapId: MapId,
    startTx: number,
    startTy: number,
    goalTx: number,
    goalTy: number
  ): { tx: number; ty: number }[] {
    const world = this.controller?.world;
    const def = getMapDef(mapId, world);
    if (!isInBounds(def, startTx, startTy) || !isInBounds(def, goalTx, goalTy)) return [];
    if (startTx === goalTx && startTy === goalTy) return [];

    // If exact goal is solid, snap to nearest walkable neighbor
    let gtx = goalTx;
    let gty = goalTy;
    if (def.solid[gty]?.[gtx]) {
      const dirs: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1]];
      for (const [dx, dy] of dirs) {
        if (isInBounds(def, goalTx + dx, goalTy + dy) && !def.solid[goalTy + dy][goalTx + dx]) {
          gtx = goalTx + dx;
          gty = goalTy + dy;
          break;
        }
      }
    }

    const w = def.width;
    const h = def.height;
    const visited = new Uint8Array(w * h);
    const parent = new Int32Array(w * h).fill(-1);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    const startIdx = startTy * w + startTx;
    const goalIdx = gty * w + gtx;
    visited[startIdx] = 1;
    queue[tail++] = startIdx;

    const dirs: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    let found = false;
    while (head < tail) {
      const cur = queue[head++];
      if (cur === goalIdx) {
        found = true;
        break;
      }
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (visited[nIdx]) continue;
        if (def.solid[ny][nx] && nIdx !== goalIdx) continue;
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue[tail++] = nIdx;
      }
    }

    if (!found) return [{ tx: gtx, ty: gty }];
    const path: { tx: number; ty: number }[] = [];
    let cur = goalIdx;
    let guard = 0;
    while (cur !== startIdx && cur !== -1 && guard++ < 160) {
      path.push({ tx: cur % w, ty: Math.floor(cur / w) });
      cur = parent[cur];
    }
    path.reverse();
    return path;
  }

  private getMapEntryTileForNpc(mapId: MapId): { tx: number; ty: number } {
    if (mapId === 'beach') return { tx: 13, ty: 2 };
    if (mapId === 'forest') return { tx: 13, ty: 18 };
    return { tx: 2, ty: 10 };
  }

  private syncVillagersForCurrentMap(initialSpawn: boolean) {
    const world = this.controller?.world;
    const mins = world?.minutes ?? 360;
    const shouldBeHere = new Map<string, ReturnType<typeof getVillagerScheduleTarget>>();
    if (this.currentMap === 'village' || this.currentMap === 'beach' || this.currentMap === 'forest') {
      for (const vdef of VILLAGERS) {
        const sched = getVillagerScheduleTarget(vdef, mins, world);
        if ((sched.map || 'village') === this.currentMap) {
          shouldBeHere.set(vdef.id, sched);
        }
      }
    }

    // Remove villagers that moved to another map
    for (const [id, va] of this.villagers.entries()) {
      if (!shouldBeHere.has(id)) {
        va.sprite.destroy();
        va.shadow.destroy();
        va.label.destroy();
        va.badge.destroy();
        this.villagers.delete(id);
      }
    }

    // Spawn newly arrived villagers
    const now = this.time?.now || 0;
    for (const [id, sched] of shouldBeHere.entries()) {
      if (this.villagers.has(id)) continue;
      const vdef = VILLAGERS.find((v) => v.id === id);
      if (!vdef) continue;
      const startTile = initialSpawn ? { tx: sched.tx, ty: sched.ty } : this.getMapEntryTileForNpc(this.currentMap);
      const cx = startTile.tx * TILE_SIZE + 8;
      const cy = startTile.ty * TILE_SIZE + 8;
      const sh = this.add.ellipse(cx, cy + 6, 10, 4, 0x000000, 0.25).setDepth(cy - 1);
      const sp = this.add.sprite(cx, cy, `char_${vdef.sprite}`, IDLE_FRAME[sched.dir]).setDepth(cy + 3);
      const lb = this.add
        .text(cx, cy - 10, vdef.name, {
          fontSize: '7px',
          fontFamily: 'monospace',
          color: '#ffeaa8',
          stroke: '#2a1a10',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(8600);
      const badge = this.add
        .text(cx, cy - 18, '', {
          fontSize: '9px',
          fontFamily: 'sans-serif',
          color: '#ffe04b',
          stroke: '#2a1408',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(8800)
        .setVisible(false);

      const path = initialSpawn ? [] : this.findNpcPath(this.currentMap, startTile.tx, startTile.ty, sched.tx, sched.ty);
      this.villagers.set(vdef.id, {
        def: vdef,
        sprite: sp,
        shadow: sh,
        label: lb,
        badge,
        dir: sched.dir,
        facingUntil: 0,
        anchorKey: `${sched.map || 'village'}:${sched.tx},${sched.ty}`,
        path,
        goalTx: sched.tx,
        goalTy: sched.ty,
        nextStrollAt: now + 600 + Math.random() * 1900,
        moodUntil: 0,
        moodEmoji: '',
      });
    }
  }

  public buildMap(mapId: MapId) {
    this.currentMap = mapId;
    const world = this.controller?.world;
    const localPlayer = this.controller?.getLocalPlayer();
    this.builtHouseLevel = world?.houseLevel === 3 ? 3 : world?.houseLevel === 2 ? 2 : 1;
    this.builtHouseWallStyle = world?.houseWallStyle || 'warm';
    this.builtHouseFloorStyle = world?.houseFloorStyle || 'wood';
    this.builtForestUnlocked = Boolean(world?.forestUnlocked);
    this.builtGreenhouseUnlocked = Boolean(world?.greenhouseUnlocked);
    this.builtBoatRepaired = Boolean(world?.boatRepaired);
    this.builtSecondPetAdopted = Boolean(world?.couple?.secondPetAdopted);
    this.builtPetFollowing = Boolean(localPlayer?.petFollowing);
    const def = getMapDef(mapId, world);

    // Clear previous map visuals and lingering emotes/chat
    this.mapContainer.removeAll(true);
    this.clearDynamicFarmVisuals();
    for (const av of this.actors.values()) {
      av.emote?.destroy();
      av.emoteTimer?.remove(false);
      av.emote = undefined;
      av.chatText?.destroy();
      av.chatTimer?.remove(false);
      av.chatText = undefined;
    }
    for (const va of this.villagers.values()) {
      va.sprite.destroy();
      va.shadow.destroy();
      va.label.destroy();
      va.badge.destroy();
    }
    this.villagers.clear();
    if (this.catSprite) {
      this.catSprite.destroy();
      this.catSprite = null;
    }
    if (this.catShadow) {
      this.catShadow.destroy();
      this.catShadow = null;
    }
    if (this.catLabel) {
      this.catLabel.destroy();
      this.catLabel = null;
    }
    if (this.secondPetSprite) {
      this.secondPetSprite.destroy();
      this.secondPetSprite = null;
    }
    if (this.secondPetShadow) {
      this.secondPetShadow.destroy();
      this.secondPetShadow = null;
    }
    if (this.secondPetLabel) {
      this.secondPetLabel.destroy();
      this.secondPetLabel = null;
    }
    for (const ff of this.fireflies) ff.gfx.destroy();
    this.fireflies = [];

    const wallTint = HOUSE_WALL_STYLES.find((w) => w.id === this.builtHouseWallStyle)?.tint ?? 0xffffff;
    const floorTint = HOUSE_FLOOR_STYLES.find((f) => f.id === this.builtHouseFloorStyle)?.tint ?? 0xffffff;

    // Draw map stamps (with House Wallpaper & Floor Style tints!)
    for (const st of def.stamps) {
      const img = this.add.image(st.tx * TILE_SIZE, st.ty * TILE_SIZE, st.sheet, st.frame).setOrigin(0, 0);
      if (mapId === 'house') {
        if (st.sheet === 'interior_wall' && wallTint !== 0xffffff) img.setTint(wallTint);
        else if (st.sheet === 'interior_floor' && st.frame !== 12 && floorTint !== 0xffffff) img.setTint(floorTint);
      }
      if (st.layer === 'ground') img.setDepth(0);
      else if (st.layer === 'decor') img.setDepth(st.solid ? st.ty * TILE_SIZE + 6 : 2);
      else img.setDepth(8000);
      this.mapContainer.add(img);
    }

    const spawnMainPet = (px: number, py: number) => {
      const petKind: PetKind = world?.couple?.petKind || 'cat';
      const petName = world?.couple?.petName || 'Miko';
      this.currentPetKind = petKind;
      this.catShadow = this.add.ellipse(px, py + 5, 10, 4, 0x000000, 0.22).setDepth(5);
      this.catSprite = this.add.sprite(px, py, petKind, 0).setDepth(py + 3);
      this.catSprite.play(`${petKind}_idle`);
      this.catLabel = this.add
        .text(px, py - 10, petName, {
          fontSize: '6px',
          fontFamily: 'monospace',
          color: '#ffe3f0',
          stroke: '#331624',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(8600);
    };

    const local = this.controller?.getLocalPlayer();

    // Add landmark badges, pet, villagers & atmospheric glows
    if (mapId === 'farm') {
      this.addMapLabel(11 * TILE_SIZE + 8, 6 * TILE_SIZE - 4, 'Kotak Kirim', '#3a2414');
      this.addMapLabel(5 * TILE_SIZE + 8, 6 * TILE_SIZE - 4, 'Kotak Pos', '#5c233a');
      this.addMapLabel(23 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Kandang', '#4a2b14');
      this.addMapLabel(26 * TILE_SIZE + 8, 15 * TILE_SIZE - 4, '✨ Dewi Panen', '#185446');
      this.addAmbientGlow(26 * TILE_SIZE + 8, 15 * TILE_SIZE + 4, 24, 0x6ee7b7);
      this.addMapLabel(
        28 * TILE_SIZE + 12,
        3 * TILE_SIZE - 2,
        this.builtGreenhouseUnlocked ? '🌿 Rumah Kaca' : '🔒 Rumah Kaca',
        this.builtGreenhouseUnlocked ? '#1d5438' : '#4a3022'
      );
      this.addMapLabel(
        15 * TILE_SIZE + 8,
        1 * TILE_SIZE + 12,
        this.builtForestUnlocked ? '↑ Hutan & Onsen' : '🪨 🔒 Hutan',
        this.builtForestUnlocked ? '#194d34' : '#4a2e1d'
      );
      this.addMapLabel(32 * TILE_SIZE, 10 * TILE_SIZE - 2, 'Desa →', '#1f4430');
      this.addMapLabel(15 * TILE_SIZE + 8, 22 * TILE_SIZE + 6, '↓ Pantai', '#1c4c64');

      spawnMainPet(12 * TILE_SIZE + 8, 9 * TILE_SIZE + 8);

      // Second adopted pet (Bobi the puppy!) on Farm
      if (world?.couple?.secondPetAdopted) {
        const bx = 9 * TILE_SIZE + 8;
        const by = 10 * TILE_SIZE + 8;
        this.secondPetShadow = this.add.ellipse(bx, by + 5, 10, 4, 0x000000, 0.22).setDepth(5);
        this.secondPetSprite = this.add.sprite(bx, by, 'dog', 0).setDepth(by + 3);
        this.secondPetSprite.play('dog_idle');
        this.secondPetLabel = this.add
          .text(bx, by - 10, world.couple.secondPetName || 'Bobi', {
            fontSize: '6px',
            fontFamily: 'monospace',
            color: '#fff3b0',
            stroke: '#3a2210',
            strokeThickness: 2,
            resolution: 3,
          })
          .setOrigin(0.5, 1)
          .setDepth(8600);
      }

      for (let i = 0; i < 16; i++) {
        const bx = (3 + Math.random() * (def.width - 6)) * TILE_SIZE;
        const by = (4 + Math.random() * (def.height - 7)) * TILE_SIZE;
        const r = this.add.rectangle(bx, by, 2, 2, 0xe8ff8a, 0).setDepth(9400);
        this.fireflies.push({ gfx: r, bx, by, ph: Math.random() * 6.28 });
      }
    } else if (mapId === 'village') {
      this.addMapLabel(10 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Toko Benih', '#243a40');
      this.addMapLabel(22 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, '🏛️ Balai Desa', '#2f295e');
      this.addMapLabel(7 * TILE_SIZE + 8, 7 * TILE_SIZE - 4, 'Papan', '#4a2b14');
      this.addMapLabel(4 * TILE_SIZE, 15 * TILE_SIZE - 3, '🧚 Pondok Kurcaci', '#1c5642');
      this.addAmbientGlow(4 * TILE_SIZE, 16 * TILE_SIZE, 28, 0x7ef7c7);
      this.addMapLabel(16 * TILE_SIZE + 8, 14 * TILE_SIZE - 2, 'Bengkel', '#4e2918');
      this.addMapLabel(21 * TILE_SIZE + 8, 14 * TILE_SIZE - 2, '🏛️ Museum', '#2d3b66');
      this.addMapLabel(18 * TILE_SIZE + 8, 15 * TILE_SIZE - 4, 'Tungku', '#5c2614');
      this.addMapLabel(10 * TILE_SIZE, 12 * TILE_SIZE - 3, '🎪 Festival', '#5b1f48');
      this.addMapLabel(13 * TILE_SIZE + 8, 1 * TILE_SIZE + 5, '↑ Tambang', '#2a2238');
      this.addMapLabel(16 * TILE_SIZE + 4, 2 * TILE_SIZE - 3, '🛡️ Guild', '#5a221c');

      // Festive glowing lanterns in Alun-Alun Desa on Festival Days (Hari 14 & Hari 28)!
      if (world && getFestivalInfo(world.day).isOfficialDay) {
        const festCols = [0xff88b8, 0xffd166, 0x80e8ff, 0xc9a0ff];
        const pts: [number, number][] = [[8, 8], [16, 8], [8, 13], [15, 12], [11, 7], [13, 14]];
        pts.forEach(([lx, ly], idx) => {
          this.addAmbientGlow(lx * TILE_SIZE + 8, ly * TILE_SIZE + 4, 24, festCols[idx % festCols.length]);
        });
      }
    } else if (mapId === 'house') {
      const bedLabelX = (this.builtHouseLevel === 3 ? 17 : this.builtHouseLevel === 2 ? 13 : 9) * TILE_SIZE;
      this.addMapLabel(bedLabelX, 2 * TILE_SIZE - 2, 'Kasur Berdua', '#4a1c28');
      this.addMapLabel(1 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Dapur', '#5a2a10');
      this.addMapLabel(2 * TILE_SIZE + 12, 1 * TILE_SIZE + 6, '📖 Kisah', '#4b2d18');
      this.addMapLabel(4 * TILE_SIZE + 8, 1 * TILE_SIZE + 1, '📺 TV', '#1c4466');
      // Glowing pixel CRT screen on the House TV at (4, 1)
      const tvBox = this.add.rectangle(4 * TILE_SIZE + 8, 1 * TILE_SIZE + 8, 12, 10, 0x2a2434).setStrokeStyle(1, 0x7a6554).setDepth(32);
      const tvScr = this.add.rectangle(4 * TILE_SIZE + 8, 1 * TILE_SIZE + 7, 9, 6, 0x62d8ff, 0.92).setDepth(33);
      this.mapContainer.add([tvBox, tvScr]);
      this.addAmbientGlow(4 * TILE_SIZE + 8, 1 * TILE_SIZE + 8, 18, 0x62d8ff);
      this.addMapLabel(6 * TILE_SIZE, 1 * TILE_SIZE + 8, '🎨 Dekor', '#3b2c5c');
    } else if (mapId === 'mine') {
      this.addMapLabel(10 * TILE_SIZE + 8, 2 * TILE_SIZE - 3, 'Lift (Lt.1-10)', '#2a1f36');
      this.addMapLabel(10 * TILE_SIZE, 15 * TILE_SIZE - 2, '↓ Desa', '#2a1f36');
      // Warm cave torch glows flanking ladder & entrance
      for (const [tx, ty] of [[8, 2], [12, 2], [8, 13], [11, 13]] as [number, number][]) {
        this.addAmbientGlow(tx * TILE_SIZE + 8, ty * TILE_SIZE + 6, 30, 0xffa63d);
      }
    } else if (mapId === 'beach') {
      this.addMapLabel(13 * TILE_SIZE + 8, 1 * TILE_SIZE + 4, '↑ Kebun Kita', '#1f4430');
      this.addMapLabel(6 * TILE_SIZE, 7 * TILE_SIZE - 3, '🧺 Piknik 💕', '#78264c');
      this.addMapLabel(9 * TILE_SIZE, 7 * TILE_SIZE - 3, '🔥 Api Unggun', '#612512');
      this.addMapLabel(13 * TILE_SIZE + 8, 10 * TILE_SIZE - 2, '🎣 Dermaga Laut', '#164561');
      this.addMapLabel(
        20 * TILE_SIZE,
        12 * TILE_SIZE + 2,
        world?.boatRepaired ? '⛵ Pulau Kenangan' : '🔧 Perahu Rusak',
        '#174764'
      );
      // Cute bobbing wooden sailboat right by the east pier!
      const boatHull = this.add.rectangle(20 * TILE_SIZE, 14 * TILE_SIZE + 4, 24, 9, 0x8b5a2b).setStrokeStyle(1, 0x3b2210).setDepth(300);
      const boatSail = this.add.triangle(20 * TILE_SIZE + 1, 13 * TILE_SIZE + 10, 0, 10, 6, 0, 12, 10, world?.boatRepaired ? 0xfff8e7 : 0xbca993).setDepth(301);
      this.mapContainer.add([boatHull, boatSail]);
      this.addAmbientGlow(9 * TILE_SIZE, 8 * TILE_SIZE, 34, 0xff8c38);
    } else if (mapId === 'forest') {
      this.addMapLabel(13 * TILE_SIZE, 19 * TILE_SIZE + 4, '↓ Kebun Kita', '#1f4430');
      this.addMapLabel(7 * TILE_SIZE + 8, 4 * TILE_SIZE - 4, '✨ Kolam Dewi Panen', '#185947');
      this.addAmbientGlow(7 * TILE_SIZE + 8, 5 * TILE_SIZE, 34, 0x6ee7b7);
      this.addMapLabel(19 * TILE_SIZE + 8, 5 * TILE_SIZE - 3, '♨️ Kolam Air Panas', '#175469');
      this.addMapLabel(6 * TILE_SIZE, 13 * TILE_SIZE - 3, '🧺 Piknik Hutan 💕', '#78264c');
      // Soft soothing teal glow over the Onsen hot spring
      this.addAmbientGlow(19 * TILE_SIZE + 8, 7 * TILE_SIZE, 38, 0x72e6ff);
      for (let i = 0; i < 14; i++) {
        const bx = (3 + Math.random() * (def.width - 6)) * TILE_SIZE;
        const by = (3 + Math.random() * (def.height - 6)) * TILE_SIZE;
        const r = this.add.rectangle(bx, by, 2, 2, 0xc7ff9e, 0).setDepth(9400);
        this.fireflies.push({ gfx: r, bx, by, ph: Math.random() * 6.28 });
      }
    } else if (mapId === 'greenhouse') {
      this.addMapLabel(7 * TILE_SIZE + 12, 2 * TILE_SIZE - 4, '🌿 Rumah Kaca (Segala Musim)', '#1b4f34');
      this.addMapLabel(2 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, '💧 Bak Air', '#184b6e');
      this.addMapLabel(7 * TILE_SIZE, 11 * TILE_SIZE + 4, '↓ Kebun Kita', '#1f4430');
      this.addAmbientGlow(7 * TILE_SIZE, 5 * TILE_SIZE + 8, 56, 0xfff3b0);
    } else if (mapId === 'island') {
      this.addMapLabel(2 * TILE_SIZE + 8, 9 * TILE_SIZE + 6, '⛵ Pantai Selatan', '#164561');
      this.addMapLabel(11 * TILE_SIZE, 7 * TILE_SIZE + 10, '🏝️ Kebun Tropis', '#1b5438');
      this.addMapLabel(6 * TILE_SIZE + 8, 6 * TILE_SIZE + 8, '💧 Mata Air', '#155470');
      this.addMapLabel(
        20 * TILE_SIZE + 8,
        5 * TILE_SIZE - 4,
        world?.story?.epilogueUnlocked ? '✨ Mercusuar Menyala!' : '🌅 Mercusuar Sunset',
        world?.story?.epilogueUnlocked ? '#9a4e08' : '#7a2e14'
      );
      // Return sailboat moored at west pier
      const boatHull = this.add.rectangle(1 * TILE_SIZE + 10, 12 * TILE_SIZE + 2, 22, 9, 0x8b5a2b).setStrokeStyle(1, 0x3b2210).setDepth(300);
      const boatSail = this.add.triangle(1 * TILE_SIZE + 11, 11 * TILE_SIZE + 8, 0, 10, 6, 0, 12, 10, 0xfff8e7).setDepth(301);
      this.mapContainer.add([boatHull, boatSail]);
      // Golden Sunset Lighthouse ambient glow (radiant beacon once Epilogue unlocked!)
      this.addAmbientGlow(
        20 * TILE_SIZE + 8,
        7 * TILE_SIZE,
        world?.story?.epilogueUnlocked ? 86 : 48,
        world?.story?.epilogueUnlocked ? 0xffe066 : 0xffb347
      );
      for (let i = 0; i < 16; i++) {
        const bx = (4 + Math.random() * (def.width - 8)) * TILE_SIZE;
        const by = (4 + Math.random() * (def.height - 8)) * TILE_SIZE;
        const r = this.add.rectangle(bx, by, 2, 2, 0xffe484, 0).setDepth(9400);
        this.fireflies.push({ gfx: r, bx, by, ph: Math.random() * 6.28 });
      }
    }

    // Spawn following pet on outdoor maps (village, beach, forest, island) if enabled!
    if (mapId !== 'farm' && mapId !== 'mine' && mapId !== 'house' && mapId !== 'greenhouse' && local?.petFollowing) {
      spawnMainPet(local.x - 14, local.y + 8);
    }

    // Spawn villagers scheduled on this map (village, beach, or forest!)
    this.syncVillagersForCurrentMap(true);

    const bgColor =
      mapId === 'house'
        ? '#231814'
        : mapId === 'mine'
          ? '#18141e'
          : mapId === 'beach' || mapId === 'island'
            ? '#2489b5'
            : mapId === 'forest'
              ? '#24472c'
              : mapId === 'greenhouse'
                ? '#224531'
                : '#3a6636';
    this.cameras.main.setBackgroundColor(bgColor);
    this.applyCameraBounds();
    this.lastSyncedWorldRef = null;
    this.syncWorldVisuals();
  }

  private clearDynamicFarmVisuals() {
    for (const pv of this.plotVisuals.values()) {
      pv.ripeBounce?.stop();
      pv.soil.destroy();
      pv.fert?.destroy();
      pv.crop?.destroy();
    }
    this.plotVisuals.clear();
    for (const ov of this.obstacleVisuals.values()) {
      ov.obj.destroy();
    }
    this.obstacleVisuals.clear();
    for (const plv of this.placedVisuals.values()) {
      plv.sprite.destroy();
      plv.glow?.destroy();
      plv.glowInner?.destroy();
      plv.badge?.destroy();
    }
    this.placedVisuals.clear();
    for (const ft of this.fruitTreeVisuals.values()) {
      ft.tween?.stop();
      ft.container.destroy();
    }
    this.fruitTreeVisuals.clear();
    for (const av of this.animalVisuals.values()) {
      av.sprite.destroy();
      av.shadow.destroy();
      av.label.destroy();
      av.badge.destroy();
    }
    this.animalVisuals.clear();
    for (const mv of this.mineNodeVisuals.values()) {
      mv.tween?.stop();
      mv.sprite.destroy();
      mv.glow?.destroy();
    }
    this.mineNodeVisuals.clear();
    for (const mon of this.monsterVisuals.values()) {
      mon.sprite.destroy();
      mon.shadow.destroy();
      mon.aura?.destroy();
      mon.hpBg.destroy();
      mon.hpFill.destroy();
    }
    this.monsterVisuals.clear();
    if (this.mineStairContainer) {
      this.mineStairContainer.destroy();
      this.mineStairContainer = null;
      this.mineStairVisualKey = '';
    }
    if (this.mineChestVisual) {
      this.mineChestVisual.tween?.stop();
      this.mineChestVisual.sprite.destroy();
      this.mineChestVisual.glow?.destroy();
      this.mineChestVisual = null;
    }
    for (const bv of this.beachForageVisuals.values()) {
      bv.tween?.stop();
      bv.sprite.destroy();
    }
    this.beachForageVisuals.clear();
    for (const fn of this.forestNodeVisuals.values()) {
      fn.sprite.destroy();
    }
    this.forestNodeVisuals.clear();
    for (const ff of this.forestForageVisuals.values()) {
      ff.tween?.stop();
      ff.sprite.destroy();
    }
    this.forestForageVisuals.clear();
    for (const iv of this.islandForageVisuals.values()) {
      iv.tween?.stop();
      iv.sprite.destroy();
    }
    this.islandForageVisuals.clear();
    for (const af of this.artifactVisuals.values()) {
      af.tween?.stop();
      af.sprite.destroy();
      af.glow?.destroy();
    }
    this.artifactVisuals.clear();
    for (const fv of this.furnitureVisuals.values()) {
      fv.sprite.destroy();
      fv.glow?.destroy();
    }
    this.furnitureVisuals.clear();
    for (const ag of this.ambientGlows) {
      ag.outer.destroy();
      ag.inner.destroy();
    }
    this.ambientGlows = [];
    if (this.horseVisual) {
      this.horseVisual.sprite.destroy();
      this.horseVisual.shadow.destroy();
      this.horseVisual.label.destroy();
      this.horseVisual = null;
    }
    for (const sh of this.spriteHelperVisuals.values()) {
      sh.sprite.destroy();
      sh.shadow.destroy();
      sh.label.destroy();
    }
    this.spriteHelperVisuals.clear();
  }

  private syncPlotsMap(plotsMap: Record<string, import('./types').PlotState>) {
    for (const [k, pv] of this.plotVisuals.entries()) {
      if (!plotsMap[k]) {
        pv.ripeBounce?.stop();
        pv.soil.destroy();
        pv.fert?.destroy();
        pv.crop?.destroy();
        this.plotVisuals.delete(k);
      }
    }
    for (const [k, pl] of Object.entries(plotsMap)) {
      const [tx, ty] = k.split(',').map(Number);
      const cx = tx * TILE_SIZE + 8;
      const cy = ty * TILE_SIZE + 8;
      const tex = pl.watered ? 'soil_wet' : 'soil_dry';
      let pv = this.plotVisuals.get(k);
      if (!pv) {
        const soil = this.add.image(cx, cy, tex).setDepth(3);
        pv = { soil };
        this.plotVisuals.set(k, pv);
      } else if (pv.soil.texture.key !== tex) {
        pv.soil.setTexture(tex);
      }

      if (pl.fertilized) {
        if (!pv.fert) {
          pv.fert = this.add.circle(cx + 4, cy + 4, 2, 0xffe066, 0.9).setDepth(4);
        }
      } else if (pv.fert) {
        pv.fert.destroy();
        pv.fert = undefined;
      }

      if (pl.cropId) {
        const def = CROP_BY_ID[pl.cropId];
        const frame = (def?.row ?? 0) * 4 + Math.min(3, pl.stage);
        if (!pv.crop) {
          pv.crop = this.add.sprite(cx, cy - 2, 'crops', frame).setDepth(cy + 1);
        } else {
          pv.crop.setFrame(frame);
        }
        if (pl.ripe && !pv.ripeBounce) {
          pv.ripeBounce = this.tweens.add({
            targets: pv.crop,
            y: cy - 4,
            duration: 600,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        } else if (!pl.ripe && pv.ripeBounce) {
          pv.ripeBounce.stop();
          pv.ripeBounce = undefined;
          pv.crop.setY(cy - 2);
        }
      } else if (pv.crop) {
        pv.ripeBounce?.stop();
        pv.ripeBounce = undefined;
        pv.crop.destroy();
        pv.crop = undefined;
      }
    }
  }

  public syncWorldVisuals() {
    if (!this.builtOnce || !this.controller?.world) return;
    const world = this.controller.world;

    // Switch map automatically if local player was teleported, or rebuild on unlock/house upgrade
    const local = this.controller.getLocalPlayer();
    if (local && local.map !== this.currentMap) {
      this.buildMap(local.map);
      return;
    }
    if (
      this.currentMap === 'house' &&
      (world.houseLevel !== this.builtHouseLevel ||
        (world.houseWallStyle || 'warm') !== this.builtHouseWallStyle ||
        (world.houseFloorStyle || 'wood') !== this.builtHouseFloorStyle)
    ) {
      this.buildMap('house');
      return;
    }
    if (
      this.currentMap === 'farm' &&
      (Boolean(world.forestUnlocked) !== this.builtForestUnlocked ||
        Boolean(world.greenhouseUnlocked) !== this.builtGreenhouseUnlocked ||
        Boolean(world.couple?.secondPetAdopted) !== this.builtSecondPetAdopted)
    ) {
      this.buildMap('farm');
      return;
    }
    if (this.currentMap === 'beach' && Boolean(world.boatRepaired) !== this.builtBoatRepaired) {
      this.buildMap('beach');
      return;
    }
    if (
      (this.currentMap === 'village' || this.currentMap === 'beach' || this.currentMap === 'forest' || this.currentMap === 'island') &&
      Boolean(local?.petFollowing) !== this.builtPetFollowing
    ) {
      this.buildMap(this.currentMap);
      return;
    }

    if (this.catSprite && world.couple) {
      if (world.couple.petKind !== this.currentPetKind) {
        this.currentPetKind = world.couple.petKind;
        this.catSprite.setTexture(this.currentPetKind, 0);
        this.catSprite.play(`${this.currentPetKind}_idle`);
      }
      this.catLabel?.setText(world.couple.petName || 'Miko');
    }

    // Sync farm plots, fruit trees, obstacles, placed craftables, selectable pet & livestock animals
    if (this.currentMap === 'farm') {
      this.syncPlotsMap(world.plots || {});

      // Obstacles
      for (const [k, ov] of this.obstacleVisuals.entries()) {
        const cur = world.obstacles[k];
        if (!cur || cur.kind !== ov.kind) {
          ov.obj.destroy();
          this.obstacleVisuals.delete(k);
        }
      }
      for (const [k, obs] of Object.entries(world.obstacles)) {
        if (this.obstacleVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        let obj: Phaser.GameObjects.GameObject;
        if (obs.kind === 'tree') {
          const cont = this.add.container(cx, cy).setDepth(cy + 4);
          cont.add(this.add.image(-8, -16, 'nature', 198).setOrigin(0, 0));
          cont.add(this.add.image(8, -16, 'nature', 199).setOrigin(0, 0));
          cont.add(this.add.image(-8, 0, 'nature', 222).setOrigin(0, 0));
          cont.add(this.add.image(8, 0, 'nature', 223).setOrigin(0, 0));
          cont.list.forEach((child) => {
            const img = child as Phaser.GameObjects.Image;
            img.x -= 8;
            img.y -= 8;
          });
          obj = cont;
        } else if (obs.kind === 'stump') {
          obj = this.add.image(cx, cy, 'nature', 196).setDepth(cy);
        } else if (obs.kind === 'rock') {
          obj = this.add.image(cx, cy, 'nature', 296).setDepth(cy);
        } else {
          obj = this.add.image(cx, cy, 'nature', 243).setDepth(cy - 2);
        }
        this.obstacleVisuals.set(k, { obj, kind: obs.kind });
      }

      // Fruit Trees (Apple, Orange, Peach, Mango)
      const ftMap = world.fruitTrees || {};
      for (const [k, ftv] of this.fruitTreeVisuals.entries()) {
        const cur = ftMap[k];
        if (!cur || cur.stage !== ftv.stage || cur.kind !== ftv.kind || cur.fruitReady !== ftv.fruitReady) {
          ftv.tween?.stop();
          ftv.container.destroy();
          this.fruitTreeVisuals.delete(k);
        }
      }
      for (const [k, tree] of Object.entries(ftMap)) {
        if (this.fruitTreeVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const cont = this.add.container(cx, cy).setDepth(cy + 4);
        const fruitDots: Phaser.GameObjects.Arc[] = [];
        let tween: Phaser.Tweens.Tween | undefined;
        const tdef = FRUIT_TREES[tree.kind];
        const fruitCol = Phaser.Display.Color.HexStringToColor(tdef?.color || '#f43f5e').color;

        if (tree.stage === 0) {
          const sapTex = `item_sapling_${tree.kind}`;
          cont.add(this.add.image(0, -2, this.textures.exists(sapTex) ? sapTex : 'item_sapling_apple').setScale(0.9));
        } else if (tree.stage < 3) {
          const sc = tree.stage === 1 ? 0.56 : 0.78;
          const parts = [
            this.add.image(-16, -24, 'nature', 198).setOrigin(0, 0),
            this.add.image(0, -24, 'nature', 199).setOrigin(0, 0),
            this.add.image(-16, -8, 'nature', 222).setOrigin(0, 0),
            this.add.image(0, -8, 'nature', 223).setOrigin(0, 0),
          ];
          const inner = this.add.container(0, 4, parts).setScale(sc);
          cont.add(inner);
        } else {
          cont.add(this.add.image(-16, -24, 'nature', 198).setOrigin(0, 0));
          cont.add(this.add.image(0, -24, 'nature', 199).setOrigin(0, 0));
          cont.add(this.add.image(-16, -8, 'nature', 222).setOrigin(0, 0));
          cont.add(this.add.image(0, -8, 'nature', 223).setOrigin(0, 0));
          if (tree.fruitReady) {
            const pts: [number, number][] = [[-6, -15], [5, -13], [-1, -8]];
            for (const [fx, fy] of pts) {
              const dot = this.add.circle(fx, fy, 2.6, fruitCol).setStrokeStyle(0.7, 0xffffff, 0.85);
              cont.add(dot);
              fruitDots.push(dot);
            }
            tween = this.tweens.add({
              targets: fruitDots,
              scale: 1.24,
              duration: 720,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
          }
        }
        this.fruitTreeVisuals.set(k, {
          container: cont,
          fruitDots,
          stage: tree.stage,
          kind: tree.kind,
          fruitReady: tree.fruitReady,
          tween,
        });
      }

      // Placed Objects (Sprinklers, Shared Chests, Fences, Stone Paths, Lanterns, Furnace, Artisan Machines, Bee House & Coffee Maker)
      const placedMap = world.placedObjects || {};
      for (const [k, plv] of this.placedVisuals.entries()) {
        const cur = placedMap[k];
        if (!cur || cur.kind !== plv.kind) {
          plv.sprite.destroy();
          plv.glow?.destroy();
          plv.glowInner?.destroy();
          plv.badge?.destroy();
          this.placedVisuals.delete(k);
        }
      }
      for (const [k, obj] of Object.entries(placedMap)) {
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        let plv = this.placedVisuals.get(k);
        if (!plv) {
          const texKey = `item_${obj.itemId}`;
          const isGround = obj.kind === 'path_stone';
          const sprite = this.add
            .image(cx, cy, this.textures.exists(texKey) ? texKey : 'item_place_chest')
            .setDepth(isGround ? 2 : cy + 2);
          let glow: Phaser.GameObjects.Arc | undefined;
          let glowInner: Phaser.GameObjects.Arc | undefined;
          if (obj.kind === 'lantern' || obj.kind === 'furnace') {
            glow = this.add
              .circle(cx, cy - 2, obj.kind === 'furnace' ? 22 : 26, obj.kind === 'furnace' ? 0xff7b2e : 0xffc857, 0)
              .setDepth(9380)
              .setBlendMode(Phaser.BlendModes.ADD);
            glowInner = this.add.circle(cx, cy - 2, 12, 0xfff0a8, 0).setDepth(9381).setBlendMode(Phaser.BlendModes.ADD);
          }
          plv = { sprite, glow, glowInner, kind: obj.kind };
          this.placedVisuals.set(k, plv);
        }
        // Golden ready-honey dot on Bee Houses!
        if (obj.kind === 'bee_house') {
          const honeyReady = Boolean(world.beeHouses?.[k]?.readyItem);
          if (honeyReady && !plv.badge) {
            plv.badge = this.add
              .circle(cx + 5, cy - 6, 3.1, 0xffd147, 1)
              .setStrokeStyle(1, 0xfffbeb, 0.95)
              .setDepth(cy + 14);
          } else if (!honeyReady && plv.badge) {
            plv.badge.destroy();
            plv.badge = undefined;
          }
        }
      }

      // Roaming Farm Animals (Chicken, Cow, Pig)
      const activeAnimals = new Set((world.animals || []).map((a) => a.id));
      for (const [id, av] of this.animalVisuals.entries()) {
        if (!activeAnimals.has(id)) {
          av.sprite.destroy();
          av.shadow.destroy();
          av.label.destroy();
          av.badge.destroy();
          this.animalVisuals.delete(id);
        }
      }
      for (const ani of world.animals || []) {
        let av = this.animalVisuals.get(ani.id);
        if (!av) {
          const cx = ani.tx * TILE_SIZE + 8;
          const cy = ani.ty * TILE_SIZE + 8;
          const sh = this.add.ellipse(cx, cy + 6, 11, 4, 0x000000, 0.24).setDepth(cy - 1);
          const sp = this.add.sprite(cx, cy, ani.kind, 0).setDepth(cy + 2);
          sp.play(`${ani.kind}_idle`);
          const lb = this.add
            .text(cx, cy - 9, ani.name, {
              fontSize: '6px',
              fontFamily: 'monospace',
              color: '#fff5d6',
              stroke: '#3a2210',
              strokeThickness: 2,
              resolution: 3,
            })
            .setOrigin(0.5, 1)
            .setDepth(8600);
          const badge = this.add
            .text(cx, cy - 16, '', {
              fontSize: '9px',
              fontFamily: 'sans-serif',
              resolution: 3,
            })
            .setOrigin(0.5, 1)
            .setDepth(8800)
            .setVisible(false);
          av = {
            id: ani.id,
            kind: ani.kind,
            sprite: sp,
            shadow: sh,
            label: lb,
            badge,
            targetX: cx,
            targetY: cy,
            nextMove: 0,
          };
          this.animalVisuals.set(ani.id, av);
        }
        av.label.setText(ani.isChampion ? `🏆 ${ani.name}` : ani.name);
        av.sprite.setScale(ani.isAdult === false ? 0.78 : 1);
        const prodEmoji = ani.kind === 'chicken' ? '🥚' : ani.kind === 'cow' ? '🥛' : ani.kind === 'sheep' ? '🧶' : '🍄';
        if (ani.productReady && ani.isAdult !== false) {
          av.badge.setText(prodEmoji).setVisible(true);
        } else {
          av.badge.setVisible(false);
        }
      }

      // 🧚 Render Active Hired Harvest Sprites strolling around the Farm!
      const spriteDefs: { id: 'biru' | 'hijau' | 'merah'; tex: string; tag: string; bx: number; by: number; phase: number }[] = [
        { id: 'biru', tex: 'char_SpriteBlue', tag: '💧 Biru', bx: 10 * TILE_SIZE + 8, by: 14 * TILE_SIZE + 8, phase: 0 },
        { id: 'hijau', tex: 'char_SpriteGreen', tag: '🌾 Hijau', bx: 13 * TILE_SIZE + 8, by: 15 * TILE_SIZE + 8, phase: 2.1 },
        { id: 'merah', tex: 'char_SpriteRed', tag: '🐄 Merah', bx: 22 * TILE_SIZE + 8, by: 8 * TILE_SIZE + 8, phase: 4.2 },
      ];
      for (const sd of spriteDefs) {
        const spState = world.sprites?.[sd.id];
        const activeOnDuty = Boolean(spState && spState.contractDays > 0);
        const existing = this.spriteHelperVisuals.get(sd.id);
        if (activeOnDuty && !existing) {
          const sh = this.add.ellipse(sd.bx, sd.by + 5, 9, 3.5, 0x000000, 0.22).setDepth(sd.by - 1);
          const sp = this.add.sprite(sd.bx, sd.by, sd.tex, 0).setScale(0.84).setDepth(sd.by + 3);
          const lb = this.add
            .text(sd.bx, sd.by - 10, sd.tag, {
              fontSize: '6px',
              fontFamily: 'monospace',
              color: '#d6ffea',
              stroke: '#163828',
              strokeThickness: 2,
              resolution: 3,
            })
            .setOrigin(0.5, 1)
            .setDepth(8650);
          this.spriteHelperVisuals.set(sd.id, { sprite: sp, shadow: sh, label: lb, baseX: sd.bx, baseY: sd.by, phase: sd.phase });
        } else if (!activeOnDuty && existing) {
          existing.sprite.destroy();
          existing.shadow.destroy();
          existing.label.destroy();
          this.spriteHelperVisuals.delete(sd.id);
        }
      }
    }

    // 🐎 Render Personal Horse on its current outdoor map when nobody is riding!
    const someoneRiding = Object.values(world.players || {}).some((p) => p.ridingHorse);
    const showHorseHere =
      Boolean(world.horse?.owned) &&
      !someoneRiding &&
      (world.horse.map || 'farm') === this.currentMap &&
      this.currentMap !== 'house' &&
      this.currentMap !== 'mine' &&
      this.currentMap !== 'greenhouse';
    if (showHorseHere && world.horse) {
      const hx = world.horse.tx * TILE_SIZE + 8;
      const hy = world.horse.ty * TILE_SIZE + 8;
      if (!this.horseVisual) {
        const sh = this.add.ellipse(hx, hy + 6, 13, 5, 0x000000, 0.26).setDepth(hy - 1);
        const sp = this.add.sprite(hx, hy, 'horse', 0).setDepth(hy + 2);
        sp.play('horse_idle');
        const lb = this.add
          .text(hx, hy - 11, `🐎 ${world.horse.name}`, {
            fontSize: '6px',
            fontFamily: 'monospace',
            color: '#ffe8b5',
            stroke: '#3a2210',
            strokeThickness: 2,
            resolution: 3,
          })
          .setOrigin(0.5, 1)
          .setDepth(8650);
        this.horseVisual = { sprite: sp, shadow: sh, label: lb };
      }
      const sc = world.horse.isAdult ? 1.14 : 0.85;
      this.horseVisual.sprite.setPosition(hx, hy).setScale(sc).setDepth(hy + 2);
      this.horseVisual.shadow.setPosition(hx, hy + 6).setDepth(hy - 1);
      this.horseVisual.label.setPosition(hx, hy - 11).setText(`🐎 ${world.horse.name}${world.horse.isAdult ? '' : ' (Poni)'}`);
    } else if (this.horseVisual) {
      this.horseVisual.sprite.destroy();
      this.horseVisual.shadow.destroy();
      this.horseVisual.label.destroy();
      this.horseVisual = null;
    }

    // Sync Greenhouse all-season plots
    if (this.currentMap === 'greenhouse') {
      this.syncPlotsMap(world.greenhousePlots || {});
    }

    // Sync Gua Tambang mine nodes, revealed staircase, treasure chest & live monsters!
    if (this.currentMap === 'mine') {
      const nodes = world.mineNodes || {};
      for (const [k, mv] of this.mineNodeVisuals.entries()) {
        const cur = nodes[k];
        const tag = cur ? `${cur.kind}_${cur.gemId || ''}` : '';
        if (!cur || tag !== mv.tag) {
          mv.tween?.stop();
          mv.sprite.destroy();
          mv.glow?.destroy();
          this.mineNodeVisuals.delete(k);
        }
      }
      for (const [k, node] of Object.entries(nodes)) {
        if (this.mineNodeVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const tag = `${node.kind}_${node.gemId || ''}`;
        let sprite: Phaser.GameObjects.Image;
        let glow: Phaser.GameObjects.Arc | undefined;
        let tween: Phaser.Tweens.Tween | undefined;
        if (node.kind === 'rock') {
          sprite = this.add.image(cx, cy, 'nature', 296).setDepth(cy + 1);
        } else {
          const itemKey =
            node.kind === 'copper'
              ? 'item_ore_copper'
              : node.kind === 'iron'
                ? 'item_ore_iron'
                : node.kind === 'gold'
                  ? 'item_ore_gold'
                  : node.kind === 'iridium'
                    ? 'item_ore_iridium'
                    : `item_${node.gemId || 'gem_topaz'}`;
          sprite = this.add.image(cx, cy, this.textures.exists(itemKey) ? itemKey : 'item_stone').setDepth(cy + 2).setScale(1.02);
          if (node.kind === 'gem' || node.kind === 'gold' || node.kind === 'iridium') {
            const gCol = node.kind === 'gold' ? 0xffd24c : node.kind === 'iridium' ? 0xb45eff : 0xc299ff;
            glow = this.add.circle(cx, cy, 10, gCol, 0.25).setDepth(cy).setBlendMode(Phaser.BlendModes.ADD);
            tween = this.tweens.add({
              targets: glow,
              alpha: 0.48,
              scale: 1.24,
              duration: 900,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
          }
        }
        this.mineNodeVisuals.set(k, { sprite, glow, tween, tag });
      }

      // Revealed Hidden Staircase
      const stairKey = world.mineStairRevealed && world.mineStairKey ? `${world.mineFloor}:${world.mineStairKey}` : '';
      if (stairKey !== this.mineStairVisualKey) {
        if (this.mineStairContainer) {
          this.mineStairContainer.destroy();
          this.mineStairContainer = null;
        }
        this.mineStairVisualKey = stairKey;
        if (world.mineStairRevealed && world.mineStairKey) {
          const [stx, sty] = world.mineStairKey.split(',').map(Number);
          const scx = stx * TILE_SIZE + 8;
          const scy = sty * TILE_SIZE + 8;
          const cont = this.add.container(scx, scy).setDepth(12);
          const hole = this.add.rectangle(0, 0, 14, 14, 0x0c0912, 0.96).setStrokeStyle(1.4, 0xffd166, 0.95);
          const r1 = this.add.rectangle(0, -3, 10, 1.5, 0xc89b62);
          const r2 = this.add.rectangle(0, 0, 10, 1.5, 0xc89b62);
          const r3 = this.add.rectangle(0, 3, 10, 1.5, 0xc89b62);
          const lbl = this.add
            .text(0, -9, '🪜 Turun', {
              fontSize: '6px',
              fontFamily: 'monospace',
              color: '#ffe57f',
              stroke: '#1b1124',
              strokeThickness: 2,
              resolution: 3,
            })
            .setOrigin(0.5, 1);
          cont.add([hole, r1, r2, r3, lbl]);
          this.mineStairContainer = cont;
        }
      }

      // Floor 5 & Floor 10 Treasure Chest
      const showChest =
        (world.mineFloor === 5 || world.mineFloor === 10) &&
        !(world.mineChestClaimedFloors || []).includes(world.mineFloor);
      if (showChest && (!this.mineChestVisual || this.mineChestVisual.tag !== `f${world.mineFloor}`)) {
        if (this.mineChestVisual) {
          this.mineChestVisual.tween?.stop();
          this.mineChestVisual.sprite.destroy();
          this.mineChestVisual.glow?.destroy();
        }
        const ccx = 10 * TILE_SIZE + 8;
        const ccy = 5 * TILE_SIZE + 8;
        const glow = this.add.circle(ccx, ccy, 13, 0xffd84d, 0.3).setDepth(ccy - 1).setBlendMode(Phaser.BlendModes.ADD);
        const sprite = this.add.image(ccx, ccy, 'treasure_chest_icon').setDepth(ccy + 3).setScale(1.06);
        const tween = this.tweens.add({
          targets: [glow, sprite],
          y: ccy - 1.5,
          duration: 780,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.mineChestVisual = { sprite, glow, tween, tag: `f${world.mineFloor}` };
      } else if (!showChest && this.mineChestVisual) {
        this.mineChestVisual.tween?.stop();
        this.mineChestVisual.sprite.destroy();
        this.mineChestVisual.glow?.destroy();
        this.mineChestVisual = null;
      }

      // Sync Mine Monsters (including Floor 5 & Floor 10 Co-op Bosses!)
      const monsters = world.mineMonsters || [];
      const activeMonIds = new Set(monsters.map((m) => m.id));
      for (const [id, mv] of this.monsterVisuals.entries()) {
        if (!activeMonIds.has(id)) {
          mv.sprite.destroy();
          mv.shadow.destroy();
          mv.aura?.destroy();
          mv.hpBg.destroy();
          mv.hpFill.destroy();
          this.monsterVisuals.delete(id);
        }
      }
      for (const m of monsters) {
        let mv = this.monsterVisuals.get(m.id);
        const mdef = MONSTER_DEFS[m.kind];
        const skey = mdef?.sprite || 'Slime';
        const isBoss = Boolean(mdef?.isBoss);
        const monScale = mdef?.scale || 1;
        if (!mv) {
          const sh = this.add
            .ellipse(m.x, m.y + (isBoss ? 12 : 6), isBoss ? 22 : 10, isBoss ? 8 : 4, 0x000000, isBoss ? 0.36 : 0.28)
            .setDepth(m.y - 1);
          let aura: Phaser.GameObjects.Arc | undefined;
          if (isBoss) {
            const auraCol = m.kind === 'flam_boss' ? 0xff4d2e : 0x8b5cf6;
            aura = this.add
              .circle(m.x, m.y + 2, 18, auraCol, 0.24)
              .setStrokeStyle(1.4, 0xffd166, 0.78)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(m.y);
          }
          const sp = this.add.sprite(m.x, m.y, `mon_${skey}`, 0).setScale(monScale).setDepth(m.y + 3);
          sp.play(`mon_walk_${skey}_down`, true);
          const barW = isBoss ? 26 : 14;
          const barOffY = isBoss ? 18 : 10;
          const hpBg = this.add
            .rectangle(m.x, m.y - barOffY, barW, isBoss ? 3.4 : 2.6, 0x1a0e1a, 0.9)
            .setDepth(8750)
            .setVisible(isBoss);
          const hpFill = this.add
            .rectangle(m.x - (barW - 2) / 2, m.y - barOffY, barW - 2, isBoss ? 2.2 : 1.6, isBoss ? 0xf59e0b : 0xef4444, 1)
            .setOrigin(0, 0.5)
            .setDepth(8751)
            .setVisible(isBoss);
          mv = {
            id: m.id,
            kind: m.kind,
            spriteKey: skey,
            sprite: sp,
            shadow: sh,
            aura,
            hpBg,
            hpFill,
            isBoss,
            dir: 'down',
            patrolX: m.x,
            patrolY: m.y,
            nextPatrol: 0,
            lastHp: m.hp,
            hitFlashUntil: 0,
          };
          this.monsterVisuals.set(m.id, mv);
        }
        if (m.hp < mv.lastHp) {
          mv.hitFlashUntil = this.time.now + 180;
          mv.sprite.setPosition(m.x, m.y);
        }
        mv.lastHp = m.hp;
        const pct = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
        const showBar = isBoss || m.hp < m.maxHp;
        mv.hpBg.setVisible(showBar);
        mv.hpFill.setVisible(showBar).setScale(pct, 1);
      }
    }

    // Sync Pantai Selatan daily beach foraging
    if (this.currentMap === 'beach') {
      const fMap = world.beachForage || {};
      for (const [k, bv] of this.beachForageVisuals.entries()) {
        if (!fMap[k] || fMap[k].itemId !== bv.tag) {
          bv.tween?.stop();
          bv.sprite.destroy();
          this.beachForageVisuals.delete(k);
        }
      }
      for (const [k, item] of Object.entries(fMap)) {
        if (this.beachForageVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const tex = `item_${item.itemId}`;
        const sprite = this.add.image(cx, cy, this.textures.exists(tex) ? tex : 'item_shell_pearl').setDepth(cy + 1).setScale(0.92);
        const tween = this.tweens.add({
          targets: sprite,
          y: cy - 1.5,
          duration: 1100,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.beachForageVisuals.set(k, { sprite, tween, tag: item.itemId });
      }
    }

    // Sync Hutan Rahasia Hardwood Stumps & Wild Mushrooms/Berries
    if (this.currentMap === 'forest') {
      const fnMap = world.forestNodes || {};
      for (const [k, fnv] of this.forestNodeVisuals.entries()) {
        if (!fnMap[k]) {
          fnv.sprite.destroy();
          this.forestNodeVisuals.delete(k);
        }
      }
      for (const k of Object.keys(fnMap)) {
        if (this.forestNodeVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const sprite = this.add.image(cx, cy, 'nature', 196).setDepth(cy + 1).setTint(0xb87a4e).setScale(1.14);
        this.forestNodeVisuals.set(k, { sprite, tag: 'hardwood_stump' });
      }

      const ffMap = world.forestForage || {};
      for (const [k, ffv] of this.forestForageVisuals.entries()) {
        if (!ffMap[k] || ffMap[k].itemId !== ffv.tag) {
          ffv.tween?.stop();
          ffv.sprite.destroy();
          this.forestForageVisuals.delete(k);
        }
      }
      for (const [k, item] of Object.entries(ffMap)) {
        if (this.forestForageVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const tex = `item_${item.itemId}`;
        const sprite = this.add.image(cx, cy, this.textures.exists(tex) ? tex : 'item_mushroom_red').setDepth(cy + 1).setScale(0.95);
        const tween = this.tweens.add({
          targets: sprite,
          y: cy - 1.5,
          duration: 1150,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.forestForageVisuals.set(k, { sprite, tween, tag: item.itemId });
      }
    }

    // Sync Pulau Kenangan (Tropical all-season farm plots + tropical foraging!)
    if (this.currentMap === 'island') {
      this.syncPlotsMap(world.islandPlots || {});
      const ifMap = world.islandForage || {};
      for (const [k, iv] of this.islandForageVisuals.entries()) {
        if (!ifMap[k] || ifMap[k].itemId !== iv.tag) {
          iv.tween?.stop();
          iv.sprite.destroy();
          this.islandForageVisuals.delete(k);
        }
      }
      for (const [k, item] of Object.entries(ifMap)) {
        if (this.islandForageVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const tex = `item_${item.itemId}`;
        const sprite = this.add.image(cx, cy, this.textures.exists(tex) ? tex : 'item_fruit_coconut').setDepth(cy + 1).setScale(0.94);
        const tween = this.tweens.add({
          targets: sprite,
          y: cy - 1.5,
          duration: 1120,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.islandForageVisuals.set(k, { sprite, tween, tag: item.itemId });
      }
    }

    // Sync Sparkling Artifact Dig Spots on farm / beach / forest / island!
    const prefix = `${this.currentMap}:`;
    const artSpots = world.artifactSpots || {};
    for (const [k, av] of this.artifactVisuals.entries()) {
      if (!k.startsWith(prefix) || !artSpots[k]) {
        av.tween?.stop();
        av.sprite.destroy();
        av.glow?.destroy();
        this.artifactVisuals.delete(k);
      }
    }
    for (const [k, artId] of Object.entries(artSpots)) {
      if (!k.startsWith(prefix) || this.artifactVisuals.has(k)) continue;
      const [tx, ty] = k.slice(prefix.length).split(',').map(Number);
      const cx = tx * TILE_SIZE + 8;
      const cy = ty * TILE_SIZE + 8;
      const glow = this.add.circle(cx, cy, 8, 0xffe066, 0.25).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
      const sprite = this.add.image(cx, cy, 'artifact_glint').setDepth(5).setScale(0.96);
      const tween = this.tweens.add({
        targets: [sprite, glow],
        alpha: { from: 0.55, to: 1 },
        scale: { from: 0.85, to: 1.15 },
        duration: 780,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.artifactVisuals.set(k, { sprite, glow, tween, tag: artId });
    }

    // Sync House interior Furniture
    if (this.currentMap === 'house') {
      const furnMap = world.houseFurniture || {};
      for (const [k, fv] of this.furnitureVisuals.entries()) {
        if (!furnMap[k] || furnMap[k].itemId !== fv.tag) {
          fv.sprite.destroy();
          fv.glow?.destroy();
          this.furnitureVisuals.delete(k);
        }
      }
      for (const [k, furn] of Object.entries(furnMap)) {
        if (this.furnitureVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const walkable = isFurnitureWalkable(furn.itemId);
        const tex = `item_${furn.itemId}`;
        const sprite = this.add
          .image(cx, cy, this.textures.exists(tex) ? tex : 'item_furn_plant')
          .setDepth(walkable ? 2 : cy + 2)
          .setScale(walkable ? 1.12 : 1);
        let glow: Phaser.GameObjects.Arc | undefined;
        if (furn.itemId === 'furn_lamp') {
          glow = this.add.circle(cx, cy - 2, 22, 0xffd175, 0.2).setDepth(9380).setBlendMode(Phaser.BlendModes.ADD);
        }
        this.furnitureVisuals.set(k, { sprite, glow, tag: furn.itemId });
      }
    }

    // Sync players
    const activeIds = new Set(Object.keys(world.players));
    for (const [id, av] of this.actors.entries()) {
      if (!activeIds.has(id)) {
        av.sprite.destroy();
        av.mountSprite.destroy();
        av.shadow.destroy();
        av.label.destroy();
        av.heldSprite.destroy();
        av.emote?.destroy();
        av.chatText?.destroy();
        this.actors.delete(id);
      }
    }

    for (const p of Object.values(world.players)) {
      this.syncActor(p);
    }

    // Camera follow local player
    if (local) {
      const localActor = this.actors.get(local.id);
      if (localActor) {
        this.cameras.main.startFollow(localActor.sprite, true, 0.16, 0.16);
      }
    }
  }

  private syncActor(p: PlayerProfile) {
    let av = this.actors.get(p.id);
    const sameMap = p.map === this.currentMap;
    const isLocal = p.id === this.controller.localPlayerId;

    if (!av) {
      const sh = this.add.ellipse(p.x, p.y + 6, 10, 4, 0x000000, 0.25);
      const mount = this.add.sprite(p.x, p.y + 7, 'horse', 0).setScale(1.4).setVisible(false);
      mount.play('horse_idle');
      const sp = this.add.sprite(p.x, p.y, `char_${p.avatar}`, IDLE_FRAME[p.dir]);
      const held = this.add.image(p.x, p.y, 'item_hoe').setVisible(false).setScale(0.78);
      const lb = this.add
        .text(p.x, p.y - 11, p.name, {
          fontSize: '7px',
          fontFamily: 'monospace',
          color: isLocal ? '#ffffff' : '#ffb8d8',
          stroke: '#251520',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(8700);
      av = {
        sprite: sp,
        mountSprite: mount,
        shadow: sh,
        label: lb,
        heldSprite: held,
        heldItemId: null,
        avatar: p.avatar,
        targetX: p.x,
        targetY: p.y,
        dir: p.dir,
        moving: p.moving,
        ridingHorse: Boolean(p.ridingHorse),
        actionUntil: 0,
        swinging: false,
      };
      this.actors.set(p.id, av);
    }

    if (av.avatar !== p.avatar) {
      av.avatar = p.avatar;
      av.sprite.setTexture(`char_${p.avatar}`, IDLE_FRAME[p.dir]);
    }
    av.ridingHorse = Boolean(p.ridingHorse);
    const nextItemId = p.inventory[p.selectedSlot]?.itemId || null;
    if (av.heldItemId !== nextItemId) {
      av.heldItemId = nextItemId;
      if (nextItemId && this.textures.exists(`item_${nextItemId}`)) {
        av.heldSprite.setTexture(`item_${nextItemId}`);
      }
    }
    av.label.setText(p.inBed ? `${p.name} 💤` : p.ridingHorse ? `🐎 ${p.name}` : p.name);
    av.sprite.setVisible(sameMap);
    av.mountSprite.setVisible(sameMap && Boolean(p.ridingHorse));
    av.shadow.setVisible(sameMap);
    av.label.setVisible(sameMap);
    av.heldSprite.setVisible(sameMap && Boolean(av.heldItemId) && !av.swinging && !p.inBed);
    if (av.emote) av.emote.setVisible(sameMap);
    if (av.chatText) av.chatText.setVisible(sameMap);

    if (isLocal) {
      // Snap local sprite if teleported far (e.g. sleep/day advance or portal)
      if (Math.hypot(av.sprite.x - p.x, av.sprite.y - p.y) > TILE_SIZE * 2) {
        av.sprite.setPosition(p.x, p.y);
      }
      av.targetX = p.x;
      av.targetY = p.y;
    } else {
      if (Math.hypot(av.sprite.x - p.x, av.sprite.y - p.y) > TILE_SIZE * 4) {
        av.sprite.setPosition(p.x, p.y);
      }
      av.targetX = p.x;
      av.targetY = p.y;
      av.dir = p.dir;
      av.moving = p.moving;
    }
  }

  public playToolSwing(playerId: string, itemId: string, dir: Direction, tx: number, ty: number) {
    const av = this.actors.get(playerId);
    if (!av || !av.sprite.visible) return;
    if (!this.textures.exists(`item_${itemId}`)) return;

    av.actionUntil = this.time.now + 240;
    av.swinging = true;
    av.heldSprite.setVisible(false);

    const [dx, dy] = DIR_VEC[dir];
    const startX = av.sprite.x + dx * 6;
    const startY = av.sprite.y + dy * 5;
    const targetX = tx * TILE_SIZE + 8;
    const targetY = ty * TILE_SIZE + 8;
    const facingLeft = dir === 'left';

    const tool = this.add
      .image(startX, startY, `item_${itemId}`)
      .setScale(0.92)
      .setFlipX(facingLeft)
      .setDepth(Math.max(av.sprite.y, targetY) + 12);

    const cleanup = () => {
      tool.destroy();
      av.swinging = false;
    };

    if (itemId === 'watering_can') {
      // Tilt watering can over target tile and pour shimmering blue droplets
      const midX = av.sprite.x + dx * 10;
      const midY = av.sprite.y + dy * 8 - 3;
      tool.setPosition(midX, midY);
      this.tweens.add({
        targets: tool,
        angle: facingLeft ? -42 : 42,
        y: midY + 2,
        duration: 240,
        ease: 'Sine.easeInOut',
        onComplete: cleanup,
      });
      for (let i = 0; i < 6; i++) {
        const drop = this.add
          .rectangle(
            midX + (facingLeft ? -5 : 5) + (Math.random() - 0.5) * 4,
            midY + 2,
            2,
            2,
            i % 2 === 0 ? 0x6fd0ff : 0xb8f0ff
          )
          .setDepth(9150);
        this.tweens.add({
          targets: drop,
          x: targetX + (Math.random() - 0.5) * 8,
          y: targetY + 3 + (Math.random() - 0.5) * 4,
          alpha: 0,
          delay: i * 28,
          duration: 210,
          ease: 'Quad.easeIn',
          onComplete: () => drop.destroy(),
        });
      }
      return;
    }

    if (itemId === 'sickle') {
      // Wide crescent sweep across weeds
      const startAng = facingLeft ? 85 : -85;
      const endAng = facingLeft ? -95 : 95;
      tool.setAngle(startAng);
      const slash = this.add.arc(targetX, targetY, 8, 0, 140, false, 0xd9ffbd, 0).setStrokeStyle(2, 0xf4ffe8, 0.85).setDepth(9140);
      slash.setAngle(dir === 'left' ? 120 : dir === 'up' ? -140 : dir === 'down' ? 20 : -50);
      this.tweens.add({
        targets: slash,
        alpha: 0,
        scale: 1.35,
        duration: 210,
        onComplete: () => slash.destroy(),
      });
      this.tweens.add({
        targets: tool,
        x: (startX + targetX) / 2,
        y: (startY + targetY) / 2,
        angle: endAng,
        duration: 200,
        ease: 'Cubic.easeOut',
        onComplete: cleanup,
      });
      return;
    }

    if (itemId === 'fishing_rod') {
      // Smooth forward cast arc + bobber splash ripple on water
      const startAng = facingLeft ? 50 : -50;
      const endAng = facingLeft ? -45 : 45;
      tool.setAngle(startAng);
      this.tweens.add({
        targets: tool,
        angle: endAng,
        duration: 240,
        ease: 'Cubic.easeOut',
        onComplete: cleanup,
      });
      const bobber = this.add.circle(startX, startY - 4, 2.2, 0xff5a5f).setStrokeStyle(1, 0xffffff).setDepth(9160);
      this.tweens.add({
        targets: bobber,
        x: targetX,
        y: targetY,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => {
          const ripple = this.add.circle(targetX, targetY, 3, 0xd9f4ff, 0).setStrokeStyle(1, 0xd9f4ff, 0.9).setDepth(9140);
          this.tweens.add({
            targets: ripple,
            scale: 2.6,
            alpha: 0,
            duration: 420,
            onComplete: () => ripple.destroy(),
          });
          this.time.delayedCall(260, () => bobber.destroy());
        },
      });
      return;
    }

    const def = ITEM_BY_ID[itemId];
    if (def?.category === 'weapon') {
      // Wide sword slash crescent + bright metallic glint!
      const startAng = facingLeft ? 95 : -95;
      const endAng = facingLeft ? -95 : 95;
      tool.setAngle(startAng).setScale(1.06);
      const col = itemId === 'sword_star' ? 0xf5d0fe : itemId === 'sword_steel' ? 0xe0f2fe : 0xffedd5;
      const slash = this.add.arc(targetX, targetY, 11, 0, 155, false, col, 0).setStrokeStyle(2.4, col, 0.92).setDepth(9160);
      slash.setAngle(dir === 'left' ? 120 : dir === 'up' ? -145 : dir === 'down' ? 20 : -55);
      this.tweens.add({
        targets: slash,
        alpha: 0,
        scale: 1.45,
        duration: 210,
        onComplete: () => slash.destroy(),
      });
      this.tweens.add({
        targets: tool,
        x: (startX + targetX) / 2,
        y: (startY + targetY) / 2,
        angle: endAng,
        duration: 180,
        ease: 'Cubic.easeOut',
        onComplete: cleanup,
      });
      return;
    }

    if (itemId === 'bomb') {
      // Lob bomb onto target tile
      this.tweens.add({
        targets: tool,
        x: targetX,
        y: targetY - 2,
        angle: 180,
        scale: 1.05,
        duration: 220,
        ease: 'Quad.easeOut',
        onComplete: cleanup,
      });
      return;
    }

    if (def?.category === 'tool') {
      // Hoe / Axe / Pickaxe overhead chop arc toward target tile
      const windAng = facingLeft ? 55 : -55;
      const hitAng = facingLeft ? -72 : 72;
      tool.setAngle(windAng);
      this.tweens.add({
        targets: tool,
        x: (startX + targetX) / 2,
        y: (startY + targetY) / 2 + 1,
        angle: hitAng,
        duration: 200,
        ease: 'Back.easeIn',
        onComplete: cleanup,
      });
      return;
    }

    // Seeds / crops / food: gentle toss hop toward target tile
    this.tweens.add({
      targets: tool,
      x: targetX,
      y: targetY - 4,
      scale: 0.65,
      alpha: 0.2,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: cleanup,
    });
  }

  public showEmote(playerId: string, emote: EmoteId) {
    const av = this.actors.get(playerId);
    if (!av || !av.sprite.visible) return;
    av.emote?.destroy();
    av.emoteTimer?.remove(false);
    const img = this.add.image(av.sprite.x, av.sprite.y - 20, `emote_${emote}`).setDepth(9200);
    av.emote = img;
    this.tweens.add({
      targets: img,
      y: av.sprite.y - 24,
      duration: 320,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
    });
    av.emoteTimer = this.time.delayedCall(2200, () => {
      img.destroy();
      if (av.emote === img) av.emote = undefined;
    });
  }

  public showChatBubble(playerId: string, text: string) {
    const av = this.actors.get(playerId);
    if (!av || !av.sprite.visible) return;
    av.chatText?.destroy();
    av.chatTimer?.remove(false);
    const short = text.length > 34 ? `${text.slice(0, 33)}…` : text;
    const bubble = this.add
      .text(av.sprite.x, av.sprite.y - 24, short, {
        fontSize: '7px',
        fontFamily: 'sans-serif',
        color: '#2b1b12',
        backgroundColor: '#fff9eb',
        padding: { x: 4, y: 2 },
        resolution: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(9260);
    av.chatText = bubble;
    this.tweens.add({
      targets: bubble,
      scale: { from: 0.7, to: 1 },
      duration: 160,
      ease: 'Back.easeOut',
    });
    av.chatTimer = this.time.delayedCall(4500, () => {
      this.tweens.add({
        targets: bubble,
        alpha: 0,
        duration: 320,
        onComplete: () => {
          bubble.destroy();
          if (av.chatText === bubble) av.chatText = undefined;
        },
      });
    });
  }

  public spawnEffect(effect: NonNullable<ActionResult['effect']>) {
    if (effect.map !== this.currentMap) return;
    const cx = effect.tx * TILE_SIZE + 8;
    const cy = effect.ty * TILE_SIZE + 8;

    if (effect.text) {
      const isDmg = effect.text.includes('-');
      const ft = this.add
        .text(cx, cy - 6, effect.text, {
          fontSize: '8px',
          fontFamily: 'monospace',
          color: effect.text.includes('❤️') ? '#ff708d' : isDmg ? '#ffe066' : '#c7ffd8',
          stroke: '#1e1018',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(9280);
      this.tweens.add({
        targets: ft,
        y: cy - 22,
        alpha: 0,
        duration: 720,
        ease: 'Cubic.easeOut',
        onComplete: () => ft.destroy(),
      });
    }

    if (effect.kind === 'heart') {
      const h = this.add.image(cx, cy - 8, 'emote_heart').setDepth(9200).setScale(0.9);
      this.tweens.add({
        targets: h,
        y: cy - 22,
        alpha: 0,
        duration: 900,
        ease: 'Cubic.easeOut',
        onComplete: () => h.destroy(),
      });
      return;
    }

    if (effect.kind === 'bomb') {
      this.cameras.main.shake(220, 0.008);
      const ring = this.add.circle(cx, cy, 8, 0xff9f43, 0.35).setStrokeStyle(2.5, 0xffe066, 0.95).setDepth(9180);
      this.tweens.add({
        targets: ring,
        scale: 3.4,
        alpha: 0,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
      const bCols = [0xff6b35, 0xffd166, 0xffffff, 0x7a7a8a];
      for (let i = 0; i < 16; i++) {
        const p = this.add.rectangle(cx, cy, 3, 3, bCols[i % bCols.length]).setDepth(9170);
        const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
        const dist = 12 + Math.random() * 20;
        this.tweens.add({
          targets: p,
          x: cx + Math.cos(ang) * dist,
          y: cy + Math.sin(ang) * dist - 5,
          alpha: 0,
          duration: 420 + Math.random() * 220,
          ease: 'Quad.easeOut',
          onComplete: () => p.destroy(),
        });
      }
      return;
    }

    if (effect.kind === 'steam') {
      for (let i = 0; i < 5; i++) {
        const puff = this.add
          .circle(cx + (Math.random() - 0.5) * 10, cy - 2, 2.2 + Math.random() * 1.4, 0xe8fbff, 0.6)
          .setDepth(9140);
        this.tweens.add({
          targets: puff,
          y: cy - 16 - Math.random() * 8,
          x: puff.x + (Math.random() - 0.5) * 6,
          scale: 1.7,
          alpha: 0,
          duration: 850 + Math.random() * 350,
          ease: 'Sine.easeOut',
          onComplete: () => puff.destroy(),
        });
      }
      return;
    }

    const palette: Record<string, number[]> = {
      water: [0x6fd0ff, 0xa8e8ff, 0xffffff],
      dirt: [0xa66b41, 0x7c4a2a, 0xd49c68],
      wood: [0xc48b55, 0x8a5832, 0x6dbb5a],
      stone: [0x9aa4ad, 0x6b757e, 0xd8e0e6],
      leaf: [0x6dbb5a, 0xa0dc6c, 0x4b8f42],
      sparkle: [0xfff28a, 0xffb3d6, 0xffffff],
      slash: [0xffffff, 0xffe066, 0xb8f0ff],
    };
    const cols = palette[effect.kind] || [0xffffff];
    for (let i = 0; i < 8; i++) {
      const col = cols[i % cols.length];
      const p = this.add.rectangle(cx, cy, 2, 2, col).setDepth(9100);
      const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      const dist = 6 + Math.random() * 10;
      this.tweens.add({
        targets: p,
        x: cx + Math.cos(ang) * dist,
        y: cy + Math.sin(ang) * dist - 4,
        alpha: 0,
        duration: 380 + Math.random() * 180,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private playLocalSwing() {
    const local = this.controller?.getLocalPlayer();
    if (!local) return;
    const av = this.actors.get(local.id);
    if (av) {
      av.actionUntil = this.time.now + 180;
    }
  }

  private getFacingTile(): { tx: number; ty: number } | null {
    const local = this.controller?.getLocalPlayer();
    if (!local) return null;
    const [dx, dy] = DIR_VEC[local.dir];
    return {
      tx: Math.floor(local.x / TILE_SIZE) + dx,
      ty: Math.floor(local.y / TILE_SIZE) + dy,
    };
  }

  private isCatAtTile(tx: number, ty: number): boolean {
    if (this.currentMap !== 'farm' || !this.catSprite) return false;
    const ctx = Math.floor(this.catSprite.x / TILE_SIZE);
    const cty = Math.floor(this.catSprite.y / TILE_SIZE);
    return Math.abs(ctx - tx) <= 1 && Math.abs(cty - ty) <= 1 && Math.hypot(this.catSprite.x - (tx * 16 + 8), this.catSprite.y - (ty * 16 + 8)) < 16;
  }

  private findFarmAnimalNearPixel(wx: number, wy: number, radius = 17): DynamicAnimalVisual | null {
    if (this.currentMap !== 'farm') return null;
    let best: DynamicAnimalVisual | null = null;
    let bestDist = radius;
    for (const av of this.animalVisuals.values()) {
      const d = Math.hypot(av.sprite.x - wx, av.sprite.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = av;
      }
    }
    return best;
  }

  private findVillagerNearPixel(wx: number, wy: number, radius = 19): VillagerActor | null {
    if (this.villagers.size === 0) return null;
    let best: VillagerActor | null = null;
    let bestDist = radius;
    for (const va of this.villagers.values()) {
      const d = Math.hypot(va.sprite.x - wx, va.sprite.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = va;
      }
    }
    return best;
  }

  private faceVillagerTowardPlayer(npcId: string, player: PlayerProfile) {
    const va = this.villagers.get(npcId);
    if (!va) return;
    const dx = player.x - va.sprite.x;
    const dy = player.y - va.sprite.y;
    if (Math.abs(dx) >= Math.abs(dy)) va.dir = dx >= 0 ? 'right' : 'left';
    else va.dir = dy >= 0 ? 'down' : 'up';
    va.facingUntil = this.time.now + 5000;
    va.sprite.anims.stop();
    va.sprite.setFrame(IDLE_FRAME[va.dir]);
  }

  public triggerGift() {
    if (!this.controller?.active) return;
    const local = this.controller.getLocalPlayer();
    if (!local) return;
    const partner = this.controller.getPartner();
    if (partner && partner.map === local.map && Math.hypot(partner.x - local.x, partner.y - local.y) <= TILE_SIZE * 2.5) {
      this.controller.requestGiftPartner();
      return;
    }
    const f = this.getFacingTile();
    if (f) {
      const npc = this.findVillagerNearPixel(f.tx * TILE_SIZE + 8, f.ty * TILE_SIZE + 8, 22);
      if (npc) {
        this.faceVillagerTowardPlayer(npc.def.id, local);
        this.controller.requestGiftNpc(npc.def.id);
        return;
      }
    }
    this.controller.requestGiftPartner();
  }

  public triggerUse() {
    if (!this.controller?.active) return;
    const local = this.controller.getLocalPlayer();
    const f = this.getFacingTile();
    if (!f || !local) return;

    const npc = this.findVillagerNearPixel(f.tx * TILE_SIZE + 8, f.ty * TILE_SIZE + 8, 18);
    if (npc) {
      this.faceVillagerTowardPlayer(npc.def.id, local);
      this.controller.requestTalkNpc(npc.def.id);
      return;
    }

    const animal = this.findFarmAnimalNearPixel(f.tx * TILE_SIZE + 8, f.ty * TILE_SIZE + 8, 17);
    if (animal) {
      this.controller.requestPetAnimal(animal.id);
      return;
    }

    this.playLocalSwing();
    if (this.isCatAtTile(f.tx, f.ty)) {
      this.controller.requestInteract(this.currentMap, f.tx, f.ty, true);
      return;
    }
    this.controller.requestUseTile(this.currentMap, f.tx, f.ty);
  }

  public triggerInteract() {
    if (!this.controller?.active) return;
    const local = this.controller.getLocalPlayer();
    const f = this.getFacingTile();
    if (!f || !local) return;

    const npc = this.findVillagerNearPixel(f.tx * TILE_SIZE + 8, f.ty * TILE_SIZE + 8, 20);
    if (npc) {
      this.faceVillagerTowardPlayer(npc.def.id, local);
      this.controller.requestTalkNpc(npc.def.id);
      return;
    }

    const animal = this.findFarmAnimalNearPixel(f.tx * TILE_SIZE + 8, f.ty * TILE_SIZE + 8, 18);
    if (animal) {
      this.controller.requestPetAnimal(animal.id);
      return;
    }

    const nearCat = this.isCatAtTile(f.tx, f.ty);
    this.controller.requestInteract(this.currentMap, f.tx, f.ty, nearCat);
  }

  private updateVillagers(dt: number, time: number) {
    if (this.currentMap !== 'village' && this.currentMap !== 'beach' && this.currentMap !== 'forest') return;
    const world = this.controller.world;
    const local = this.controller.getLocalPlayer();
    if (!world || !local) return;

    // Dynamically spawn/despawn villagers as time-of-day shifts across maps!
    this.syncVillagersForCurrentMap(false);

    const cday = getCalendarDay(world.day);
    const curMapDef = getMapDef(this.currentMap, world);

    for (const va of this.villagers.values()) {
      const sched = getVillagerScheduleTarget(va.def, world.minutes, world);
      const newAnchorKey = `${sched.map || 'village'}:${sched.tx},${sched.ty}`;
      const curTx = Math.floor(va.sprite.x / TILE_SIZE);
      const curTy = Math.floor(va.sprite.y / TILE_SIZE);

      // Re-path cleanly with BFS when schedule shifts to a new destination!
      if (va.anchorKey !== newAnchorKey) {
        va.anchorKey = newAnchorKey;
        va.goalTx = sched.tx;
        va.goalTy = sched.ty;
        va.path = this.findNpcPath(this.currentMap, curTx, curTy, sched.tx, sched.ty);
        va.nextStrollAt = time + 4500 + Math.random() * 4000;
      }

      let walking = false;
      if (time > va.facingUntil) {
        // Pick a natural nearby stroll tile around their scheduled anchor when idle!
        if (va.path.length === 0 && time > va.nextStrollAt) {
          va.nextStrollAt = time + 4200 + Math.random() * 4800;
          const radius = sched.patrolRadius ?? 2;
          if (radius > 0 && Math.random() < 0.78) {
            for (let attempt = 0; attempt < 6; attempt++) {
              const candTx = sched.tx + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
              const candTy = sched.ty + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
              if (
                isInBounds(curMapDef, candTx, candTy) &&
                !curMapDef.solid[candTy]?.[candTx] &&
                !curMapDef.water[candTy]?.[candTx] &&
                !curMapDef.portals.some((pt) => pt.tx === candTx && pt.ty === candTy)
              ) {
                va.goalTx = candTx;
                va.goalTy = candTy;
                va.path = this.findNpcPath(this.currentMap, curTx, curTy, candTx, candTy);
                break;
              }
            }
          } else {
            // Brief look-around + occasional cheerful mood emoji
            const lookDirs: Direction[] = ['down', 'left', 'right', 'up'];
            va.dir = Math.random() < 0.55 ? sched.dir : lookDirs[Math.floor(Math.random() * lookDirs.length)];
            if (Math.random() < 0.25) {
              va.moodEmoji = NPC_MOOD_EMOJIS[Math.floor(Math.random() * NPC_MOOD_EMOJIS.length)];
              va.moodUntil = time + 2600;
            }
          }
        }

        if (va.path.length > 0) {
          const wp = va.path[0];
          const txPx = wp.tx * TILE_SIZE + 8;
          const tyPx = wp.ty * TILE_SIZE + 8;
          const dx = txPx - va.sprite.x;
          const dy = tyPx - va.sprite.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 1.6) {
            va.sprite.setPosition(txPx, tyPx);
            va.path.shift();
            if (va.path.length === 0) {
              va.dir = sched.dir;
            }
          } else {
            const sp = 32 * dt;
            va.sprite.x += (dx / dist) * Math.min(sp, dist);
            va.sprite.y += (dy / dist) * Math.min(sp, dist);
            if (Math.abs(dx) >= Math.abs(dy)) va.dir = dx > 0 ? 'right' : 'left';
            else va.dir = dy > 0 ? 'down' : 'up';
            walking = true;
          }
        }
      }

      if (walking) {
        const animKey = `walk_${va.def.sprite}_${va.dir}`;
        if (va.sprite.anims.currentAnim?.key !== animKey || !va.sprite.anims.isPlaying) {
          va.sprite.play(animKey, true);
        }
      } else {
        va.sprite.anims.stop();
        va.sprite.setFrame(IDLE_FRAME[va.dir]);
      }

      va.sprite.setDepth(va.sprite.y + 3);
      va.shadow.setPosition(va.sprite.x, va.sprite.y + 6).setDepth(va.sprite.y - 1);
      va.label.setPosition(va.sprite.x, va.sprite.y - 10);

      // Show floating quest completion (!), birthday (🎂), or cozy mood emoji!
      const canFinish = Boolean(findCompletableQuestForNpc(world, local, va.def.id));
      const isBday = va.def.birthday === cday;
      const bounce = Math.sin(time / 220) * 1.6;
      if (canFinish) {
        va.badge.setText('❗').setPosition(va.sprite.x, va.sprite.y - 19 + bounce).setVisible(true);
      } else if (isBday) {
        va.badge.setText('🎂').setPosition(va.sprite.x, va.sprite.y - 19 + bounce).setVisible(true);
      } else if (time < va.moodUntil && va.moodEmoji) {
        va.badge.setText(va.moodEmoji).setPosition(va.sprite.x, va.sprite.y - 19 + bounce).setVisible(true);
      } else {
        va.badge.setVisible(false);
      }
    }
  }

  private updateMineSystems(dt: number, time: number) {
    if (this.currentMap !== 'mine') return;
    const world = this.controller.world;
    const local = this.controller.getLocalPlayer();
    if (!world || !local) return;

    if (this.stairCooldown > 0) this.stairCooldown -= dt;

    // Step directly onto revealed staircase to descend!
    if (world.mineStairRevealed && world.mineStairKey && this.stairCooldown <= 0 && !this.inputBlocked) {
      const [stx, sty] = world.mineStairKey.split(',').map(Number);
      const distStair = Math.hypot(local.x - (stx * TILE_SIZE + 8), local.y - (sty * TILE_SIZE + 8));
      if (distStair < 8.5) {
        this.stairCooldown = 0.85;
        this.cameras.main.fadeIn(180, 14, 10, 22);
        this.controller.requestDescendMine();
        return;
      }
    }

    const monsters = world.mineMonsters || [];
    const canSimulate = this.controller.net.role !== 'guest';
    for (const m of monsters) {
      const mv = this.monsterVisuals.get(m.id);
      if (!mv) continue;

      if (canSimulate) {
        // Find closest player in mine to aggro!
        let targetX = mv.patrolX;
        let targetY = mv.patrolY;
        let aggro = false;
        let bestDist = 86;
        for (const pl of Object.values(world.players)) {
          if (pl.map !== 'mine') continue;
          const d = Math.hypot(pl.x - m.x, pl.y - m.y);
          if (d < bestDist) {
            bestDist = d;
            targetX = pl.x;
            targetY = pl.y;
            aggro = true;
          }
        }
        if (!aggro && time > mv.nextPatrol) {
          mv.nextPatrol = time + 2200 + Math.random() * 2400;
          const rtx = Math.max(3, Math.min(16, Math.floor(m.x / TILE_SIZE) + Math.floor(Math.random() * 5) - 2));
          const rty = Math.max(4, Math.min(12, Math.floor(m.y / TILE_SIZE) + Math.floor(Math.random() * 5) - 2));
          if (!isTileSolid(world, 'mine', rtx, rty)) {
            mv.patrolX = rtx * TILE_SIZE + 8;
            mv.patrolY = rty * TILE_SIZE + 8;
          }
        }

        const dx = targetX - m.x;
        const dy = targetY - m.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          const sp = (aggro ? m.speed : m.speed * 0.55) * dt;
          const nx = m.x + (dx / dist) * sp;
          const ny = m.y + (dy / dist) * sp;
          if (!isTileSolid(world, 'mine', Math.floor(nx / TILE_SIZE), Math.floor(m.y / TILE_SIZE))) {
            m.x = nx;
          }
          if (!isTileSolid(world, 'mine', Math.floor(m.x / TILE_SIZE), Math.floor(ny / TILE_SIZE))) {
            m.y = ny;
          }
          if (Math.abs(dx) >= Math.abs(dy)) mv.dir = dx > 0 ? 'right' : 'left';
          else mv.dir = dy > 0 ? 'down' : 'up';
        }
        mv.sprite.setPosition(m.x, m.y);
      } else {
        const lerp = Math.min(1, dt * 10);
        mv.sprite.x += (m.x - mv.sprite.x) * lerp;
        mv.sprite.y += (m.y - mv.sprite.y) * lerp;
      }

      const animKey = `mon_walk_${mv.spriteKey}_${mv.dir}`;
      if (mv.sprite.anims.currentAnim?.key !== animKey || !mv.sprite.anims.isPlaying) {
        mv.sprite.play(animKey, true);
      }
      if (time < mv.hitFlashUntil) {
        mv.sprite.setTintFill(0xffffff);
      } else {
        mv.sprite.clearTint();
      }
      mv.sprite.setDepth(mv.sprite.y + 3);
      const isBoss = Boolean(mv.isBoss);
      mv.shadow.setPosition(mv.sprite.x, mv.sprite.y + (isBoss ? 12 : 6)).setDepth(mv.sprite.y - 1);
      if (mv.aura) {
        const pulseScale = 0.94 + 0.14 * Math.sin(time / 220);
        mv.aura.setPosition(mv.sprite.x, mv.sprite.y + 2).setScale(pulseScale).setDepth(mv.sprite.y);
      }
      const barOffY = isBoss ? 18 : 10;
      const barHalf = isBoss ? 12 : 6;
      mv.hpBg.setPosition(mv.sprite.x, mv.sprite.y - barOffY);
      mv.hpFill.setPosition(mv.sprite.x - barHalf, mv.sprite.y - barOffY);

      // Contact damage on local player with 1.25s i-frames!
      if (!this.inputBlocked && time > this.playerInvulnUntil) {
        const dPlayer = Math.hypot(local.x - mv.sprite.x, local.y - mv.sprite.y);
        if (dPlayer < (isBoss ? 17 : 11)) {
          this.playerInvulnUntil = time + 1250;
          this.cameras.main.shake(isBoss ? 180 : 130, isBoss ? 0.007 : 0.005);
          this.controller.requestPlayerHit(m.damage);
        }
      }
    }
  }

  private updateOnsen(dt: number) {
    if (this.currentMap !== 'forest') return;
    const world = this.controller.world;
    const local = this.controller.getLocalPlayer();
    if (!world || !local) return;

    // Gentle ambient rising steam puffs over the hot spring
    this.onsenSteamAccum += dt;
    if (this.onsenSteamAccum >= 0.75) {
      this.onsenSteamAccum = 0;
      const sx = (17 + Math.random() * 5) * TILE_SIZE;
      const sy = (5 + Math.random() * 4) * TILE_SIZE;
      const puff = this.add.circle(sx, sy, 2 + Math.random() * 1.6, 0xebfcff, 0.42).setDepth(9120);
      this.tweens.add({
        targets: puff,
        y: sy - 14 - Math.random() * 6,
        x: sx + (Math.random() - 0.5) * 6,
        scale: 1.8,
        alpha: 0,
        duration: 1400,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy(),
      });
    }

    // Heal energy & HP automatically while standing in the Onsen pool!
    const map = getMapDef('forest', world);
    const tx = Math.floor(local.x / TILE_SIZE);
    const ty = Math.floor((local.y + 4) / TILE_SIZE);
    if (map.onsen?.[ty]?.[tx]) {
      this.onsenHealAccum += dt;
      if (this.onsenHealAccum >= 1.15) {
        this.onsenHealAccum = 0;
        if (local.energy < local.maxEnergy || local.hp < local.maxHp) {
          this.controller.requestOnsenHeal();
        }
      }
    } else {
      this.onsenHealAccum = 0.6;
    }
  }

  update(time: number, delta: number) {
    if (!this.controller) return;
    const dt = Math.min(0.05, delta / 1000);
    this.controller.tick(delta);

    const world = this.controller.world;
    if (!world || !this.controller.active) {
      this.cursorGfx.clear();
      this.weatherGfx.clear();
      this.ringGlowArc?.setVisible(false);
      this.handLinkText?.setVisible(false);
      return;
    }

    if (this.lastSyncedWorldRef !== world) {
      this.lastSyncedWorldRef = world;
      this.syncWorldVisuals();
    }

    // Track Hold-to-Charge activation (0.42s hold for +1 AoE tier!)
    this.chargeActive = this.chargeHoldStartedAt !== null && time - this.chargeHoldStartedAt >= 420;

    this.updateLocalPlayerMovement(dt, time);
    this.updateRemoteActors(dt, time);
    this.updateVillagers(dt, time);
    this.updateMineSystems(dt, time);
    this.updateOnsen(dt);
    this.updateCat(dt, time);
    this.updateFarmAnimals(dt, time);
    this.updateLightingAndFireflies(time);
    this.updateWeatherAndSeason(dt, time);
    this.drawTargetCursor(time);
  }

  private updateLocalPlayerMovement(dt: number, time: number) {
    const world = this.controller.world!;
    const local = this.controller.getLocalPlayer();
    if (!local) return;
    const av = this.actors.get(local.id);
    if (!av) return;

    if (this.portalCooldown > 0) this.portalCooldown -= dt;

    let vx = 0;
    let vy = 0;
    if (!this.inputBlocked && !local.inBed && !world.daySummary) {
      if (this.keys?.left.isDown || this.keys?.a.isDown || this.virtualDirs.has('left')) vx -= 1;
      if (this.keys?.right.isDown || this.keys?.d.isDown || this.virtualDirs.has('right')) vx += 1;
      if (this.keys?.up.isDown || this.keys?.w.isDown || this.virtualDirs.has('up')) vy -= 1;
      if (this.keys?.down.isDown || this.keys?.s.isDown || this.virtualDirs.has('down')) vy += 1;
      if (vx === 0 && vy === 0 && (Math.abs(this.virtualVec.x) > 0.12 || Math.abs(this.virtualVec.y) > 0.12)) {
        vx = this.virtualVec.x;
        vy = this.virtualVec.y;
      }
    }

    // Combine Speed Buffs: Horse (+60%!), Picnic (+15%), Coffee (+28%), High-Five (+18%)!
    let speedMult = 1;
    if (local.ridingHorse) speedMult *= 1.6;
    if (local.picnicBuffDay === world.day) speedMult *= 1.15;
    if (local.coffeeBuffDay === world.day && world.minutes < (local.coffeeBuffUntil || 0)) speedMult *= 1.28;
    if (local.highFivedDay === world.day && world.minutes < (local.highFiveBuffUntil || 0)) speedMult *= 1.18;

    // Couple Holding Hands follow-along when idle!
    const partner = this.controller.getPartner();
    const holdingHandsPartner =
      local.holdingHandsWith && partner && partner.id === local.holdingHandsWith && partner.map === this.currentMap
        ? partner
        : null;
    if (vx === 0 && vy === 0 && holdingHandsPartner && !this.inputBlocked && !local.inBed) {
      const hdx = holdingHandsPartner.x - av.sprite.x;
      const hdy = holdingHandsPartner.y - av.sprite.y;
      const hdist = Math.hypot(hdx, hdy);
      if (hdist > 22 && hdist < 160) {
        vx = hdx / hdist;
        vy = hdy / hdist;
      }
    }

    const moving = Math.hypot(vx, vy) > 0.08;
    let dir: Direction = local.dir;
    if (moving) {
      if (Math.abs(vx) > Math.abs(vy)) dir = vx < 0 ? 'left' : 'right';
      else dir = vy < 0 ? 'up' : 'down';

      const len = Math.hypot(vx, vy);
      const scale = Math.min(1, len);
      const speed = 78 * speedMult * scale;
      const dx = (vx / len) * speed * dt;
      const dy = (vy / len) * speed * dt;

      const prevX = av.sprite.x;
      const prevY = av.sprite.y;
      const nx = av.sprite.x + dx;
      const ny = av.sprite.y + dy;

      if (!this.collidesAt(nx, av.sprite.y)) {
        av.sprite.x = nx;
      }
      if (!this.collidesAt(av.sprite.x, ny)) {
        av.sprite.y = ny;
      }
      if (av.sprite.x !== prevX || av.sprite.y !== prevY) {
        audio.playFootstep();
      }
    }

    // Ring Glow Aura (Cincin Cahaya)
    if (this.ringGlowArc) {
      if (hasRing(local, 'ring_glow')) {
        const flicker = 0.88 + 0.12 * Math.sin(time / 180);
        this.ringGlowArc.setPosition(av.sprite.x, av.sprite.y).setFillStyle(0xffe07d, 0.24 * flicker).setVisible(true);
      } else {
        this.ringGlowArc.setVisible(false);
      }
    }

    // Floating heart link between holding-hands couple!
    if (this.handLinkText) {
      if (holdingHandsPartner) {
        const pav = this.actors.get(holdingHandsPartner.id);
        const px = pav ? pav.sprite.x : holdingHandsPartner.x;
        const py = pav ? pav.sprite.y : holdingHandsPartner.y;
        const bob = Math.sin(time / 220) * 2;
        this.handLinkText.setPosition((av.sprite.x + px) / 2, (av.sprite.y + py) / 2 - 10 + bob).setVisible(true);
      } else {
        this.handLinkText.setVisible(false);
      }
    }

    // Ring Magnet Auto-Pickup on beach, forest & island!
    if (hasRing(local, 'ring_magnet') && !this.inputBlocked) {
      this.magnetAccum += dt;
      if (this.magnetAccum >= 0.35) {
        this.magnetAccum = 0;
        const fMap =
          this.currentMap === 'beach'
            ? world.beachForage
            : this.currentMap === 'forest'
              ? world.forestForage
              : this.currentMap === 'island'
                ? world.islandForage
                : null;
        if (fMap) {
          const ptx = av.sprite.x / TILE_SIZE;
          const pty = av.sprite.y / TILE_SIZE;
          for (const k of Object.keys(fMap)) {
            const [fx, fy] = k.split(',').map(Number);
            if (Math.hypot(fx + 0.5 - ptx, fy + 0.5 - pty) <= 3.2) {
              this.controller.requestInteract(this.currentMap, fx, fy, false);
              break;
            }
          }
        }
      }
    }

    // Invulnerability blink flash in Gua Tambang
    if (time < this.playerInvulnUntil) {
      av.sprite.setAlpha(Math.floor(time / 90) % 2 === 0 ? 0.55 : 1);
      av.sprite.setTint(0xff9aa2);
    } else {
      av.sprite.setAlpha(1);
      av.sprite.clearTint();
    }

    av.dir = dir;
    av.moving = moving;
    this.animateActor(av, time, local.inBed);

    // Check portal transition using dynamic House/Unlock aware map definition
    const curTx = Math.floor(av.sprite.x / TILE_SIZE);
    const curTy = Math.floor((av.sprite.y + 4) / TILE_SIZE);
    const curMapDef = getMapDef(this.currentMap, world);
    const portal = curMapDef.portals.find((pt) => pt.tx === curTx && pt.ty === curTy);
    if (portal && this.portalCooldown <= 0 && !this.inputBlocked) {
      this.portalCooldown = 0.45;
      let destTx = portal.toTx;
      let destTy = portal.toTy;
      if (portal.toMap === 'house' && world.houseLevel === 3) {
        destTx = 9;
        destTy = 12;
      } else if (portal.toMap === 'house' && world.houseLevel === 2) {
        destTx = 7;
        destTy = 9;
      }
      const destX = destTx * TILE_SIZE + TILE_SIZE / 2;
      const destY = destTy * TILE_SIZE + TILE_SIZE / 2;
      this.cameras.main.fadeIn(180, 20, 14, 18);
      this.controller.updateLocalMovement(portal.toMap, destX, destY, portal.toDir, false);
      this.buildMap(portal.toMap);
      return;
    }

    this.controller.updateLocalMovement(this.currentMap, av.sprite.x, av.sprite.y, dir, moving);
  }

  private collidesAt(px: number, py: number): boolean {
    const world = this.controller.world;
    if (!world) return true;
    const hw = 4.5;
    const footTop = py + 1;
    const footBot = py + 6.5;
    const corners = [
      [px - hw, footTop],
      [px + hw, footTop],
      [px - hw, footBot],
      [px + hw, footBot],
    ];
    for (const [cx, cy] of corners) {
      const tx = Math.floor(cx / TILE_SIZE);
      const ty = Math.floor(cy / TILE_SIZE);
      if (isTileSolid(world, this.currentMap, tx, ty)) return true;
    }
    return false;
  }

  private updateRemoteActors(dt: number, time: number) {
    const world = this.controller.world!;
    for (const [id, av] of this.actors.entries()) {
      if (id === this.controller.localPlayerId) continue;
      const p = world.players[id];
      if (!p) continue;
      const sameMap = p.map === this.currentMap;
      av.sprite.setVisible(sameMap);
      av.mountSprite.setVisible(sameMap && Boolean(p.ridingHorse));
      av.shadow.setVisible(sameMap);
      av.label.setVisible(sameMap);
      if (!sameMap) {
        av.heldSprite.setVisible(false);
        continue;
      }

      const nextItemId = p.inventory[p.selectedSlot]?.itemId || null;
      if (av.heldItemId !== nextItemId) {
        av.heldItemId = nextItemId;
        if (nextItemId && this.textures.exists(`item_${nextItemId}`)) {
          av.heldSprite.setTexture(`item_${nextItemId}`);
        }
      }

      const lerp = Math.min(1, dt * 14);
      av.sprite.x += (p.x - av.sprite.x) * lerp;
      av.sprite.y += (p.y - av.sprite.y) * lerp;
      av.dir = p.dir;
      av.ridingHorse = Boolean(p.ridingHorse);
      av.moving = p.moving || Math.hypot(p.x - av.sprite.x, p.y - av.sprite.y) > 1.5;
      this.animateActor(av, time, p.inBed);
    }

    // Gently stroll active hired Harvest Sprites across Farm!
    if (this.currentMap === 'farm' && this.spriteHelperVisuals.size > 0) {
      for (const sh of this.spriteHelperVisuals.values()) {
        const sx = sh.baseX + Math.sin(time / 1200 + sh.phase) * 18;
        const sy = sh.baseY + Math.cos(time / 1600 + sh.phase) * 9;
        const hop = Math.abs(Math.sin(time / 240 + sh.phase)) * 2.2;
        sh.sprite.setPosition(sx, sy - hop).setDepth(sy + 3);
        sh.shadow.setPosition(sx, sy + 5).setDepth(sy - 1);
        sh.label.setPosition(sx, sy - 10 - hop);
      }
    }
  }

  private animateActor(av: ActorVisual, time: number, inBed = false) {
    av.sprite.setDepth(av.sprite.y + 4);
    const gallop = av.ridingHorse && av.moving ? Math.abs(Math.sin(time / 95)) * 2.5 : 0;
    if (av.ridingHorse && av.sprite.visible) {
      av.mountSprite
        .setVisible(true)
        .setPosition(av.sprite.x, av.sprite.y + 7 - gallop * 0.5)
        .setFlipX(av.dir === 'right')
        .setDepth(av.sprite.y + 2);
      av.shadow.setPosition(av.sprite.x, av.sprite.y + 11).setScale(1.45, 1.15).setDepth(av.sprite.y - 1);
    } else {
      av.mountSprite.setVisible(false);
      av.shadow.setPosition(av.sprite.x, av.sprite.y + 6).setScale(1, 1).setDepth(av.sprite.y - 1);
    }

    const def = av.heldItemId ? ITEM_BY_ID[av.heldItemId] : null;
    const showHeld = av.sprite.visible && Boolean(def) && !av.swinging && !inBed && this.textures.exists(`item_${av.heldItemId}`);
    const bob = av.moving ? Math.sin(time / 95) * 1.1 : Math.sin(time / 420) * 0.4;

    if (showHeld && def) {
      av.heldSprite.setVisible(true);
      if (def.category === 'tool' || def.category === 'weapon') {
        const sideX = av.dir === 'left' ? -7 : 7;
        const sideY = av.dir === 'up' ? -1 : av.dir === 'down' ? 3 : 2;
        av.heldSprite
          .setPosition(av.sprite.x + sideX, av.sprite.y + sideY + bob)
          .setScale(def.category === 'weapon' ? 0.88 : 0.76)
          .setFlipX(av.dir === 'left')
          .setAngle(av.dir === 'left' ? 12 : -12)
          .setDepth(av.dir === 'up' ? av.sprite.y + 2 : av.sprite.y + 6);
        av.label.setPosition(av.sprite.x, av.sprite.y - 10);
      } else {
        av.heldSprite
          .setPosition(av.sprite.x, av.sprite.y - 13 + bob)
          .setScale(0.75)
          .setFlipX(false)
          .setAngle(0)
          .setDepth(av.sprite.y + 7);
        av.label.setPosition(av.sprite.x, av.sprite.y - 21);
      }
    } else {
      av.heldSprite.setVisible(false);
      av.label.setPosition(av.sprite.x, av.sprite.y - 10);
    }

    if (av.emote) {
      av.emote.x = av.sprite.x;
    }
    if (av.chatText) {
      av.chatText.setPosition(av.sprite.x, av.sprite.y - 24);
    }

    if (time < av.actionUntil) {
      av.sprite.anims.stop();
      av.sprite.setFrame(ACTION_FRAME[av.dir]);
      return;
    }

    const animKey = `walk_${av.avatar}_${av.dir}`;
    if (av.moving) {
      if (av.sprite.anims.currentAnim?.key !== animKey || !av.sprite.anims.isPlaying) {
        av.sprite.play(animKey, true);
      }
    } else {
      av.sprite.anims.stop();
      av.sprite.setFrame(IDLE_FRAME[av.dir]);
    }
  }

  private updateCat(dt: number, time: number) {
    const local = this.controller?.getLocalPlayer();
    const localActor = local ? this.actors.get(local.id) : null;

    if (this.catSprite && this.catShadow) {
      if (local?.petFollowing && localActor) {
        // Gently follow right behind the player across outdoor maps!
        const [fdx, fdy] = DIR_VEC[local.dir];
        const goalX = localActor.sprite.x - fdx * 16;
        const goalY = localActor.sprite.y - fdy * 14 + 3;
        const dx = goalX - this.catSprite.x;
        const dy = goalY - this.catSprite.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 140) {
          this.catSprite.setPosition(goalX, goalY);
        } else if (dist > 6) {
          const sp = Math.min(82, 42 + dist * 0.9) * dt;
          this.catSprite.x += (dx / dist) * Math.min(sp, dist);
          this.catSprite.y += (dy / dist) * Math.min(sp, dist);
          this.catSprite.setFlipX(dx < 0);
        }
      } else if (this.currentMap === 'farm') {
        if (time > this.catNextMove) {
          this.catNextMove = time + 2600 + Math.random() * 2800;
          const tx = 10 + Math.floor(Math.random() * 6);
          const ty = 8 + Math.floor(Math.random() * 4);
          this.catTarget = { x: tx * TILE_SIZE + 8, y: ty * TILE_SIZE + 8 };
        }
        const dx = this.catTarget.x - this.catSprite.x;
        const dy = this.catTarget.y - this.catSprite.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1.5) {
          const sp = 18 * dt;
          this.catSprite.x += (dx / dist) * sp;
          this.catSprite.y += (dy / dist) * sp;
          this.catSprite.setFlipX(dx < 0);
        }
      }
      this.catSprite.setDepth(this.catSprite.y + 2);
      this.catShadow.setPosition(this.catSprite.x, this.catSprite.y + 6).setDepth(this.catSprite.y - 1);
      this.catLabel?.setPosition(this.catSprite.x, this.catSprite.y - 9);
    }

    // Second adopted pet (Bobi the puppy!) wandering around farmyard
    if (this.currentMap === 'farm' && this.secondPetSprite && this.secondPetShadow) {
      if (time > this.secondPetNextMove) {
        this.secondPetNextMove = time + 2400 + Math.random() * 2600;
        const tx = 7 + Math.floor(Math.random() * 6);
        const ty = 8 + Math.floor(Math.random() * 5);
        this.secondPetTarget = { x: tx * TILE_SIZE + 8, y: ty * TILE_SIZE + 8 };
      }
      const dx = this.secondPetTarget.x - this.secondPetSprite.x;
      const dy = this.secondPetTarget.y - this.secondPetSprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        const sp = 21 * dt;
        this.secondPetSprite.x += (dx / dist) * sp;
        this.secondPetSprite.y += (dy / dist) * sp;
        this.secondPetSprite.setFlipX(dx < 0);
      }
      this.secondPetSprite.setDepth(this.secondPetSprite.y + 2);
      this.secondPetShadow.setPosition(this.secondPetSprite.x, this.secondPetSprite.y + 6).setDepth(this.secondPetSprite.y - 1);
      this.secondPetLabel?.setPosition(this.secondPetSprite.x, this.secondPetSprite.y - 9);
    }
  }

  private updateFarmAnimals(dt: number, time: number) {
    if (this.currentMap !== 'farm' || this.animalVisuals.size === 0) return;
    const world = this.controller.world;
    if (!world) return;
    const bounce = Math.sin(time / 220) * 1.5;

    for (const av of this.animalVisuals.values()) {
      if (time > av.nextMove) {
        av.nextMove = time + 2800 + Math.random() * 3400;
        const tx = 20 + Math.floor(Math.random() * 10);
        const ty = 7 + Math.floor(Math.random() * 3);
        if (!isTileSolid(world, 'farm', tx, ty)) {
          av.targetX = tx * TILE_SIZE + 8;
          av.targetY = ty * TILE_SIZE + 8;
        }
      }
      const dx = av.targetX - av.sprite.x;
      const dy = av.targetY - av.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        const sp = 14 * dt;
        av.sprite.x += (dx / dist) * sp;
        av.sprite.y += (dy / dist) * sp;
        av.sprite.setFlipX(dx < 0);
      }
      av.sprite.setDepth(av.sprite.y + 2);
      av.shadow.setPosition(av.sprite.x, av.sprite.y + 6).setDepth(av.sprite.y - 1);
      av.label.setPosition(av.sprite.x, av.sprite.y - 9);
      if (av.badge.visible) {
        av.badge.setPosition(av.sprite.x, av.sprite.y - 16 + bounce);
      }
    }
  }

  private updateLightingAndFireflies(time: number) {
    const world = this.controller.world!;
    const sec = time / 1000;

    // Flicker ambient glows (cave torches, beach campfire, festival plaza lanterns, onsen, greenhouse sun)
    for (const ag of this.ambientGlows) {
      const f = 0.86 + 0.14 * Math.sin(sec * 7.5 + ag.phase);
      ag.outer.setFillStyle(ag.color, 0.12 * f);
      ag.inner.setFillStyle(0xfff0b8, 0.15 * f);
    }

    if (this.currentMap === 'house') {
      this.lightingOverlay.setFillStyle(0x281810, 0.06);
      for (const fv of this.furnitureVisuals.values()) {
        if (fv.glow) {
          const f = 0.88 + 0.12 * Math.sin(sec * 6 + fv.sprite.x);
          fv.glow.setFillStyle(0xffd175, 0.22 * f);
        }
      }
      return;
    }

    if (this.currentMap === 'greenhouse') {
      // Warm sunlit conservatory glow year-round!
      this.lightingOverlay.setFillStyle(0xfff5c0, 0.04);
      return;
    }

    if (this.currentMap === 'mine') {
      this.lightingOverlay.setFillStyle(0x141024, 0.24);
      return;
    }

    // 360 (06:00) .. 1000 (16:40) daylight -> 1000..1180 golden sunset -> 1180..1560 cozy twilight
    const m = world.minutes;
    if (m < 1000) {
      if (world.weather === 'hujan') {
        this.lightingOverlay.setFillStyle(0x25405e, 0.16);
      } else if (world.season === 'Musim Dingin') {
        this.lightingOverlay.setFillStyle(0x9ecdf5, 0.11);
      } else if (world.season === 'Musim Gugur') {
        this.lightingOverlay.setFillStyle(0xd97b28, 0.08);
      } else if (world.season === 'Musim Panas') {
        this.lightingOverlay.setFillStyle(0xffd260, 0.04);
      } else {
        this.lightingOverlay.setFillStyle(0x000000, 0);
      }
    } else if (m < 1180) {
      const k = (m - 1000) / 180;
      const col = world.weather === 'hujan' ? 0x2c3b5c : 0xff8438;
      this.lightingOverlay.setFillStyle(col, Math.max(world.weather === 'hujan' ? 0.18 : 0, k * 0.24));
    } else {
      const k = Math.min(1, (m - 1180) / 240);
      this.lightingOverlay.setFillStyle(0x181c4a, 0.18 + k * 0.34);
    }

    // Warm flickering glow around placed Lanterns & Furnaces on farm
    const lanternBase = m > 1000 ? Math.min(0.28, ((m - 1000) / 220) * 0.28) : world.weather === 'hujan' ? 0.14 : 0.06;
    for (const plv of this.placedVisuals.values()) {
      if (plv.glow) {
        const flicker = 0.88 + 0.12 * Math.sin(sec * 7 + plv.sprite.x);
        const col = plv.kind === 'furnace' ? 0xff7b2e : 0xffc857;
        plv.glow.setFillStyle(col, lanternBase * 0.52 * flicker);
        plv.glowInner?.setFillStyle(0xfff0a8, lanternBase * 0.85 * flicker);
      }
    }

    // Fireflies glow in forest (even afternoon!) and at dusk/night on dry non-winter farm evenings
    const ffAlpha =
      this.currentMap === 'forest' && world.weather !== 'hujan'
        ? 0.55
        : m > 1100 && world.weather === 'cerah' && world.season !== 'Musim Dingin'
          ? Math.min(1, (m - 1100) / 160)
          : 0;
    for (const ff of this.fireflies) {
      ff.gfx.x = ff.bx + Math.sin(sec * 0.9 + ff.ph) * 10;
      ff.gfx.y = ff.by + Math.cos(sec * 0.7 + ff.ph) * 6;
      const twinkle = 0.35 + 0.65 * ((Math.sin(sec * 3 + ff.ph) + 1) / 2);
      ff.gfx.setAlpha(ffAlpha * twinkle);
    }
  }

  private updateWeatherAndSeason(dt: number, time: number) {
    this.weatherGfx.clear();
    const world = this.controller.world;
    if (!world || this.currentMap === 'house' || this.currentMap === 'mine') return;

    const cam = this.cameras.main;
    const z = cam.zoom || 1;
    const viewW = this.scale.width / z;
    const viewH = this.scale.height / z;
    const left = (this.scale.width - viewW) / 2;
    const top = (this.scale.height - viewH) / 2;
    const sec = time / 1000;

    if (this.currentMap === 'greenhouse') {
      // Gentle sunlit golden motes drifting inside the conservatory
      for (let i = 0; i < 10; i++) {
        const d = this.weatherDrops[i];
        d.v -= dt * (0.05 * d.speed);
        d.u += dt * Math.sin(sec * 1.1 + d.phase) * 0.025;
        if (d.v < -0.04) {
          d.v = 1.04;
          d.u = Math.random();
        }
        const px = left + d.u * viewW;
        const py = top + d.v * viewH;
        const a = 0.35 + 0.3 * Math.sin(sec * 2.4 + d.phase);
        this.weatherGfx.fillStyle(0xfff4a3, a);
        this.weatherGfx.fillRect(px, py, 1.6, 1.6);
      }
      return;
    }

    if (world.weather === 'hujan') {
      this.weatherGfx.lineStyle(1, 0xbfe7ff, 0.58);
      this.weatherGfx.beginPath();
      for (const d of this.weatherDrops) {
        d.v += dt * (1.25 * d.speed);
        d.u += dt * d.drift;
        if (d.v > 1.04) {
          d.v = -0.04;
          d.u = Math.random();
        }
        if (d.u < -0.04) d.u += 1.08;
        const px = left + d.u * viewW;
        const py = top + d.v * viewH;
        const len = 5 + d.size * 2;
        this.weatherGfx.moveTo(px, py);
        this.weatherGfx.lineTo(px - 1.6, py + len);
      }
      this.weatherGfx.strokePath();

      this.weatherGfx.fillStyle(0xdcf3ff, 0.45);
      for (let i = 0; i < 10; i++) {
        const d = this.weatherDrops[i * 5];
        if (d.v > 0.18 && d.v < 0.92 && Math.sin(sec * 12 + d.phase) > 0.72) {
          const sx = left + d.u * viewW;
          const sy = top + d.v * viewH;
          this.weatherGfx.fillRect(sx - 1.5, sy, 3, 1);
        }
      }
      return;
    }

    if (world.weather === 'salju') {
      const snowCols = [0xffffff, 0xe4f4ff, 0xcbe8ff];
      for (let i = 0; i < 48; i++) {
        const d = this.weatherDrops[i];
        d.v += dt * (0.22 * d.speed);
        d.u += dt * (Math.sin(sec * 1.4 + d.phase) * 0.05 - 0.02);
        if (d.v > 1.04) {
          d.v = -0.04;
          d.u = Math.random();
        }
        if (d.u < -0.04) d.u += 1.08;
        if (d.u > 1.04) d.u -= 1.08;
        const px = left + d.u * viewW;
        const py = top + d.v * viewH;
        this.weatherGfx.fillStyle(snowCols[d.colorIdx], 0.85);
        this.weatherGfx.fillRect(px, py, d.size, d.size);
      }
      return;
    }

    if (world.season === 'Musim Gugur') {
      const leafCols = [0xe87a24, 0xf2b134, 0xc84b31];
      for (let i = 0; i < 18; i++) {
        const d = this.weatherDrops[i];
        d.v += dt * (0.14 * d.speed);
        d.u += dt * (Math.sin(sec * 1.8 + d.phase) * 0.07 - 0.04);
        if (d.v > 1.05) {
          d.v = -0.05;
          d.u = Math.random();
        }
        if (d.u < -0.05) d.u += 1.1;
        const px = left + d.u * viewW;
        const py = top + d.v * viewH;
        this.weatherGfx.fillStyle(leafCols[d.colorIdx], 0.78);
        this.weatherGfx.fillRect(px, py, 2.2, 1.4);
      }
      return;
    }

    if (world.season === 'Musim Semi') {
      const petalCols = [0xffbdd8, 0xffdbe9, 0xfff0f6];
      for (let i = 0; i < 14; i++) {
        const d = this.weatherDrops[i];
        d.v += dt * (0.1 * d.speed);
        d.u += dt * (Math.sin(sec * 1.3 + d.phase) * 0.05 - 0.03);
        if (d.v > 1.05) {
          d.v = -0.05;
          d.u = Math.random();
        }
        if (d.u < -0.05) d.u += 1.1;
        const px = left + d.u * viewW;
        const py = top + d.v * viewH;
        this.weatherGfx.fillStyle(petalCols[d.colorIdx], 0.72);
        this.weatherGfx.fillRect(px, py, 1.8, 1.3);
      }
    }
  }

  private drawTargetCursor(time: number) {
    this.cursorGfx.clear();
    if (this.inputBlocked) return;
    const local = this.controller?.getLocalPlayer();
    const world = this.controller?.world;
    const f = this.getFacingTile();
    if (!f || !local || !world) return;
    const map = getMapDef(this.currentMap, world);
    if (!isInBounds(map, f.tx, f.ty)) return;

    const heldId = local.inventory[local.selectedSlot]?.itemId;
    let tiles: [number, number][] = [[f.tx, f.ty]];
    let color = 0xfff6d6;
    const isFarmable = this.currentMap === 'farm' || this.currentMap === 'greenhouse' || this.currentMap === 'island';
    const charging = this.chargeActive && this.canChargeHeldTool();
    if (isFarmable && (heldId === 'hoe' || heldId === 'watering_can')) {
      const lv = local.toolLevels?.[heldId] || 0;
      const effLv = charging ? Math.min(4, lv + 1) : lv;
      if (effLv > 0) {
        tiles = getToolTargetTiles(local.dir, f.tx, f.ty, effLv).filter(([tx, ty]) => isInBounds(map, tx, ty));
        color = charging
          ? heldId === 'watering_can'
            ? 0x38f2ff
            : 0xffc83d
          : heldId === 'watering_can'
            ? 0x8be2ff
            : 0xffdf7a;
      }
    }

    const pulse = charging ? 0.72 + 0.28 * Math.sin(time / 95) : 0.6 + 0.4 * Math.sin(time / 180);
    if (charging) {
      this.cursorGfx.fillStyle(color, 0.22 * pulse);
      for (const [tx, ty] of tiles) {
        this.cursorGfx.fillRect(tx * TILE_SIZE + 1, ty * TILE_SIZE + 1, 14, 14);
      }
    }
    this.cursorGfx.lineStyle(charging ? 1.5 : 1, color, pulse);
    const s = 4;
    this.cursorGfx.beginPath();
    for (const [tx, ty] of tiles) {
      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;
      this.cursorGfx.moveTo(x + 1, y + s); this.cursorGfx.lineTo(x + 1, y + 1); this.cursorGfx.lineTo(x + s, y + 1);
      this.cursorGfx.moveTo(x + 15 - s, y + 1); this.cursorGfx.lineTo(x + 15, y + 1); this.cursorGfx.lineTo(x + 15, y + s);
      this.cursorGfx.moveTo(x + 1, y + 15 - s); this.cursorGfx.lineTo(x + 1, y + 15); this.cursorGfx.lineTo(x + s, y + 15);
      this.cursorGfx.moveTo(x + 15 - s, y + 15); this.cursorGfx.lineTo(x + 15, y + 15); this.cursorGfx.lineTo(x + 15, y + 15 - s);
    }
    this.cursorGfx.strokePath();
  }
}
