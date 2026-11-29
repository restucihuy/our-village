import Phaser from 'phaser';
import { resolveIcon } from '../data/iconData';
import { audio } from './audio';
import { AVATARS, CROP_BY_ID, ITEMS, ITEM_BY_ID, VILLAGERS } from './catalog';
import type { GameController } from './GameController';
import { TILE_SIZE, getMapDef, isInBounds } from './maps';
import type { ActionResult, AnimalKind, Direction, EmoteId, MapId, PetKind, PlayerProfile, VillagerDef } from './types';
import {
  findCompletableQuestForNpc,
  getCalendarDay,
  getFestivalInfo,
  getToolTargetTiles,
  getVillagerScheduleTarget,
  isFurnitureWalkable,
  isTileSolid,
} from './worldLogic';

interface DynamicPlotVisual {
  soil: Phaser.GameObjects.Image;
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
  kind: string;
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
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  heldSprite: Phaser.GameObjects.Image;
  heldItemId: string | null;
  avatar: string;
  targetX: number;
  targetY: number;
  dir: Direction;
  moving: boolean;
  actionUntil: number;
  swinging: boolean;
  emote?: Phaser.GameObjects.Image;
  emoteTimer?: Phaser.Time.TimerEvent;
}

interface VillagerActor {
  def: VillagerDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  dir: Direction;
  facingUntil: number;
}

