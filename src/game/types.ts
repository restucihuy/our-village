import type { SfxName } from './audio';

export type MapId = 'farm' | 'house' | 'village' | 'mine' | 'beach' | 'forest' | 'greenhouse' | 'island';
export type Direction = 'down' | 'up' | 'left' | 'right';
export type EmoteId = 'heart' | 'smile' | 'wave' | 'sleep' | 'cute' | 'hug' | 'highfive';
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
  | 'jam'
  | 'bee_house'
  | 'coffee_maker'
  | 'loom';
export type AnimalKind = 'chicken' | 'cow' | 'pig' | 'sheep';
export type PetKind = 'cat' | 'cat_black' | 'cat_white' | 'dog';
export type UpgradeableToolId = 'hoe' | 'watering_can' | 'axe' | 'pickaxe';
export type MineNodeKind = 'rock' | 'copper' | 'iron' | 'gold' | 'iridium' | 'gem';
export type SkillId = 'farming' | 'mining' | 'fishing' | 'foraging' | 'combat';
export type ItemQuality = 0 | 1 | 2; // 0=Normal, 1=Perak (1.25x), 2=Emas (1.5x)
export type FruitTreeKind = 'apple' | 'orange' | 'peach' | 'mango';
export type MonsterKind = 'slime' | 'slime_ice' | 'bat' | 'skull' | 'flam' | 'slime_king' | 'flam_boss';
export type BundleRoomId = 'farm_bundle' | 'mine_bundle' | 'fish_bundle' | 'love_bundle';
export type HouseWallStyle = 'warm' | 'sakura' | 'stone' | 'night';
export type HouseFloorStyle = 'wood' | 'tatami' | 'marble' | 'pastel';
export type PartnerActionKind = 'hug' | 'highfive' | 'hold_hands';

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
    | 'furniture'
    | 'ring'
    | 'artifact';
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

export interface NpcHeartEventDef {
  hearts: number;
  title: string;
  text: string;
  rewardItemId: string;
  rewardQty: number;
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
  heartEvents?: NpcHeartEventDef[];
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
  daysOld?: number;
  isAdult?: boolean;
  fedToday?: boolean;
  brushedToday?: boolean;
  grazingOutside?: boolean;
  isChampion?: boolean;
  woolCooldown?: number;
}

export interface HorseState {
  owned: boolean;
  name: string;
  hearts: number; // 0..5
  daysOld: number;
  isAdult: boolean;
  brushedToday: boolean;
  tx: number;
  ty: number;
  map: MapId;
}

export interface IncubatorState {
  active: boolean;
  daysLeft: number;
  chickName?: string;
}

export type SpriteId = 'biru' | 'hijau' | 'merah';

export interface HarvestSpriteState {
  id: SpriteId;
  points: number;
  skillXp: number;
  skillLevel: number; // 1..5
  contractDays: number; // 0..7
  giftedToday: boolean;
  tx: number;
  ty: number;
}

export type VillageLightId = 'farm' | 'nature' | 'fire' | 'sea';

export interface StoryState {
  chapter: number; // 1..5 (6 = Epilogue completed)
  prologSeen: boolean;
  seenCutscenes: string[];
  completedChapters: number[];
  lightsLit: VillageLightId[];
  visitedForest: boolean;
  visitedIsland: boolean;
  visitedLighthouse: boolean;
  foundLanternCrystal: boolean;
  epilogueUnlocked: boolean;
  choiceNotes: string[];
}

export interface TvPendingDelivery {
  itemId: string;
  name: string;
  arriveDay: number;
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

export interface PolaroidPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  day: number;
  season: SeasonId;
  map: MapId;
}

export interface MailGiftEntry {
  id: string;
  fromNpcId: string;
  fromName: string;
  text: string;
  itemId: string;
  qty: number;
  day: number;
  claimed: boolean;
}

export interface BeeHouseState {
  days: number;
  readyItem?: string; // 'honey_wild' | 'honey_flower'
}

