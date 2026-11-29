import type { SfxName } from './audio';

export type MapId = 'farm' | 'house' | 'village' | 'mine' | 'beach' | 'forest' | 'greenhouse';
export type Direction = 'down' | 'up' | 'left' | 'right';
export type EmoteId = 'heart' | 'smile' | 'wave' | 'sleep' | 'cute';
export type SeasonId = 'Musim Semi' | 'Musim Panas' | 'Musim Gugur' | 'Musim Dingin';
export type WeatherId = 'cerah' | 'hujan' | 'salju';
export type PlaceableKind =
  | 'sprinkler'
  | 'sprinkler_super'
  | 'chest'
  | 'fence'
  | 'fence_stone'
  | 'path_stone'
  | 'lantern'
  | 'furnace'
  | 'mayo'
  | 'cheese'
  | 'jam';
export type AnimalKind = 'chicken' | 'cow' | 'pig';
export type PetKind = 'cat' | 'cat_black' | 'cat_white' | 'dog';
export type UpgradeableToolId = 'hoe' | 'watering_can' | 'axe' | 'pickaxe';
export type MineNodeKind = 'rock' | 'copper' | 'iron' | 'gold' | 'iridium' | 'gem';
export type SkillId = 'farming' | 'mining' | 'fishing' | 'foraging' | 'combat';
export type ItemQuality = 0 | 1 | 2; // 0=Normal, 1=Perak (1.25x), 2=Emas (1.5x)
export type FruitTreeKind = 'apple' | 'orange' | 'peach';
export type MonsterKind = 'slime' | 'slime_ice' | 'bat' | 'skull' | 'flam';
export type BundleRoomId = 'farm_bundle' | 'mine_bundle' | 'fish_bundle' | 'love_bundle';

export interface CropDef {
  id: string;
  name: string;
  seedId: string;
  cropItemId: string;
  seasons: SeasonId[];
  growDays: number;
  regrowDays: number;
  row: number;
  seedPrice: number;
  sellPrice: number;
  bonusChance?: number;
  description: string;
}

export interface ItemDef {
  id: string;
  name: string;
  category:
    | 'tool'
    | 'weapon'
    | 'seed'
    | 'sapling'
    | 'crop'
    | 'resource'
    | 'food'
    | 'fish'
    | 'placeable'
    | 'animal'
    | 'furniture';
  icon: string;
  stackable: boolean;
  cropId?: string;
  treeKind?: FruitTreeKind;
  seasons?: SeasonId[];
  placeKind?: PlaceableKind;
  attackDamage?: number;
  buyPrice?: number;
  sellPrice: number;
  energyRestore?: number;
  hpRestore?: number;
  description: string;
}

export interface FishDef {
  id: string;
  name: string;
  location: 'pond' | 'ocean';
  seasons: SeasonId[];
  weather: 'any' | 'hujan';
  difficulty: number; // 1..4
  weight: number;
}

export interface RecipeIngredient {
  itemId: string; // exact itemId or 'ANY_FISH'
  qty: number;
}

export interface RecipeDef {
  id: string;
  outputId: string;
  outputQty: number;
  reqSkill?: SkillId;
  reqLevel?: number;
  ingredients: RecipeIngredient[];
}

export interface NpcScheduleStep {
  time: number;
  map?: MapId;
  tx: number;
  ty: number;
  dir: Direction;
  place: string;
  patrolRadius?: number;
}

export interface VillagerDef {
  id: string;
  name: string;
  title: string;
  sprite: string;
  face: string;
  role: 'shopkeeper' | 'villager';
  birthday: number; // 1..28
  bio: string;
  loves: string[];
  likes: string[];
  giftPerk?: { hearts: number; itemId: string; qty: number; text: string };
  dialogues: {
    low: string[];
    mid: string[];
    high: string[];
  };
  schedule: NpcScheduleStep[];
}

export interface CalendarEventDef {
  day: number;
  title: string;
  description: string;
}

export interface NpcFriendship {
  points: number;
  talkedToday: boolean;
  giftedToday: boolean;
  perkClaimed: boolean;
  knownLoves: string[];
  knownLikes: string[];
}

export type QuestKind = 'delivery' | 'story_meet' | 'story_harvest' | 'story_ship' | 'story_fish';
export type QuestStatus = 'available' | 'active' | 'completed';

export interface QuestState {
  id: string;
  kind: QuestKind;
  title: string;
  description: string;
  giverNpcId: string;
  itemId?: string;
  targetQty: number;
  progress: number;
  rewardGold: number;
  rewardFriendship: number;
  status: QuestStatus;
  expiresOnDay?: number;
}

export interface InventorySlot {
  itemId: string;
  qty: number;
  quality?: ItemQuality;
}

export interface PlotState {
  tilled: boolean;
  watered: boolean;
  fertilized?: boolean;
  cropId?: string;
  daysGrown: number;
  stage: number; // 0..3
  ripe: boolean;
}