const DIR_VEC: Record<Direction, [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

const IDLE_FRAME: Record<Direction, number> = { down: 0, up: 1, left: 2, right: 3 };
const ACTION_FRAME: Record<Direction, number> = { down: 16, up: 17, left: 18, right: 19 };
const ANIMAL_SHEETS = ['cat', 'cat_black', 'cat_white', 'dog', 'chicken', 'cow', 'pig'] as const;

export class VillageScene extends Phaser.Scene {
  public controller!: GameController;
  public currentMap: MapId = 'farm';

  private mapContainer!: Phaser.GameObjects.Container;
  private plotVisuals = new Map<string, DynamicPlotVisual>();
  private obstacleVisuals = new Map<string, DynamicObstacleVisual>();
  private placedVisuals = new Map<string, DynamicPlacedVisual>();
  private animalVisuals = new Map<string, DynamicAnimalVisual>();
  private mineNodeVisuals = new Map<string, DynamicSimpleVisual>();
  private beachForageVisuals = new Map<string, DynamicSimpleVisual>();
  private furnitureVisuals = new Map<string, DynamicSimpleVisual>();
  private ambientGlows: { outer: Phaser.GameObjects.Arc; inner: Phaser.GameObjects.Arc; phase: number; color: number }[] = [];
  private villagers = new Map<string, VillagerActor>();
  private actors = new Map<string, ActorVisual>();

  private catSprite: Phaser.GameObjects.Sprite | null = null;
  private catShadow: Phaser.GameObjects.Ellipse | null = null;
  private catLabel: Phaser.GameObjects.Text | null = null;
  private currentPetKind: PetKind = 'cat';
  private catTarget = { x: 12 * TILE_SIZE + 8, y: 9 * TILE_SIZE + 8 };
  private catNextMove = 0;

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
  private inputBlocked = false;
  private portalCooldown = 0;
  private builtOnce = false;
  private builtHouseLevel: 1 | 2 = 1;
  private lastSyncedWorldRef: unknown = null;

  constructor() {
    super('VillageScene');
  }

  public setController(controller: GameController) {
    this.controller = controller;
  }

  public setInputBlocked(blocked: boolean) {
    this.inputBlocked = blocked;
    if (blocked) this.virtualDirs.clear();
  }

  public setVirtualDir(dir: Direction, pressed: boolean) {
    if (pressed) this.virtualDirs.add(dir);
    else this.virtualDirs.delete(dir);
  }

  preload() {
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

    const charKeys = Array.from(new Set([...AVATARS.map((a) => a.id), ...VILLAGERS.map((v) => v.sprite), 'Villager']));
    for (const ck of charKeys) {
      this.load.spritesheet(`char_${ck}`, `assets/chars/${ck}.png`, { frameWidth: 16, frameHeight: 16 });
    }

    for (const ak of ANIMAL_SHEETS) {
      this.load.spritesheet(ak, `assets/animals/${ak}.png`, { frameWidth: 16, frameHeight: 16 });
    }

    for (const em of ['heart', 'smile', 'wave', 'sleep', 'cute'] as EmoteId[]) {
      this.load.image(`emote_${em}`, resolveIcon(`assets/emotes/${em}.png`));
    }

    for (const item of ITEMS) {
      this.load.image(`item_${item.id}`, resolveIcon(item.icon));
    }
  }

  create() {
    this.createCharacterAnimations();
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
        if (!this.inputBlocked) this.triggerUse();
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

    this.scale.on('resize', () => this.updateCameraZoom());
    this.buildMap('farm');
    this.builtOnce = true;
    this.updateCameraZoom();
  }

  private createCharacterAnimations() {
    const charKeys = Array.from(new Set([...AVATARS.map((a) => a.id), ...VILLAGERS.map((v) => v.sprite), 'Villager']));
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

  public buildMap(mapId: MapId) {
    this.currentMap = mapId;
    const world = this.controller?.world;
    this.builtHouseLevel = world?.houseLevel === 2 ? 2 : 1;
    const def = getMapDef(mapId, world);

    // Clear previous map visuals and lingering emotes
    this.mapContainer.removeAll(true);
    this.clearDynamicFarmVisuals();
    for (const av of this.actors.values()) {
      av.emote?.destroy();
      av.emoteTimer?.remove(false);
      av.emote = undefined;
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
    for (const ff of this.fireflies) ff.gfx.destroy();
    this.fireflies = [];

    // Draw map stamps
    for (const st of def.stamps) {
      const img = this.add.image(st.tx * TILE_SIZE, st.ty * TILE_SIZE, st.sheet, st.frame).setOrigin(0, 0);
      if (st.layer === 'ground') img.setDepth(0);
      else if (st.layer === 'decor') img.setDepth(st.solid ? st.ty * TILE_SIZE + 6 : 2);
      else img.setDepth(8000);
      this.mapContainer.add(img);
    }

    // Add landmark badges, pet, villagers & atmospheric glows
    if (mapId === 'farm') {
      this.addMapLabel(11 * TILE_SIZE + 8, 6 * TILE_SIZE - 4, 'Kotak Kirim', '#3a2414');
      this.addMapLabel(5 * TILE_SIZE + 8, 6 * TILE_SIZE - 4, 'Kotak Pos', '#5c233a');
      this.addMapLabel(24 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Kandang', '#4a2b14');
      this.addMapLabel(32 * TILE_SIZE, 10 * TILE_SIZE - 2, 'Desa →', '#1f4430');
      this.addMapLabel(15 * TILE_SIZE + 8, 22 * TILE_SIZE + 6, '↓ Pantai', '#1c4c64');

      const petKind: PetKind = world?.couple?.petKind || 'cat';
      const petName = world?.couple?.petName || 'Miko';
      this.currentPetKind = petKind;
      this.catShadow = this.add.ellipse(12 * TILE_SIZE + 8, 9 * TILE_SIZE + 13, 10, 4, 0x000000, 0.22).setDepth(5);
      this.catSprite = this.add.sprite(12 * TILE_SIZE + 8, 9 * TILE_SIZE + 8, petKind, 0).setDepth(9 * TILE_SIZE + 8);
      this.catSprite.play(`${petKind}_idle`);
      this.catLabel = this.add
        .text(12 * TILE_SIZE + 8, 9 * TILE_SIZE - 2, petName, {
          fontSize: '6px',
          fontFamily: 'monospace',
          color: '#ffe3f0',
          stroke: '#331624',
          strokeThickness: 2,
          resolution: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(8600);

      for (let i = 0; i < 16; i++) {
        const bx = (3 + Math.random() * (def.width - 6)) * TILE_SIZE;
        const by = (4 + Math.random() * (def.height - 7)) * TILE_SIZE;
        const r = this.add.rectangle(bx, by, 2, 2, 0xe8ff8a, 0).setDepth(9400);
        this.fireflies.push({ gfx: r, bx, by, ph: Math.random() * 6.28 });
      }
    } else if (mapId === 'village') {
      this.addMapLabel(10 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Toko Benih', '#243a40');
      this.addMapLabel(7 * TILE_SIZE + 8, 7 * TILE_SIZE - 4, 'Papan', '#4a2b14');
      this.addMapLabel(16 * TILE_SIZE + 8, 14 * TILE_SIZE - 2, 'Bengkel', '#4e2918');
      this.addMapLabel(18 * TILE_SIZE + 8, 15 * TILE_SIZE - 4, 'Tungku', '#5c2614');
      this.addMapLabel(10 * TILE_SIZE, 12 * TILE_SIZE - 3, '🎪 Festival', '#5b1f48');
      this.addMapLabel(14 * TILE_SIZE, 1 * TILE_SIZE + 5, '↑ Tambang', '#2a2238');

      // Festive glowing lanterns in Alun-Alun Desa on Festival Days (Hari 14 & Hari 28)!
      if (world && getFestivalInfo(world.day).isOfficialDay) {
        const festCols = [0xff88b8, 0xffd166, 0x80e8ff, 0xc9a0ff];
        const pts: [number, number][] = [[8, 8], [16, 8], [8, 13], [15, 12], [11, 7], [13, 14]];
        pts.forEach(([lx, ly], idx) => {
          this.addAmbientGlow(lx * TILE_SIZE + 8, ly * TILE_SIZE + 4, 24, festCols[idx % festCols.length]);
        });
      }

      // Spawn all 6 dynamic villagers at their current scheduled position
      const mins = world?.minutes ?? 360;
      for (const vdef of VILLAGERS) {
        const sched = getVillagerScheduleTarget(vdef, mins);
        const cx = sched.tx * TILE_SIZE + 8;
        const cy = sched.ty * TILE_SIZE + 8;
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
        this.villagers.set(vdef.id, {
          def: vdef,
          sprite: sp,
          shadow: sh,
          label: lb,
          badge,
          dir: sched.dir,
          facingUntil: 0,
        });
      }
    } else if (mapId === 'house') {
      const bedLabelX = (this.builtHouseLevel === 2 ? 13 : 9) * TILE_SIZE;
      this.addMapLabel(bedLabelX, 2 * TILE_SIZE - 2, 'Kasur Berdua', '#4a1c28');
      this.addMapLabel(1 * TILE_SIZE + 8, 3 * TILE_SIZE - 2, 'Dapur', '#5a2a10');
    } else if (mapId === 'mine') {
      this.addMapLabel(10 * TILE_SIZE + 8, 2 * TILE_SIZE - 3, 'Tangga (Lt.1-5)', '#2a1f36');
      this.addMapLabel(10 * TILE_SIZE, 15 * TILE_SIZE - 2, '↓ Desa', '#2a1f36');
      // Warm cave torch glows flanking ladder & entrance
      for (const [tx, ty] of [[8, 2], [12, 2], [8, 13], [11, 13]] as [number, number][]) {
        this.addAmbientGlow(tx * TILE_SIZE + 8, ty * TILE_SIZE + 6, 30, 0xffa63d);
      }
    } else if (mapId === 'beach') {
      this.addMapLabel(13 * TILE_SIZE + 8, 1 * TILE_SIZE + 4, '↑ Kebun Kita', '#1f4430');
      this.addMapLabel(9 * TILE_SIZE, 7 * TILE_SIZE - 3, '🔥 Api Unggun', '#612512');
      this.addMapLabel(13 * TILE_SIZE + 8, 10 * TILE_SIZE - 2, '🎣 Dermaga Laut', '#164561');
      // Warm crackling beach campfire glow
      this.addAmbientGlow(9 * TILE_SIZE, 8 * TILE_SIZE, 34, 0xff8c38);
    }

    const bgColor =
      mapId === 'house'
        ? '#231814'
        : mapId === 'mine'
          ? '#18141e'
          : mapId === 'beach'
            ? '#2c7ea6'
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
    }
    this.placedVisuals.clear();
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
    for (const bv of this.beachForageVisuals.values()) {
      bv.tween?.stop();
      bv.sprite.destroy();
    }
    this.beachForageVisuals.clear();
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
  }

  public syncWorldVisuals() {
    if (!this.builtOnce || !this.controller?.world) return;
    const world = this.controller.world;

    // Switch map automatically if local player was teleported, or rebuild house on Lv.1 -> Lv.2 upgrade
    const local = this.controller.getLocalPlayer();
    if (local && local.map !== this.currentMap) {
      this.buildMap(local.map);
      return;
    }
    if (this.currentMap === 'house' && world.houseLevel !== this.builtHouseLevel) {
      this.buildMap('house');
      return;
    }

    // Sync farm plots, obstacles, placed craftables, selectable pet & livestock animals
    if (this.currentMap === 'farm') {
      // Sync selectable Pet appearance & name
      if (this.catSprite && world.couple) {
        if (world.couple.petKind !== this.currentPetKind) {
          this.currentPetKind = world.couple.petKind;
          this.catSprite.setTexture(this.currentPetKind, 0);
          this.catSprite.play(`${this.currentPetKind}_idle`);
        }
        this.catLabel?.setText(world.couple.petName || 'Miko');
      }

      // Plots
      for (const [k, pv] of this.plotVisuals.entries()) {
        if (!world.plots[k]) {
          pv.ripeBounce?.stop();
          pv.soil.destroy();
          pv.crop?.destroy();
          this.plotVisuals.delete(k);
        }
      }
      for (const [k, pl] of Object.entries(world.plots)) {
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

      // Placed Objects (Sprinklers, Shared Chests, Fences, Lanterns, Furnace & Artisan Machines)
      const placedMap = world.placedObjects || {};
      for (const [k, plv] of this.placedVisuals.entries()) {
        const cur = placedMap[k];
        if (!cur || cur.kind !== plv.kind) {
          plv.sprite.destroy();
          plv.glow?.destroy();
          plv.glowInner?.destroy();
          this.placedVisuals.delete(k);
        }
      }
      for (const [k, obj] of Object.entries(placedMap)) {
        if (this.placedVisuals.has(k)) continue;
        const [tx, ty] = k.split(',').map(Number);
        const cx = tx * TILE_SIZE + 8;
        const cy = ty * TILE_SIZE + 8;
        const texKey = `item_${obj.itemId}`;
        const sprite = this.add.image(cx, cy, this.textures.exists(texKey) ? texKey : 'item_place_chest').setDepth(cy + 2);
        let glow: Phaser.GameObjects.Arc | undefined;
        let glowInner: Phaser.GameObjects.Arc | undefined;
        if (obj.kind === 'lantern' || obj.kind === 'furnace') {
          glow = this.add.circle(cx, cy - 2, obj.kind === 'furnace' ? 22 : 26, obj.kind === 'furnace' ? 0xff7b2e : 0xffc857, 0).setDepth(9380).setBlendMode(Phaser.BlendModes.ADD);
          glowInner = this.add.circle(cx, cy - 2, 12, 0xfff0a8, 0).setDepth(9381).setBlendMode(Phaser.BlendModes.ADD);
        }
        this.placedVisuals.set(k, { sprite, glow, glowInner, kind: obj.kind });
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
        av.label.setText(ani.name);
        const prodEmoji = ani.kind === 'chicken' ? '🥚' : ani.kind === 'cow' ? '🥛' : '🍄';
        if (ani.productReady) {
          av.badge.setText(prodEmoji).setVisible(true);
        } else {
          av.badge.setVisible(false);
        }
      }
    }

    // Sync Gua Tambang mine nodes (rocks, copper, iron, gold, gems)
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
                  : `item_${node.gemId || 'gem_topaz'}`;
          sprite = this.add.image(cx, cy, this.textures.exists(itemKey) ? itemKey : 'item_stone').setDepth(cy + 2).setScale(1.02);
          if (node.kind === 'gem' || node.kind === 'gold') {
            glow = this.add
              .circle(cx, cy, 10, node.kind === 'gold' ? 0xffd24c : 0xc299ff, 0.22)
              .setDepth(cy)
              .setBlendMode(Phaser.BlendModes.ADD);
            tween = this.tweens.add({
              targets: glow,
              alpha: 0.42,
              scale: 1.2,
              duration: 900,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
          }
        }
        this.mineNodeVisuals.set(k, { sprite, glow, tween, tag });
      }
    }

    // Sync Pantai Selatan daily beach foraging (shells, coral, coconuts)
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
        av.shadow.destroy();
        av.label.destroy();
        av.heldSprite.destroy();
        av.emote?.destroy();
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
        shadow: sh,
        label: lb,
        heldSprite: held,
        heldItemId: null,
        avatar: p.avatar,
        targetX: p.x,
        targetY: p.y,
        dir: p.dir,
        moving: p.moving,
        actionUntil: 0,
        swinging: false,
      };
      this.actors.set(p.id, av);
    }

    if (av.avatar !== p.avatar) {
      av.avatar = p.avatar;
      av.sprite.setTexture(`char_${p.avatar}`, IDLE_FRAME[p.dir]);
    }
    const nextItemId = p.inventory[p.selectedSlot]?.itemId || null;
    if (av.heldItemId !== nextItemId) {
      av.heldItemId = nextItemId;
      if (nextItemId && this.textures.exists(`item_${nextItemId}`)) {
        av.heldSprite.setTexture(`item_${nextItemId}`);
      }
    }
    av.label.setText(p.inBed ? `${p.name} 💤` : p.name);
    av.sprite.setVisible(sameMap);
    av.shadow.setVisible(sameMap);
    av.label.setVisible(sameMap);
    av.heldSprite.setVisible(sameMap && Boolean(av.heldItemId) && !av.swinging && !p.inBed);
    if (av.emote) av.emote.setVisible(sameMap);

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

  public spawnEffect(effect: NonNullable<ActionResult['effect']>) {
    if (effect.map !== this.currentMap) return;
    const cx = effect.tx * TILE_SIZE + 8;
    const cy = effect.ty * TILE_SIZE + 8;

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

    const palette: Record<string, number[]> = {
      water: [0x6fd0ff, 0xa8e8ff, 0xffffff],
      dirt: [0xa66b41, 0x7c4a2a, 0xd49c68],
      wood: [0xc48b55, 0x8a5832, 0x6dbb5a],
      stone: [0x9aa4ad, 0x6b757e, 0xd8e0e6],
      leaf: [0x6dbb5a, 0xa0dc6c, 0x4b8f42],
      sparkle: [0xfff28a, 0xffb3d6, 0xffffff],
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
    if (this.currentMap !== 'village') return null;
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
    if (this.currentMap !== 'village') return;
    const world = this.controller.world;
    const local = this.controller.getLocalPlayer();
    if (!world || !local) return;

    const cday = getCalendarDay(world.day);
    const villageMap = getMapDef('village', world);

    for (const va of this.villagers.values()) {
      const sched = getVillagerScheduleTarget(va.def, world.minutes);
      const txPx = sched.tx * TILE_SIZE + 8;
      const tyPx = sched.ty * TILE_SIZE + 8;

      const dx = txPx - va.sprite.x;
      const dy = tyPx - va.sprite.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 1.5 && time > va.facingUntil) {
        const sp = 30 * dt;
        const stepX = Math.abs(dx) > 1 ? Math.sign(dx) * Math.min(Math.abs(dx), sp) : 0;
        const stepY = Math.abs(dy) > 1 ? Math.sign(dy) * Math.min(Math.abs(dy), sp) : 0;

        let movedX = false;
        let movedY = false;

        if (stepX !== 0) {
          const ntx = Math.floor((va.sprite.x + stepX) / TILE_SIZE);
          const nty = Math.floor(va.sprite.y / TILE_SIZE);
          if (!villageMap.solid[nty]?.[ntx]) {
            va.sprite.x += stepX;
            movedX = true;
          }
        }
        if (stepY !== 0) {
          const ntx = Math.floor(va.sprite.x / TILE_SIZE);
          const nty = Math.floor((va.sprite.y + stepY) / TILE_SIZE);
          if (!villageMap.solid[nty]?.[ntx]) {
            va.sprite.y += stepY;
            movedY = true;
          }
        }
        if (!movedX && !movedY) {
          va.sprite.x += (dx / dist) * sp * 0.7;
          va.sprite.y += (dy / dist) * sp * 0.7;
        }

        if (Math.abs(dx) >= Math.abs(dy)) va.dir = dx > 0 ? 'right' : 'left';
        else va.dir = dy > 0 ? 'down' : 'up';

        const animKey = `walk_${va.def.sprite}_${va.dir}`;
        if (va.sprite.anims.currentAnim?.key !== animKey || !va.sprite.anims.isPlaying) {
          va.sprite.play(animKey, true);
        }
      } else {
        if (dist <= 1.5 && time > va.facingUntil) {
          va.dir = sched.dir;
        }
        va.sprite.anims.stop();
        va.sprite.setFrame(IDLE_FRAME[va.dir]);
      }

      va.sprite.setDepth(va.sprite.y + 3);
      va.shadow.setPosition(va.sprite.x, va.sprite.y + 6).setDepth(va.sprite.y - 1);
      va.label.setPosition(va.sprite.x, va.sprite.y - 10);

      // Show floating quest completion (!) or birthday (🎂) marker
      const canFinish = Boolean(findCompletableQuestForNpc(world, local, va.def.id));
      const isBday = va.def.birthday === cday;
      const bounce = Math.sin(time / 220) * 1.6;
      if (canFinish) {
        va.badge.setText('❗').setPosition(va.sprite.x, va.sprite.y - 19 + bounce).setVisible(true);
      } else if (isBday) {
        va.badge.setText('🎂').setPosition(va.sprite.x, va.sprite.y - 19 + bounce).setVisible(true);
      } else {
        va.badge.setVisible(false);
      }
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
      return;
    }

    if (this.lastSyncedWorldRef !== world) {
      this.lastSyncedWorldRef = world;
      this.syncWorldVisuals();
    }

    this.updateLocalPlayerMovement(dt, time);
    this.updateRemoteActors(dt, time);
    this.updateVillagers(dt, time);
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
    }

    const moving = vx !== 0 || vy !== 0;
    let dir: Direction = local.dir;
    if (moving) {
      if (Math.abs(vx) > Math.abs(vy)) dir = vx < 0 ? 'left' : 'right';
      else dir = vy < 0 ? 'up' : 'down';

      const len = Math.hypot(vx, vy);
      const speed = 78;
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

    av.dir = dir;
    av.moving = moving;
    this.animateActor(av, time, local.inBed);

    // Check portal transition using dynamic House Lv.1/Lv.2 aware map definition
    const curTx = Math.floor(av.sprite.x / TILE_SIZE);
    const curTy = Math.floor((av.sprite.y + 4) / TILE_SIZE);
    const curMapDef = getMapDef(this.currentMap, world);
    const portal = curMapDef.portals.find((pt) => pt.tx === curTx && pt.ty === curTy);
    if (portal && this.portalCooldown <= 0 && !this.inputBlocked) {
      this.portalCooldown = 0.45;
      let destTx = portal.toTx;
      let destTy = portal.toTy;
      if (portal.toMap === 'house' && world.houseLevel === 2) {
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
      av.moving = p.moving || Math.hypot(p.x - av.sprite.x, p.y - av.sprite.y) > 1.5;
      this.animateActor(av, time, p.inBed);
    }
  }

  private animateActor(av: ActorVisual, time: number, inBed = false) {
    av.sprite.setDepth(av.sprite.y + 4);
    av.shadow.setPosition(av.sprite.x, av.sprite.y + 6).setDepth(av.sprite.y - 1);

    const def = av.heldItemId ? ITEM_BY_ID[av.heldItemId] : null;
    const showHeld = av.sprite.visible && Boolean(def) && !av.swinging && !inBed && this.textures.exists(`item_${av.heldItemId}`);
    const bob = av.moving ? Math.sin(time / 95) * 1.1 : Math.sin(time / 420) * 0.4;

    if (showHeld && def) {
      av.heldSprite.setVisible(true);
      if (def.category === 'tool') {
        const sideX = av.dir === 'left' ? -7 : 7;
        const sideY = av.dir === 'up' ? -1 : av.dir === 'down' ? 3 : 2;
        av.heldSprite
          .setPosition(av.sprite.x + sideX, av.sprite.y + sideY + bob)
          .setScale(0.76)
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
    if (this.currentMap !== 'farm' || !this.catSprite || !this.catShadow) return;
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
    this.catSprite.setDepth(this.catSprite.y + 2);
    this.catShadow.setPosition(this.catSprite.x, this.catSprite.y + 6).setDepth(this.catSprite.y - 1);
    this.catLabel?.setPosition(this.catSprite.x, this.catSprite.y - 9);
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

    // Flicker ambient glows (cave torches, beach campfire, festival plaza lanterns)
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

    // Fireflies glow at dusk/night on dry non-winter farm evenings
    const ffAlpha =
      m > 1100 && world.weather === 'cerah' && world.season !== 'Musim Dingin'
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
      for (let i = 0; i < 12; i++) {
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
    if (this.currentMap === 'farm' && (heldId === 'hoe' || heldId === 'watering_can')) {
      const lv = local.toolLevels?.[heldId] || 0;
      if (lv > 0) {
        tiles = getToolTargetTiles(local.dir, f.tx, f.ty, lv).filter(([tx, ty]) => isInBounds(map, tx, ty));
        color = heldId === 'watering_can' ? 0x8be2ff : 0xffdf7a;
      }
    }

    const pulse = 0.6 + 0.4 * Math.sin(time / 180);
    this.cursorGfx.lineStyle(1, color, pulse);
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