export interface CoupleState {
  married: boolean;
  marriedDay?: number;
  petKind: PetKind;
  petName: string;
  secondPetAdopted?: boolean;
  secondPetName?: string;
  loveLetters: LoveLetter[];
  memories: MemoryEntry[];
  polaroids?: PolaroidPhoto[];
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
  toolLevels: Record<UpgradeableToolId, number>; // 0=Dasar, 1=Tembaga, 2=Besi, 3=Emas, 4=Mystrile
  toolXp?: Record<UpgradeableToolId, number>; // Mastery EXP 0..100+
  fatigue?: number; // 0..100 Harvest Moon fatigue meter
  ridingHorse?: boolean;
  skills: Record<SkillId, SkillProgress>;
  rings: [string | null, string | null]; // 2 ring equip slots
  picnicBuffDay?: number;
  coffeeBuffUntil?: number; // in-game minutes when coffee speed buff expires
  coffeeBuffDay?: number;
  highFiveBuffUntil?: number;
  holdingHandsWith?: string | null;
  petFollowing?: boolean;
  huggedPartnerDay?: number;
  highFivedDay?: number;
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
  islandPlots: Record<string, PlotState>;
  fruitTrees: Record<string, FruitTreeState>;
  obstacles: Record<string, ObstacleState>;
  placedObjects: Record<string, PlacedObjectState>; // key "x,y" on farm
  beeHouses: Record<string, BeeHouseState>; // key "x,y" on farm
  chests: Record<string, (InventorySlot | null)[]>; // key "x,y" on farm -> 18 slots
  animals: FarmAnimal[];
  horse: HorseState;
  incubator: IncubatorState;
  sprites: Record<SpriteId, HarvestSpriteState>;
  story: StoryState;
  powerBerries: string[];
  totalTilesTilled: number;
  goddessOfferings: number;
  goddessOfferedToday: boolean;
  tvOwnedItems: string[];
  tvPendingOrders: TvPendingDelivery[];
  tvUnlockedRecipes: string[];
  chickenSumoWon: boolean;
  mineFloor: number; // 1..10
  maxMineFloorUnlocked: number; // 1..10
  mineNodes: Record<string, MineNodeState>; // key "x,y" in current mine floor
  mineStairKey: string | null;
  mineStairRevealed: boolean;
  mineMonsters: MineMonsterState[];
  mineChestClaimedFloors: number[];
  bossDefeatedFloors: number[];
  monsterKills: Record<string, number>;
  guildClaimedIds: string[];
  beachForage: Record<string, BeachForageState>; // key "x,y" on beach
  forestNodes: Record<string, ForestNodeState>; // key "x,y" in forest
  forestForage: Record<string, BeachForageState>; // key "x,y" in forest
  islandForage: Record<string, BeachForageState>; // key "x,y" on island
  artifactSpots: Record<string, string>; // key "map:x,y" -> artifactId
  boatRepaired: boolean;
  sunsetLighthouseDoneDay?: number;
  museumDonated: string[];
  museumClaimedMilestones: number[];
  iridiumRodUnlocked: boolean;
  extraBagUnlocked: boolean;
  greenhouseUnlocked: boolean;
  forestUnlocked: boolean;
  fruitTreesUnlocked: boolean;
  picnicGazeboUnlocked: boolean;
  bundles: Record<BundleRoomId, string[]>;
  picnicDoneDay?: number;
  houseLevel: 1 | 2 | 3;
  houseWallStyle: HouseWallStyle;
  houseFloorStyle: HouseFloorStyle;
  houseFurniture: Record<string, HouseFurnitureState>; // key "x,y" inside house
  couple: CoupleState;
  shippingBin: Record<string, number>; // key = itemId or "itemId@q1" / "itemId@q2"
  catPettedToday: boolean;
  friendships: Record<string, NpcFriendship>;
  npcHeartEventsSeen: string[]; // "npcId:hearts"
  mailGifts: MailGiftEntry[];
  festivalSoupDonated: Record<string, { itemId: string; quality: ItemQuality }>;
  festivalGrangeSlots: (InventorySlot | null)[];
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
  isHeartEvent?: boolean;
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
  | 'community_hall'
  | 'museum'
  | 'guild'
  | 'island_boat'
  | 'house_decor'
  | 'tv'
  | 'sprites'
  | 'goddess'
  | 'story'
  | 'chicken_sumo';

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
  openStoryCutscene?: string;
  chestKey?: string;
  artisanKind?: 'furnace' | 'mayo' | 'cheese' | 'jam' | 'coffee_maker' | 'loom';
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
  | { type: 'charge_use_tile'; playerId: string; map: MapId; tx: number; ty: number; dir: Direction; selectedSlot: number }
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
  | { type: 'quick_stack_chest'; playerId: string; chestKey: string }
  | { type: 'sort_inventory'; playerId: string; chestKey?: string }
  | { type: 'buy_animal'; playerId: string; kind: AnimalKind; name: string }
  | { type: 'pet_animal'; playerId: string; animalId: string }
  | { type: 'brush_animal'; playerId: string; animalId: string }
  | { type: 'feed_all_animals'; playerId: string }
  | { type: 'toggle_graze_bell'; playerId: string }
  | { type: 'start_incubator'; playerId: string; chickName?: string }
  | { type: 'adopt_horse'; playerId: string; name: string }
  | { type: 'brush_horse'; playerId: string }
  | { type: 'toggle_ride_horse'; playerId: string }
  | { type: 'whistle_horse'; playerId: string }
  | { type: 'win_chicken_sumo'; playerId: string; animalId?: string }
  | { type: 'watch_tv_recipe'; playerId: string; recipeId: string }
  | { type: 'buy_tv_shop'; playerId: string; tvItemId: string }
  | { type: 'gift_sprite'; playerId: string; spriteId: SpriteId; slotIndex: number }
  | { type: 'hire_sprite'; playerId: string; spriteId: SpriteId; days: 3 | 7 }
  | { type: 'offer_goddess'; playerId: string; slotIndex: number }
  | { type: 'boil_spa_egg'; playerId: string }
  | { type: 'complete_story_chapter'; playerId: string; chapter: number }
  | { type: 'mark_cutscene_seen'; playerId: string; cutsceneId: string; choiceNote?: string }
  | { type: 'story_cutscene'; cutsceneId: string }
  | { type: 'upgrade_tool'; playerId: string; toolId: UpgradeableToolId }
  | { type: 'craft_sword'; playerId: string; swordId: string }
  | { type: 'upgrade_house'; playerId: string }
  | { type: 'set_house_style'; playerId: string; wallStyle?: HouseWallStyle; floorStyle?: HouseFloorStyle }
  | { type: 'pickup_furniture'; playerId: string; key: string }
  | { type: 'change_mine_floor'; playerId: string; floor: number }
  | { type: 'descend_mine'; playerId: string }
  | { type: 'open_mine_chest'; playerId: string }
  | { type: 'attack_monster'; playerId: string; tx: number; ty: number; weaponId: string }
  | { type: 'player_hit'; playerId: string; damage: number }
  | { type: 'use_bomb'; playerId: string; tx: number; ty: number }
  | { type: 'equip_ring'; playerId: string; slotIndex: number; ringSlot: 0 | 1 }
  | { type: 'unequip_ring'; playerId: string; ringSlot: 0 | 1 }
  | { type: 'claim_guild'; playerId: string; goalId: string }
  | { type: 'donate_museum'; playerId: string; itemId: string }
  | { type: 'claim_museum_milestone'; playerId: string; milestone: number }
  | { type: 'repair_boat'; playerId: string; useGoldShortcut?: boolean }
  | { type: 'do_lighthouse_sunset'; playerId: string }
  | { type: 'contribute_bundle'; playerId: string; bundleId: BundleRoomId; slotId: string }
  | { type: 'unlock_forest_manual'; playerId: string }
  | { type: 'onsen_heal'; playerId: string }
  | { type: 'do_picnic'; playerId: string }
  | { type: 'change_avatar'; playerId: string; avatar: string }
  | { type: 'send_love_letter'; playerId: string; text: string }
  | { type: 'change_pet'; playerId: string; petKind: PetKind; petName: string }
  | { type: 'toggle_pet_follow'; playerId: string }
  | { type: 'adopt_second_pet'; playerId: string; petName: string }
  | { type: 'partner_action'; playerId: string; action: PartnerActionKind }
  | { type: 'save_polaroid'; playerId: string; photo: PolaroidPhoto }
  | { type: 'claim_mail_gift'; playerId: string; mailId: string }
  | { type: 'celebrate_wedding'; playerId: string }
  | { type: 'festival_soup_donate'; playerId: string; slotIndex: number }
  | { type: 'festival_grange_set'; playerId: string; grangeIndex: number; slotIndex: number }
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