export type ObstacleKind = 'tree' | 'rock' | 'weed' | 'stump';

export interface ObstacleState {
  kind: ObstacleKind;
  hp: number;
}

export interface PlacedObjectState {
  kind: PlaceableKind;
  itemId: string;
}

export interface FruitTreeState {
  kind: FruitTreeKind;
  daysGrown: number;
  stage: number; // 0..3 (3 = dewasa)
  fruitReady: boolean;
  daysSinceFruit: number;
}

export interface FarmAnimal {
  id: string;
  kind: AnimalKind;
  name: string;
  hearts: number; // 0..5
  pettedToday: boolean;
  productReady: boolean;
  tx: number;
  ty: number;
}

export interface MineNodeState {
  kind: MineNodeKind;
  hp: number;
  gemId?: string;
}

export interface MineMonsterState {
  id: string;
  kind: MonsterKind;
  x: number; // world px
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  dropId: string;
}

export interface ForestNodeState {
  kind: 'hardwood_stump';
  hp: number;
}

export interface BeachForageState {
  itemId: string;
}

export interface HouseFurnitureState {
  itemId: string;
}

export interface LoveLetter {
  id: string;
  fromName: string;
  text: string;
  day: number;
  season: SeasonId;
}

export interface MemoryEntry {
  id: string;
  icon: string;
  title: string;
  day: number;
  season: SeasonId;
}

export interface CoupleState {
  married: boolean;
  marriedDay?: number;
  petKind: PetKind;
  petName: string;
  loveLetters: LoveLetter[];
  memories: MemoryEntry[];
  campfireUsedToday: boolean;
  festivalDoneOnDay?: number;
}

export interface ShippingEntry {
  itemId: string;
  qty: number;
  unitPrice: number;
  quality?: ItemQuality;
}

export interface DaySummary {
  dayFinished: number;
  season: SeasonId;
  entries: ShippingEntry[];
  totalGold: number;
  passedOut: boolean;
  tomorrowWeather?: WeatherId;
  seasonChangedTo?: SeasonId;
  eventNote?: string;
}

export interface SkillProgress {
  xp: number;
  level: number; // 1..10
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  ts: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  avatar: string;
  map: MapId;
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  energy: number;
  maxEnergy: number;
  hp: number;
  maxHp: number;
  waterLevel: number;
  maxWater: number;
  selectedSlot: number;
  inventory: (InventorySlot | null)[];
  toolLevels: Record<UpgradeableToolId, number>; // 0=Dasar, 1=Tembaga, 2=Besi, 3=Emas
  skills: Record<SkillId, SkillProgress>;
  picnicBuffDay?: number;
  inBed: boolean;
}

export interface WorldState {
  version: number;
  villageName: string;
  day: number;
  year: number;
  season: SeasonId;
  weather: WeatherId;
  tomorrowWeather: WeatherId;
  minutes: number;
  gold: number;
  plots: Record<string, PlotState>;
  greenhousePlots: Record<string, PlotState>;
  fruitTrees: Record<string, FruitTreeState>;
  obstacles: Record<string, ObstacleState>;
  placedObjects: Record<string, PlacedObjectState>; // key "x,y" on farm
  chests: Record<string, (InventorySlot | null)[]>; // key "x,y" on farm -> 18 slots
  animals: FarmAnimal[];
  mineFloor: number; // 1..10
  maxMineFloorUnlocked: number; // 1..10
  mineNodes: Record<string, MineNodeState>; // key "x,y" in current mine floor
  mineStairKey: string | null;
  mineStairRevealed: boolean;
  mineMonsters: MineMonsterState[];
  mineChestClaimedFloors: number[];
  beachForage: Record<string, BeachForageState>; // key "x,y" on beach
  forestNodes: Record<string, ForestNodeState>; // key "x,y" in forest
  forestForage: Record<string, BeachForageState>; // key "x,y" in forest
  greenhouseUnlocked: boolean;
  forestUnlocked: boolean;
  fruitTreesUnlocked: boolean;
  picnicGazeboUnlocked: boolean;
  bundles: Record<BundleRoomId, string[]>;
  picnicDoneDay?: number;
  houseLevel: 1 | 2;
  houseFurniture: Record<string, HouseFurnitureState>; // key "x,y" inside house
  couple: CoupleState;
  shippingBin: Record<string, number>; // key = itemId or "itemId@q1" / "itemId@q2"
  catPettedToday: boolean;
  friendships: Record<string, NpcFriendship>;
  quests: QuestState[];
  completedQuestCount: number;
  totalHarvested: number;
  totalShipped: number;
  totalFishCaught: number;
  totalMined: number;
  totalMonstersSlain: number;
  metNpcIds: string[];
  daySummary: DaySummary | null;
  players: Record<string, PlayerProfile>;
}

export interface DialoguePayload {
  speaker: string;
  subtitle?: string;
  face?: string;
  text: string;
  npcId?: string;
  hearts?: number;
  isBirthday?: boolean;
  canShop?: boolean;
  completableQuestId?: string;
  completableQuestTitle?: string;
}

export type ModalType =
  | 'shop'
  | 'shipping'
  | 'summary'
  | 'board'
  | 'kitchen'
  | 'chest'
  | 'barn'
  | 'blacksmith'
  | 'artisan'
  | 'couple'
  | 'festival'
  | 'mine'
  | 'community_hall';

export interface ActionResult {
  ok: boolean;
  message?: string;
  sfx?: SfxName;
  effect?: {
    kind: 'water' | 'dirt' | 'wood' | 'stone' | 'leaf' | 'sparkle' | 'heart' | 'slash' | 'bomb' | 'steam';
    map: MapId;
    tx: number;
    ty: number;
    text?: string;
  };
  worldChanged?: boolean;
  openModal?: ModalType;
  chestKey?: string;
  artisanKind?: 'furnace' | 'mayo' | 'cheese' | 'jam';
  startFishing?: { fishId: string; tx: number; ty: number; usedBait?: boolean };
  dialogue?: DialoguePayload;
}

export type NetMessage =
  | { type: 'hello'; playerId: string; name: string; avatar: string }
  | { type: 'snapshot'; world: WorldState; hostId: string }
  | { type: 'move'; playerId: string; map: MapId; x: number; y: number; dir: Direction; moving: boolean; selectedSlot: number }
  | { type: 'emote'; playerId: string; emote: EmoteId }
  | { type: 'chat'; playerId: string; text: string }
  | { type: 'swing'; playerId: string; itemId: string; dir: Direction; tx: number; ty: number }
  | { type: 'use_tile'; playerId: string; map: MapId; tx: number; ty: number; selectedSlot: number }
  | { type: 'interact'; playerId: string; map: MapId; tx: number; ty: number; selectedSlot: number }
  | { type: 'talk_npc'; playerId: string; npcId: string }
  | { type: 'gift_npc'; playerId: string; npcId: string; slotIndex: number }
  | { type: 'accept_quest'; playerId: string; questId: string }
  | { type: 'complete_quest'; playerId: string; questId: string }
  | { type: 'catch_fish'; playerId: string; fishId: string; usedBait?: boolean }
  | { type: 'cook'; playerId: string; recipeId: string }
  | { type: 'craft'; playerId: string; recipeId: string }
  | { type: 'artisan'; playerId: string; recipeId: string }
  | { type: 'chest_deposit'; playerId: string; chestKey: string; slotIndex: number; qty: number }
  | { type: 'chest_withdraw'; playerId: string; chestKey: string; chestSlotIndex: number; qty: number }
  | { type: 'buy_animal'; playerId: string; kind: AnimalKind; name: string }
  | { type: 'pet_animal'; playerId: string; animalId: string }
  | { type: 'upgrade_tool'; playerId: string; toolId: UpgradeableToolId }
  | { type: 'craft_sword'; playerId: string; swordId: string }
  | { type: 'upgrade_house'; playerId: string }
  | { type: 'change_mine_floor'; playerId: string; floor: number }
  | { type: 'descend_mine'; playerId: string }
  | { type: 'open_mine_chest'; playerId: string }
  | { type: 'attack_monster'; playerId: string; tx: number; ty: number; weaponId: string }
  | { type: 'player_hit'; playerId: string; damage: number }
  | { type: 'use_bomb'; playerId: string; tx: number; ty: number }
  | { type: 'contribute_bundle'; playerId: string; bundleId: BundleRoomId; slotId: string }
  | { type: 'unlock_forest_manual'; playerId: string }
  | { type: 'onsen_heal'; playerId: string }
  | { type: 'do_picnic'; playerId: string }
  | { type: 'change_avatar'; playerId: string; avatar: string }
  | { type: 'send_love_letter'; playerId: string; text: string }
  | { type: 'change_pet'; playerId: string; petKind: PetKind; petName: string }
  | { type: 'celebrate_wedding'; playerId: string }
  | { type: 'complete_festival'; playerId: string; score: number }
  | { type: 'buy'; playerId: string; itemId: string; qty: number }
  | { type: 'sell'; playerId: string; slotIndex: number; qty: number }
  | { type: 'ship'; playerId: string; slotIndex: number; qty: number }
  | { type: 'eat'; playerId: string; slotIndex: number }
  | { type: 'gift'; playerId: string; targetId: string; slotIndex: number }
  | { type: 'sleep_toggle'; playerId: string; inBed: boolean }
  | { type: 'confirm_summary'; playerId: string }
  | { type: 'action_feedback'; targetPlayerId: string; result: ActionResult }
  | { type: 'effect'; effect: NonNullable<ActionResult['effect']> }
  | { type: 'toast'; text: string };
