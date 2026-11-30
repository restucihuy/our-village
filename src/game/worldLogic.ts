import {
  HARVEST_SPRITES,
  HARVEST_SPRITE_BY_ID,
  POWER_BERRIES,
  STORY_CHAPTERS,
  TV_COOKING_SHOWS,
  TV_SHOP_CATALOG,
} from '../data/story';
import {
  ANIMAL_BY_KIND,
  ARTISAN_RECIPES,
  AVATARS,
  BOAT_REPAIR_COST,
  BUNDLE_BY_ID,
  CALENDAR_EVENTS,
  COMMUNITY_BUNDLES,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  CROP_BY_ID,
  FISH_BY_ID,
  FISH_LIST,
  FRUIT_TREES,
  GUILD_GOALS,
  HOUSE_FLOOR_STYLES,
  HOUSE_WALL_STYLES,
  ITEM_BY_ID,
  MONSTER_DEFS,
  MUSEUM_ITEMS,
  MUSEUM_MILESTONES,
  PET_CATALOG,
  SEASONS,
  SEASON_FESTIVALS,
  SKILL_BY_ID,
  SWORD_FORGE_CATALOG,
  TOOL_TIER_NAMES,
  TOOL_UPGRADE_COSTS,
  VILLAGERS,
  VILLAGER_BY_ID,
  isAvatarUnlocked,
} from './catalog';
import { MAPS, TILE_SIZE, getMapDef, isInBounds, tileKey } from './maps';
import type {
  ActionResult,
  AnimalKind,
  BeachForageState,
  BundleRoomId,
  CalendarEventDef,
  CoupleState,
  DaySummary,
  Direction,
  FarmAnimal,
  FishDef,
  ForestNodeState,
  HarvestSpriteState,
  HorseState,
  HouseFloorStyle,
  HouseWallStyle,
  IncubatorState,
  InventorySlot,
  ItemQuality,
  MapId,
  MineMonsterState,
  MineNodeState,
  MonsterKind,
  NpcFriendship,
  NpcScheduleStep,
  ObstacleState,
  PartnerActionKind,
  PetKind,
  PlayerProfile,
  PlotState,
  PolaroidPhoto,
  QuestState,
  RecipeDef,
  SeasonId,
  ShippingEntry,
  SkillId,
  SkillProgress,
  SpriteId,
  StoryState,
  UpgradeableToolId,
  VillagerDef,
  WeatherId,
  WorldState,
} from './types';

export const SAVE_STORAGE_KEY = 'our_village_save_v1';
export const SAVE_SLOT_KEYS = ['our_village_save_v1', 'our_village_save_slot_2', 'our_village_save_slot_3'] as const;
export const INVENTORY_SIZE = 24;
export const EXTRA_INVENTORY_SIZE = 36;
export const CHEST_SIZE = 18;
export const HOUSE_LV3_UPGRADE_COST = { gold: 2200, wood: 50, hardwood: 12, bar_iron: 5 };
export const START_MINUTES = 360; // 06:00
export const PASSOUT_MINUTES = 1560; // 02:00 next day
export const MAX_FRIENDSHIP_POINTS = 500;
export const MAX_ANIMALS = 8;
export const MAX_MINE_FLOOR = 10;
export const HOUSE_UPGRADE_COST = { gold: 800, wood: 25, stone: 15 };
export const FOREST_MANUAL_UNLOCK_COST = 500;
export const WEDDING_RING_PRICE = 1000;
export const WATERING_CAP_BY_LEVEL = [20, 30, 45, 60, 80] as const;
export const SKILL_XP_THRESHOLDS = [0, 80, 200, 380, 620, 950, 1380, 1920, 2600, 3450] as const;
export const HORSE_ADOPT_COST = 300;
export const TOOL_MASTERY_MAX_XP = 100;

interface DailyOrderTemplate {
  giverNpcId: string;
  itemId: string;
  targetQty: number;
  rewardGold: number;
  rewardFriendship: number;
  title: string;
  description: string;
}

const DAILY_ORDER_POOL: DailyOrderTemplate[] = [
  {
    giverNpcId: 'bu_siti',
    itemId: 'crop_lobak',
    targetQty: 2,
    rewardGold: 160,
    rewardFriendship: 60,
    title: 'Sup Lobak Bu Siti',
    description: 'Bu Siti ingin memasak sup hangat untuk warga. Antar 2 Lobak Segar kepadanya!',
  },
  {
    giverNpcId: 'kang_joko',
    itemId: 'wood',
    targetQty: 6,
    rewardGold: 95,
    rewardFriendship: 60,
    title: 'Kayu Perbaikan Balai',
    description: 'Kang Joko butuh 6 Kayu untuk memperbaiki kursi taman desa.',
  },
  {
    giverNpcId: 'teh_mei',
    itemId: 'crop_tulip',
    targetQty: 1,
    rewardGold: 135,
    rewardFriendship: 70,
    title: 'Rangkaian Bunga Tulip',
    description: 'Teh Mei mencari 1 Bunga Tulip segar untuk menghias kedai tehnya.',
  },
  {
    giverNpcId: 'rino',
    itemId: 'fiber',
    targetQty: 3,
    rewardGold: 65,
    rewardFriendship: 55,
    title: 'Mainan Kucing Miko',
    description: 'Rino ingin merangkai 3 Serat Rumput jadi mainan lucu untuk kucing Miko!',
  },
  {
    giverNpcId: 'bu_siti',
    itemId: 'fish_mas',
    targetQty: 1,
    rewardGold: 150,
    rewardFriendship: 65,
    title: 'Ikan Mas untuk Makan Malam',
    description: 'Bu Siti ingin membakar 1 Ikan Mas dari kolam kebun kalian!',
  },
  {
    giverNpcId: 'kang_joko',
    itemId: 'stone',
    targetQty: 4,
    rewardGold: 100,
    rewardFriendship: 60,
    title: 'Batu Pijakan Taman',
    description: 'Kang Joko memerlukan 4 Batu dari kebun kalian untuk merapikan jalan desa.',
  },
  {
    giverNpcId: 'pak_budi',
    itemId: 'fish_nila',
    targetQty: 1,
    rewardGold: 180,
    rewardFriendship: 70,
    title: 'Nila Segar Pak Budi',
    description: 'Pak Budi ingin mencicipi 1 Nila Segar hasil pancingan kalian berdua.',
  },
  {
    giverNpcId: 'tuan_arga',
    itemId: 'wood',
    targetQty: 8,
    rewardGold: 120,
    rewardFriendship: 65,
    title: 'Papan Pengumuman Baru',
    description: 'Tuan Arga memesan 8 Kayu untuk memoles papan pengumuman desa.',
  },
  {
    giverNpcId: 'rino',
    itemId: 'fish_udang',
    targetQty: 1,
    rewardGold: 165,
    rewardFriendship: 70,
    title: 'Udang Sungai untuk Rino',
    description: 'Rino penasaran banget lihat 1 Udang Sungai dari kolam kebun!',
  },
  {
    giverNpcId: 'teh_mei',
    itemId: 'snack_tea',
    targetQty: 1,
    rewardGold: 85,
    rewardFriendship: 60,
    title: 'Daun Teh Melati',
    description: 'Teh Mei kehabisan stok Teh Melati untuk racikan sore ini. Antar 1 Teh Melati!',
  },
];

export function getSeasonAndYear(day: number): { season: SeasonId; year: number; dayOfSeason: number } {
  const safe = Math.max(1, day) - 1;
  const seasonIdx = Math.floor(safe / 28) % 4;
  const year = Math.floor(safe / 112) + 1;
  const dayOfSeason = (safe % 28) + 1;
  return { season: SEASONS[seasonIdx], year, dayOfSeason };
}

export function getCalendarDay(day: number): number {
  return getSeasonAndYear(day).dayOfSeason;
}

export function rollWeatherForSeason(season: SeasonId, rng = Math.random): WeatherId {
  const r = rng();
  if (season === 'Musim Dingin') return r < 0.55 ? 'salju' : 'cerah';
  if (season === 'Musim Panas') return r < 0.24 ? 'hujan' : 'cerah';
  return r < 0.32 ? 'hujan' : 'cerah';
}

export function getWeatherLabel(weather: WeatherId): string {
  if (weather === 'hujan') return '🌧️ Hujan';
  if (weather === 'salju') return '❄️ Salju';
  return '☀️ Cerah';
}

export function getBirthdayVillagers(day: number): VillagerDef[] {
  const cday = getCalendarDay(day);
  return VILLAGERS.filter((v) => v.birthday === cday);
}

export function getCalendarEvent(day: number): CalendarEventDef | null {
  const cday = getCalendarDay(day);
  return CALENDAR_EVENTS.find((e) => e.day === cday) || null;
}

export function getVillagerScheduleTarget(
  villager: VillagerDef,
  minutes: number,
  world?: Pick<WorldState, 'forestUnlocked'> | null
): NpcScheduleStep {
  let chosen = villager.schedule[0];
  let fallback = villager.schedule[0];
  for (const step of villager.schedule) {
    if (minutes >= step.time) {
      chosen = step;
      if (step.map !== 'forest') fallback = step;
    }
  }
  if (chosen.map === 'forest' && world && !world.forestUnlocked) {
    return fallback;
  }
  return chosen;
}

export function createDefaultSkills(): Record<SkillId, SkillProgress> {
  return {
    farming: { xp: 0, level: 1 },
    mining: { xp: 0, level: 1 },
    fishing: { xp: 0, level: 1 },
    foraging: { xp: 0, level: 1 },
    combat: { xp: 0, level: 1 },
  };
}

export function getSkillLevel(player: PlayerProfile | null | undefined, skill: SkillId): number {
  return player?.skills?.[skill]?.level || 1;
}

export function getXpForNextLevel(level: number): number | null {
  if (level >= SKILL_XP_THRESHOLDS.length) return null;
  return SKILL_XP_THRESHOLDS[level];
}

export function addSkillXp(player: PlayerProfile, skill: SkillId, amount: number): string | null {
  if (amount <= 0) return null;
  if (!player.skills) player.skills = createDefaultSkills();
  if (!player.skills[skill]) player.skills[skill] = { xp: 0, level: 1 };
  const st = player.skills[skill];
  st.xp += amount;
  let newLv = st.level;
  while (newLv < SKILL_XP_THRESHOLDS.length && st.xp >= SKILL_XP_THRESHOLDS[newLv]) {
    newLv++;
  }
  if (newLv > st.level) {
    st.level = newLv;
    if (skill === 'combat') {
      player.maxHp = 100 + (newLv - 1) * 10;
      player.hp = player.maxHp;
    }
    const def = SKILL_BY_ID[skill];
    const milestone = def?.milestones.find((m) => m.level === newLv);
    return `🎓 Naik Level! ${def?.icon || '⭐'} ${def?.name || skill} Lv.${newLv}${milestone ? ` — ${milestone.perk}!` : '!'}`;
  }
  return null;
}

export function getQualityMultiplier(quality?: ItemQuality): number {
  if (quality === 2) return 1.5;
  if (quality === 1) return 1.25;
  return 1;
}

export function getQualityLabel(quality?: ItemQuality): string {
  if (quality === 2) return ' 🌟';
  if (quality === 1) return ' ⭐';
  return '';
}

export function getItemSellPrice(itemId: string, quality: ItemQuality = 0): number {
  const base = ITEM_BY_ID[itemId]?.sellPrice || 0;
  return Math.round(base * getQualityMultiplier(quality));
}

export function rollItemQuality(skillLevel: number, fertilized = false, rng = Math.random): ItemQuality {
  const goldChance = Math.min(0.35, Math.max(0, skillLevel - 2) * 0.04 + (fertilized ? 0.15 : 0.02));
  const silverChance = Math.min(0.45, Math.max(0, skillLevel - 1) * 0.05 + (fertilized ? 0.25 : 0.06));
  const r = rng();
  if (r < goldChance) return 2;
  if (r < goldChance + silverChance) return 1;
  return 0;
}

export function createInitialBundles(): Record<BundleRoomId, string[]> {
  return {
    farm_bundle: [],
    mine_bundle: [],
    fish_bundle: [],
    love_bundle: [],
  };
}

export function createInitialFriendships(): Record<string, NpcFriendship> {
  const map: Record<string, NpcFriendship> = {};
  for (const v of VILLAGERS) {
    map[v.id] = {
      points: 0,
      talkedToday: false,
      giftedToday: false,
      perkClaimed: false,
      knownLoves: [],
      knownLikes: [],
    };
  }
  return map;
}

export function createStarterStoryQuests(): QuestState[] {
  return [
    {
      id: 'story_meet_4',
      kind: 'story_meet',
      title: 'Salam Kenal Warga Desa',
      description: 'Kunjungi Alun-Alun Desa di timur dan sapa 4 warga desa untuk memperkenalkan diri kalian berdua!',
      giverNpcId: 'tuan_arga',
      targetQty: 4,
      progress: 0,
      rewardGold: 150,
      rewardFriendship: 35,
      status: 'active',
    },
    {
      id: 'story_harvest_3',
      kind: 'story_harvest',
      title: 'Panen Pertama Berdua',
      description: 'Tanam, siram, dan panen 3 hasil kebun di Kebun Kita lalu klaim hadiah dari Pak Budi!',
      giverNpcId: 'pak_budi',
      targetQty: 3,
      progress: 0,
      rewardGold: 140,
      rewardFriendship: 45,
      status: 'active',
    },
    {
      id: 'story_fish_3',
      kind: 'story_fish',
      title: 'Pemancing Kolam Kebun',
      description: 'Gunakan Joran Pancing di tepi kolam kebun untuk menangkap 3 ikan segar!',
      giverNpcId: 'rino',
      targetQty: 3,
      progress: 0,
      rewardGold: 180,
      rewardFriendship: 50,
      status: 'active',
    },
  ];
}

export function generateDailyQuests(day: number, existing: QuestState[]): QuestState[] {
  const kept = existing.filter((q) => {
    if (q.status === 'completed') return false;
    if (q.kind !== 'delivery') return true;
    if (q.status === 'available' && q.expiresOnDay !== undefined && day > q.expiresOnDay) return false;
    if (q.status === 'active' && q.expiresOnDay !== undefined && day > q.expiresOnDay + 1) return false;
    return true;
  });

  const activeGivers = new Set(kept.filter((q) => q.kind === 'delivery').map((q) => q.giverNpcId));
  const result = [...kept];

  let added = 0;
  const startIdx = (day * 3 + 1) % DAILY_ORDER_POOL.length;
  for (let i = 0; i < DAILY_ORDER_POOL.length && added < 2; i++) {
    const tpl = DAILY_ORDER_POOL[(startIdx + i) % DAILY_ORDER_POOL.length];
    if (activeGivers.has(tpl.giverNpcId)) continue;
    const qid = `daily_d${day}_${tpl.giverNpcId}_${tpl.itemId}`;
    if (result.some((q) => q.id === qid)) continue;
    activeGivers.add(tpl.giverNpcId);
    result.push({
      id: qid,
      kind: 'delivery',
      title: tpl.title,
      description: tpl.description,
      giverNpcId: tpl.giverNpcId,
      itemId: tpl.itemId,
      targetQty: tpl.targetQty,
      progress: 0,
      rewardGold: tpl.rewardGold,
      rewardFriendship: tpl.rewardFriendship,
      status: 'available',
      expiresOnDay: day + 2,
    });
    added++;
  }
  return result;
}

export function getNpcHearts(world: WorldState, npcId: string): number {
  const pts = world.friendships?.[npcId]?.points || 0;
  return Math.min(6, Math.floor(pts / 100));
}

export function getShopBuyPrice(world: WorldState, itemId: string): number {
  const base = ITEM_BY_ID[itemId]?.buyPrice || 0;
  if (base <= 0) return 0;
  if (getNpcHearts(world, 'pak_budi') >= 3) {
    return Math.max(1, Math.round(base * 0.9));
  }
  return base;
}

export function createStarterInventory(): (InventorySlot | null)[] {
  const inv: (InventorySlot | null)[] = Array.from({ length: INVENTORY_SIZE }, () => null);
  inv[0] = { itemId: 'hoe', qty: 1 };
  inv[1] = { itemId: 'watering_can', qty: 1 };
  inv[2] = { itemId: 'axe', qty: 1 };
  inv[3] = { itemId: 'pickaxe', qty: 1 };
  inv[4] = { itemId: 'sickle', qty: 1 };
  inv[5] = { itemId: 'fishing_rod', qty: 1 };
  inv[6] = { itemId: 'seed_lobak', qty: 6 };
  inv[7] = { itemId: 'seed_tulip', qty: 2 };
  inv[8] = { itemId: 'snack_tea', qty: 2 };
  inv[9] = { itemId: 'sword_wood', qty: 1 };
  return inv;
}

export function createDefaultToolLevels(): Record<UpgradeableToolId, number> {
  return { hoe: 0, watering_can: 0, axe: 0, pickaxe: 0 };
}

export function createInitialCoupleState(): CoupleState {
  return {
    married: false,
    petKind: 'cat',
    petName: 'Miko',
    loveLetters: [],
    memories: [
      {
        id: 'first_day',
        icon: '🌸',
        title: 'Hari Pertama di Our Village',
        day: 1,
        season: 'Musim Semi',
      },
    ],
    campfireUsedToday: false,
  };
}

export function addMemory(world: WorldState, id: string, icon: string, title: string) {
  if (!world.couple) world.couple = createInitialCoupleState();
  if (!Array.isArray(world.couple.memories)) world.couple.memories = [];
  if (world.couple.memories.some((m) => m.id === id)) return;
  world.couple.memories.push({
    id,
    icon,
    title,
    day: world.day,
    season: world.season,
  });
}

export function isFurnitureWalkable(itemId: string): boolean {
  return itemId === 'furn_rug_rose' || itemId === 'furn_rug_blue';
}

export function getArtisanKindForRecipe(recipeId: string): 'furnace' | 'mayo' | 'cheese' | 'jam' | 'coffee_maker' | 'loom' {
  if (recipeId.startsWith('smelt_')) return 'furnace';
  if (recipeId.startsWith('make_mayo')) return 'mayo';
  if (recipeId.startsWith('make_cheese')) return 'cheese';
  if (recipeId.startsWith('make_yarn')) return 'loom';
  if (recipeId.startsWith('brew_coffee')) return 'coffee_maker';
  return 'jam';
}

export function hasRing(player: PlayerProfile | null | undefined, ringId: string): boolean {
  if (!player?.rings) return false;
  return player.rings[0] === ringId || player.rings[1] === ringId;
}

export function getToolTargetTiles(dir: Direction, tx: number, ty: number, level: number): [number, number][] {
  const dx = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
  const dy = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
  if (level <= 0) return [[tx, ty]];
  if (level === 1) {
    return [
      [tx, ty],
      [tx + dx, ty + dy],
      [tx + dx * 2, ty + dy * 2],
    ];
  }
  if (level === 2) {
    return [
      [tx, ty],
      [tx + dx, ty + dy],
      [tx + dx * 2, ty + dy * 2],
      [tx + dx * 3, ty + dy * 3],
      [tx + dx * 4, ty + dy * 4],
    ];
  }
  if (level >= 4) {
    // Level 4 (Mystrile): 3x5 sweeping Harvest Moon mastery!
    const out: [number, number][] = [];
    const perpX = dy !== 0 ? 1 : 0;
    const perpY = dx !== 0 ? 1 : 0;
    for (let step = 0; step < 5; step++) {
      for (let side = -1; side <= 1; side++) {
        out.push([tx + dx * step + perpX * side, ty + dy * step + perpY * side]);
      }
    }
    return out;
  }
  // Level 3 (Emas): 3x3 area centered 1 tile ahead of (tx, ty)
  const cx = tx + dx;
  const cy = ty + dy;
  const out: [number, number][] = [];
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      out.push([cx + ox, cy + oy]);
    }
  }
  return out;
}

export interface FestivalInfo {
  isOfficialDay: boolean;
  title: string;
  theme: 'petal' | 'lantern';
  subtitle: string;
}

export function getFestivalInfo(day: number): FestivalInfo {
  const cday = getCalendarDay(day);
  if (cday === 14) {
    return {
      isOfficialDay: true,
      title: '🌸 Festival Bunga & Panen',
      theme: 'petal',
      subtitle: 'Hari 14! Tangkap kelopak bunga & buah panen jatuh sebanyak mungkin dalam 18 detik untuk hadiah 2× & +45❤️ semua warga!',
    };
  }
  if (cday === 28) {
    return {
      isOfficialDay: true,
      title: '🏮 Pesta Lentera Senja',
      theme: 'lantern',
      subtitle: 'Hari 28! Nyalakan lentera harapan melayang bersama pasangan dalam 18 detik untuk hadiah 2× & +45❤️ semua warga!',
    };
  }
  return {
    isOfficialDay: false,
    title: '🎪 Latihan Panggung Festival',
    theme: 'petal',
    subtitle: 'Festival resmi berlangsung tiap Hari 14 & Hari 28! Kamu tetap bisa main latihan hari ini untuk bonus koin & +10❤️ warga.',
  };
}

export function generateMineNodes(floor: number, rng = Math.random): Record<string, MineNodeState> {
  const safeFloor = Math.max(1, Math.min(MAX_MINE_FLOOR, Math.floor(floor)));
  const nodes: Record<string, MineNodeState> = {};
  const mine = MAPS.mine;

  const candidates: [number, number][] = [];
  for (let y = 3; y <= mine.height - 4; y++) {
    for (let x = 2; x <= mine.width - 3; x++) {
      if (mine.solid[y]?.[x]) continue;
      // Keep ladder landing (8..12, 2..4), Floor 5/10 treasure spot (10, 5), and south entrance (8..11, 11..14) clear
      if (x >= 8 && x <= 12 && y <= 5) continue;
      if (x >= 8 && x <= 11 && y >= 11) continue;
      candidates.push([x, y]);
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const count = Math.min(candidates.length, 15 + Math.min(8, safeFloor));

  const rollNode = (): MineNodeState => {
    const r = rng();
    if (safeFloor <= 2) {
      if (r < 0.45) return { kind: 'rock', hp: 2 };
      if (r < 0.92) return { kind: 'copper', hp: 3 };
      return { kind: 'gem', hp: 4, gemId: safeFloor === 1 ? 'gem_topaz' : rng() < 0.5 ? 'gem_topaz' : 'gem_amethyst' };
    }
    if (safeFloor <= 4) {
      if (r < 0.28) return { kind: 'rock', hp: 2 };
      if (r < 0.52) return { kind: 'copper', hp: 3 };
      if (r < 0.88) return { kind: 'iron', hp: 4 };
      return { kind: 'gem', hp: 4, gemId: rng() < 0.5 ? 'gem_topaz' : 'gem_amethyst' };
    }
    if (safeFloor <= 7) {
      if (r < 0.2) return { kind: 'rock', hp: 3 };
      if (r < 0.55) return { kind: 'iron', hp: 4 };
      if (r < 0.85) return { kind: 'gold', hp: 5 };
      return { kind: 'gem', hp: 5, gemId: rng() < 0.5 ? 'gem_amethyst' : 'gem_ruby' };
    }
    if (safeFloor === 8) {
      if (r < 0.15) return { kind: 'rock', hp: 3 };
      if (r < 0.4) return { kind: 'iron', hp: 4 };
      if (r < 0.78) return { kind: 'gold', hp: 5 };
      return { kind: 'gem', hp: 5, gemId: rng() < 0.5 ? 'gem_ruby' : 'gem_emerald' };
    }
    // Floors 9–10: Gold + Rare Iridium Ore + Emerald/Ruby!
    if (r < 0.12) return { kind: 'rock', hp: 3 };
    if (r < 0.48) return { kind: 'gold', hp: 5 };
    if (r < 0.8) return { kind: 'iridium', hp: 6 };
    return { kind: 'gem', hp: 5, gemId: rng() < 0.5 ? 'gem_ruby' : 'gem_emerald' };
  };

  const guaranteed: MineNodeState[] =
    safeFloor === 1
      ? [{ kind: 'copper', hp: 3 }, { kind: 'copper', hp: 3 }]
      : safeFloor === 2
        ? [{ kind: 'copper', hp: 3 }, { kind: 'copper', hp: 3 }, { kind: 'gem', hp: 4, gemId: 'gem_topaz' }]
        : safeFloor <= 4
          ? [{ kind: 'iron', hp: 4 }, { kind: 'iron', hp: 4 }, { kind: 'gem', hp: 4, gemId: 'gem_amethyst' }]
          : safeFloor === 5
            ? [{ kind: 'gold', hp: 5 }, { kind: 'gold', hp: 5 }, { kind: 'gem', hp: 5, gemId: 'gem_emerald' }]
            : safeFloor <= 8
              ? [{ kind: 'gold', hp: 5 }, { kind: 'gold', hp: 5 }, { kind: 'gem', hp: 5, gemId: 'gem_ruby' }]
              : [{ kind: 'iridium', hp: 6 }, { kind: 'iridium', hp: 6 }, { kind: 'gem', hp: 5, gemId: 'gem_emerald' }];

  for (let i = 0; i < count; i++) {
    const [tx, ty] = candidates[i];
    nodes[tileKey(tx, ty)] = i < guaranteed.length ? guaranteed[i] : rollNode();
  }
  return nodes;
}

export function pickMineStairKey(nodes: Record<string, MineNodeState>, rng = Math.random): string | null {
  const keys = Object.keys(nodes);
  if (keys.length === 0) return null;
  const rockKeys = keys.filter((k) => nodes[k].kind === 'rock');
  const pool = rockKeys.length > 0 ? rockKeys : keys;
  return pool[Math.floor(rng() * pool.length)];
}

export function generateMineMonsters(
  floor: number,
  nodes: Record<string, MineNodeState>,
  rng = Math.random
): MineMonsterState[] {
  const safeFloor = Math.max(1, Math.min(MAX_MINE_FLOOR, Math.floor(floor)));
  const mine = MAPS.mine;
  const eligible = (Object.keys(MONSTER_DEFS) as MonsterKind[]).filter(
    (k) => !MONSTER_DEFS[k].isBoss && safeFloor >= MONSTER_DEFS[k].minFloor && safeFloor <= MONSTER_DEFS[k].maxFloor
  );
  const pool: MonsterKind[] = eligible.length > 0 ? eligible : ['slime'];

  const spots: [number, number][] = [];
  for (let y = 4; y <= mine.height - 4; y++) {
    for (let x = 2; x <= mine.width - 3; x++) {
      if (mine.solid[y]?.[x] || nodes[tileKey(x, y)]) continue;
      if (x >= 7 && x <= 12 && y <= 6) continue; // safe spawn zone near ladder
      if (x >= 7 && x <= 12 && y >= 10) continue; // safe south entrance
      spots.push([x, y]);
    }
  }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }

  const list: MineMonsterState[] = [];
  if (safeFloor === 5 || safeFloor === 10) {
    const bossKind: MonsterKind = safeFloor === 10 ? 'flam_boss' : 'slime_king';
    const bdef = MONSTER_DEFS[bossKind];
    list.push({
      id: `boss_${safeFloor}_${Math.floor(rng() * 9999)}`,
      kind: bossKind,
      x: 10 * TILE_SIZE + TILE_SIZE / 2,
      y: 8 * TILE_SIZE + TILE_SIZE / 2,
      hp: bdef.hp,
      maxHp: bdef.hp,
      speed: bdef.speed,
      damage: bdef.damage,
      dropId: bdef.dropId,
    });
  }

  const count = Math.min(spots.length, safeFloor === 10 ? 3 : 2 + Math.floor(safeFloor / 2));
  for (let i = 0; i < count; i++) {
    const [tx, ty] = spots[i];
    const kind = pool[Math.floor(rng() * pool.length)];
    const def = MONSTER_DEFS[kind];
    list.push({
      id: `mon_${safeFloor}_${i}_${Math.floor(rng() * 9999)}`,
      kind,
      x: tx * TILE_SIZE + TILE_SIZE / 2,
      y: ty * TILE_SIZE + TILE_SIZE / 2,
      hp: def.hp,
      maxHp: def.hp,
      speed: def.speed,
      damage: def.damage,
      dropId: def.dropId,
    });
  }
  return list;
}

export function generateForestNodes(): Record<string, ForestNodeState> {
  // 5 daily regenerating Hardwood Stumps in Secret Forest clearings
  const spots: [number, number][] = [
    [5, 6],
    [8, 7],
    [6, 10],
    [18, 13],
    [19, 16],
  ];
  const nodes: Record<string, ForestNodeState> = {};
  for (const [tx, ty] of spots) {
    nodes[tileKey(tx, ty)] = { kind: 'hardwood_stump', hp: 4 };
  }
  return nodes;
}

export function generateForestForage(rng = Math.random): Record<string, BeachForageState> {
  const forest = MAPS.forest;
  const candidates: [number, number][] = [];
  const stumpKeys = new Set(Object.keys(generateForestNodes()));
  for (let y = 3; y <= forest.height - 4; y++) {
    for (let x = 3; x <= forest.width - 4; x++) {
      const k = tileKey(x, y);
      if (forest.solid[y]?.[x] || forest.onsen?.[y]?.[x] || stumpKeys.has(k)) continue;
      if (x >= 12 && x <= 14 && y >= 15) continue; // entry trail
      if (x >= 5 && x <= 6 && y >= 13 && y <= 14) continue; // picnic blanket
      if (x >= 15 && x <= 22 && y >= 4 && y <= 9) continue; // onsen area
      candidates.push([x, y]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const forage: Record<string, BeachForageState> = {};
  const guaranteed = ['mushroom_red', 'mushroom_morel', 'wild_berry'];
  const count = Math.min(candidates.length, 5);
  for (let i = 0; i < count; i++) {
    const [tx, ty] = candidates[i];
    let itemId = guaranteed[i];
    if (!itemId) {
      const r = rng();
      itemId = r < 0.4 ? 'mushroom_red' : r < 0.65 ? 'mushroom_morel' : 'wild_berry';
    }
    forage[tileKey(tx, ty)] = { itemId };
  }
  return forage;
}

export function generateBeachForage(rng = Math.random): Record<string, BeachForageState> {
  const beach = MAPS.beach;
  const candidates: [number, number][] = [];
  for (let y = 4; y <= 9; y++) {
    for (let x = 2; x <= beach.width - 3; x++) {
      if (beach.solid[y]?.[x] || beach.water[y]?.[x]) continue;
      // Avoid picnic blanket (5..6, 7..8), campfire (8..9, 7..8), pier entry (12..14, 9)
      if (x >= 5 && x <= 9 && y >= 7 && y <= 8) continue;
      if (x >= 12 && x <= 14 && y >= 9) continue;
      candidates.push([x, y]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const forage: Record<string, BeachForageState> = {};
  const count = Math.min(candidates.length, 5);
  const guaranteed = ['shell_pearl', 'shell_coral', 'coconut'];
  for (let i = 0; i < count; i++) {
    const [tx, ty] = candidates[i];
    let itemId = guaranteed[i];
    if (!itemId) {
      const r = rng();
      itemId = r < 0.3 ? 'shell_pearl' : r < 0.6 ? 'shell_coral' : 'coconut';
    }
    forage[tileKey(tx, ty)] = { itemId };
  }
  return forage;
}

export function generateIslandForage(rng = Math.random): Record<string, BeachForageState> {
  const island = MAPS.island;
  const candidates: [number, number][] = [];
  for (let y = 3; y <= island.height - 4; y++) {
    for (let x = 3; x <= island.width - 4; x++) {
      if (island.solid[y]?.[x] || island.water[y]?.[x] || island.tillable[y]?.[x]) continue;
      if (x <= 5 && y >= 9 && y <= 12) continue;
      if (x >= 18 && x <= 22 && y >= 5 && y <= 10) continue;
      candidates.push([x, y]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const forage: Record<string, BeachForageState> = {};
  const guaranteed = ['fruit_coconut', 'tropical_shell', 'starfish'];
  const count = Math.min(candidates.length, 6);
  for (let i = 0; i < count; i++) {
    const [tx, ty] = candidates[i];
    let itemId = guaranteed[i];
    if (!itemId) {
      const r = rng();
      itemId = r < 0.4 ? 'fruit_coconut' : r < 0.72 ? 'tropical_shell' : 'starfish';
    }
    forage[tileKey(tx, ty)] = { itemId };
  }
  return forage;
}

export function generateArtifactSpots(rng = Math.random): Record<string, string> {
  const spots: Record<string, string> = {};
  const mapPools: { map: MapId; coords: [number, number][]; artifacts: string[] }[] = [
    { map: 'farm', coords: [[10, 18], [18, 13], [24, 15], [6, 19]], artifacts: ['artifact_fossil', 'artifact_scroll'] },
    { map: 'beach', coords: [[4, 5], [16, 4], [11, 6], [17, 9]], artifacts: ['artifact_fossil', 'artifact_hourglass'] },
    { map: 'forest', coords: [[7, 15], [16, 15], [10, 6]], artifacts: ['artifact_scroll', 'artifact_flute'] },
    { map: 'island', coords: [[6, 16], [14, 16], [21, 15], [18, 3]], artifacts: ['artifact_flute', 'artifact_hourglass', 'artifact_relic'] },
  ];
  for (const entry of mapPools) {
    const shuffled = [...entry.coords].sort(() => rng() - 0.5);
    for (let i = 0; i < Math.min(2, shuffled.length); i++) {
      const [tx, ty] = shuffled[i];
      const art = entry.artifacts[Math.floor(rng() * entry.artifacts.length)];
      spots[`${entry.map}:${tileKey(tx, ty)}`] = art;
    }
  }
  return spots;
}

function createDefaultToolXp(): Record<UpgradeableToolId, number> {
  return { hoe: 0, watering_can: 0, axe: 0, pickaxe: 0 };
}

function createInitialHorseState(): HorseState {
  return {
    owned: false,
    name: 'Bayu',
    hearts: 1,
    daysOld: 0,
    isAdult: false,
    brushedToday: false,
    tx: 19,
    ty: 7,
    map: 'farm',
  };
}

function createInitialIncubatorState(): IncubatorState {
  return { active: false, daysLeft: 0 };
}

function createInitialSpritesState(): Record<SpriteId, HarvestSpriteState> {
  return {
    biru: { id: 'biru', points: 40, skillXp: 0, skillLevel: 1, contractDays: 0, giftedToday: false, tx: 10, ty: 14 },
    hijau: { id: 'hijau', points: 40, skillXp: 0, skillLevel: 1, contractDays: 0, giftedToday: false, tx: 12, ty: 15 },
    merah: { id: 'merah', points: 40, skillXp: 0, skillLevel: 1, contractDays: 0, giftedToday: false, tx: 22, ty: 8 },
  };
}

function createInitialStoryState(): StoryState {
  return {
    chapter: 1,
    prologSeen: false,
    seenCutscenes: [],
    completedChapters: [],
    lightsLit: [],
    visitedForest: false,
    visitedIsland: false,
    visitedLighthouse: false,
    foundLanternCrystal: false,
    epilogueUnlocked: false,
    choiceNotes: [],
  };
}

export function getDesiredMaxEnergy(world: WorldState): number {
  const pbCount = Array.isArray(world.powerBerries) ? world.powerBerries.length : 0;
  return 100 + (world.couple?.married ? 15 : 0) + (world.picnicGazeboUnlocked ? 10 : 0) + pbCount * 15;
}

export function createPlayer(id: string, name: string, avatar: string, slotOffset = 0): PlayerProfile {
  return {
    id,
    name: name.trim() || 'Petani',
    avatar: avatar || 'Boy',
    map: 'farm',
    x: (7 + slotOffset) * TILE_SIZE + TILE_SIZE / 2,
    y: 8 * TILE_SIZE + TILE_SIZE / 2,
    dir: 'down',
    moving: false,
    energy: 100,
    maxEnergy: 100,
    fatigue: 0,
    ridingHorse: false,
    hp: 100,
    maxHp: 100,
    waterLevel: 20,
    maxWater: 20,
    selectedSlot: 0,
    inventory: createStarterInventory(),
    toolLevels: createDefaultToolLevels(),
    toolXp: createDefaultToolXp(),
    skills: createDefaultSkills(),
    rings: [null, null],
    inBed: false,
  };
}

export function createInitialWorld(hostId: string, hostName: string, hostAvatar: string): WorldState {
  const obstacles: Record<string, ObstacleState> = {};

  const initialTrees: [number, number][] = [
    [15, 4], [18, 5], [22, 4], [27, 5], [29, 7],
    [3, 12], [3, 17], [4, 20], [19, 15], [20, 19],
  ];
  const initialRocks: [number, number][] = [
    [14, 7], [17, 8], [21, 7], [13, 16], [18, 17], [11, 19], [16, 20], [21, 14],
  ];
  const initialWeeds: [number, number][] = [
    [5, 13], [12, 13], [13, 14], [14, 15], [6, 18], [9, 18], [15, 17], [17, 15], [20, 13], [26, 8],
  ];

  const farm = MAPS.farm;
  for (const [x, y] of initialTrees) {
    if (farm.tillable[y]?.[x] && !farm.solid[y][x]) obstacles[tileKey(x, y)] = { kind: 'tree', hp: 3 };
  }
  for (const [x, y] of initialRocks) {
    if (farm.tillable[y]?.[x] && !farm.solid[y][x]) obstacles[tileKey(x, y)] = { kind: 'rock', hp: 2 };
  }
  for (const [x, y] of initialWeeds) {
    if (farm.tillable[y]?.[x] && !farm.solid[y][x]) obstacles[tileKey(x, y)] = { kind: 'weed', hp: 1 };
  }

  const plots: WorldState['plots'] = {};
  for (let x = 7; x <= 10; x++) {
    plots[tileKey(x, 14)] = {
      tilled: true,
      watered: false,
      daysGrown: 0,
      stage: 0,
      ripe: false,
    };
  }

  const mineNodes = generateMineNodes(1);
  const mineStairKey = pickMineStairKey(mineNodes);
  const mineMonsters = generateMineMonsters(1, mineNodes);

  return {
    version: 7,
    villageName: 'Our Village',
    day: 1,
    year: 1,
    season: 'Musim Semi',
    weather: 'cerah',
    tomorrowWeather: 'hujan', // Day 2 welcoming gentle rain so players experience rain early!
    minutes: START_MINUTES,
    gold: 350,
    plots,
    greenhousePlots: {},
    islandPlots: {},
    fruitTrees: {},
    obstacles,
    placedObjects: {},
    beeHouses: {},
    chests: {},
    animals: [],
    horse: createInitialHorseState(),
    incubator: createInitialIncubatorState(),
    sprites: createInitialSpritesState(),
    story: createInitialStoryState(),
    powerBerries: [],
    totalTilesTilled: 0,
    goddessOfferings: 0,
    goddessOfferedToday: false,
    tvOwnedItems: [],
    tvPendingOrders: [],
    tvUnlockedRecipes: [],
    chickenSumoWon: false,
    mineFloor: 1,
    maxMineFloorUnlocked: 1,
    mineNodes,
    mineStairKey,
    mineStairRevealed: false,
    mineMonsters,
    mineChestClaimedFloors: [],
    bossDefeatedFloors: [],
    monsterKills: {},
    guildClaimedIds: [],
    beachForage: generateBeachForage(),
    forestNodes: generateForestNodes(),
    forestForage: generateForestForage(),
    islandForage: generateIslandForage(),
    artifactSpots: generateArtifactSpots(),
    boatRepaired: false,
    museumDonated: [],
    museumClaimedMilestones: [],
    iridiumRodUnlocked: false,
    extraBagUnlocked: false,
    greenhouseUnlocked: false,
    forestUnlocked: false,
    fruitTreesUnlocked: false,
    picnicGazeboUnlocked: false,
    bundles: createInitialBundles(),
    houseLevel: 1,
    houseWallStyle: 'warm',
    houseFloorStyle: 'wood',
    houseFurniture: {},
    couple: createInitialCoupleState(),
    shippingBin: {},
    catPettedToday: false,
    friendships: createInitialFriendships(),
    npcHeartEventsSeen: [],
    mailGifts: [],
    festivalSoupDonated: {},
    festivalGrangeSlots: Array.from({ length: 6 }, () => null),
    quests: generateDailyQuests(1, createStarterStoryQuests()),
    completedQuestCount: 0,
    totalHarvested: 0,
    totalShipped: 0,
    totalFishCaught: 0,
    totalMined: 0,
    totalMonstersSlain: 0,
    metNpcIds: [],
    daySummary: null,
    players: {
      [hostId]: createPlayer(hostId, hostName, hostAvatar, 0),
    },
  };
}

export function migrateWorldState(world: WorldState): WorldState {
  const sy = getSeasonAndYear(world.day || 1);
  if (!world.year) world.year = sy.year;
  if (!SEASONS.includes(world.season)) world.season = sy.season;
  if (!world.weather) world.weather = 'cerah';
  if (!world.tomorrowWeather) world.tomorrowWeather = rollWeatherForSeason(world.season);
  if (!world.greenhousePlots) world.greenhousePlots = {};
  if (!world.islandPlots) world.islandPlots = {};
  if (!world.fruitTrees) world.fruitTrees = {};
  if (!world.placedObjects) world.placedObjects = {};
  if (!world.beeHouses) world.beeHouses = {};
  if (!world.chests) world.chests = {};
  if (!Array.isArray(world.animals)) world.animals = [];
  for (const ani of world.animals) {
    if (typeof ani.daysOld !== 'number') ani.daysOld = 2;
    if (typeof ani.isAdult !== 'boolean') ani.isAdult = true;
    if (typeof ani.fedToday !== 'boolean') ani.fedToday = true;
    if (typeof ani.brushedToday !== 'boolean') ani.brushedToday = false;
    if (typeof ani.grazingOutside !== 'boolean') ani.grazingOutside = false;
    if (typeof ani.isChampion !== 'boolean') ani.isChampion = false;
    if (typeof ani.woolCooldown !== 'number') ani.woolCooldown = 0;
  }
  if (!world.horse) {
    world.horse = createInitialHorseState();
  }
  if (!world.incubator) {
    world.incubator = createInitialIncubatorState();
  }
  if (!world.sprites) {
    world.sprites = createInitialSpritesState();
  } else {
    const defSprites = createInitialSpritesState();
    for (const sid of ['biru', 'hijau', 'merah'] as SpriteId[]) {
      if (!world.sprites[sid]) world.sprites[sid] = defSprites[sid];
    }
  }
  if (!world.story) {
    world.story = createInitialStoryState();
    // Pre-sync progress for migrated v1-v6 veterans so they aren't forced back to zero
    if (world.forestUnlocked) world.story.visitedForest = true;
    if (world.boatRepaired) world.story.visitedIsland = true;
    if (world.sunsetLighthouseDoneDay) world.story.visitedLighthouse = true;
    if ((world.bossDefeatedFloors || []).length > 0) world.story.foundLanternCrystal = true;
  } else {
    if (!Array.isArray(world.story.seenCutscenes)) world.story.seenCutscenes = [];
    if (!Array.isArray(world.story.completedChapters)) world.story.completedChapters = [];
    if (!Array.isArray(world.story.lightsLit)) world.story.lightsLit = [];
    if (!Array.isArray(world.story.choiceNotes)) world.story.choiceNotes = [];
    if (typeof world.story.chapter !== 'number' || world.story.chapter < 1) world.story.chapter = 1;
  }
  if (!Array.isArray(world.powerBerries)) world.powerBerries = [];
  if (typeof world.totalTilesTilled !== 'number') world.totalTilesTilled = 0;
  if (typeof world.goddessOfferings !== 'number') world.goddessOfferings = 0;
  if (typeof world.goddessOfferedToday !== 'boolean') world.goddessOfferedToday = false;
  if (!Array.isArray(world.tvOwnedItems)) world.tvOwnedItems = [];
  if (!Array.isArray(world.tvPendingOrders)) world.tvPendingOrders = [];
  if (!Array.isArray(world.tvUnlockedRecipes)) world.tvUnlockedRecipes = [];
  if (typeof world.chickenSumoWon !== 'boolean') world.chickenSumoWon = false;

  if (typeof world.mineFloor !== 'number' || world.mineFloor < 1 || world.mineFloor > MAX_MINE_FLOOR) world.mineFloor = 1;
  if (typeof world.maxMineFloorUnlocked !== 'number' || world.maxMineFloorUnlocked < world.mineFloor) {
    world.maxMineFloorUnlocked = Math.max(1, world.mineFloor);
  }
  if (!world.mineNodes || Object.keys(world.mineNodes).length === 0) {
    world.mineNodes = generateMineNodes(world.mineFloor);
  }
  if (world.mineStairKey === undefined) {
    world.mineStairKey = pickMineStairKey(world.mineNodes);
  }
  if (typeof world.mineStairRevealed !== 'boolean') world.mineStairRevealed = false;
  if (!Array.isArray(world.mineMonsters)) {
    world.mineMonsters = generateMineMonsters(world.mineFloor, world.mineNodes);
  }
  if (!Array.isArray(world.mineChestClaimedFloors)) world.mineChestClaimedFloors = [];
  if (!Array.isArray(world.bossDefeatedFloors)) world.bossDefeatedFloors = [];
  if (!world.monsterKills) world.monsterKills = {};
  if (!Array.isArray(world.guildClaimedIds)) world.guildClaimedIds = [];
  if (!world.beachForage) world.beachForage = generateBeachForage();
  if (!world.forestNodes) world.forestNodes = generateForestNodes();
  if (!world.forestForage) world.forestForage = generateForestForage();
  if (!world.islandForage) world.islandForage = generateIslandForage();
  if (!world.artifactSpots) world.artifactSpots = generateArtifactSpots();
  if (typeof world.boatRepaired !== 'boolean') world.boatRepaired = false;
  if (!Array.isArray(world.museumDonated)) world.museumDonated = [];
  if (!Array.isArray(world.museumClaimedMilestones)) world.museumClaimedMilestones = [];
  if (typeof world.iridiumRodUnlocked !== 'boolean') world.iridiumRodUnlocked = false;
  if (typeof world.extraBagUnlocked !== 'boolean') world.extraBagUnlocked = false;
  if (typeof world.greenhouseUnlocked !== 'boolean') world.greenhouseUnlocked = false;
  if (typeof world.forestUnlocked !== 'boolean') world.forestUnlocked = false;
  if (typeof world.fruitTreesUnlocked !== 'boolean') world.fruitTreesUnlocked = false;
  if (typeof world.picnicGazeboUnlocked !== 'boolean') world.picnicGazeboUnlocked = false;
  if (!world.bundles) {
    world.bundles = createInitialBundles();
  } else {
    for (const b of COMMUNITY_BUNDLES) {
      if (!Array.isArray(world.bundles[b.id])) world.bundles[b.id] = [];
    }
  }
  if (world.houseLevel !== 1 && world.houseLevel !== 2 && world.houseLevel !== 3) world.houseLevel = 1;
  if (!world.houseWallStyle) world.houseWallStyle = 'warm';
  if (!world.houseFloorStyle) world.houseFloorStyle = 'wood';
  if (!world.houseFurniture) world.houseFurniture = {};
  if (!world.couple) {
    world.couple = createInitialCoupleState();
  } else {
    if (!world.couple.petKind) world.couple.petKind = 'cat';
    if (!world.couple.petName) world.couple.petName = 'Miko';
    if (!Array.isArray(world.couple.loveLetters)) world.couple.loveLetters = [];
    if (!Array.isArray(world.couple.memories) || world.couple.memories.length === 0) {
      world.couple.memories = createInitialCoupleState().memories;
    }
    if (!Array.isArray(world.couple.polaroids)) world.couple.polaroids = [];
    if (typeof world.couple.campfireUsedToday !== 'boolean') world.couple.campfireUsedToday = false;
  }
  if (typeof world.totalFishCaught !== 'number') world.totalFishCaught = 0;
  if (typeof world.totalMined !== 'number') world.totalMined = 0;
  if (typeof world.totalMonstersSlain !== 'number') world.totalMonstersSlain = 0;

  if (!world.friendships) {
    world.friendships = createInitialFriendships();
  } else {
    for (const v of VILLAGERS) {
      if (!world.friendships[v.id]) {
        world.friendships[v.id] = {
          points: 0,
          talkedToday: false,
          giftedToday: false,
          perkClaimed: false,
          knownLoves: [],
          knownLikes: [],
        };
      }
    }
  }
  if (!Array.isArray(world.npcHeartEventsSeen)) world.npcHeartEventsSeen = [];
  if (!Array.isArray(world.mailGifts)) world.mailGifts = [];
  if (!world.festivalSoupDonated) world.festivalSoupDonated = {};
  if (!Array.isArray(world.festivalGrangeSlots) || world.festivalGrangeSlots.length !== 6) {
    world.festivalGrangeSlots = Array.from({ length: 6 }, () => null);
  }
  if (!Array.isArray(world.metNpcIds)) world.metNpcIds = [];
  if (typeof world.completedQuestCount !== 'number') world.completedQuestCount = 0;
  if (typeof world.totalHarvested !== 'number') world.totalHarvested = 0;
  if (typeof world.totalShipped !== 'number') world.totalShipped = 0;
  if (!Array.isArray(world.quests) || world.quests.length === 0) {
    world.quests = generateDailyQuests(world.day || 1, createStarterStoryQuests());
  } else if (!world.quests.some((q) => q.id === 'story_fish_3') && world.totalFishCaught === 0) {
    world.quests.push(createStarterStoryQuests()[2]);
  }

  const desiredBagSize = world.extraBagUnlocked ? EXTRA_INVENTORY_SIZE : INVENTORY_SIZE;
  const desiredMaxEnergy = getDesiredMaxEnergy(world);

  // Ensure every player from older saves gets fishing_rod, sword_wood, skills, rings, bag slots, HP, toolLevels, toolXp, fatigue & maxEnergy bonuses
  for (const p of Object.values(world.players || {})) {
    while (p.inventory.length < desiredBagSize) {
      p.inventory.push(null);
    }
    if (countItem(p, 'fishing_rod') === 0) {
      addItem(p, 'fishing_rod', 1);
    }
    const hasAnySword = p.inventory.some((s) => s && ITEM_BY_ID[s.itemId]?.category === 'weapon');
    if (!hasAnySword) {
      addItem(p, 'sword_wood', 1);
    }
    if (!p.toolLevels) {
      p.toolLevels = createDefaultToolLevels();
    } else {
      for (const k of ['hoe', 'watering_can', 'axe', 'pickaxe'] as UpgradeableToolId[]) {
        if (typeof p.toolLevels[k] !== 'number') p.toolLevels[k] = 0;
      }
    }
    if (!p.toolXp) {
      p.toolXp = createDefaultToolXp();
    } else {
      for (const k of ['hoe', 'watering_can', 'axe', 'pickaxe'] as UpgradeableToolId[]) {
        if (typeof p.toolXp[k] !== 'number') p.toolXp[k] = 0;
      }
    }
    if (typeof p.fatigue !== 'number') p.fatigue = 0;
    if (typeof p.ridingHorse !== 'boolean') p.ridingHorse = false;
    if (!p.skills) {
      p.skills = createDefaultSkills();
    } else {
      for (const sk of ['farming', 'mining', 'fishing', 'foraging', 'combat'] as SkillId[]) {
        if (!p.skills[sk]) p.skills[sk] = { xp: 0, level: 1 };
      }
    }
    if (!Array.isArray(p.rings) || p.rings.length !== 2) {
      p.rings = [null, null];
    }
    const combatLv = getSkillLevel(p, 'combat');
    const desiredMaxHp = 100 + (combatLv - 1) * 10;
    if (typeof p.maxHp !== 'number' || p.maxHp < desiredMaxHp) p.maxHp = desiredMaxHp;
    if (typeof p.hp !== 'number' || p.hp <= 0) p.hp = p.maxHp;
    const desiredMaxWater = WATERING_CAP_BY_LEVEL[Math.min(4, Math.max(0, p.toolLevels.watering_can))];
    if (p.maxWater < desiredMaxWater) p.maxWater = desiredMaxWater;
    if (p.maxEnergy < desiredMaxEnergy) p.maxEnergy = desiredMaxEnergy;
  }

  world.version = 7;
  return world;
}

export function ensurePlayerInWorld(world: WorldState, id: string, name: string, avatar: string): PlayerProfile {
  const existing = world.players[id];
  if (existing) {
    existing.name = name.trim() || existing.name;
    existing.avatar = avatar || existing.avatar;
    if (countItem(existing, 'fishing_rod') === 0) addItem(existing, 'fishing_rod', 1);
    if (!existing.inventory.some((s) => s && ITEM_BY_ID[s.itemId]?.category === 'weapon')) {
      addItem(existing, 'sword_wood', 1);
    }
    if (!existing.toolLevels) existing.toolLevels = createDefaultToolLevels();
    if (!existing.toolXp) existing.toolXp = createDefaultToolXp();
    if (typeof existing.fatigue !== 'number') existing.fatigue = 0;
    if (!existing.skills) existing.skills = createDefaultSkills();
    if (typeof existing.maxHp !== 'number') existing.maxHp = 100;
    if (typeof existing.hp !== 'number') existing.hp = existing.maxHp;
    return existing;
  }
  const offset = Object.keys(world.players).length % 2 === 0 ? 0 : 1;
  const p = createPlayer(id, name, avatar, offset);
  const desiredMaxEnergy = getDesiredMaxEnergy(world);
  p.maxEnergy = desiredMaxEnergy;
  p.energy = desiredMaxEnergy;
  world.players[id] = p;
  return p;
}

export function addItemToSlots(
  slots: (InventorySlot | null)[],
  itemId: string,
  qty: number,
  quality: ItemQuality = 0
): boolean {
  const def = ITEM_BY_ID[itemId];
  if (!def || qty <= 0) return false;
  const q: ItemQuality = quality || 0;
  if (def.stackable) {
    for (const slot of slots) {
      if (slot && slot.itemId === itemId && (slot.quality || 0) === q) {
        slot.qty += qty;
        return true;
      }
    }
  }
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] === null) {
      slots[i] = q > 0 ? { itemId, qty, quality: q } : { itemId, qty };
      return true;
    }
  }
  return false;
}

export function addItem(player: PlayerProfile, itemId: string, qty: number, quality: ItemQuality = 0): boolean {
  return addItemToSlots(player.inventory, itemId, qty, quality);
}

export function removeItemFromSlots(slots: (InventorySlot | null)[], slotIndex: number, qty: number): boolean {
  const slot = slots[slotIndex];
  if (!slot || qty <= 0 || slot.qty < qty) return false;
  slot.qty -= qty;
  if (slot.qty <= 0) slots[slotIndex] = null;
  return true;
}

export function removeItemFromSlot(player: PlayerProfile, slotIndex: number, qty: number): boolean {
  return removeItemFromSlots(player.inventory, slotIndex, qty);
}

export function countItem(player: PlayerProfile, itemId: string): number {
  if (itemId === 'ANY_FISH') {
    return player.inventory.reduce((acc, s) => {
      if (!s) return acc;
      const def = ITEM_BY_ID[s.itemId];
      return def?.category === 'fish' ? acc + s.qty : acc;
    }, 0);
  }
  return player.inventory.reduce((acc, s) => (s && s.itemId === itemId ? acc + s.qty : acc), 0);
}

export function countItemWithMinQuality(
  player: PlayerProfile,
  acceptedIds: string[],
  minQuality: ItemQuality = 0
): number {
  const set = new Set(acceptedIds);
  return player.inventory.reduce((acc, s) => {
    if (!s || !set.has(s.itemId)) return acc;
    return (s.quality || 0) >= minQuality ? acc + s.qty : acc;
  }, 0);
}

export function removeItemsWithMinQuality(
  player: PlayerProfile,
  acceptedIds: string[],
  qty: number,
  minQuality: ItemQuality = 0
): boolean {
  if (countItemWithMinQuality(player, acceptedIds, minQuality) < qty) return false;
  const set = new Set(acceptedIds);
  // Consume lowest qualifying quality first so player preserves higher-star items!
  let remaining = qty;
  for (const targetQ of [0, 1, 2] as ItemQuality[]) {
    if (targetQ < minQuality) continue;
    for (let i = 0; i < player.inventory.length && remaining > 0; i++) {
      const slot = player.inventory[i];
      if (!slot || !set.has(slot.itemId) || (slot.quality || 0) !== targetQ) continue;
      const take = Math.min(slot.qty, remaining);
      slot.qty -= take;
      remaining -= take;
      if (slot.qty <= 0) player.inventory[i] = null;
    }
  }
  return true;
}

export function removeItemById(player: PlayerProfile, itemId: string, qty: number): boolean {
  if (countItem(player, itemId) < qty) return false;
  let remaining = qty;
  // Consume lower quality first when crafting/cooking/questing
  for (const targetQ of [0, 1, 2] as ItemQuality[]) {
    for (let i = 0; i < player.inventory.length && remaining > 0; i++) {
      const slot = player.inventory[i];
      if (!slot || (slot.quality || 0) !== targetQ) continue;
      const match =
        itemId === 'ANY_FISH'
          ? ITEM_BY_ID[slot.itemId]?.category === 'fish'
          : slot.itemId === itemId;
      if (match) {
        const take = Math.min(slot.qty, remaining);
        slot.qty -= take;
        remaining -= take;
        if (slot.qty <= 0) player.inventory[i] = null;
      }
    }
  }
  return true;
}

export function formatClock(minutes: number): string {
  const wrapped = Math.floor(minutes) % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = Math.floor((wrapped % 60) / 10) * 10;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isObstacleSolid(world: WorldState, mapId: MapId, tx: number, ty: number): boolean {
  const k = tileKey(tx, ty);
  if (mapId === 'farm') {
    const obs = world.obstacles[k];
    if (obs && obs.kind !== 'weed') return true;
    const placed = world.placedObjects?.[k];
    if (placed && placed.kind !== 'path_stone') return true;
    if (world.fruitTrees?.[k]) return true;
    return false;
  }
  if (mapId === 'mine') {
    return Boolean(world.mineNodes?.[k]);
  }
  if (mapId === 'forest') {
    return Boolean(world.forestNodes?.[k]);
  }
  if (mapId === 'house') {
    const furn = world.houseFurniture?.[k];
    if (furn && !isFurnitureWalkable(furn.itemId)) return true;
    return false;
  }
  return false;
}

export function isTileSolid(world: WorldState, mapId: MapId, tx: number, ty: number): boolean {
  const map = getMapDef(mapId, world);
  if (!isInBounds(map, tx, ty)) return true;
  if (map.solid[ty][tx]) return true;
  return isObstacleSolid(world, mapId, tx, ty);
}

export function getCropStage(cropId: string, daysGrown: number): { stage: number; ripe: boolean } {
  const def = CROP_BY_ID[cropId];
  if (!def) return { stage: 0, ripe: false };
  if (daysGrown >= def.growDays) return { stage: 3, ripe: true };
  if (daysGrown <= 0) return { stage: 0, ripe: false };
  const ratio = daysGrown / def.growDays;
  return { stage: ratio < 0.5 ? 1 : 2, ripe: false };
}

function syncStoryQuestProgress(world: WorldState) {
  for (const q of world.quests) {
    if (q.status !== 'active') continue;
    if (q.kind === 'story_meet') q.progress = Math.min(q.targetQty, world.metNpcIds.length);
    else if (q.kind === 'story_harvest') q.progress = Math.min(q.targetQty, world.totalHarvested);
    else if (q.kind === 'story_ship') q.progress = Math.min(q.targetQty, world.totalShipped);
    else if (q.kind === 'story_fish') q.progress = Math.min(q.targetQty, world.totalFishCaught || 0);
  }
}

export function canCompleteQuest(world: WorldState, player: PlayerProfile, quest: QuestState): boolean {
  if (quest.status !== 'active') return false;
  if (quest.kind === 'delivery') {
    return Boolean(quest.itemId && countItem(player, quest.itemId) >= quest.targetQty);
  }
  return quest.progress >= quest.targetQty;
}

export function findCompletableQuestForNpc(world: WorldState, player: PlayerProfile, npcId: string): QuestState | null {
  for (const q of world.quests) {
    if (q.giverNpcId === npcId && canCompleteQuest(world, player, q)) {
      return q;
    }
  }
  return null;
}

function addFriendshipPoints(world: WorldState, npcId: string, delta: number) {
  const fr = world.friendships[npcId];
  if (!fr) return;
  fr.points = Math.max(0, Math.min(MAX_FRIENDSHIP_POINTS, fr.points + delta));
}

// ---------- Fishing (Pond & Ocean) ----------
export function pickFishForWorld(
  world: WorldState,
  locationOrRng: 'pond' | 'ocean' | (() => number) = 'pond',
  maybeRng?: () => number
): FishDef {
  const location: 'pond' | 'ocean' = typeof locationOrRng === 'string' ? locationOrRng : 'pond';
  const rng = typeof locationOrRng === 'function' ? locationOrRng : maybeRng || Math.random;
  const byLoc = FISH_LIST.filter((f) => (f.location || 'pond') === location);
  const eligible = byLoc.filter(
    (f) => f.seasons.includes(world.season) && (f.weather === 'any' || f.weather === world.weather)
  );
  const pool = eligible.length > 0 ? eligible : byLoc.length > 0 ? byLoc : FISH_LIST;
  const totalWeight = pool.reduce((acc, f) => acc + f.weight, 0);
  let pick = rng() * totalWeight;
  for (const f of pool) {
    pick -= f.weight;
    if (pick <= 0) return f;
  }
  return pool[0];
}

export function catchFish(
  world: WorldState,
  playerId: string,
  fishId: string,
  usedBait = false,
  rng = Math.random
): ActionResult {
  const player = world.players[playerId];
  const fish = FISH_BY_ID[fishId];
  if (!player || !fish) return { ok: false };
  migrateWorldState(world);
  const fishLv = getSkillLevel(player, 'fishing');
  const quality = rollItemQuality(fishLv + (usedBait ? 2 : 0), usedBait, rng);
  if (!addItem(player, fish.id, 1, quality)) {
    return { ok: false, message: 'Tas penuh! Ikan sempat lepas kembali ke air 🐟', sfx: 'ui_no' };
  }
  const xpGain = 16 + fish.difficulty * 9;
  const lvUp = addSkillXp(player, 'fishing', xpGain);
  world.totalFishCaught = (world.totalFishCaught || 0) + 1;
  addMemory(world, 'first_fish', '🎣', 'Menangkap Ikan Pertama Berdua');
  let pbNote = '';
  if (fish.location === 'ocean') {
    addMemory(world, 'first_ocean_fish', '🦑', 'Memancing Ikan Laut di Pantai Selatan');
    if (world.totalFishCaught >= 6 || rng() < 0.16) {
      if (grantPowerBerry(world, 'pb_fishing')) {
        pbNote = ' + 🍓 POWER BERRY Ombak Laut (+15 Max⚡)!';
      }
    }
  }
  syncStoryQuestProgress(world);
  const qTag = getQualityLabel(quality);
  return {
    ok: true,
    message: `${lvUp || `🎣 Berhasil memancing ${fish.name}${qTag}! (+${xpGain} XP) ✨`}${pbNote}`,
    sfx: 'catch',
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

// ---------- Cooking, Crafting & Artisan Machines ----------
export function hasRecipeSkill(player: PlayerProfile, recipe: RecipeDef): boolean {
  if (!recipe.reqSkill || !recipe.reqLevel) return true;
  return getSkillLevel(player, recipe.reqSkill) >= recipe.reqLevel;
}

export function canMakeRecipe(player: PlayerProfile, recipe: RecipeDef): boolean {
  if (!hasRecipeSkill(player, recipe)) return false;
  const needed = new Map<string, number>();
  for (const ing of recipe.ingredients) {
    needed.set(ing.itemId, (needed.get(ing.itemId) || 0) + ing.qty);
  }
  let reservedFish = 0;
  for (const [id, qty] of needed.entries()) {
    if (id === 'ANY_FISH') continue;
    if (countItem(player, id) < qty) return false;
    if (ITEM_BY_ID[id]?.category === 'fish') reservedFish += qty;
  }
  const anyFishNeed = needed.get('ANY_FISH') || 0;
  if (anyFishNeed > 0) {
    if (countItem(player, 'ANY_FISH') - reservedFish < anyFishNeed) return false;
  }
  return true;
}

function executeRecipe(
  world: WorldState,
  playerId: string,
  recipe: RecipeDef | undefined,
  kind: 'cook' | 'craft' | 'artisan'
): ActionResult {
  const player = world.players[playerId];
  if (!player || !recipe) return { ok: false };
  migrateWorldState(world);
  if (!hasRecipeSkill(player, recipe) && recipe.reqSkill && recipe.reqLevel) {
    const sk = SKILL_BY_ID[recipe.reqSkill];
    return {
      ok: false,
      message: `🔒 Resep terkunci! Tingkatkan ${sk?.icon || ''} ${sk?.name || recipe.reqSkill} ke Lv.${recipe.reqLevel} dulu.`,
      sfx: 'ui_no',
    };
  }
  if (!canMakeRecipe(player, recipe)) {
    return { ok: false, message: 'Bahan di tasmu belum cukup!', sfx: 'ui_no' };
  }
  const outDef = ITEM_BY_ID[recipe.outputId];
  if (!outDef) return { ok: false };

  const sorted = [...recipe.ingredients].sort((a, b) => (a.itemId === 'ANY_FISH' ? 1 : b.itemId === 'ANY_FISH' ? -1 : 0));
  for (const ing of sorted) {
    removeItemById(player, ing.itemId, ing.qty);
  }

  if (!addItem(player, recipe.outputId, recipe.outputQty)) {
    for (const ing of sorted) {
      if (ing.itemId !== 'ANY_FISH') addItem(player, ing.itemId, ing.qty);
    }
    return { ok: false, message: 'Tasmu penuh!', sfx: 'ui_no' };
  }

  const isSmelt = kind === 'artisan' && recipe.id.startsWith('smelt_');
  const lvUp = isSmelt
    ? addSkillXp(player, 'mining', 12)
    : kind === 'artisan'
      ? addSkillXp(player, 'farming', 10)
      : null;

  const baseMessage =
    kind === 'cook'
      ? `🍳 Memasak ${outDef.name} berhasil! Harum sekali~`
      : kind === 'artisan'
        ? isSmelt
          ? `🔥 Melebur ${recipe.outputQty}× ${outDef.name} di Tungku berhasil!`
          : `⚙️ Mengolah ${recipe.outputQty}× ${outDef.name} berhasil! ✨`
        : `🔨 Merakit ${recipe.outputQty}× ${outDef.name} berhasil!`;

  return {
    ok: true,
    message: lvUp || baseMessage,
    sfx: kind === 'cook' || (kind === 'artisan' && !isSmelt) ? 'cook' : 'craft',
    worldChanged: true,
  };
}

export function cookRecipe(world: WorldState, playerId: string, recipeId: string): ActionResult {
  return executeRecipe(world, playerId, COOKING_RECIPES.find((r) => r.id === recipeId), 'cook');
}

export function craftRecipe(world: WorldState, playerId: string, recipeId: string): ActionResult {
  return executeRecipe(world, playerId, CRAFTING_RECIPES.find((r) => r.id === recipeId), 'craft');
}

export function processArtisan(world: WorldState, playerId: string, recipeId: string): ActionResult {
  return executeRecipe(world, playerId, ARTISAN_RECIPES.find((r) => r.id === recipeId), 'artisan');
}

// ---------- Pillar 1: Livestock & Animals ----------
export function buyAnimal(world: WorldState, playerId: string, kind: AnimalKind, rawName: string): ActionResult {
  const player = world.players[playerId];
  const def = ANIMAL_BY_KIND[kind];
  if (!player || !def) return { ok: false };
  migrateWorldState(world);

  if (world.animals.length >= MAX_ANIMALS) {
    return { ok: false, message: `Kandang sudah penuh (${MAX_ANIMALS}/${MAX_ANIMALS} hewan)!`, sfx: 'ui_no' };
  }
  if (world.gold < def.price) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${def.price}g.`, sfx: 'ui_no' };
  }

  // Pick a clean grazing spot near the barn meadow (x=20..29, y=7..9)
  const used = new Set(world.animals.map((a) => tileKey(a.tx, a.ty)));
  let spawnTx = 22;
  let spawnTy = 8;
  const farm = MAPS.farm;
  outer: for (let y = 7; y <= 9; y++) {
    for (let x = 20; x <= 29; x++) {
      const k = tileKey(x, y);
      if (!farm.solid[y][x] && !world.obstacles[k] && !world.placedObjects[k] && !used.has(k)) {
        spawnTx = x;
        spawnTy = y;
        break outer;
      }
    }
  }

  world.gold -= def.price;
  const defaultNames: Record<AnimalKind, string[]> = {
    chicken: ['Ciko', 'Koko', 'Piko', 'Mimi'],
    cow: ['Momo', 'Susu', 'Bubu', 'Lala'],
    pig: ['Pigi', 'Babi', 'Gembul', 'Truf'],
    sheep: ['Woli', 'Kapas', 'Awan', 'Bulu'],
  };
  const fallback = defaultNames[kind][world.animals.length % defaultNames[kind].length];
  const cleanName = (rawName || '').trim().slice(0, 14) || fallback;

  const animal: FarmAnimal = {
    id: `ani_${Date.now()}_${world.animals.length}`,
    kind,
    name: cleanName,
    hearts: 1,
    pettedToday: false,
    productReady: false,
    tx: spawnTx,
    ty: spawnTy,
    daysOld: 2,
    isAdult: true,
    fedToday: true,
    brushedToday: false,
    grazingOutside: false,
    isChampion: false,
    woolCooldown: 0,
  };
  world.animals.push(animal);
  addMemory(world, 'first_animal', '🐄', `Hewan Ternak Pertama: ${cleanName}`);

  return {
    ok: true,
    message: `🎉 ${def.name} "${cleanName}" kini tinggal di Kebun Kita! Elus & sikat setiap hari ya (-${def.price}g)`,
    sfx: 'coin',
    effect: { kind: 'heart', map: 'farm', tx: spawnTx, ty: spawnTy },
    worldChanged: true,
  };
}

export function petAnimal(world: WorldState, playerId: string, animalId: string, rng = Math.random): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  const animal = world.animals.find((a) => a.id === animalId);
  if (!animal) return { ok: false };
  const def = ANIMAL_BY_KIND[animal.kind];

  let collectedMsg = '';
  let lvUp: string | null = null;
  if (animal.productReady && animal.isAdult !== false && def) {
    const prodDef = ITEM_BY_ID[def.productId];
    // Champion animals (winner of Chicken Sumo or 5-heart full mastery!) guarantee 🌟 Gold Quality!
    const q: ItemQuality = animal.isChampion
      ? 2
      : rollItemQuality(getSkillLevel(player, 'farming') + Math.floor(animal.hearts / 2), false, rng);
    if (!addItem(player, def.productId, 1, q)) {
      return { ok: false, message: `Tas penuh! Kosongkan dulu untuk mengambil ${prodDef?.name || 'hasil ternak'}.`, sfx: 'ui_no' };
    }
    animal.productReady = false;
    if (animal.kind === 'sheep') {
      animal.woolCooldown = 2; // Regrows wool every 2 days like Harvest Moon!
    }
    lvUp = addSkillXp(player, 'farming', 12);
    collectedMsg = ` & memanen 1× ${prodDef?.name || 'hasil ternak'}${getQualityLabel(q)}${animal.isChampion ? ' 🏆' : ''}`;
  }

  if (!animal.pettedToday) {
    animal.pettedToday = true;
    animal.hearts = Math.min(5, animal.hearts + 1);
    const petLvUp = addSkillXp(player, 'farming', 5);
    const growthHint = animal.isAdult === false ? ` (Anak · ${Math.max(1, 2 - (animal.daysOld || 0))}h lagi dewasa)` : '';
    return {
      ok: true,
      message: lvUp || petLvUp || `💕 Mengelus ${animal.name}${collectedMsg}! (${animal.hearts}/5 ❤️)${growthHint}`,
      sfx: collectedMsg ? 'harvest' : 'emote',
      effect: { kind: collectedMsg ? 'sparkle' : 'heart', map: 'farm', tx: animal.tx, ty: animal.ty },
      worldChanged: true,
    };
  }

  if (collectedMsg) {
    return {
      ok: true,
      message: lvUp || `✨ Memanen ${ITEM_BY_ID[def.productId]?.name} dari ${animal.name}!`,
      sfx: 'harvest',
      effect: { kind: 'sparkle', map: 'farm', tx: animal.tx, ty: animal.ty },
      worldChanged: true,
    };
  }

  const stageNote = animal.isAdult === false ? ' (masih tumbuh 🐣)' : '';
  return {
    ok: true,
    message: `${animal.name} tampak senang & sehat hari ini!${stageNote} (${animal.hearts}/5 ❤️)`,
    sfx: 'emote',
    effect: { kind: 'heart', map: 'farm', tx: animal.tx, ty: animal.ty },
    worldChanged: false,
  };
}

// ---------- Pillar 2 & v5: Gua Tambang 10 Lantai, Monster, Pedang, Bom & Peti Harta ----------
export function changeMineFloor(
  world: WorldState,
  floor: number,
  rng = Math.random,
  enforceLock = false
): ActionResult {
  migrateWorldState(world);
  const target = Math.max(1, Math.min(MAX_MINE_FLOOR, Math.floor(floor)));
  if (enforceLock && target > world.maxMineFloorUnlocked) {
    return {
      ok: false,
      message: `🔒 Lantai ${target} belum terbuka! Temukan Tangga Turun di Lantai ${world.maxMineFloorUnlocked} dulu.`,
      sfx: 'ui_no',
    };
  }
  world.mineFloor = target;
  if (target > world.maxMineFloorUnlocked) {
    world.maxMineFloorUnlocked = target;
  }
  world.mineNodes = generateMineNodes(target, rng);
  world.mineStairKey = target < MAX_MINE_FLOOR ? pickMineStairKey(world.mineNodes, rng) : null;
  world.mineStairRevealed = false;
  world.mineMonsters = generateMineMonsters(target, world.mineNodes, rng);

  for (const p of Object.values(world.players)) {
    if (p.map === 'mine') {
      p.x = 9 * TILE_SIZE + TILE_SIZE / 2;
      p.y = 4 * TILE_SIZE + TILE_SIZE / 2;
      p.dir = 'down';
    }
  }

  const hint =
    target <= 2
      ? 'Batu, Bijih Tembaga & Slime Hijau'
      : target <= 4
        ? 'Bijih Besi, Permata Kecubung & Kelelawar'
        : target === 5
          ? '🎁 Lantai Harta 5! Emas, Zamrud & Peti Pedang Baja!'
          : target <= 8
            ? 'Bijih Emas, Delima & Tengkorak Gua'
            : target === 9
              ? '💜 Bijih Iridium Langka & Roh Api!'
              : '👑 Lantai Puncak 10! Iridium & Peti Katana Bintang!';

  return {
    ok: true,
    message: `⛏️ Gua Tambang Lantai ${target} — ${hint}`,
    sfx: 'step',
    worldChanged: true,
  };
}

export function descendMineFloor(world: WorldState, playerId: string, rng = Math.random): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (!world.mineStairRevealed || world.mineFloor >= MAX_MINE_FLOOR) {
    return { ok: false, message: 'Tangga turun belum ditemukan di lantai ini!', sfx: 'ui_no' };
  }
  const nextFloor = Math.min(MAX_MINE_FLOOR, world.mineFloor + 1);
  const firstUnlock = nextFloor > world.maxMineFloorUnlocked;
  const lvUp = addSkillXp(player, 'mining', firstUnlock ? 22 : 10);
  const res = changeMineFloor(world, nextFloor, rng, false);
  if (firstUnlock && nextFloor === 5) {
    addMemory(world, 'mine_floor_5', '⚔️', 'Menembus Gua Tambang Lantai 5');
  }
  if (firstUnlock && nextFloor === 10) {
    addMemory(world, 'mine_floor_10', '👑', 'Mencapai Dasar Gua Tambang Lantai 10!');
  }
  return {
    ...res,
    message: lvUp || (firstUnlock ? `🪜 Membuka Lantai ${nextFloor} Gua Tambang! ✨` : res.message),
    sfx: 'harvest',
  };
}

export function openMineChest(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const floor = world.mineFloor;
  if (floor !== 5 && floor !== 10) return { ok: false };
  if (world.mineChestClaimedFloors.includes(floor)) {
    return { ok: true, message: `Peti Harta Lantai ${floor} sudah pernah dibuka.`, sfx: 'ui_ok' };
  }

  world.mineChestClaimedFloors.push(floor);
  if (floor === 5) {
    addItem(player, 'sword_steel', 1);
    world.gold += 300;
    addMemory(world, 'chest_f5', '🗡️', 'Membuka Peti Harta Lantai 5 (Pedang Baja)');
    return {
      ok: true,
      message: '🎁 PETI HARTA LANTAI 5! Mendapat ⚔️ Pedang Baja (38 DMG) + 300g! ✨',
      sfx: 'harvest',
      effect: { kind: 'sparkle', map: 'mine', tx: 10, ty: 5 },
      worldChanged: true,
    };
  }

  // Floor 10 Legend Chest!
  addItem(player, 'sword_star', 1);
  addItem(player, 'bar_iridium', 2);
  world.gold += 1000;
  addMemory(world, 'chest_f10', '👑', 'Menaklukkan Peti Harta Lantai 10 (Katana Bintang!)');
  return {
    ok: true,
    message: '👑 PETI HARTA LANTAI 10! Mendapat ✨ Katana Bintang (58 DMG) + 2× Batang Iridium + 1000g + Kostum Ksatria Emas! 🎉',
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'mine', tx: 10, ty: 5 },
    worldChanged: true,
  };
}

export function attackMineMonsters(
  world: WorldState,
  playerId: string,
  tx: number,
  ty: number,
  weaponId: string,
  rng = Math.random
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || player.map !== 'mine') return { ok: false };

  const wdef = ITEM_BY_ID[weaponId];
  const baseDmg = wdef?.attackDamage || 8;
  const combatLv = getSkillLevel(player, 'combat');
  const dmg = Math.round(baseDmg * (1 + (combatLv - 1) * 0.15));
  const luckBonus = hasRing(player, 'ring_luck') ? 0.18 : 0;

  const hitX = tx * TILE_SIZE + TILE_SIZE / 2;
  const hitY = ty * TILE_SIZE + TILE_SIZE / 2;
  let hitAny = false;
  let slainMsg = '';
  let lvUpMsg: string | null = null;
  let stairMsg = '';
  let vampHealMsg = '';

  const survivors: MineMonsterState[] = [];
  for (const m of world.mineMonsters) {
    const mdef = MONSTER_DEFS[m.kind];
    const hitRadius = mdef?.isBoss ? 44 : 30;
    const dist = Math.hypot(m.x - hitX, m.y - hitY);
    if (dist <= hitRadius) {
      hitAny = true;
      m.hp -= dmg;
      // Knockback away from player (lighter on Bosses)
      const kdx = m.x - player.x;
      const kdy = m.y - player.y;
      const klen = Math.hypot(kdx, kdy) || 1;
      const kb = mdef?.isBoss ? 6 : 14;
      const nx = m.x + (kdx / klen) * kb;
      const ny = m.y + (kdy / klen) * kb;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (!isTileSolid(world, 'mine', ntx, nty)) {
        m.x = nx;
        m.y = ny;
      }

      if (m.hp <= 0) {
        world.totalMonstersSlain = (world.totalMonstersSlain || 0) + 1;
        world.monsterKills[m.kind] = (world.monsterKills[m.kind] || 0) + 1;
        addItem(player, m.dropId, mdef?.isBoss ? 2 : 1);
        const dropName = ITEM_BY_ID[m.dropId]?.name || 'Loot';
        let bonusTxt = '';
        if (mdef?.isBoss) {
          if (!world.bossDefeatedFloors.includes(world.mineFloor)) {
            world.bossDefeatedFloors.push(world.mineFloor);
            if (world.mineFloor === 10) {
              addItem(player, 'trophy_boss', 1);
              addMemory(world, 'boss_flam_10', '👑', 'Menaklukkan Boss Penjaga Api Purba di Gua Lt.10!');
              bonusTxt = ' & 👑 Mahkota Raja Gua!';
            } else {
              addMemory(world, 'boss_slime_5', '👑', 'Menaklukkan Boss Raja Slime Kristal di Gua Lt.5!');
              bonusTxt = ' & +250g Hadiah Boss!';
              world.gold += 250;
            }
          } else {
            world.gold += 150;
            bonusTxt = ' & +150g!';
          }
          if (!world.story.foundLanternCrystal) {
            world.story.foundLanternCrystal = true;
            addItem(player, 'lantern_crystal', 1);
            addMemory(world, 'found_crystal', '💎', 'Menemukan Kristal Lentera Purba Kakek di Gua!');
            bonusTxt += ' + 💎 KRISTAL LENTERA PURBA!';
          }
        } else if (rng() < 0.25 + (combatLv - 1) * 0.04 + luckBonus) {
          const extra = world.mineFloor >= 9 ? 'ore_iridium' : world.mineFloor >= 6 ? 'ore_gold' : 'ore_copper';
          addItem(player, extra, 1);
          bonusTxt = ` & 1× ${ITEM_BY_ID[extra]?.name}`;
        }
        // Vampire Ring heals +6 HP per slain monster!
        if (hasRing(player, 'ring_vampire') && player.hp < player.maxHp) {
          const heal = Math.min(6, player.maxHp - player.hp);
          player.hp += heal;
          vampHealMsg = ` 🩸+${heal}HP`;
        }
        const lu = addSkillXp(player, 'combat', mdef?.xp || 18);
        if (lu) lvUpMsg = lu;
        addMemory(world, 'first_monster', '⚔️', 'Mengalahkan Monster Pertama di Gua Tambang');
        slainMsg = `${mdef?.isBoss ? '👑 BOSS KALAH! ' : '⚔️ '}Mengalahkan ${mdef?.name || 'Monster'}! (+${mdef?.isBoss ? 2 : 1} ${dropName}${bonusTxt})${vampHealMsg}`;

        // Defeating monsters has a chance to reveal the hidden staircase (guaranteed on Boss defeat if floor < 10!)
        if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR && (mdef?.isBoss || rng() < 0.35 + luckBonus)) {
          world.mineStairKey = tileKey(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
          world.mineStairRevealed = true;
          stairMsg = ' 🪜 Tangga Turun ditemukan!';
        }
        continue;
      }
    }
    survivors.push(m);
  }
  world.mineMonsters = survivors;

  if (!hitAny) {
    return {
      ok: true,
      sfx: 'chop',
      effect: { kind: 'slash', map: 'mine', tx, ty },
      worldChanged: false,
    };
  }

  return {
    ok: true,
    message: lvUpMsg || (slainMsg ? `${slainMsg}${stairMsg}` : `⚔️ Serangan mengenai monster! (-${dmg} HP)`),
    sfx: slainMsg ? 'harvest' : 'chop',
    effect: { kind: 'slash', map: 'mine', tx, ty, text: `-${dmg}` },
    worldChanged: true,
  };
}

export function damagePlayerInMine(world: WorldState, playerId: string, damage: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || player.map !== 'mine' || damage <= 0) return { ok: false };
  player.hp = Math.max(0, player.hp - damage);
  if (player.hp <= 0) {
    // Safe Stardew-style rescue back home (lose small gold fee, never lose tools!)
    const fee = Math.min(150, Math.floor(world.gold * 0.1));
    world.gold = Math.max(0, world.gold - fee);
    player.map = 'house';
    const wakeTx = world.houseLevel === 3 ? 9 : world.houseLevel === 2 ? 7 : 6;
    player.x = wakeTx * TILE_SIZE + TILE_SIZE / 2;
    player.y = 6 * TILE_SIZE + TILE_SIZE / 2;
    player.hp = player.maxHp;
    player.energy = Math.max(20, Math.floor(player.maxEnergy * 0.5));
    return {
      ok: true,
      message: `💫 Kamu pingsan di Gua Tambang dan diselamatkan Kang Joko ke Rumah Kita!${fee > 0 ? ` (-${fee}g biaya obat)` : ''}`,
      sfx: 'ui_no',
      worldChanged: true,
    };
  }
  return {
    ok: true,
    message: `💥 Terkena serangan monster! (-${damage}❤️ HP, sisa ${player.hp}/${player.maxHp})`,
    sfx: 'ui_no',
    effect: { kind: 'stone', map: 'mine', tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE), text: `-${damage}❤️` },
    worldChanged: true,
  };
}

export function useBombInMine(
  world: WorldState,
  playerId: string,
  tx: number,
  ty: number,
  rng = Math.random
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || player.map !== 'mine') {
    return { ok: false, message: 'Bom Tambang hanya bisa digunakan di dalam Gua Tambang 💣', sfx: 'ui_no' };
  }
  if (!removeItemById(player, 'bomb', 1)) {
    return { ok: false, message: 'Kamu tidak punya Bom Tambang di tas!', sfx: 'ui_no' };
  }

  let broken = 0;
  let stairFound = false;
  let xpTotal = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const k = tileKey(tx + dx, ty + dy);
      const node = world.mineNodes[k];
      if (!node) continue;
      delete world.mineNodes[k];
      broken++;
      world.totalMined = (world.totalMined || 0) + 1;
      if (node.kind === 'copper') {
        addItem(player, 'ore_copper', 2);
        xpTotal += 10;
      } else if (node.kind === 'iron') {
        addItem(player, 'ore_iron', 2);
        xpTotal += 14;
      } else if (node.kind === 'gold') {
        addItem(player, 'ore_gold', 2);
        xpTotal += 20;
      } else if (node.kind === 'iridium') {
        addItem(player, 'ore_iridium', 2);
        xpTotal += 32;
      } else if (node.kind === 'gem') {
        addItem(player, node.gemId || 'gem_topaz', 1);
        xpTotal += 24;
      } else {
        addItem(player, 'stone', 2);
        xpTotal += 5;
      }
      if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR && k === world.mineStairKey) {
        world.mineStairRevealed = true;
        stairFound = true;
      }
    }
  }
  if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR && Object.keys(world.mineNodes).length <= 3) {
    world.mineStairKey = tileKey(tx, ty);
    world.mineStairRevealed = true;
    stairFound = true;
  }

  // Blast damage to monsters in 3x3 radius
  const cx = tx * TILE_SIZE + TILE_SIZE / 2;
  const cy = ty * TILE_SIZE + TILE_SIZE / 2;
  let blastedMonsters = 0;
  const remain: MineMonsterState[] = [];
  for (const m of world.mineMonsters) {
    if (Math.hypot(m.x - cx, m.y - cy) <= 44) {
      m.hp -= 45;
      if (m.hp <= 0) {
        blastedMonsters++;
        world.totalMonstersSlain = (world.totalMonstersSlain || 0) + 1;
        addItem(player, m.dropId, 1);
        addSkillXp(player, 'combat', MONSTER_DEFS[m.kind]?.xp || 18);
        continue;
      }
    }
    remain.push(m);
  }
  world.mineMonsters = remain;
  const lvUp = addSkillXp(player, 'mining', xpTotal);

  return {
    ok: true,
    message:
      lvUp ||
      `💣 BOOM! Meledakkan ${broken} batu${blastedMonsters > 0 ? ` & ${blastedMonsters} monster` : ''}!${stairFound ? ' 🪜 Tangga Turun terlihat!' : ''}`,
    sfx: 'chop',
    effect: { kind: 'bomb', map: 'mine', tx, ty },
    worldChanged: true,
  };
}

export function craftSword(world: WorldState, playerId: string, swordId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  const def = SWORD_FORGE_CATALOG.find((s) => s.id === swordId);
  const itemDef = ITEM_BY_ID[swordId];
  if (!player || !def || !itemDef) return { ok: false };
  if (countItem(player, swordId) > 0) {
    return { ok: false, message: `Kamu sudah memiliki ${itemDef.name}!`, sfx: 'ui_no' };
  }
  if (world.gold < def.gold) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${def.gold}g.`, sfx: 'ui_no' };
  }
  if (countItem(player, def.barId) < def.barQty) {
    return { ok: false, message: `Butuh ${def.barQty}× ${ITEM_BY_ID[def.barId]?.name}!`, sfx: 'ui_no' };
  }
  if (def.extraId && def.extraQty && countItem(player, def.extraId) < def.extraQty) {
    return { ok: false, message: `Butuh ${def.extraQty}× ${ITEM_BY_ID[def.extraId]?.name}!`, sfx: 'ui_no' };
  }
  if (!addItem(player, swordId, 1)) {
    return { ok: false, message: 'Tasmu penuh!', sfx: 'ui_no' };
  }
  world.gold -= def.gold;
  removeItemById(player, def.barId, def.barQty);
  if (def.extraId && def.extraQty) removeItemById(player, def.extraId, def.extraQty);
  addSkillXp(player, 'combat', 20);
  return {
    ok: true,
    message: `⚔️ Kang Joko menempa ${itemDef.name} (${def.damage} DMG) untukmu! (-${def.gold}g)`,
    sfx: 'craft',
    worldChanged: true,
  };
}

// ---------- v5 Balai Desa (Community Hall Bundles) ----------
export function contributeBundle(
  world: WorldState,
  playerId: string,
  bundleId: BundleRoomId,
  slotId: string
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  const bundle = BUNDLE_BY_ID[bundleId];
  if (!player || !bundle) return { ok: false };
  const slotDef = bundle.slots.find((s) => s.id === slotId);
  if (!slotDef) return { ok: false };

  const doneList = world.bundles[bundleId];
  if (doneList.includes(slotId)) {
    return { ok: false, message: 'Slot bundel ini sudah terisi!', sfx: 'ui_no' };
  }

  const minQ = slotDef.minQuality || 0;
  if (!removeItemsWithMinQuality(player, slotDef.acceptedItemIds, slotDef.qty, minQ)) {
    return {
      ok: false,
      message: `Item di tas belum mencukupi (${slotDef.label})!`,
      sfx: 'ui_no',
    };
  }

  doneList.push(slotId);
  const relSkill: SkillId =
    bundleId === 'farm_bundle'
      ? 'farming'
      : bundleId === 'mine_bundle'
        ? 'mining'
        : bundleId === 'fish_bundle'
          ? 'fishing'
          : 'foraging';
  addSkillXp(player, relSkill, 25);

  // Check if entire room bundle is now complete!
  if (doneList.length >= bundle.slots.length) {
    world.gold += bundle.rewardGold;
    let rewardBanner = '';
    if (bundleId === 'farm_bundle' && !world.greenhouseUnlocked) {
      world.greenhouseUnlocked = true;
      addMemory(world, 'greenhouse_unlock', '🌿', 'Membuka Rumah Kaca Segala Musim!');
      rewardBanner = '🌿 RUMAH KACA DI KEBUN KITA KINI TERBUKA! Tanam segala musim sepanjang tahun!';
    } else if (bundleId === 'mine_bundle' && !world.forestUnlocked) {
      world.forestUnlocked = true;
      addMemory(world, 'forest_unlock', '🌲', 'Memperbaiki Jembatan Hutan Rahasia & Onsen!');
      rewardBanner = '🌲 JEMBATAN HUTAN RAHASIA & KOLAM AIR PANAS (ONSEN) DI UTARA KEBUN TERBUKA!';
    } else if (bundleId === 'fish_bundle' && !world.fruitTreesUnlocked) {
      world.fruitTreesUnlocked = true;
      addMemory(world, 'fruit_trees_unlock', '🍎', 'Membuka Bibit Pohon Buah & Bonus Pancing!');
      rewardBanner = '🍎 BIBIT POHON BUAH TERBUKA DI TOKO PAK BUDI + BONUS ZONA PANCING +10%!';
    } else if (bundleId === 'love_bundle' && !world.picnicGazeboUnlocked) {
      world.picnicGazeboUnlocked = true;
      for (const p of Object.values(world.players)) {
        p.maxEnergy += 10;
        p.energy = Math.min(p.maxEnergy, p.energy + 10);
      }
      addMemory(world, 'love_bundle_unlock', '🧺', 'Menuntaskan Bundel Kuliner & Cinta!');
      rewardBanner = '💕 BUNDEL CINTA TUNTAS! +10⚡ Max Energi permanen untuk kalian berdua!';
    }

    // Check if ALL 4 bundles are finished!
    const allDone = COMMUNITY_BUNDLES.every((b) => (world.bundles[b.id]?.length || 0) >= b.slots.length);
    if (allDone && !world.couple.memories.some((m) => m.id === 'community_hero')) {
      addItem(player, 'trophy_hall', 1);
      addMemory(world, 'community_hero', '🏆', 'Pahlawan Balai Desa — Seluruh 4 Bundel Tuntas!');
      rewardBanner += ' 🏆 SEMUA 4 BUNDEL TUNTAS! Mendapat Trofi Balai Desa & Kostum Bangsawan Desa!';
    }

    return {
      ok: true,
      message: `🎉 ${bundle.name} TUNTAS! (+${bundle.rewardGold}g) ${rewardBanner}`,
      sfx: 'harvest',
      effect: { kind: 'sparkle', map: 'village', tx: 22, ty: 6 },
      worldChanged: true,
    };
  }

  return {
    ok: true,
    message: `🏛️ Menyumbangkan ${slotDef.label} ke ${bundle.name}! (${doneList.length}/${bundle.slots.length}) ✨`,
    sfx: 'coin',
    effect: { kind: 'sparkle', map: 'village', tx: 22, ty: 6 },
    worldChanged: true,
  };
}

export function unlockForestManual(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.forestUnlocked) return { ok: true, message: 'Jembatan Hutan Rahasia sudah terbuka!' };
  if ((player.toolLevels?.axe || 0) < 2) {
    return {
      ok: false,
      message: '🔒 Butuh Kapak Besi Lv.2 (+500g) ATAU selesaikan ⛏️ Bundel Tambang di Balai Desa!',
      sfx: 'ui_no',
    };
  }
  if (world.gold < FOREST_MANUAL_UNLOCK_COST) {
    return { ok: false, message: `Butuh ${FOREST_MANUAL_UNLOCK_COST}g untuk memperbaiki jembatan!`, sfx: 'ui_no' };
  }
  world.gold -= FOREST_MANUAL_UNLOCK_COST;
  world.forestUnlocked = true;
  addMemory(world, 'forest_unlock', '🌲', 'Membuka Jembatan Hutan Rahasia & Onsen!');
  return {
    ok: true,
    message: '🌲 Jembatan Hutan Rahasia & Kolam Air Panas (Onsen) kini terbuka di utara kebun! ✨',
    sfx: 'craft',
    effect: { kind: 'sparkle', map: 'farm', tx: 15, ty: 1 },
    worldChanged: true,
  };
}

export function healInOnsen(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || player.map !== 'forest') return { ok: false };
  const hasFatigue = (player.fatigue || 0) > 0;
  if (player.energy >= player.maxEnergy && player.hp >= player.maxHp && !hasFatigue) {
    return { ok: false };
  }
  const partnerInForest = Object.values(world.players).some((p) => p.id !== playerId && p.map === 'forest');
  const eGain = partnerInForest ? 14 : 10;
  const hpGain = partnerInForest ? 18 : 12;
  const fDrop = partnerInForest ? 45 : 35;
  player.energy = Math.min(player.maxEnergy, player.energy + eGain);
  player.hp = Math.min(player.maxHp, player.hp + hpGain);
  player.fatigue = Math.max(0, (player.fatigue || 0) - fDrop);
  addMemory(world, 'first_onsen', '♨️', 'Berendam Hangat di Kolam Air Panas Hutan');
  return {
    ok: true,
    sfx: 'water',
    effect: {
      kind: partnerInForest ? 'heart' : 'steam',
      map: 'forest',
      tx: Math.floor(player.x / TILE_SIZE),
      ty: Math.floor(player.y / TILE_SIZE),
    },
    worldChanged: true,
  };
}

export function doRomanticPicnic(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.picnicDoneDay === world.day) {
    return {
      ok: true,
      message: '🧺 Kalian sudah menikmati Piknik Romantis hari ini! Buff Bahagia Berdua masih aktif 💕',
      sfx: 'emote',
    };
  }
  // Consume 1 edible food/crop item from active slot or backpack
  let foodIdx = -1;
  const activeSlot = player.inventory[player.selectedSlot];
  if (activeSlot && ITEM_BY_ID[activeSlot.itemId]?.energyRestore) {
    foodIdx = player.selectedSlot;
  } else {
    foodIdx = player.inventory.findIndex((s) => s && ITEM_BY_ID[s.itemId]?.energyRestore);
  }
  if (foodIdx < 0) {
    return {
      ok: false,
      message: '🧺 Bawa minimal 1 makanan/buah (mis. Pai, Stroberi, Apel, atau Onigiri) untuk menggelar Piknik Romantis!',
      sfx: 'ui_no',
    };
  }
  const foodName = ITEM_BY_ID[player.inventory[foodIdx]!.itemId]?.name || 'bekal';
  removeItemFromSlot(player, foodIdx, 1);
  world.picnicDoneDay = world.day;
  const mapId = player.map;
  for (const p of Object.values(world.players)) {
    p.picnicBuffDay = world.day;
    p.energy = Math.min(p.maxEnergy, p.energy + 25);
    p.hp = Math.min(p.maxHp, p.hp + 30);
  }
  addMemory(world, 'romantic_picnic', '🧺', `Piknik Romantis Berdua dengan ${foodName}`);
  return {
    ok: true,
    message: `🧺💕 Piknik Romantis dengan ${foodName}! Kalian dapat Buff Bahagia Berdua (+15% kecepatan jalan, +25⚡ & +30❤️) + Kostum Busana Pesta!`,
    sfx: 'emote',
    effect: { kind: 'heart', map: mapId, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

export function changePlayerAvatar(world: WorldState, playerId: string, avatarId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  const def = AVATARS.find((a) => a.id === avatarId);
  if (!player || !def) return { ok: false };
  if (!isAvatarUnlocked(def, world)) {
    return { ok: false, message: `🔒 Kostum ${def.label} terkunci! Syarat: ${def.unlockHint || 'Tantangan desa'}.`, sfx: 'ui_no' };
  }
  player.avatar = def.id;
  return {
    ok: true,
    message: `👗 Berganti penampilan menjadi ${def.label}! ✨`,
    sfx: 'emote',
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

export function upgradeTool(world: WorldState, playerId: string, toolId: UpgradeableToolId): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  const cur = player.toolLevels[toolId] ?? 0;
  if (cur >= 4) {
    return { ok: false, message: 'Alat ini sudah mencapai tingkat 💎 Mystrile (maksimal)! ✨', sfx: 'ui_no' };
  }
  const cost = TOOL_UPGRADE_COSTS[cur];
  const barDef = ITEM_BY_ID[cost.barId];
  const masteryXp = player.toolXp?.[toolId] || 0;
  const hasMasteryDiscount = masteryXp >= TOOL_MASTERY_MAX_XP;
  const finalGold = hasMasteryDiscount ? Math.round(cost.gold * 0.8) : cost.gold;
  if (world.gold < finalGold) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${finalGold}g.`, sfx: 'ui_no' };
  }
  if (countItem(player, cost.barId) < cost.barQty) {
    return { ok: false, message: `Butuh ${cost.barQty}× ${barDef?.name || cost.barId} di tasmu!`, sfx: 'ui_no' };
  }

  world.gold -= finalGold;
  removeItemById(player, cost.barId, cost.barQty);
  player.toolLevels[toolId] = cur + 1;
  if (player.toolXp) player.toolXp[toolId] = 0;

  if (toolId === 'watering_can') {
    player.maxWater = WATERING_CAP_BY_LEVEL[cur + 1];
    player.waterLevel = player.maxWater;
  }

  const toolDef = ITEM_BY_ID[toolId];
  const tierName = TOOL_TIER_NAMES[cur + 1];
  addMemory(world, 'first_upgrade', '⚒️', `Upgrade ${toolDef?.name || toolId} ke ${tierName}`);

  return {
    ok: true,
    message: `⚒️ ${toolDef?.name || toolId} di-upgrade ke tingkat ${tierName} (Lv.${cur + 1})!${hasMasteryDiscount ? ' (Diskon Mastery -20%!)' : ''} ✨`,
    sfx: 'craft',
    worldChanged: true,
  };
}

export function upgradeHouse(world: WorldState, playerId: string): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  if (world.houseLevel >= 3) {
    return { ok: false, message: 'Rumah Kita sudah mencapai tingkat tertinggi — Mansion Desa (Lv.3)! 🏰', sfx: 'ui_no' };
  }
  if (world.houseLevel === 2) {
    if (world.gold < HOUSE_LV3_UPGRADE_COST.gold) {
      return { ok: false, message: `Uang bersama kurang! Butuh ${HOUSE_LV3_UPGRADE_COST.gold}g.`, sfx: 'ui_no' };
    }
    if (countItem(player, 'wood') < HOUSE_LV3_UPGRADE_COST.wood) {
      return { ok: false, message: `Butuh ${HOUSE_LV3_UPGRADE_COST.wood}× Kayu di tasmu!`, sfx: 'ui_no' };
    }
    if (countItem(player, 'hardwood') < HOUSE_LV3_UPGRADE_COST.hardwood) {
      return { ok: false, message: `Butuh ${HOUSE_LV3_UPGRADE_COST.hardwood}× Kayu Keras di tasmu!`, sfx: 'ui_no' };
    }
    if (countItem(player, 'bar_iron') < HOUSE_LV3_UPGRADE_COST.bar_iron) {
      return { ok: false, message: `Butuh ${HOUSE_LV3_UPGRADE_COST.bar_iron}× Batang Besi di tasmu!`, sfx: 'ui_no' };
    }
    world.gold -= HOUSE_LV3_UPGRADE_COST.gold;
    removeItemById(player, 'wood', HOUSE_LV3_UPGRADE_COST.wood);
    removeItemById(player, 'hardwood', HOUSE_LV3_UPGRADE_COST.hardwood);
    removeItemById(player, 'bar_iron', HOUSE_LV3_UPGRADE_COST.bar_iron);
    world.houseLevel = 3;
    for (const p of Object.values(world.players)) {
      if (p.map === 'house') {
        p.x = 9 * TILE_SIZE + TILE_SIZE / 2;
        p.y = 11 * TILE_SIZE + TILE_SIZE / 2;
      }
    }
    addMemory(world, 'house_lv3', '🏰', 'Membangun Mansion Desa Lv.3 Bersama Pasangan!');
    return {
      ok: true,
      message: '🏰 Selamat! Villa Kita kini diperluas menjadi Mansion Kita (Lv.3) dengan Ruang Trofi & Sunroom!',
      sfx: 'craft',
      worldChanged: true,
    };
  }

  if (world.gold < HOUSE_UPGRADE_COST.gold) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${HOUSE_UPGRADE_COST.gold}g.`, sfx: 'ui_no' };
  }
  if (countItem(player, 'wood') < HOUSE_UPGRADE_COST.wood) {
    return { ok: false, message: `Butuh ${HOUSE_UPGRADE_COST.wood}× Kayu di tasmu!`, sfx: 'ui_no' };
  }
  if (countItem(player, 'stone') < HOUSE_UPGRADE_COST.stone) {
    return { ok: false, message: `Butuh ${HOUSE_UPGRADE_COST.stone}× Batu di tasmu!`, sfx: 'ui_no' };
  }

  world.gold -= HOUSE_UPGRADE_COST.gold;
  removeItemById(player, 'wood', HOUSE_UPGRADE_COST.wood);
  removeItemById(player, 'stone', HOUSE_UPGRADE_COST.stone);
  world.houseLevel = 2;

  for (const p of Object.values(world.players)) {
    if (p.map === 'house') {
      p.x = 7 * TILE_SIZE + TILE_SIZE / 2;
      p.y = 9 * TILE_SIZE + TILE_SIZE / 2;
    }
  }

  addMemory(world, 'house_lv2', '🏡', 'Memperluas Rumah Kita Menjadi Villa Lv.2!');
  return {
    ok: true,
    message: '🏡 Selamat! Rumah Kita kini lebih luas menjadi Villa Kita (Lv.2)! Yuk dekorasi berdua!',
    sfx: 'craft',
    worldChanged: true,
  };
}

// ---------- Pillar 3: Romance, Love Letters, Pet Adoption & Wedding ----------
export function sendLoveLetter(world: WorldState, playerId: string, rawText: string): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  const text = (rawText || '').trim().slice(0, 180);
  if (!text) {
    return { ok: false, message: 'Tuliskan pesan manis dulu sebelum mengirim surat cinta 💌', sfx: 'ui_no' };
  }

  world.couple.loveLetters.unshift({
    id: `ll_${Date.now()}_${world.couple.loveLetters.length}`,
    fromName: player.name,
    text,
    day: world.day,
    season: world.season,
  });
  if (world.couple.loveLetters.length > 30) {
    world.couple.loveLetters.length = 30;
  }
  addMemory(world, 'first_letter', '💌', 'Mengirim Surat Cinta Pertama');

  return {
    ok: true,
    message: `💌 Surat cinta dari ${player.name} tersimpan di Kotak Pos Kita! 💕`,
    sfx: 'emote',
    effect: { kind: 'heart', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

export function changePet(world: WorldState, petKind: PetKind, rawName: string): ActionResult {
  migrateWorldState(world);
  const def = PET_CATALOG.find((p) => p.kind === petKind);
  if (!def) return { ok: false };
  const cleanName = (rawName || '').trim().slice(0, 16) || def.defaultName;
  world.couple.petKind = petKind;
  world.couple.petName = cleanName;
  return {
    ok: true,
    message: `🐾 ${cleanName} (${def.label}) kini menemani Kebun Kita berdua! 💕`,
    sfx: 'emote',
    worldChanged: true,
  };
}

export function celebrateWedding(world: WorldState, playerId: string): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  if (world.couple.married) {
    return { ok: false, message: 'Kalian berdua sudah resmi menikah & berbagi Cincin Persatuan 💍💕', sfx: 'ui_no' };
  }

  if (countItem(player, 'wedding_ring') > 0) {
    removeItemById(player, 'wedding_ring', 1);
  } else if (world.gold >= WEDDING_RING_PRICE) {
    world.gold -= WEDDING_RING_PRICE;
  } else {
    return {
      ok: false,
      message: `Butuh Cincin Persatuan atau ${WEDDING_RING_PRICE}g uang bersama untuk Upacara Pernikahan 💍`,
      sfx: 'ui_no',
    };
  }

  world.couple.married = true;
  world.couple.marriedDay = world.day;

  const newMaxE = getDesiredMaxEnergy(world);
  for (const p of Object.values(world.players)) {
    p.maxEnergy = newMaxE;
    p.energy = newMaxE;
  }
  for (const v of VILLAGERS) {
    addFriendshipPoints(world, v.id, 50);
  }
  addMemory(world, 'wedding', '💍', 'Upacara Pernikahan di Our Village!');

  return {
    ok: true,
    message: '💍🎉 Selamat Menempuh Hidup Baru di Our Village! Maks Energi +15⚡ untuk kalian berdua & semua warga +50❤️!',
    sfx: 'catch',
    effect: { kind: 'heart', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

// ---------- Pillar 4: Interactive Village Festival ----------
export function completeFestival(world: WorldState, playerId: string, rawScore: number): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  const score = Math.max(0, Math.min(40, Math.floor(rawScore)));
  const info = getFestivalInfo(world.day);

  if (world.couple.festivalDoneOnDay === world.day) {
    return {
      ok: true,
      message: `🎪 Skor latihan ulang: ${score} poin! Hadiah harian festival sudah diklaim hari ini — main lagi besok ya! ✨`,
      sfx: 'emote',
      worldChanged: false,
    };
  }

  const goldReward = Math.max(40, score * (info.isOfficialDay ? 25 : 10));
  const friendBoost = info.isOfficialDay ? 45 : 10;

  world.gold += goldReward;
  world.couple.festivalDoneOnDay = world.day;
  for (const v of VILLAGERS) {
    addFriendshipPoints(world, v.id, friendBoost);
  }
  addMemory(world, 'first_festival', '🎪', `Merayakan ${info.title}`);
  let pbNote = '';
  if (score >= 8 && grantPowerBerry(world, 'pb_festival')) {
    pbNote = ' + 🍓 POWER BERRY Juara Festival (+15 Max⚡)!';
  }

  return {
    ok: true,
    message: `🎉 ${info.title} selesai! Skor ${score} → +${goldReward}g uang bersama & +${friendBoost}❤️ semua warga!${pbNote}`,
    sfx: 'coin',
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

// ---------- Shared Chests & Sprinklers ----------
export function applySprinklers(world: WorldState) {
  if (!world.placedObjects) return;
  for (const [k, obj] of Object.entries(world.placedObjects)) {
    if (obj.kind !== 'sprinkler' && obj.kind !== 'sprinkler_super') continue;
    const [sx, sy] = k.split(',').map(Number);
    const offsets =
      obj.kind === 'sprinkler_super'
        ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
        : [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [ox, oy] of offsets) {
      const pk = tileKey(sx + ox, sy + oy);
      const plot = world.plots[pk];
      if (plot?.tilled) {
        plot.watered = true;
      }
    }
  }
}

export function chestDeposit(world: WorldState, playerId: string, chestKey: string, slotIndex: number, qty: number): ActionResult {
  const player = world.players[playerId];
  const chest = world.chests?.[chestKey];
  if (!player || !chest) return { ok: false };
  const slot = player.inventory[slotIndex];
  if (!slot || qty <= 0) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category === 'tool' || def.category === 'weapon') {
    return { ok: false, message: 'Alat & senjata pribadi tetap di tasmu ya.', sfx: 'ui_no' };
  }
  const actual = Math.min(qty, slot.qty);
  const q: ItemQuality = slot.quality || 0;
  if (!addItemToSlots(chest, slot.itemId, actual, q)) {
    return { ok: false, message: 'Peti Bersama penuh!', sfx: 'ui_no' };
  }
  removeItemFromSlot(player, slotIndex, actual);
  return {
    ok: true,
    message: `Menyimpan ${actual}× ${def.name}${getQualityLabel(q)} ke Peti Bersama 🧰`,
    sfx: 'ui_ok',
    worldChanged: true,
  };
}

export function chestWithdraw(world: WorldState, playerId: string, chestKey: string, chestSlotIndex: number, qty: number): ActionResult {
  const player = world.players[playerId];
  const chest = world.chests?.[chestKey];
  if (!player || !chest) return { ok: false };
  const slot = chest[chestSlotIndex];
  if (!slot || qty <= 0) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def) return { ok: false };
  const actual = Math.min(qty, slot.qty);
  const q: ItemQuality = slot.quality || 0;
  if (!addItem(player, slot.itemId, actual, q)) {
    return { ok: false, message: 'Tasmu penuh!', sfx: 'ui_no' };
  }
  removeItemFromSlots(chest, chestSlotIndex, actual);
  return {
    ok: true,
    message: `Mengambil ${actual}× ${def.name}${getQualityLabel(q)} dari Peti Bersama 🧰`,
    sfx: 'ui_ok',
    worldChanged: true,
  };
}

// ---------- NPCs & Quests ----------
export function talkToNpc(world: WorldState, playerId: string, npcId: string): ActionResult {
  const player = world.players[playerId];
  const def = VILLAGER_BY_ID[npcId];
  if (!player || !def) return { ok: false };
  if (world.daySummary) return { ok: false, openModal: 'summary' };

  migrateWorldState(world);
  const fr = world.friendships[npcId];
  let worldChanged = false;

  if (!world.metNpcIds.includes(npcId)) {
    world.metNpcIds.push(npcId);
    syncStoryQuestProgress(world);
    worldChanged = true;
  }

  if (!fr.talkedToday) {
    fr.talkedToday = true;
    addFriendshipPoints(world, npcId, 20);
    worldChanged = true;
  }

  const hearts = getNpcHearts(world, npcId);
  const isBirthday = def.birthday === getCalendarDay(world.day);
  const event = getCalendarEvent(world.day);

  let text = '';
  let isHeartEvent = false;
  if (def.heartEvents && def.heartEvents.length > 0) {
    for (const hev of def.heartEvents) {
      const evKey = `${def.id}:${hev.hearts}`;
      if (hearts >= hev.hearts && !world.npcHeartEventsSeen.includes(evKey)) {
        world.npcHeartEventsSeen.push(evKey);
        addItem(player, hev.rewardItemId, hev.rewardQty);
        addMemory(world, `heart_${def.id}_${hev.hearts}`, '💖', `Event Hati ${hev.hearts}❤️ bersama ${def.name}: ${hev.title}`);
        worldChanged = true;
        isHeartEvent = true;
        text = hev.text;
        break;
      }
    }
  }
  if (!text && def.giftPerk && hearts >= def.giftPerk.hearts && !fr.perkClaimed) {
    if (addItem(player, def.giftPerk.itemId, def.giftPerk.qty)) {
      fr.perkClaimed = true;
      worldChanged = true;
      text = `🎁 ${def.giftPerk.text}`;
    }
  }

  if (!text) {
    if (isBirthday) {
      text = `🎂 Wah, terima kasih sudah mampir di hari ulang tahunku hari ini! Rasanya senang sekali tinggal satu desa bersama kalian berdua 💕`;
    } else if (world.weather === 'hujan' && (world.day + def.name.length) % 2 === 0) {
      text = `🌧️ Hujan turun hari ini! Kebun kalian otomatis tersiram lho — katanya Ikan Hujan Langka juga sering muncul di kolam saat hujan!`;
    } else if (event && (world.day + def.name.length) % 2 === 0) {
      text = `${event.title}! ${event.description}`;
    } else {
      const pool = hearts >= 4 ? def.dialogues.high : hearts >= 2 ? def.dialogues.mid : def.dialogues.low;
      text = pool[(world.day + Math.floor(world.minutes / 180)) % pool.length];
    }
  }

  const completable = findCompletableQuestForNpc(world, player, npcId);

  return {
    ok: true,
    sfx: isHeartEvent ? 'harvest' : 'ui_ok',
    worldChanged,
    dialogue: {
      speaker: def.name,
      subtitle: def.title,
      face: def.face,
      text,
      npcId: def.id,
      hearts,
      isBirthday,
      isHeartEvent,
      canShop: def.role === 'shopkeeper',
      completableQuestId: completable?.id,
      completableQuestTitle: completable?.title,
    },
  };
}

export function giftItemToNpc(world: WorldState, playerId: string, npcId: string, slotIndex: number): ActionResult {
  const player = world.players[playerId];
  const def = VILLAGER_BY_ID[npcId];
  if (!player || !def) return { ok: false };
  migrateWorldState(world);

  const fr = world.friendships[npcId];
  if (fr.giftedToday) {
    return { ok: false, message: `${def.name} sudah menerima hadiah hari ini. Beri hadiah lagi besok ya! 🎁`, sfx: 'ui_no' };
  }

  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false, message: 'Pilih item di hotbar dulu untuk dihadiahkan.', sfx: 'ui_no' };
  const item = ITEM_BY_ID[slot.itemId];
  if (!item || item.category === 'tool') {
    return { ok: false, message: 'Alat berkebun tidak bisa dihadiahkan ke warga.', sfx: 'ui_no' };
  }

  const giftQ: ItemQuality = slot.quality || 0;
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };

  const isBirthday = def.birthday === getCalendarDay(world.day);
  const mult = isBirthday ? 2 : 1;
  const qMult = giftQ === 2 ? 1.5 : giftQ === 1 ? 1.25 : 1;
  const calcPts = (b: number) => Math.round(b * mult * qMult);
  const qTag = getQualityLabel(giftQ);

  let basePts = 20;
  let reaction = `Terima kasih atas ${item.name}${qTag}-nya ya! Baik sekali kalian berdua.`;
  let toast = `${def.name} menerima ${item.name}${qTag} (+${calcPts(basePts)}❤️)`;

  const isCookedLove =
    item.id === 'dish_pai_stroberi' ||
    item.id === 'dish_teh_tulip' ||
    item.id === 'dish_sushi' ||
    item.id === 'dish_pai_apel' ||
    item.id === 'dish_sup_jamur';
  if (def.loves.includes(item.id) || (isCookedLove && (def.id === 'bu_siti' || def.id === 'teh_mei'))) {
    basePts = 80;
    if (!fr.knownLoves.includes(item.id)) fr.knownLoves.push(item.id);
    reaction = isBirthday
      ? `🎂✨ Wah!! ${item.name} favoritku di hari ulang tahunku?! Ini hadiah terbaik sepanjang tahun, terima kasih banyak!! 💕`
      : `✨ Wah, ${item.name} ini kesukaanku banget!! Bagaimana kamu tahu? Terima kasih banyak ya! 💕`;
    toast = `${def.name} SANGAT SUKA ${item.name}${qTag}! (+${calcPts(basePts)}❤️)`;
  } else if (def.likes.includes(item.id) || item.category === 'food' || item.category === 'fish') {
    basePts = 45;
    if (!fr.knownLikes.includes(item.id)) fr.knownLikes.push(item.id);
    reaction = isBirthday
      ? `🎂 Wah, ${item.name} untuk ulang tahunku! Aku suka sekali, terima kasih ya! 😊`
      : `😊 Eh, ${item.name}! Aku suka ini, terima kasih banyak ya!`;
    toast = `${def.name} suka ${item.name}${qTag}! (+${calcPts(basePts)}❤️)`;
  } else if (isBirthday) {
    reaction = `🎂 Terima kasih sudah ingat ulang tahunku dan membawakan ${item.name}!`;
    toast = `Hadiah ulang tahun untuk ${def.name}! (+${calcPts(basePts)}❤️)`;
  }

  fr.giftedToday = true;
  addFriendshipPoints(world, npcId, calcPts(basePts));
  const hearts = getNpcHearts(world, npcId);
  const sched = getVillagerScheduleTarget(def, world.minutes, world);

  return {
    ok: true,
    message: toast,
    sfx: 'emote',
    effect: { kind: 'heart', map: sched.map || 'village', tx: sched.tx, ty: sched.ty },
    worldChanged: true,
    dialogue: {
      speaker: def.name,
      subtitle: def.title,
      face: def.face,
      text: reaction,
      npcId: def.id,
      hearts,
      isBirthday,
      canShop: def.role === 'shopkeeper',
    },
  };
}

export function acceptQuest(world: WorldState, questId: string): ActionResult {
  migrateWorldState(world);
  const q = world.quests.find((x) => x.id === questId);
  if (!q || q.status !== 'available') return { ok: false, message: 'Quest ini sudah tidak tersedia.', sfx: 'ui_no' };
  q.status = 'active';
  return { ok: true, message: `Quest diterima: ${q.title} 📋`, sfx: 'ui_ok', worldChanged: true };
}

export function completeQuest(world: WorldState, playerId: string, questId: string): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  const q = world.quests.find((x) => x.id === questId);
  if (!q || !canCompleteQuest(world, player, q)) {
    return { ok: false, message: 'Syarat quest belum terpenuhi.', sfx: 'ui_no' };
  }

  if (q.kind === 'delivery' && q.itemId) {
    if (!removeItemById(player, q.itemId, q.targetQty)) {
      return { ok: false, message: 'Barang pesanan di tasmu belum cukup.', sfx: 'ui_no' };
    }
  }

  q.status = 'completed';
  world.gold += q.rewardGold;
  world.completedQuestCount += 1;

  if (q.kind === 'story_meet') {
    for (const v of VILLAGERS) addFriendshipPoints(world, v.id, q.rewardFriendship);
  } else {
    addFriendshipPoints(world, q.giverNpcId, q.rewardFriendship);
  }

  const giver = VILLAGER_BY_ID[q.giverNpcId];
  const sched = giver ? getVillagerScheduleTarget(giver, world.minutes) : { tx: 10, ty: 8 };

  return {
    ok: true,
    message: `🎉 Quest selesai: ${q.title}! (+${q.rewardGold}g & +${q.rewardFriendship}❤️)`,
    sfx: 'coin',
    effect: { kind: 'sparkle', map: 'village', tx: sched.tx, ty: sched.ty },
    worldChanged: true,
    dialogue: giver
      ? {
          speaker: giver.name,
          subtitle: giver.title,
          face: giver.face,
          text: `🎉 Terima kasih banyak sudah menyelesaikan "${q.title}"! Ini imbalan ${q.rewardGold}g untuk uang bersama kalian berdua!`,
          npcId: giver.id,
          hearts: getNpcHearts(world, giver.id),
          canShop: giver.role === 'shopkeeper',
        }
      : undefined,
  };
}

// ---------- Farming, Fruit Trees, Forest, Greenhouse, Mine & Interactions ----------
function getPlotsMap(world: WorldState, mapId: MapId): Record<string, PlotState> {
  if (mapId === 'greenhouse') return world.greenhousePlots;
  if (mapId === 'island') return world.islandPlots;
  return world.plots;
}

function tryHarvestPlot(
  world: WorldState,
  player: PlayerProfile,
  mapId: MapId,
  tx: number,
  ty: number,
  rng = Math.random
): ActionResult | null {
  const plotsMap = getPlotsMap(world, mapId);
  const key = tileKey(tx, ty);
  const plot = plotsMap[key];
  if (!plot || !plot.cropId || !plot.ripe) return null;

  const crop = CROP_BY_ID[plot.cropId];
  if (!crop) return null;

  const bonus = crop.bonusChance && rng() < crop.bonusChance ? 1 : 0;
  const qty = 1 + bonus;
  const luckBonusLv = hasRing(player, 'ring_luck') ? 2 : 0;
  const quality = rollItemQuality(getSkillLevel(player, 'farming') + luckBonusLv, Boolean(plot.fertilized), rng);

  if (!addItem(player, crop.cropItemId, qty, quality)) {
    return { ok: false, message: 'Tas penuh! Simpan hasil panen di Peti Bersama atau Kotak Kirim dulu.', sfx: 'ui_no' };
  }

  if (crop.regrowDays > 0) {
    plot.daysGrown = Math.max(1, crop.growDays - crop.regrowDays);
    const st = getCropStage(crop.id, plot.daysGrown);
    plot.stage = st.stage;
    plot.ripe = false;
  } else {
    delete plot.cropId;
    plot.daysGrown = 0;
    plot.stage = 0;
    plot.ripe = false;
    plot.fertilized = false;
  }

  const xpGain = 12 + crop.growDays * 2;
  const lvUp = addSkillXp(player, 'farming', xpGain);
  world.totalHarvested = (world.totalHarvested || 0) + qty;
  addMemory(world, 'first_harvest', '🌾', 'Panen Pertama di Kebun Kita');
  syncStoryQuestProgress(world);

  const qTag = getQualityLabel(quality);
  return {
    ok: true,
    message: lvUp || (bonus > 0 ? `Panen bonus! +${qty} ${crop.name}${qTag} ✨` : `Memanen ${crop.name}${qTag}! 🌾`),
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: mapId, tx, ty },
    worldChanged: true,
  };
}

function tryHarvestFruitTree(
  world: WorldState,
  player: PlayerProfile,
  tx: number,
  ty: number,
  rng = Math.random
): ActionResult | null {
  const key = tileKey(tx, ty);
  const tree = world.fruitTrees?.[key];
  if (!tree) return null;
  const tdef = FRUIT_TREES[tree.kind];
  if (!tdef) return null;
  if (!tree.fruitReady) {
    if (tree.stage < 3) {
      return {
        ok: true,
        message: `🌱 ${tdef.name} masih tumbuh (${tree.daysGrown}/6 hari hingga dewasa).`,
        sfx: 'ui_ok',
      };
    }
    return {
      ok: true,
      message: `🌳 ${tdef.name} dewasa! Buah berikutnya siap dalam ${Math.max(1, 2 - tree.daysSinceFruit)} hari.`,
      sfx: 'ui_ok',
    };
  }
  const luckBonusLv = hasRing(player, 'ring_luck') ? 2 : 0;
  const q = rollItemQuality(getSkillLevel(player, 'farming') + 1 + luckBonusLv, false, rng);
  if (!addItem(player, tdef.fruitId, 1, q)) {
    return { ok: false, message: 'Tas penuh! Kosongkan dulu untuk memetik buah pohon.', sfx: 'ui_no' };
  }
  tree.fruitReady = false;
  tree.daysSinceFruit = 0;
  const lvUp = addSkillXp(player, 'farming', 18);
  world.totalHarvested = (world.totalHarvested || 0) + 1;
  syncStoryQuestProgress(world);
  addMemory(world, 'first_fruit_tree', '🍎', `Memetik Buah Pertama dari ${tdef.name}`);
  return {
    ok: true,
    message: lvUp || `🍎 Memetik 1× ${ITEM_BY_ID[tdef.fruitId]?.name}${getQualityLabel(q)} dari ${tdef.name}! ✨`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'farm', tx, ty },
    worldChanged: true,
  };
}

function tryPickupBeachForage(world: WorldState, player: PlayerProfile, tx: number, ty: number, rng = Math.random): ActionResult | null {
  const key = tileKey(tx, ty);
  const forage = world.beachForage?.[key];
  if (!forage) return null;
  const def = ITEM_BY_ID[forage.itemId];
  if (!def) return null;
  const fLv = getSkillLevel(player, 'foraging') + (hasRing(player, 'ring_luck') ? 2 : 0);
  const q = rollItemQuality(fLv, false, rng);
  const qty = fLv >= 3 && rng() < 0.2 ? 2 : 1;
  if (!addItem(player, forage.itemId, qty, q)) {
    return { ok: false, message: 'Tasmu penuh! Kosongkan dulu untuk mengambil hasil pantai.', sfx: 'ui_no' };
  }
  delete world.beachForage[key];
  const lvUp = addSkillXp(player, 'foraging', 12);
  return {
    ok: true,
    message: lvUp || `🐚 Menemukan ${qty}× ${def.name}${getQualityLabel(q)} di Pantai Selatan! ✨`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'beach', tx, ty },
    worldChanged: true,
  };
}

function tryPickupForestForage(world: WorldState, player: PlayerProfile, tx: number, ty: number, rng = Math.random): ActionResult | null {
  const key = tileKey(tx, ty);
  const forage = world.forestForage?.[key];
  if (!forage) return null;
  const def = ITEM_BY_ID[forage.itemId];
  if (!def) return null;
  const fLv = getSkillLevel(player, 'foraging') + (hasRing(player, 'ring_luck') ? 2 : 0);
  const q = rollItemQuality(fLv, false, rng);
  const qty = fLv >= 3 && rng() < 0.2 ? 2 : 1;
  if (!addItem(player, forage.itemId, qty, q)) {
    return { ok: false, message: 'Tasmu penuh! Kosongkan dulu untuk memungut hasil hutan.', sfx: 'ui_no' };
  }
  delete world.forestForage[key];
  const lvUp = addSkillXp(player, 'foraging', 15);
  return {
    ok: true,
    message: lvUp || `🍄 Memungut ${qty}× ${def.name}${getQualityLabel(q)} di Hutan Rahasia! ✨`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'forest', tx, ty },
    worldChanged: true,
  };
}

function tryPickupIslandForage(world: WorldState, player: PlayerProfile, tx: number, ty: number, rng = Math.random): ActionResult | null {
  const key = tileKey(tx, ty);
  const forage = world.islandForage?.[key];
  if (!forage) return null;
  const def = ITEM_BY_ID[forage.itemId];
  if (!def) return null;
  const fLv = getSkillLevel(player, 'foraging') + (hasRing(player, 'ring_luck') ? 2 : 0);
  const q = rollItemQuality(fLv, false, rng);
  const qty = fLv >= 3 && rng() < 0.25 ? 2 : 1;
  if (!addItem(player, forage.itemId, qty, q)) {
    return { ok: false, message: 'Tasmu penuh! Kosongkan dulu untuk mengambil hasil Pulau Kenangan.', sfx: 'ui_no' };
  }
  delete world.islandForage[key];
  const lvUp = addSkillXp(player, 'foraging', 18);
  return {
    ok: true,
    message: lvUp || `🏝️ Menemukan ${qty}× ${def.name}${getQualityLabel(q)} di Pulau Kenangan! ✨`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'island', tx, ty },
    worldChanged: true,
  };
}

function tryHarvestBeeHouse(world: WorldState, player: PlayerProfile, tx: number, ty: number, rng = Math.random): ActionResult | null {
  const key = tileKey(tx, ty);
  const placed = world.placedObjects?.[key];
  if (placed?.kind !== 'bee_house') return null;
  const bh = world.beeHouses?.[key] || { days: 0 };
  if (!bh.readyItem) {
    return {
      ok: true,
      message: `🐝 Lebah sedang membuat madu (${bh.days}/2 hari). Dekatkan Bunga Tulip/Matahari untuk Madu Bunga!`,
      sfx: 'ui_ok',
    };
  }
  const q = rollItemQuality(getSkillLevel(player, 'farming') + (hasRing(player, 'ring_luck') ? 2 : 0), false, rng);
  if (!addItem(player, bh.readyItem, 1, q)) {
    return { ok: false, message: 'Tas penuh! Kosongkan dulu untuk memanen madu.', sfx: 'ui_no' };
  }
  const itemName = ITEM_BY_ID[bh.readyItem]?.name || 'Madu';
  world.beeHouses[key] = { days: 0 };
  const lvUp = addSkillXp(player, 'farming', 16);
  addMemory(world, 'first_honey', '🍯', 'Memanen Madu Pertama dari Sarang Lebah');
  return {
    ok: true,
    message: lvUp || `🐝 Memanen 1× ${itemName}${getQualityLabel(q)} dari Sarang Lebah! ✨`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: 'farm', tx, ty },
    worldChanged: true,
  };
}

export function interactAt(world: WorldState, playerId: string, mapId: MapId, tx: number, ty: number, rng = Math.random): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.daySummary) return { ok: false, openModal: 'summary' };
  migrateWorldState(world);

  if (mapId === 'farm') {
    const key = tileKey(tx, ty);
    const placed = world.placedObjects?.[key];
    if (placed?.kind === 'chest') {
      if (!world.chests[key]) world.chests[key] = Array.from({ length: CHEST_SIZE }, () => null);
      return { ok: true, openModal: 'chest', chestKey: key, sfx: 'ui_ok' };
    }
    if (placed?.kind === 'bee_house') {
      const honeyRes = tryHarvestBeeHouse(world, player, tx, ty, rng);
      if (honeyRes) return honeyRes;
    }
    if (
      placed &&
      (placed.kind === 'furnace' ||
        placed.kind === 'mayo' ||
        placed.kind === 'cheese' ||
        placed.kind === 'jam' ||
        placed.kind === 'coffee_maker' ||
        placed.kind === 'loom')
    ) {
      return { ok: true, openModal: 'artisan', artisanKind: placed.kind, sfx: 'ui_ok' };
    }
    if (world.horse?.owned && world.horse.map === 'farm' && Math.abs(world.horse.tx - tx) <= 1 && Math.abs(world.horse.ty - ty) <= 1) {
      if (world.horse.isAdult && !player.ridingHorse) {
        return toggleRideHorse(world, playerId);
      }
      return brushHorse(world, playerId);
    }
    const animal = world.animals.find((a) => a.tx === tx && a.ty === ty);
    if (animal) {
      return petAnimal(world, playerId, animal.id, rng);
    }
    const fruitRes = tryHarvestFruitTree(world, player, tx, ty, rng);
    if (fruitRes) return fruitRes;
    const harvested = tryHarvestPlot(world, player, 'farm', tx, ty, rng);
    if (harvested) return harvested;
  }

  if (mapId === 'greenhouse') {
    const harvested = tryHarvestPlot(world, player, 'greenhouse', tx, ty, rng);
    if (harvested) return harvested;
  }

  if (mapId === 'island') {
    const harvested = tryHarvestPlot(world, player, 'island', tx, ty, rng);
    if (harvested) return harvested;
    const picked = tryPickupIslandForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  if (mapId === 'beach') {
    const picked = tryPickupBeachForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  if (mapId === 'forest') {
    // Classic Harvest Moon BTN easter egg: holding an Egg at Onsen boils it into Spa-Boiled Egg!
    const heldSlot = player.inventory[player.selectedSlot];
    const forestMap = getMapDef('forest', world);
    if (heldSlot?.itemId === 'egg' && (forestMap.onsen?.[ty]?.[tx] || (tx >= 15 && tx <= 22 && ty >= 4 && ty <= 9))) {
      return boilSpaEggAtOnsen(world, playerId);
    }
    const picked = tryPickupForestForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  if (mapId === 'mine') {
    const key = tileKey(tx, ty);
    if (world.mineStairRevealed && world.mineStairKey === key && world.mineFloor < MAX_MINE_FLOOR) {
      return descendMineFloor(world, playerId, rng);
    }
    if ((world.mineFloor === 5 || world.mineFloor === 10) && tx === 10 && ty === 5 && !world.mineChestClaimedFloors.includes(world.mineFloor)) {
      return openMineChest(world, playerId);
    }
  }

  if (mapId === 'house') {
    const furn = world.houseFurniture?.[tileKey(tx, ty)];
    if (furn) {
      const def = ITEM_BY_ID[furn.itemId];
      return {
        ok: true,
        message:
          furn.itemId === 'furn_lamp'
            ? '🕯️ Lampu meja memancarkan cahaya hangat di Rumah Kita~ (Buka 🎨 Gaya Rumah atau pakai Kapak untuk memindahkan)'
            : `🛋️ ${def?.name || 'Furnitur'} mempercantik Rumah Kita! (Buka 🎨 Gaya Rumah atau pakai Kapak untuk memindahkan)`,
        sfx: 'ui_ok',
      };
    }
  }

  const map = getMapDef(mapId, world);
  const inter = map.interactables.find((i) => i.tx === tx && i.ty === ty);
  if (inter) {
    if (inter.kind === 'shipping_bin') return { ok: true, openModal: 'shipping', sfx: 'ui_ok' };
    if (inter.kind === 'shop') return { ok: true, openModal: 'shop', sfx: 'ui_ok' };
    if (inter.kind === 'board') return { ok: true, openModal: 'board', sfx: 'ui_ok' };
    if (inter.kind === 'kitchen') return { ok: true, openModal: 'kitchen', sfx: 'ui_ok' };
    if (inter.kind === 'barn') return { ok: true, openModal: 'barn', sfx: 'ui_ok' };
    if (inter.kind === 'mailbox') return { ok: true, openModal: 'couple', sfx: 'ui_ok' };
    if (inter.kind === 'blacksmith') return { ok: true, openModal: 'blacksmith', sfx: 'ui_ok' };
    if (inter.kind === 'furnace_public') return { ok: true, openModal: 'artisan', artisanKind: 'furnace', sfx: 'ui_ok' };
    if (inter.kind === 'festival') return { ok: true, openModal: 'festival', sfx: 'ui_ok' };
    if (inter.kind === 'mine_ladder') return { ok: true, openModal: 'mine', sfx: 'ui_ok' };
    if (inter.kind === 'community_hall') return { ok: true, openModal: 'community_hall', sfx: 'ui_ok' };
    if (inter.kind === 'museum') return { ok: true, openModal: 'museum', sfx: 'ui_ok' };
    if (inter.kind === 'guild') return { ok: true, openModal: 'guild', sfx: 'ui_ok' };
    if (inter.kind === 'house_decor') return { ok: true, openModal: 'house_decor', sfx: 'ui_ok' };
    if (inter.kind === 'island_boat') return { ok: true, openModal: 'island_boat', sfx: 'ui_ok' };
    if (inter.kind === 'tv') return { ok: true, openModal: 'tv', sfx: 'ui_ok' };
    if (inter.kind === 'sprites_hut') return { ok: true, openModal: 'sprites', sfx: 'ui_ok' };
    if (inter.kind === 'goddess_shrine') return { ok: true, openModal: 'goddess', sfx: 'ui_ok' };
    if (inter.kind === 'story_book') return { ok: true, openModal: 'story', sfx: 'ui_ok' };
    if (inter.kind === 'lighthouse') return doLighthouseSunset(world, playerId);
    if (inter.kind === 'bed') return toggleSleep(world, playerId, !player.inBed);
    if (inter.kind === 'picnic') return doRomanticPicnic(world, playerId);
    if (inter.kind === 'forest_gate') {
      if ((player.toolLevels?.axe || 0) >= 2 && world.gold >= FOREST_MANUAL_UNLOCK_COST) {
        return unlockForestManual(world, playerId);
      }
      return {
        ok: true,
        sfx: 'ui_ok',
        dialogue: {
          speaker: 'Jembatan Hutan Rahasia (Terkunci)',
          text: '🪨 Jalan ke Hutan Rahasia & Kolam Air Panas (Onsen) tertutup batu besar!\n\nCara membuka:\n1) Selesaikan ⛏️ Bundel Tambang & Tempa di Balai Desa (Alun-Alun Timur), ATAU\n2) Upgrade Kapak ke Lv.2 (Besi) & bawa 500g lalu tekan E di sini!',
        },
      };
    }
    if (inter.kind === 'greenhouse_locked') {
      return {
        ok: true,
        sfx: 'ui_ok',
        dialogue: {
          speaker: 'Rumah Kaca Kita (Terkunci)',
          text: '🌿 Rumah Kaca ini masih perlu diperbaiki!\nSelesaikan 🌱 Bundel Panen & Kebun di Balai Desa (Alun-Alun Timur) bersama pasanganmu untuk membukanya — setelah terbuka, kamu bisa menanam benih SEGALA MUSIM termasuk saat Musim Dingin!',
        },
      };
    }
    if (inter.kind === 'onsen') {
      if (countItem(player, 'egg') > 0) {
        return boilSpaEggAtOnsen(world, playerId);
      }
      return {
        ok: true,
        sfx: 'ui_ok',
        dialogue: {
          speaker: inter.title || '♨️ Kolam Air Panas',
          text: inter.text || 'Masuk ke kolam air panas untuk berendam memulihkan Energi & HP!',
        },
      };
    }
    if (inter.kind === 'sign') {
      return { ok: true, sfx: 'ui_ok', dialogue: { speaker: inter.title || 'Papan Info', text: inter.text || '' } };
    }
    if (inter.kind === 'campfire') {
      if (!world.couple.campfireUsedToday) {
        world.couple.campfireUsedToday = true;
        for (const p of Object.values(world.players)) {
          if (p.id === playerId || p.map === 'beach') {
            p.energy = Math.min(p.maxEnergy, p.energy + 15);
          }
        }
        addMemory(world, 'beach_date', '🔥', 'Kencan Api Unggun di Pantai Selatan');
        return {
          ok: true,
          message: '🔥 Menghangatkan diri di Api Unggun Pantai berdua! (+15⚡ & suasana romantis~ 💕)',
          sfx: 'emote',
          effect: { kind: 'heart', map: 'beach', tx, ty },
          worldChanged: true,
        };
      }
      return {
        ok: true,
        message: '🔥 Api unggun pantai menyala hangat menemani deburan ombak~ 💕',
        sfx: 'ui_ok',
        effect: { kind: 'heart', map: 'beach', tx, ty },
      };
    }
    if (inter.kind === 'well') {
      player.waterLevel = player.maxWater;
      return {
        ok: true,
        message: `Penyiram air diisi penuh (${player.maxWater}/${player.maxWater})! 💧`,
        sfx: 'water',
        effect: { kind: 'water', map: mapId, tx, ty },
        worldChanged: true,
      };
    }
  }

  return { ok: false };
}

export function petCat(world: WorldState, mapId: MapId, tx: number, ty: number): ActionResult {
  migrateWorldState(world);
  const firstTime = !world.catPettedToday;
  world.catPettedToday = true;
  const petName = world.couple?.petName || 'Miko';
  const isDog = world.couple?.petKind === 'dog';
  const msg = isDog
    ? firstTime
      ? `${petName} menggoyangkan ekornya riang dielus! Guk guk~ 🐶💕`
      : `${petName} melompat senang di dekat kakimu! 🐶💕`
    : firstTime
      ? `${petName} mendengkur senang dielus! Purrr~ 🐾💕`
      : `${petName} menggosokkan kepalanya ke kakimu 💕`;
  return {
    ok: true,
    message: msg,
    sfx: 'emote',
    effect: { kind: 'heart', map: mapId, tx, ty },
    worldChanged: true,
  };
}

export function useActiveItemAt(
  world: WorldState,
  playerId: string,
  mapId: MapId,
  tx: number,
  ty: number,
  rng = Math.random
): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.daySummary) return { ok: false, openModal: 'summary' };
  if (player.inBed) return { ok: false, message: 'Kamu sedang di kasur. Tekan E untuk bangun.' };
  migrateWorldState(world);

  const map = getMapDef(mapId, world);
  if (!isInBounds(map, tx, ty)) return { ok: false };

  const slot = player.inventory[player.selectedSlot];
  const item = slot ? ITEM_BY_ID[slot.itemId] : null;
  const key = tileKey(tx, ty);

  // Open placed shared chest or artisan machines cleanly unless breaking with axe/pickaxe
  if (mapId === 'farm') {
    const placed = world.placedObjects?.[key];
    if (placed?.kind === 'chest' && item?.id !== 'axe' && item?.id !== 'pickaxe') {
      if (!world.chests[key]) world.chests[key] = Array.from({ length: CHEST_SIZE }, () => null);
      return { ok: true, openModal: 'chest', chestKey: key, sfx: 'ui_ok' };
    }
    if (placed?.kind === 'bee_house' && item?.id !== 'axe' && item?.id !== 'pickaxe') {
      const bhRes = tryHarvestBeeHouse(world, player, tx, ty, rng);
      if (bhRes) return bhRes;
    }
    if (
      placed &&
      (placed.kind === 'furnace' ||
        placed.kind === 'mayo' ||
        placed.kind === 'cheese' ||
        placed.kind === 'jam' ||
        placed.kind === 'coffee_maker' ||
        placed.kind === 'loom') &&
      item?.id !== 'axe' &&
      item?.id !== 'pickaxe'
    ) {
      return { ok: true, openModal: 'artisan', artisanKind: placed.kind, sfx: 'ui_ok' };
    }
    if (world.fruitTrees?.[key] && item?.id !== 'axe') {
      const fr = tryHarvestFruitTree(world, player, tx, ty, rng);
      if (fr) return fr;
    }
    const harvested = tryHarvestPlot(world, player, 'farm', tx, ty, rng);
    if (harvested) return harvested;
  }

  if (mapId === 'greenhouse') {
    const harvested = tryHarvestPlot(world, player, 'greenhouse', tx, ty, rng);
    if (harvested) return harvested;
  }

  if (mapId === 'island') {
    const harvested = tryHarvestPlot(world, player, 'island', tx, ty, rng);
    if (harvested) return harvested;
    const picked = tryPickupIslandForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  // Beach & Forest foraging pickup on click/Space
  if (mapId === 'beach') {
    const picked = tryPickupBeachForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }
  if (mapId === 'forest') {
    const picked = tryPickupForestForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  // Sparkling Artifact Dig Spot on ANY outdoor map using Hoe!
  if (item?.id === 'hoe') {
    const artKey = `${mapId}:${key}`;
    const artId = world.artifactSpots?.[artKey];
    if (artId) {
      if (player.energy < 2) return { ok: false, message: 'Energi kurang untuk menggali artefak!', sfx: 'ui_no' };
      const adef = ITEM_BY_ID[artId];
      if (!addItem(player, artId, 1)) {
        return { ok: false, message: 'Tas penuh! Kosongkan 1 slot untuk menggali artefak.', sfx: 'ui_no' };
      }
      player.energy -= 2;
      delete world.artifactSpots[artKey];
      const lvUp = addSkillXp(player, 'foraging', 26);
      addMemory(world, 'first_artifact', '🦴', 'Menggali Artefak Kuno Pertama untuk Museum Desa');
      return {
        ok: true,
        message: lvUp || `✨ Menggali Artefak Langka: ${adef?.name || artId}! Sumbangkan ke 🏛️ Museum Desa!`,
        sfx: 'harvest',
        effect: { kind: 'sparkle', map: mapId, tx, ty, text: '✨ Artefak!' },
        worldChanged: true,
      };
    }
  }

  // Fishing rod on Farm Pond, Beach Ocean, OR Pulau Kenangan Ocean (auto-uses Bait if available!)
  if (item?.id === 'fishing_rod') {
    if ((mapId === 'farm' || mapId === 'beach' || mapId === 'island') && map.water[ty]?.[tx]) {
      if (player.energy < 3) return { ok: false, message: 'Energi kurang untuk memancing! Makan bekal dulu.', sfx: 'ui_no' };
      player.energy -= 3;
      const usedBait = removeItemById(player, 'bait', 1);
      const loc = mapId === 'beach' || mapId === 'island' ? 'ocean' : 'pond';
      const fish = pickFishForWorld(world, loc, rng);
      return {
        ok: true,
        message: usedBait ? '🪱 Memasang Umpan Ikan — ikan menyambar lebih cepat!' : undefined,
        sfx: 'cast',
        effect: { kind: 'water', map: mapId, tx, ty },
        startFishing: { fishId: fish.id, tx, ty, usedBait },
        worldChanged: true,
      };
    }
    return { ok: false, message: 'Hadap ke kolam Kebun Kita, laut Pantai Selatan, atau Pulau Kenangan untuk memancing! 🎣', sfx: 'ui_no' };
  }

  if (item?.id === 'watering_can' && map.water[ty]?.[tx]) {
    player.waterLevel = player.maxWater;
    return {
      ok: true,
      message: `Penyiram air terisi penuh (${player.maxWater}/${player.maxWater})! 💧`,
      sfx: 'water',
      effect: { kind: 'water', map: mapId, tx, ty },
      worldChanged: true,
    };
  }

  const inter = map.interactables.find((i) => i.tx === tx && i.ty === ty);
  if (inter && inter.kind !== 'picnic') {
    return interactAt(world, playerId, mapId, tx, ty, rng);
  }

  if (!item) return { ok: false };

  if (item.category === 'food' && (item.energyRestore || item.hpRestore)) {
    return eatSlot(world, playerId, player.selectedSlot);
  }

  // Forest Hardwood Stump chopping (requires Axe Lv.1+!)
  if (mapId === 'forest') {
    if (item.id === 'axe') {
      const fnode = world.forestNodes?.[key];
      if (!fnode) return { ok: false };
      if ((player.toolLevels?.axe || 0) < 1) {
        return {
          ok: false,
          message: '🔒 Tunggul Kayu Keras butuh minimal Kapak Tembaga (Lv.1) dari Bengkel Kang Joko!',
          sfx: 'ui_no',
        };
      }
      if (player.energy < 3) return { ok: false, message: 'Energi kurang untuk menebang kayu keras!', sfx: 'ui_no' };
      player.energy -= 3;
      fnode.hp -= 1 + (player.toolLevels?.axe || 0);
      if (fnode.hp <= 0) {
        delete world.forestNodes[key];
        const fLv = getSkillLevel(player, 'foraging');
        const qty = fLv >= 3 && rng() < 0.3 ? 3 : 2;
        addItem(player, 'hardwood', qty);
        const lvUp = addSkillXp(player, 'foraging', 20);
        return {
          ok: true,
          message: lvUp || `+${qty} Kayu Keras 🪵✨`,
          sfx: 'chop',
          effect: { kind: 'wood', map: 'forest', tx, ty },
          worldChanged: true,
        };
      }
      return { ok: true, sfx: 'chop', effect: { kind: 'wood', map: 'forest', tx, ty }, worldChanged: true };
    }
    return { ok: false, message: 'Gunakan Kapak Lv.1+ pada Tunggul Kayu Keras, atau tekan E pada jamur & Onsen!', sfx: 'ui_no' };
  }

  // Gua Tambang: Sword Combat, Bombs, Treasure Chest, Hidden Staircase & Pickaxe Mining!
  if (mapId === 'mine') {
    if (world.mineStairRevealed && world.mineStairKey === key && world.mineFloor < MAX_MINE_FLOOR) {
      return descendMineFloor(world, playerId, rng);
    }
    if ((world.mineFloor === 5 || world.mineFloor === 10) && tx === 10 && ty === 5 && !world.mineChestClaimedFloors.includes(world.mineFloor)) {
      return openMineChest(world, playerId);
    }
    if (item.category === 'weapon') {
      return attackMineMonsters(world, playerId, tx, ty, item.id, rng);
    }
    if (item.id === 'bomb') {
      return useBombInMine(world, playerId, tx, ty, rng);
    }
    if (item.id === 'pickaxe') {
      const node = world.mineNodes?.[key];
      if (!node) {
        // Fallback: swinging pickaxe near a monster can bonk it lightly!
        const hitX = tx * TILE_SIZE + TILE_SIZE / 2;
        const hitY = ty * TILE_SIZE + TILE_SIZE / 2;
        if (world.mineMonsters.some((m) => Math.hypot(m.x - hitX, m.y - hitY) <= 28)) {
          return attackMineMonsters(world, playerId, tx, ty, 'pickaxe', rng);
        }
        return { ok: false };
      }
      const miningLv = getSkillLevel(player, 'mining');
      const eCost = miningLv >= 4 ? 1 : 2;
      const spend = consumeEnergyWithFatigue(world, player, eCost);
      if (!spend.ok) {
        return { ok: false, message: spend.message || 'Terlalu lelah! Makan bekal atau berendam di Onsen.', sfx: 'ui_no' };
      }
      addToolXp(player, 'pickaxe', 7);
      const power = 1 + (player.toolLevels?.pickaxe || 0);
      node.hp -= power;
      if (node.hp <= 0) {
        delete world.mineNodes[key];
        world.totalMined = (world.totalMined || 0) + 1;
        addMemory(world, 'first_mine', '⛏️', 'Menambang Bijih Pertama di Gua Tambang');
        let minePbNote = '';
        if (world.mineFloor >= 4 && !world.powerBerries.includes('pb_mine_floor') && (world.totalMined >= 15 || rng() < 0.14)) {
          if (grantPowerBerry(world, 'pb_mine_floor')) {
            minePbNote = ' + 🍓 POWER BERRY Batu Dalam (+15 Max⚡)!';
          }
        }

        const bonusOre = miningLv >= 3 && rng() < 0.15 ? 1 : 0;
        let stairFound = false;
        if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR) {
          if (key === world.mineStairKey || Object.keys(world.mineNodes).length <= 3) {
            world.mineStairKey = key;
            world.mineStairRevealed = true;
            stairFound = true;
          }
        }
        const stairTxt = `${stairFound ? ' 🪜 Tangga Turun ditemukan!' : ''}${minePbNote}`;

        if (node.kind === 'copper') {
          addItem(player, 'ore_copper', 2 + bonusOre);
          addItem(player, 'stone', 1);
          const lvUp = addSkillXp(player, 'mining', 12);
          return { ok: true, message: lvUp || `+${2 + bonusOre} Bijih Tembaga & +1 Batu ⛏️${stairTxt}`, sfx: 'chop', effect: { kind: 'stone', map: 'mine', tx, ty }, worldChanged: true };
        }
        if (node.kind === 'iron') {
          addItem(player, 'ore_iron', 2 + bonusOre);
          addItem(player, 'stone', 1);
          const lvUp = addSkillXp(player, 'mining', 16);
          return { ok: true, message: lvUp || `+${2 + bonusOre} Bijih Besi & +1 Batu ⛏️${stairTxt}`, sfx: 'chop', effect: { kind: 'stone', map: 'mine', tx, ty }, worldChanged: true };
        }
        if (node.kind === 'gold') {
          addItem(player, 'ore_gold', 2 + bonusOre);
          addItem(player, 'stone', 1);
          const lvUp = addSkillXp(player, 'mining', 22);
          return { ok: true, message: lvUp || `✨ +${2 + bonusOre} Bijih Emas & +1 Batu!${stairTxt}`, sfx: 'harvest', effect: { kind: 'sparkle', map: 'mine', tx, ty }, worldChanged: true };
        }
        if (node.kind === 'iridium') {
          addItem(player, 'ore_iridium', 2 + bonusOre);
          addItem(player, 'stone', 1);
          const lvUp = addSkillXp(player, 'mining', 35);
          return { ok: true, message: lvUp || `💜✨ +${2 + bonusOre} Bijih Iridium Langka!${stairTxt}`, sfx: 'harvest', effect: { kind: 'sparkle', map: 'mine', tx, ty }, worldChanged: true };
        }
        if (node.kind === 'gem') {
          const gid = node.gemId || 'gem_topaz';
          const gdef = ITEM_BY_ID[gid];
          addItem(player, gid, 1);
          addItem(player, 'stone', 1);
          const lvUp = addSkillXp(player, 'mining', 28);
          return {
            ok: true,
            message: lvUp || `💎 Menemukan 1× ${gdef?.name || 'Permata'} berkilau! ✨${stairTxt}`,
            sfx: 'harvest',
            effect: { kind: 'sparkle', map: 'mine', tx, ty },
            worldChanged: true,
          };
        }
        // Regular mine rock
        addItem(player, 'stone', 2);
        const lvUp = addSkillXp(player, 'mining', 6);
        let msg = `+2 Batu Tambang 🪨${stairTxt}`;
        if (rng() < 0.22) {
          addItem(player, 'ore_copper', 1);
          msg = `+2 Batu & +1 Bijih Tembaga! ⛏️${stairTxt}`;
        }
        return { ok: true, message: lvUp || msg, sfx: 'chop', effect: { kind: 'stone', map: 'mine', tx, ty }, worldChanged: true };
      }
      return { ok: true, sfx: 'chop', effect: { kind: 'stone', map: 'mine', tx, ty }, worldChanged: true };
    }
    return { ok: false, message: 'Gunakan Beliung untuk menambang, Pedang untuk melawan monster, atau Bom Tambang ⛏️⚔️', sfx: 'ui_no' };
  }

  // House interior Furniture placement & pickup!
  if (mapId === 'house') {
    if (item.category === 'furniture') {
      const doorX = world.houseLevel === 3 ? 9 : world.houseLevel === 2 ? 7 : 6;
      const isDoorMat = tx === doorX && ty >= map.height - 2;
      const isPortal = map.portals.some((p) => p.tx === tx && p.ty === ty);
      if (map.solid[ty][tx] || isDoorMat || isPortal || world.houseFurniture?.[key]) {
        return { ok: false, message: 'Petak ini tidak kosong untuk meletakkan furnitur.', sfx: 'ui_no' };
      }
      if (!removeItemFromSlot(player, player.selectedSlot, 1)) return { ok: false };
      if (!world.houseFurniture) world.houseFurniture = {};
      world.houseFurniture[key] = { itemId: item.id };
      addMemory(world, 'first_decor', '🛋️', 'Mendekorasi Rumah Kita Berdua');
      return {
        ok: true,
        message: `🛋️ Meletakkan ${item.name} di dalam Rumah Kita! ✨`,
        sfx: 'craft',
        effect: { kind: 'sparkle', map: 'house', tx, ty },
        worldChanged: true,
      };
    }
    if ((item.id === 'axe' || item.id === 'pickaxe') && world.houseFurniture?.[key]) {
      const removed = world.houseFurniture[key];
      delete world.houseFurniture[key];
      addItem(player, removed.itemId, 1);
      return {
        ok: true,
        message: `Mengambil kembali ${ITEM_BY_ID[removed.itemId]?.name || 'furnitur'} ke tas.`,
        sfx: 'chop',
        effect: { kind: 'wood', map: 'house', tx, ty },
        worldChanged: true,
      };
    }
    return { ok: false, message: 'Pilih furnitur untuk mendekorasi Rumah Kita, atau pakai alat di Kebun/Tambang.', sfx: 'ui_no' };
  }

  // Farming logic shared cleanly across Farm, Greenhouse, & Pulau Kenangan!
  if (mapId !== 'farm' && mapId !== 'greenhouse' && mapId !== 'island') {
    if (item.category === 'furniture') {
      return { ok: false, message: 'Furnitur hanya bisa dipasang di dalam Rumah Kita 🏡', sfx: 'ui_no' };
    }
    return { ok: false, message: 'Alat & benda kebun hanya bisa digunakan di Kebun Kita, Rumah Kaca, atau Pulau Kenangan.', sfx: 'ui_no' };
  }

  if (item.category === 'furniture') {
    return { ok: false, message: 'Masuk ke dalam Rumah Kita untuk memasang furnitur ini 🏡', sfx: 'ui_no' };
  }

  const plotsMap = getPlotsMap(world, mapId);
  const obs = mapId === 'farm' ? world.obstacles[key] : undefined;
  const placed = mapId === 'farm' ? world.placedObjects?.[key] : undefined;
  const plot = plotsMap[key];

  // Plant Fruit Tree Sapling on Farm grass!
  if (item.category === 'sapling' && item.treeKind) {
    if (mapId !== 'farm') {
      return { ok: false, message: 'Bibit Pohon Buah hanya bisa ditanam di tanah rumput Kebun Kita 🌳', sfx: 'ui_no' };
    }
    const isPortal = map.portals.some((p) => p.tx === tx && p.ty === ty);
    if (obs || placed || plot?.tilled || world.fruitTrees?.[key] || !map.tillable[ty][tx] || map.solid[ty][tx] || isPortal) {
      return { ok: false, message: 'Tanam Bibit Pohon Buah di petak rumput kosong (belum dicangkul).', sfx: 'ui_no' };
    }
    if (!removeItemFromSlot(player, player.selectedSlot, 1)) return { ok: false };
    world.fruitTrees[key] = {
      kind: item.treeKind,
      daysGrown: 0,
      stage: 0,
      fruitReady: false,
      daysSinceFruit: 0,
    };
    addSkillXp(player, 'farming', 8);
    return {
      ok: true,
      message: `🌱 Menanam ${FRUIT_TREES[item.treeKind].name}! Akan dewasa dalam 6 hari & berbuah permanen!`,
      sfx: 'grass',
      effect: { kind: 'leaf', map: 'farm', tx, ty },
      worldChanged: true,
    };
  }

  // Apply Fertilizer (Pupuk Subur) on tilled plot (Farm OR Greenhouse)!
  if (item.id === 'fertilizer') {
    if (!plot?.tilled) {
      return { ok: false, message: 'Cangkul tanah dulu sebelum menabur Pupuk Subur!', sfx: 'ui_no' };
    }
    if (plot.fertilized) {
      return { ok: false, message: 'Petak ini sudah diberi Pupuk Subur ✨', sfx: 'ui_no' };
    }
    if (!removeItemFromSlot(player, player.selectedSlot, 1)) return { ok: false };
    plot.fertilized = true;
    return {
      ok: true,
      message: '✨ Menaburkan Pupuk Subur! Peluang panen ⭐ Perak & 🌟 Emas meningkat drastis!',
      sfx: 'grass',
      effect: { kind: 'sparkle', map: mapId, tx, ty },
      worldChanged: true,
    };
  }

  // Place craftable farm objects (Farm only)
  if (item.category === 'placeable' && item.placeKind) {
    if (mapId !== 'farm') {
      return { ok: false, message: 'Benda kebun hanya bisa dipasang di Kebun Kita.', sfx: 'ui_no' };
    }
    const isPortal = map.portals.some((p) => p.tx === tx && p.ty === ty);
    const isDoorFront = tx === 7 && ty === 7;
    if (obs || placed || world.fruitTrees?.[key] || map.solid[ty][tx] || map.water[ty][tx] || isPortal || isDoorFront) {
      return { ok: false, message: 'Petak ini tidak kosong untuk memasang benda.', sfx: 'ui_no' };
    }
    if (plot?.cropId) {
      return { ok: false, message: 'Ada tanaman di petak ini.', sfx: 'ui_no' };
    }
    if (!removeItemFromSlot(player, player.selectedSlot, 1)) return { ok: false };
    if (!world.placedObjects) world.placedObjects = {};
    world.placedObjects[key] = { kind: item.placeKind, itemId: item.id };
    if (item.placeKind === 'chest') {
      if (!world.chests) world.chests = {};
      world.chests[key] = Array.from({ length: CHEST_SIZE }, () => null);
    }
    if (item.placeKind === 'bee_house') {
      if (!world.beeHouses) world.beeHouses = {};
      world.beeHouses[key] = { days: 0 };
    }
    if (item.placeKind === 'sprinkler' || item.placeKind === 'sprinkler_super') {
      applySprinklers(world);
    }
    return {
      ok: true,
      message: `Memasang ${item.name} di kebun! ✨`,
      sfx: 'craft',
      effect: { kind: item.placeKind.startsWith('sprinkler') ? 'water' : 'wood', map: 'farm', tx, ty },
      worldChanged: true,
    };
  }

  // Pick up placed objects with Axe or Pickaxe
  if ((item.id === 'axe' || item.id === 'pickaxe') && placed && mapId === 'farm') {
    if (placed.kind === 'chest') {
      const ch = world.chests?.[key] || [];
      if (ch.some((s) => s !== null)) {
        return { ok: false, message: 'Kosongkan dulu isi Peti Bersama sebelum mengambilnya!', sfx: 'ui_no' };
      }
      delete world.chests[key];
    }
    if (placed.kind === 'bee_house' && world.beeHouses) {
      delete world.beeHouses[key];
    }
    delete world.placedObjects[key];
    addItem(player, placed.itemId, 1);
    return {
      ok: true,
      message: `Mengambil kembali ${ITEM_BY_ID[placed.itemId]?.name || 'benda'} ke tas.`,
      sfx: 'chop',
      effect: { kind: 'wood', map: 'farm', tx, ty },
      worldChanged: true,
    };
  }

  if (item.id === 'hoe') {
    const hoeLv = player.toolLevels?.hoe || 0;
    const targets = getToolTargetTiles(player.dir, tx, ty, hoeLv);
    const validTargets = targets.filter(([cx, cy]) => {
      if (!isInBounds(map, cx, cy)) return false;
      const ck = tileKey(cx, cy);
      if (mapId === 'farm' && (world.obstacles[ck] || world.placedObjects?.[ck] || world.fruitTrees?.[ck])) return false;
      if (!map.tillable[cy][cx] || map.solid[cy][cx]) return false;
      if (plotsMap[ck]?.tilled) return false;
      return true;
    });

    if (validTargets.length === 0) {
      if (obs || placed) return { ok: false, message: 'Bersihkan dulu penghalang di petak ini.', sfx: 'ui_no' };
      if (!map.tillable[ty][tx] || map.solid[ty][tx]) {
        return { ok: false, message: 'Tanah ini tidak bisa dicangkul.', sfx: 'ui_no' };
      }
      return { ok: false };
    }
    const spend = consumeEnergyWithFatigue(world, player, 2);
    if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah! Makan bekal, ke Onsen, atau tidur dulu.', sfx: 'ui_no' };
    addToolXp(player, 'hoe', 6 * validTargets.length);
    for (const [cx, cy] of validTargets) {
      plotsMap[tileKey(cx, cy)] = {
        tilled: true,
        watered: mapId === 'farm' && world.weather === 'hujan',
        daysGrown: 0,
        stage: 0,
        ripe: false,
      };
    }
    world.totalTilesTilled = (world.totalTilesTilled || 0) + validTargets.length;
    let pbNote = '';
    if (!world.powerBerries.includes('pb_hoe_lucky') && (world.totalTilesTilled >= 20 || (world.totalTilesTilled >= 10 && rng() < 0.05))) {
      if (grantPowerBerry(world, 'pb_hoe_lucky')) {
        pbNote = ' 🍓 Menemukan POWER BERRY Tanah Subur (+15 Max⚡)!';
      }
    }
    const lvUp = addSkillXp(player, 'farming', validTargets.length * 2);
    const warnTxt = spend.fatigueWarn ? ` ${spend.fatigueWarn}` : '';
    return {
      ok: true,
      message: (lvUp || (validTargets.length > 1 ? `Mencangkul ${validTargets.length} petak sekaligus! ✨` : '') || pbNote || warnTxt).trim()
        ? `${lvUp || (validTargets.length > 1 ? `Mencangkul ${validTargets.length} petak sekaligus! ✨` : '')}${pbNote}${warnTxt}`.trim()
        : undefined,
      sfx: pbNote ? 'catch' : 'hoe',
      effect: { kind: pbNote ? 'sparkle' : 'dirt', map: mapId, tx, ty, text: pbNote ? '🍓 Power Berry!' : undefined },
      worldChanged: true,
    };
  }

  if (item.id === 'watering_can') {
    const canLv = player.toolLevels?.watering_can || 0;
    const targets = getToolTargetTiles(player.dir, tx, ty, canLv);
    const tilledTargets = targets.filter(([cx, cy]) => isInBounds(map, cx, cy) && plotsMap[tileKey(cx, cy)]?.tilled);
    if (tilledTargets.length === 0) {
      return { ok: false, message: 'Cangkul tanah dulu sebelum menyiram.', sfx: 'ui_no' };
    }
    if (player.waterLevel <= 0) return { ok: false, message: 'Air habis! Isi ulang di kolam, bak air, atau sumur desa 💧', sfx: 'ui_no' };
    const spend = consumeEnergyWithFatigue(world, player, 1);
    if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah! Istirahat atau makan dulu.', sfx: 'ui_no' };
    addToolXp(player, 'watering_can', 5 * Math.max(1, tilledTargets.length));

    let wateredCount = 0;
    for (const [cx, cy] of tilledTargets) {
      if (player.waterLevel <= 0) break;
      const p = plotsMap[tileKey(cx, cy)];
      if (p) {
        if (!p.watered || tilledTargets.length === 1) {
          p.watered = true;
          player.waterLevel = Math.max(0, player.waterLevel - 1);
          wateredCount++;
        }
      }
    }
    if (wateredCount === 0 && tilledTargets.length > 0) {
      return { ok: true, sfx: 'water', effect: { kind: 'water', map: mapId, tx, ty }, worldChanged: true };
    }
    const lvUp = addSkillXp(player, 'farming', Math.max(1, wateredCount) * 2);
    return {
      ok: true,
      message: lvUp || (wateredCount > 1 ? `Menyiram ${wateredCount} petak sekaligus! 💧✨` : spend.fatigueWarn || undefined),
      sfx: 'water',
      effect: { kind: 'water', map: mapId, tx, ty },
      worldChanged: true,
    };
  }

  if (item.id === 'axe' && mapId === 'farm') {
    if (!obs || (obs.kind !== 'tree' && obs.kind !== 'stump')) return { ok: false };
    const spend = consumeEnergyWithFatigue(world, player, 3);
    if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah untuk menebang.', sfx: 'ui_no' };
    addToolXp(player, 'axe', 8);
    obs.hp -= 1 + (player.toolLevels?.axe || 0);
    if (obs.hp <= 0) {
      const fLv = getSkillLevel(player, 'foraging');
      const extraWood = fLv >= 3 && rng() < 0.2 ? 1 : 0;
      const yieldWood = (obs.kind === 'tree' ? 4 : 2) + extraWood;
      if (obs.kind === 'tree') world.obstacles[key] = { kind: 'stump', hp: 2 };
      else delete world.obstacles[key];
      addItem(player, 'wood', yieldWood);
      const lvUp = addSkillXp(player, 'foraging', 8);
      return { ok: true, message: lvUp || `+${yieldWood} Kayu 🪵`, sfx: 'chop', effect: { kind: 'wood', map: 'farm', tx, ty }, worldChanged: true };
    }
    return { ok: true, message: spend.fatigueWarn || undefined, sfx: 'chop', effect: { kind: 'wood', map: 'farm', tx, ty }, worldChanged: true };
  }

  if (item.id === 'pickaxe') {
    if (mapId === 'farm' && obs?.kind === 'rock') {
      const spend = consumeEnergyWithFatigue(world, player, 3);
      if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah untuk memecah batu.', sfx: 'ui_no' };
      addToolXp(player, 'pickaxe', 8);
      obs.hp -= 1 + (player.toolLevels?.pickaxe || 0);
      if (obs.hp <= 0) {
        delete world.obstacles[key];
        addItem(player, 'stone', 2);
        const lvUp = addSkillXp(player, 'mining', 5);
        return { ok: true, message: lvUp || '+2 Batu 🪨', sfx: 'chop', effect: { kind: 'stone', map: 'farm', tx, ty }, worldChanged: true };
      }
      return { ok: true, message: spend.fatigueWarn || undefined, sfx: 'chop', effect: { kind: 'stone', map: 'farm', tx, ty }, worldChanged: true };
    }
    if (plot && plot.tilled && !plot.cropId) {
      delete plotsMap[key];
      return { ok: true, sfx: 'hoe', effect: { kind: 'dirt', map: mapId, tx, ty }, worldChanged: true };
    }
    return { ok: false };
  }

  if (item.id === 'sickle' && mapId === 'farm') {
    if (obs?.kind === 'weed') {
      const spend = consumeEnergyWithFatigue(world, player, 1);
      if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah!', sfx: 'ui_no' };
      delete world.obstacles[key];
      addItem(player, 'fiber', 1);
      addItem(player, 'fodder', 1);
      const lvUp = addSkillXp(player, 'foraging', 3);
      let msg = '+1 Serat Rumput & +1 Pakan Jerami 🌾';
      if (rng() < 0.3) {
        const seasonalSeed =
          world.season === 'Musim Panas'
            ? 'seed_cabai'
            : world.season === 'Musim Gugur'
              ? 'seed_terong'
              : world.season === 'Musim Dingin'
                ? 'seed_salju'
                : rng() < 0.65
                  ? 'seed_lobak'
                  : 'seed_tulip';
        addItem(player, seasonalSeed, 1);
        msg = `Dapat Serat, Pakan Jerami & 1 ${ITEM_BY_ID[seasonalSeed].name} gratis! 🌱`;
      }
      return { ok: true, message: lvUp || msg, sfx: 'grass', effect: { kind: 'leaf', map: 'farm', tx, ty }, worldChanged: true };
    }
    return { ok: false };
  }

  if (item.category === 'seed' && item.cropId) {
    const crop = CROP_BY_ID[item.cropId];
    if (!crop) return { ok: false };
    // Greenhouse & Pulau Kenangan allow planting crops from ANY season!
    if (mapId !== 'greenhouse' && mapId !== 'island' && !crop.seasons.includes(world.season)) {
      return { ok: false, message: `${crop.name} hanya bisa ditanam di ${crop.seasons.join(' / ')} (atau di Rumah Kaca / Pulau Kenangan)!`, sfx: 'ui_no' };
    }
    if (!plot?.tilled) return { ok: false, message: 'Cangkul tanah dulu sebelum menanam benih!', sfx: 'ui_no' };
    if (plot.cropId) return { ok: false, message: 'Sudah ada tanaman di petak ini.', sfx: 'ui_no' };
    if (!removeItemFromSlot(player, player.selectedSlot, 1)) return { ok: false };
    plot.cropId = item.cropId;
    plot.daysGrown = 0;
    plot.stage = 0;
    plot.ripe = false;
    return {
      ok: true,
      message:
        mapId === 'greenhouse'
          ? `🌿 Menanam ${crop.name} di Rumah Kaca! Jangan lupa disiram 💧`
          : mapId === 'island'
            ? `🏝️ Menanam ${crop.name} di tanah subur Pulau Kenangan! Jangan lupa disiram 💧`
            : world.weather === 'hujan'
              ? `Menanam ${crop.name}! Hujan langsung menyiramnya 🌧️`
              : `Menanam ${crop.name}! Jangan lupa disiram 💧`,
      sfx: 'grass',
      effect: { kind: 'leaf', map: mapId, tx, ty },
      worldChanged: true,
    };
  }

  return { ok: false };
}

export function eatSlot(world: WorldState, playerId: string, slotIndex: number): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || (!def.energyRestore && !def.hpRestore)) {
    return { ok: false, message: 'Item ini tidak bisa dimakan.', sfx: 'ui_no' };
  }
  const isCoffee = def.id === 'coffee_cup';
  const needEnergy = player.energy < player.maxEnergy;
  const needHp = player.hp < player.maxHp;
  const needFatigue = (player.fatigue || 0) > 0;
  if (!needEnergy && !needHp && !needFatigue && !isCoffee) {
    return { ok: false, message: 'Energi & HP-mu sudah penuh!', sfx: 'ui_no' };
  }
  const q: ItemQuality = slot.quality || 0;
  const qMult = q === 2 ? 1.4 : q === 1 ? 1.2 : 1;
  const tvSeasoningMult = world.tvOwnedItems?.includes('tv_seasoning') && def.id.startsWith('dish_') ? 1.25 : 1;
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  const beforeE = player.energy;
  const beforeHp = player.hp;
  const beforeF = player.fatigue || 0;
  const eAdd = Math.round((def.energyRestore || 0) * qMult * tvSeasoningMult);
  const hpAdd = Math.round((def.hpRestore ?? Math.round((def.energyRestore || 0) * 0.5)) * qMult * tvSeasoningMult);
  player.energy = Math.min(player.maxEnergy, player.energy + eAdd);
  player.hp = Math.min(player.maxHp, player.hp + hpAdd);
  const fClear = def.id === 'spa_egg' || def.id === 'dish_ramen_onsen' ? 100 : Math.max(15, Math.round(eAdd * 0.6));
  player.fatigue = Math.max(0, beforeF - fClear);
  const gainedE = player.energy - beforeE;
  const gainedHp = player.hp - beforeHp;
  const parts: string[] = [];
  if (gainedE > 0) parts.push(`+${gainedE}⚡`);
  if (gainedHp > 0) parts.push(`+${gainedHp}❤️`);
  if (beforeF > player.fatigue) parts.push(`-${beforeF - player.fatigue}😓`);
  if (isCoffee) {
    player.coffeeBuffDay = world.day;
    player.coffeeBuffUntil = world.minutes + 360;
    parts.push('☕ Lari +28%!');
  }
  return {
    ok: true,
    message: `${isCoffee ? '☕ Minum' : 'Makan'} ${def.name}${getQualityLabel(q)} (${parts.join(' & ')}) ✨`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function buyFromShop(world: WorldState, playerId: string, itemId: string, qty: number): ActionResult {
  const player = world.players[playerId];
  const def = ITEM_BY_ID[itemId];
  const unitPrice = getShopBuyPrice(world, itemId);
  if (!player || !def || unitPrice <= 0 || qty <= 0) return { ok: false };
  const total = unitPrice * qty;
  if (world.gold < total) return { ok: false, message: `Uang bersama kurang! Butuh ${total}g.`, sfx: 'ui_no' };
  if (!addItem(player, itemId, qty)) return { ok: false, message: 'Tasmu penuh!', sfx: 'ui_no' };
  world.gold -= total;
  return { ok: true, message: `Membeli ${qty}× ${def.name} (-${total}g)`, sfx: 'coin', worldChanged: true };
}

export function sellToShop(world: WorldState, playerId: string, slotIndex: number, qty: number): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const slot = player.inventory[slotIndex];
  if (!slot || qty <= 0) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category === 'tool' || def.category === 'weapon' || def.sellPrice <= 0) {
    return { ok: false, message: 'Item ini tidak bisa dijual.', sfx: 'ui_no' };
  }
  const actualQty = Math.min(qty, slot.qty);
  const q: ItemQuality = slot.quality || 0;
  if (!removeItemFromSlot(player, slotIndex, actualQty)) return { ok: false };
  const unitPrice = getItemSellPrice(def.id, q);
  const earned = unitPrice * actualQty;
  world.gold += earned;
  return {
    ok: true,
    message: `Terjual ${actualQty}× ${def.name}${getQualityLabel(q)} (+${earned}g ke uang bersama)`,
    sfx: 'coin',
    worldChanged: true,
  };
}

export function shipItem(world: WorldState, playerId: string, slotIndex: number, qty: number): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const slot = player.inventory[slotIndex];
  if (!slot || qty <= 0) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category === 'tool' || def.category === 'weapon' || def.sellPrice <= 0) {
    return { ok: false, message: 'Alat tidak bisa dimasukkan ke Kotak Kirim.', sfx: 'ui_no' };
  }
  const actualQty = Math.min(qty, slot.qty);
  const q: ItemQuality = slot.quality || 0;
  if (!removeItemFromSlot(player, slotIndex, actualQty)) return { ok: false };
  const binKey = q > 0 ? `${def.id}@q${q}` : def.id;
  world.shippingBin[binKey] = (world.shippingBin[binKey] || 0) + actualQty;
  return {
    ok: true,
    message: `Memasukkan ${actualQty}× ${def.name}${getQualityLabel(q)} ke Kotak Kirim 📦`,
    sfx: 'ui_ok',
    worldChanged: true,
  };
}

export function giftItemToPartner(world: WorldState, fromId: string, toId: string, slotIndex: number): ActionResult {
  const from = world.players[fromId];
  const to = world.players[toId];
  if (!from || !to || fromId === toId) return { ok: false };
  const slot = from.inventory[slotIndex];
  if (!slot) return { ok: false, message: 'Pilih item dulu untuk diberikan ke pasangan.', sfx: 'ui_no' };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category === 'tool' || def.category === 'weapon') {
    return { ok: false, message: 'Alat & senjata pribadi tidak bisa diberikan.', sfx: 'ui_no' };
  }
  const q: ItemQuality = slot.quality || 0;
  if (!addItem(to, def.id, 1, q)) return { ok: false, message: `Tas ${to.name} sedang penuh!`, sfx: 'ui_no' };
  removeItemFromSlot(from, slotIndex, 1);
  return {
    ok: true,
    message: `${from.name} menghadiahkan ${def.name}${getQualityLabel(q)} untuk ${to.name}! 💝`,
    sfx: 'emote',
    effect: { kind: 'heart', map: to.map, tx: Math.floor(to.x / TILE_SIZE), ty: Math.floor(to.y / TILE_SIZE) },
    worldChanged: true,
  };
}

export function toggleSleep(world: WorldState, playerId: string, inBed: boolean): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  player.inBed = inBed;

  const allPlayers = Object.values(world.players);
  if (inBed && allPlayers.every((p) => p.inBed)) {
    advanceDay(world, false);
    return { ok: true, message: 'Selamat malam... 🌙', sfx: 'sleep', openModal: 'summary', worldChanged: true };
  }
  if (inBed) return { ok: true, message: 'Kamu sudah di kasur 🛏️ Menunggu pasangan ikut tidur...', sfx: 'ui_ok', worldChanged: true };
  return { ok: true, message: 'Kamu bangun dari kasur.', sfx: 'ui_ok', worldChanged: true };
}

export function advanceDay(world: WorldState, passedOut: boolean, rng = Math.random): DaySummary {
  migrateWorldState(world);

  const prevSeason = world.season;
  const finishedDay = world.day;

  // 1. Grow watered crops (Farm & Greenhouse!)
  for (const plot of Object.values(world.plots)) {
    if (plot.cropId && plot.watered) {
      plot.daysGrown += 1;
      const st = getCropStage(plot.cropId, plot.daysGrown);
      plot.stage = st.stage;
      plot.ripe = st.ripe;
    }
    plot.watered = false;
  }
  for (const plot of Object.values(world.greenhousePlots)) {
    if (plot.cropId && plot.watered) {
      plot.daysGrown += 1;
      const st = getCropStage(plot.cropId, plot.daysGrown);
      plot.stage = st.stage;
      plot.ripe = st.ripe;
    }
    plot.watered = false;
  }

  // 1b. Grow Pulau Kenangan tropical plots (all-season, never wither!)
  for (const plot of Object.values(world.islandPlots || {})) {
    if (plot.cropId && plot.watered) {
      plot.daysGrown += 1;
      const st = getCropStage(plot.cropId, plot.daysGrown);
      plot.stage = st.stage;
      plot.ripe = st.ripe;
    }
    plot.watered = false;
  }

  // 1c. Grow permanent Fruit Trees (6 days to mature -> fruit every 2 days!)
  let ripeTreesCount = 0;
  for (const tree of Object.values(world.fruitTrees)) {
    if (tree.stage < 3) {
      tree.daysGrown += 1;
      tree.stage = tree.daysGrown >= 6 ? 3 : tree.daysGrown >= 4 ? 2 : tree.daysGrown >= 2 ? 1 : 0;
      if (tree.stage === 3) {
        tree.fruitReady = true;
        tree.daysSinceFruit = 0;
        ripeTreesCount++;
      }
    } else if (!tree.fruitReady) {
      tree.daysSinceFruit += 1;
      if (tree.daysSinceFruit >= 2) {
        tree.fruitReady = true;
        ripeTreesCount++;
      }
    } else {
      ripeTreesCount++;
    }
  }

  // 1d. Advance Bee Houses (every 2 days -> honey_flower if near flowers, else honey_wild!)
  let honeyReadyCount = 0;
  const flowerIds = new Set(['tulip', 'matahari', 'salju']);
  for (const [k, obj] of Object.entries(world.placedObjects || {})) {
    if (obj.kind !== 'bee_house') continue;
    const bh = world.beeHouses[k] || { days: 0 };
    if (!bh.readyItem) {
      bh.days += 1;
      if (bh.days >= 2) {
        const [bx, by] = k.split(',').map(Number);
        let hasNearbyFlower = false;
        for (let oy = -3; oy <= 3 && !hasNearbyFlower; oy++) {
          for (let ox = -3; ox <= 3 && !hasNearbyFlower; ox++) {
            const p = world.plots[tileKey(bx + ox, by + oy)];
            if (p?.cropId && flowerIds.has(p.cropId) && p.stage >= 2) {
              hasNearbyFlower = true;
            }
          }
        }
        bh.readyItem = hasNearbyFlower ? 'honey_flower' : 'honey_wild';
      }
      world.beeHouses[k] = bh;
    }
    if (world.beeHouses[k]?.readyItem) honeyReadyCount++;
  }

  // 2. Process shipping bin (supports quality-tagged keys itemId@q1 / itemId@q2 + TV Basket +12%!)
  const entries: ShippingEntry[] = [];
  let totalGold = 0;
  let shippedCount = 0;
  const basketMult = world.tvOwnedItems?.includes('tv_basket') ? 1.12 : 1;
  for (const [rawKey, qty] of Object.entries(world.shippingBin)) {
    if (qty <= 0) continue;
    const [itemId, qPart] = rawKey.split('@q');
    const quality: ItemQuality = qPart === '2' ? 2 : qPart === '1' ? 1 : 0;
    const def = ITEM_BY_ID[itemId];
    if (!def) continue;
    const unitPrice = Math.round(getItemSellPrice(itemId, quality) * basketMult);
    entries.push({ itemId, qty, unitPrice, quality });
    totalGold += unitPrice * qty;
    shippedCount += qty;
  }
  world.gold += totalGold;
  world.totalShipped = (world.totalShipped || 0) + shippedCount;
  world.shippingBin = {};

  // 3. Advance day, season, year, & weather!
  world.day += 1;
  const sy = getSeasonAndYear(world.day);
  const seasonChanged = sy.season !== prevSeason;
  world.season = sy.season;
  world.year = sy.year;
  world.minutes = START_MINUTES;
  const petWasPetted = world.catPettedToday;
  world.catPettedToday = false;
  world.goddessOfferedToday = false;

  // Clear out-of-season Farm crops on season transition (Greenhouse & Island crops NEVER wither!)
  if (seasonChanged) {
    for (const plot of Object.values(world.plots)) {
      if (plot.cropId && !CROP_BY_ID[plot.cropId]?.seasons.includes(world.season)) {
        delete plot.cropId;
        plot.daysGrown = 0;
        plot.stage = 0;
        plot.ripe = false;
        plot.fertilized = false;
      }
    }
  }

  // Apply weather & roll tomorrow's forecast
  world.weather = world.tomorrowWeather;
  if (world.season === 'Musim Dingin' && world.weather === 'hujan') {
    world.weather = 'salju';
  }
  const nextSy = getSeasonAndYear(world.day + 1);
  world.tomorrowWeather = rollWeatherForSeason(nextSy.season, rng);

  // Auto-water Farm on Rainy mornings, plus run all Sprinklers!
  if (world.weather === 'hujan') {
    for (const plot of Object.values(world.plots)) {
      if (plot.tilled) plot.watered = true;
    }
  }
  applySprinklers(world);

  // 3b. 📺 Deliver pending TV Shopping orders to Kotak Pos / perks!
  const tvDeliveredNames: string[] = [];
  if (Array.isArray(world.tvPendingOrders) && world.tvPendingOrders.length > 0) {
    const remaining: typeof world.tvPendingOrders = [];
    for (const order of world.tvPendingOrders) {
      if (order.arriveDay <= world.day) {
        if (!world.tvOwnedItems.includes(order.itemId)) {
          world.tvOwnedItems.push(order.itemId);
        }
        if (order.itemId === 'tv_power_berry') {
          grantPowerBerry(world, 'pb_tv_shop');
        }
        tvDeliveredNames.push(order.name);
      } else {
        remaining.push(order);
      }
    }
    world.tvPendingOrders = remaining;
  }

  // 4. Reset NPC daily talk/gift, refresh daily quests, animals, horse, incubator, Harvest Sprites, mine & forage!
  for (const fr of Object.values(world.friendships)) {
    fr.talkedToday = false;
    fr.giftedToday = false;
  }

  // 4a. Advance Horse growth (Pony -> Adult after 3 days!)
  let horseGrewNote = '';
  if (world.horse?.owned) {
    world.horse.brushedToday = false;
    world.horse.daysOld = (world.horse.daysOld || 0) + 1;
    if (!world.horse.isAdult && world.horse.daysOld >= 3) {
      world.horse.isAdult = true;
      addMemory(world, 'horse_adult', '🐎', `${world.horse.name} Tumbuh Menjadi Kuda Dewasa!`);
      horseGrewNote = `🐎 ${world.horse.name} kini tumbuh dewasa dan siap ditunggangi keliling desa!`;
    }
  }

  // 4b. Advance Egg Incubator (2 days -> hatches free baby chick!)
  let hatchNote = '';
  if (world.incubator?.active) {
    world.incubator.daysLeft = Math.max(0, (world.incubator.daysLeft || 1) - 1);
    if (world.incubator.daysLeft <= 0) {
      world.incubator.active = false;
      if (world.animals.length < MAX_ANIMALS) {
        const chickName = world.incubator.chickName || `Ciko${world.animals.length + 1}`;
        world.animals.push({
          id: `ani_hatch_${world.day}_${world.animals.length}`,
          kind: 'chicken',
          name: chickName,
          hearts: 2,
          pettedToday: false,
          productReady: false,
          tx: 21 + (world.animals.length % 5),
          ty: 8 + Math.floor(world.animals.length / 5),
          daysOld: 0,
          isAdult: false,
          fedToday: true,
          brushedToday: false,
          grazingOutside: false,
          isChampion: false,
          woolCooldown: 0,
        });
        addMemory(world, 'first_hatch', '🐣', `Menetaskan Anak Ayam "${chickName}" di Inkubator!`);
        hatchNote = `🐣 Telur di Inkubator menetas! Selamat datang anak ayam "${chickName}"!`;
      }
      world.incubator.chickName = undefined;
    }
  }

  // 4c. Advance Livestock (grow baby -> adult in 2 days, check feeding/grazing, wool regrow, champion perk)
  let animalProduced = 0;
  for (const ani of world.animals) {
    ani.pettedToday = false;
    ani.brushedToday = false;
    ani.daysOld = (ani.daysOld ?? 2) + 1;
    if (!ani.isAdult && ani.daysOld >= 2) {
      ani.isAdult = true;
    }
    if (ani.hearts >= 5 && !ani.isChampion) {
      ani.isChampion = true;
    }
    // Grazing in clear weather feeds automatically; raining outside pulls them back in safely
    if (world.weather !== 'cerah') {
      ani.grazingOutside = false;
    }
    ani.fedToday = ani.grazingOutside === true;
    if (ani.kind === 'sheep' && (ani.woolCooldown || 0) > 0) {
      ani.woolCooldown = Math.max(0, (ani.woolCooldown || 0) - 1);
    }
    const canProduce =
      ani.isAdult !== false &&
      (ani.kind === 'pig' ? world.weather === 'cerah' : ani.kind === 'sheep' ? (ani.woolCooldown || 0) <= 0 : true);
    ani.productReady = canProduce;
    if (canProduce) animalProduced++;
  }

  // 4d. 🧚 Run Hired Harvest Sprites AI Helpers!
  const spriteSummary = runHarvestSpritesMorningWork(world);

  world.mineNodes = generateMineNodes(world.mineFloor, rng);
  world.mineStairKey = world.mineFloor < MAX_MINE_FLOOR ? pickMineStairKey(world.mineNodes, rng) : null;
  world.mineStairRevealed = false;
  world.mineMonsters = generateMineMonsters(world.mineFloor, world.mineNodes, rng);
  world.beachForage = generateBeachForage(rng);
  world.forestNodes = generateForestNodes();
  world.forestForage = generateForestForage(rng);
  world.islandForage = generateIslandForage(rng);
  world.artifactSpots = generateArtifactSpots(rng);
  world.couple.campfireUsedToday = false;
  world.festivalSoupDonated = {};

  // 4e. Occasional friendly Mail Gift from 2+ heart Villagers OR Morning Pet Gift!
  let mailNote = '';
  if (world.mailGifts.filter((m) => !m.claimed).length < 4) {
    const closeFriends = VILLAGERS.filter((v) => getNpcHearts(world, v.id) >= 2);
    if (closeFriends.length > 0 && rng() < 0.35) {
      const sender = closeFriends[Math.floor(rng() * closeFriends.length)];
      const giftPool: Record<string, { itemId: string; qty: number; text: string }> = {
        pak_budi: { itemId: 'fertilizer', qty: 3, text: 'Pagi! Pak Budi titip 3 Pupuk Subur biar kebun kalian makin panen bintang ⭐!' },
        bu_siti: { itemId: 'coffee_cup', qty: 1, text: 'Nenek baru seduh Kopi Hangat! Minum pagi-pagi biar semangat kerja berdua ya ☕💕' },
        kang_joko: { itemId: 'bar_copper', qty: 1, text: 'Ada 1 Batang Tembaga lebih dari bengkelku, pakai saja buat kerajinan kalian!' },
        teh_mei: { itemId: 'honey_wild', qty: 1, text: 'Halo pasangan manis! Ini 1 Madu Liar dari taman bunga desa buat kalian 🌸🍯' },
        tuan_arga: { itemId: 'gem_topaz', qty: 1, text: 'Terima kasih atas kontribusi kalian untuk desa! Terimalah 1 Topaz ini.' },
        rino: { itemId: 'wild_berry', qty: 3, text: 'Kak! Rino petikin 3 Beri Hutan segar pagi ini buat kakak berdua! 🫐' },
      };
      const g = giftPool[sender.id] || { itemId: 'snack_tea', qty: 1, text: 'Semoga harimu menyenangkan di Our Village!' };
      world.mailGifts.unshift({
        id: `mail_${world.day}_${sender.id}_${Math.floor(rng() * 999)}`,
        fromNpcId: sender.id,
        fromName: sender.name,
        text: g.text,
        itemId: g.itemId,
        qty: g.qty,
        day: world.day,
        claimed: false,
      });
      mailNote = `📬 Ada bingkisan baru di Kotak Pos dari ${sender.name}!`;
    } else if (petWasPetted && rng() < 0.32) {
      const petGifts = ['mushroom_red', 'shell_pearl', 'ore_copper', 'wild_berry'];
      const picked = petGifts[Math.floor(rng() * petGifts.length)];
      const petName = world.couple?.petName || 'Miko';
      world.mailGifts.unshift({
        id: `petgift_${world.day}_${Math.floor(rng() * 999)}`,
        fromNpcId: 'pet',
        fromName: `🐾 ${petName}`,
        text: `${petName} membawakan hadiah kecil yang ditemukannya di kebun pagi ini! 🐾💕`,
        itemId: picked,
        qty: 1,
        day: world.day,
        claimed: false,
      });
      mailNote = `🐾 ${petName} membawakan hadiah pagi di Kotak Pos!`;
    }
  }

  world.quests = generateDailyQuests(world.day, world.quests);
  syncStoryQuestProgress(world);

  const notes: string[] = [];
  if (seasonChanged) notes.push(`🗓️ Musim berganti ke ${world.season} (Tahun ${world.year})!`);
  const bdays = getBirthdayVillagers(world.day);
  if (bdays.length > 0) notes.push(`🎂 Besok ulang tahun ${bdays.map((b) => b.name).join(' & ')}!`);
  const ev = getCalendarEvent(world.day);
  if (ev) notes.push(`✨ Besok ${ev.title}!`);
  if (world.weather === 'hujan') notes.push('🌧️ Besok hujan — semua tanaman kebun tersiram otomatis!');
  if (tvDeliveredNames.length > 0) notes.push(`📺 Kurir TV Shopping mengantar: ${tvDeliveredNames.join(', ')}!`);
  if (horseGrewNote) notes.push(horseGrewNote);
  if (hatchNote) notes.push(hatchNote);
  if (spriteSummary) notes.push(spriteSummary);
  if (animalProduced > 0) notes.push(`🥚 ${animalProduced} hewan ternak siap dipanen pagi ini!`);
  if (ripeTreesCount > 0) notes.push(`🍎 ${ripeTreesCount} Pohon Buah siap dipetik!`);
  if (honeyReadyCount > 0) notes.push(`🐝 ${honeyReadyCount} Sarang Lebah siap panen Madu!`);
  if (mailNote) notes.push(mailNote);

  const summary: DaySummary = {
    dayFinished: finishedDay,
    season: prevSeason,
    entries,
    totalGold,
    passedOut,
    tomorrowWeather: world.weather,
    seasonChangedTo: seasonChanged ? world.season : undefined,
    eventNote: notes.length ? notes.join(' ') : undefined,
  };
  world.daySummary = summary;

  // 5. Wake players beside double bed (Lv.1 bedX=8 -> x=7; Lv.2 bedX=12 -> x=11; Lv.3 bedX=16 -> x=15)
  const wakeTx = world.houseLevel === 3 ? 15 : world.houseLevel === 2 ? 11 : 7;
  const players = Object.values(world.players);
  const desiredMaxE = getDesiredMaxEnergy(world);
  const hasTvVase = world.tvOwnedItems?.includes('tv_vase');
  players.forEach((p, idx) => {
    p.map = 'house';
    p.x = wakeTx * TILE_SIZE + TILE_SIZE / 2;
    p.y = (3 + (idx % 2)) * TILE_SIZE + TILE_SIZE / 2;
    p.dir = 'left';
    p.moving = false;
    p.inBed = false;
    p.ridingHorse = false;
    p.holdingHandsWith = null;
    const combatLv = getSkillLevel(p, 'combat');
    p.maxHp = 100 + (combatLv - 1) * 10;
    p.hp = p.maxHp;
    p.maxEnergy = desiredMaxE;
    p.fatigue = passedOut && !hasTvVase ? 25 : 0;
    const baseWakeE = passedOut ? Math.floor(p.maxEnergy * 0.5) : p.maxEnergy;
    p.energy = Math.min(p.maxEnergy, baseWakeE + (hasTvVase ? 10 : 0));
  });

  // 6. Gently respawn 1 weed
  if (Object.keys(world.obstacles).length < 24) {
    const farm = MAPS.farm;
    for (let tries = 0; tries < 10; tries++) {
      const rx = 3 + Math.floor(rng() * (farm.width - 6));
      const ry = 4 + Math.floor(rng() * (farm.height - 6));
      const k = tileKey(rx, ry);
      if (
        farm.tillable[ry]?.[rx] &&
        !farm.solid[ry][rx] &&
        !world.plots[k] &&
        !world.obstacles[k] &&
        !world.placedObjects[k] &&
        !world.fruitTrees[k]
      ) {
        world.obstacles[k] = { kind: 'weed', hp: 1 };
        break;
      }
    }
  }

  return summary;
}

export function clearDaySummary(world: WorldState) {
  world.daySummary = null;
}

export function tickWorldClock(world: WorldState, deltaMinutes: number): DaySummary | null {
  if (world.daySummary) return null;
  world.minutes += deltaMinutes;
  if (world.minutes >= PASSOUT_MINUTES) {
    return advanceDay(world, true);
  }
  return null;
}

// ---------- v6/v7 Hold-to-Charge AoE Tool Action (up to Tier 4 Mystrile 3x5!) ----------
export function useChargedToolAt(
  world: WorldState,
  playerId: string,
  mapId: MapId,
  tx: number,
  ty: number,
  dir: Direction
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (mapId !== 'farm' && mapId !== 'greenhouse' && mapId !== 'island') {
    return { ok: false, message: 'Charge Alat bekerja di tanah Kebun, Rumah Kaca, atau Pulau Kenangan!', sfx: 'ui_no' };
  }
  const slot = player.inventory[player.selectedSlot];
  const item = slot ? ITEM_BY_ID[slot.itemId] : null;
  if (!item || (item.id !== 'hoe' && item.id !== 'watering_can')) {
    return useActiveItemAt(world, playerId, mapId, tx, ty);
  }
  const map = getMapDef(mapId, world);
  const plotsMap = getPlotsMap(world, mapId);
  const baseLv = item.id === 'hoe' ? player.toolLevels?.hoe || 0 : player.toolLevels?.watering_can || 0;
  // Charging boosts effective AoE reach by +1 tier (min Lv.1 = 3 tiles, max Lv.4 Mystrile = 3x5 = 15 tiles!)
  const chargeTier = Math.min(4, baseLv + 1);
  const targets = getToolTargetTiles(dir, tx, ty, chargeTier);

  if (item.id === 'hoe') {
    const valid = targets.filter(([cx, cy]) => {
      if (!isInBounds(map, cx, cy)) return false;
      const ck = tileKey(cx, cy);
      if (mapId === 'farm' && (world.obstacles[ck] || world.placedObjects?.[ck] || world.fruitTrees?.[ck])) return false;
      return map.tillable[cy]?.[cx] && !map.solid[cy]?.[cx] && !plotsMap[ck]?.tilled;
    });
    if (valid.length === 0) {
      return { ok: false, message: 'Tidak ada petak kosong untuk dicangkul dengan Charge.', sfx: 'ui_no' };
    }
    const cost = Math.min(5, 2 + Math.floor(valid.length / 4));
    const spend = consumeEnergyWithFatigue(world, player, cost);
    if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah untuk Charge Cangkul!', sfx: 'ui_no' };
    addToolXp(player, 'hoe', 6 * valid.length);
    for (const [cx, cy] of valid) {
      plotsMap[tileKey(cx, cy)] = {
        tilled: true,
        watered: mapId === 'farm' && world.weather === 'hujan',
        daysGrown: 0,
        stage: 0,
        ripe: false,
      };
    }
    world.totalTilesTilled = (world.totalTilesTilled || 0) + valid.length;
    let pbNote = '';
    if (!world.powerBerries.includes('pb_hoe_lucky') && world.totalTilesTilled >= 20) {
      if (grantPowerBerry(world, 'pb_hoe_lucky')) {
        pbNote = ' + 🍓 POWER BERRY Tanah Subur!';
      }
    }
    const lvUp = addSkillXp(player, 'farming', valid.length * 3);
    return {
      ok: true,
      message: `${lvUp || `⚡ Charge Cangkul! Menggarap ${valid.length} petak sekaligus! ✨`}${pbNote}`,
      sfx: pbNote ? 'catch' : 'hoe',
      effect: { kind: 'sparkle', map: mapId, tx, ty, text: `⚡ ${valid.length} Petak!` },
      worldChanged: true,
    };
  }

  // Charged Watering Can
  const tilled = targets.filter(([cx, cy]) => isInBounds(map, cx, cy) && plotsMap[tileKey(cx, cy)]?.tilled);
  if (tilled.length === 0) {
    return { ok: false, message: 'Cangkul tanah dulu sebelum menyiram dengan Charge!', sfx: 'ui_no' };
  }
  if (player.waterLevel <= 0) return { ok: false, message: 'Air penyiram habis! Isi ulang dulu 💧', sfx: 'ui_no' };
  const spend = consumeEnergyWithFatigue(world, player, 2);
  if (!spend.ok) return { ok: false, message: spend.message || 'Terlalu lelah untuk Charge Penyiram!', sfx: 'ui_no' };
  addToolXp(player, 'watering_can', 5 * Math.max(1, tilled.length));
  let watered = 0;
  for (const [cx, cy] of tilled) {
    if (player.waterLevel <= 0) break;
    const p = plotsMap[tileKey(cx, cy)];
    if (p && !p.watered) {
      p.watered = true;
      player.waterLevel = Math.max(0, player.waterLevel - 1);
      watered++;
    }
  }
  const lvUp = addSkillXp(player, 'farming', Math.max(1, watered) * 3);
  return {
    ok: true,
    message: lvUp || `💧⚡ Charge Siram! Menyiram ${Math.max(1, watered)} petak sekaligus! ✨`,
    sfx: 'water',
    effect: { kind: 'water', map: mapId, tx, ty, text: `💧 ${Math.max(1, watered)} Petak!` },
    worldChanged: true,
  };
}

// ---------- v6 Rings (2 Equipment Slots) ----------
export function equipRing(world: WorldState, playerId: string, slotIndex: number, ringSlot: 0 | 1): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category !== 'ring') {
    return { ok: false, message: 'Hanya item Cincin yang bisa dipasang di slot Cincin! 💍', sfx: 'ui_no' };
  }
  const prev = player.rings[ringSlot];
  player.rings[ringSlot] = slot.itemId;
  player.inventory[slotIndex] = prev ? { itemId: prev, qty: 1 } : null;
  return {
    ok: true,
    message: `💍 Memakai ${def.name} di Slot Cincin ${ringSlot + 1}! ✨`,
    sfx: 'craft',
    worldChanged: true,
  };
}

export function unequipRing(world: WorldState, playerId: string, ringSlot: 0 | 1): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const cur = player.rings[ringSlot];
  if (!cur) return { ok: false };
  if (!addItem(player, cur, 1)) {
    return { ok: false, message: 'Tas penuh! Kosongkan 1 slot untuk melepas cincin.', sfx: 'ui_no' };
  }
  player.rings[ringSlot] = null;
  return {
    ok: true,
    message: `Melepas ${ITEM_BY_ID[cur]?.name || 'Cincin'} ke tas.`,
    sfx: 'ui_ok',
    worldChanged: true,
  };
}

// ---------- v6 Museum & Collection ----------
export function donateToMuseum(world: WorldState, playerId: string, itemId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const def = MUSEUM_ITEMS.find((m) => m.itemId === itemId);
  if (!def) return { ok: false, message: 'Item ini tidak termasuk koleksi Museum Desa.', sfx: 'ui_no' };
  if (world.museumDonated.includes(itemId)) {
    return { ok: false, message: 'Item ini sudah dipajang di Museum Desa!', sfx: 'ui_no' };
  }
  if (!removeItemById(player, itemId, 1)) {
    return { ok: false, message: `Kamu belum memiliki ${ITEM_BY_ID[itemId]?.name || itemId} di tas.`, sfx: 'ui_no' };
  }
  world.museumDonated.push(itemId);
  world.gold += 85;
  addSkillXp(player, 'foraging', 22);
  addMemory(world, 'first_museum', '🏛️', 'Menyumbangkan Koleksi Pertama ke Museum Desa');
  return {
    ok: true,
    message: `🏛️ Menyumbangkan ${ITEM_BY_ID[itemId]?.name || itemId} ke Museum! (+85g • Koleksi ${world.museumDonated.length}/${MUSEUM_ITEMS.length}) ✨`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function claimMuseumMilestone(world: WorldState, playerId: string, milestoneCount: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const def = MUSEUM_MILESTONES.find((m) => m.count === milestoneCount);
  if (!def) return { ok: false };
  if (world.museumDonated.length < def.count) {
    return { ok: false, message: `Butuh ${def.count} sumbangan Museum untuk klaim hadiah ini!`, sfx: 'ui_no' };
  }
  if (world.museumClaimedMilestones.includes(def.count)) {
    return { ok: false, message: 'Hadiah milestone ini sudah diklaim!', sfx: 'ui_no' };
  }
  world.museumClaimedMilestones.push(def.count);
  world.gold += def.rewardGold;
  if (def.rewardItemId) {
    addItem(player, def.rewardItemId, 1);
  }
  if (def.count === 8) {
    world.extraBagUnlocked = true;
    for (const p of Object.values(world.players)) {
      while (p.inventory.length < EXTRA_INVENTORY_SIZE) p.inventory.push(null);
    }
    addMemory(world, 'extra_bag', '🎒', 'Membuka Ransel Ekstra 36 Slot dari Museum Desa!');
  }
  if (def.count === 12) {
    world.iridiumRodUnlocked = true;
    addMemory(world, 'iridium_rod', '🎣', 'Mendapatkan Pancing Iridium dari Museum Desa!');
  }
  if (def.count === 16) {
    addMemory(world, 'museum_master', '🏆', 'Menyelesaikan Seluruh 16 Koleksi Museum Desa!');
  }
  return {
    ok: true,
    message: `🎉 Hadiah Museum "${def.title}" diklaim! ${def.rewardText}`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

// ---------- v6 Adventurer Guild ----------
export function claimGuildReward(world: WorldState, playerId: string, goalId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const goal = GUILD_GOALS.find((g) => g.id === goalId);
  if (!goal) return { ok: false };
  if (world.guildClaimedIds.includes(goalId)) {
    return { ok: false, message: 'Hadiah buruan Guild ini sudah diklaim!', sfx: 'ui_no' };
  }
  const kills = goal.monsterKinds.reduce((sum, k) => sum + (world.monsterKills[k] || 0), 0);
  if (kills < goal.target) {
    return { ok: false, message: `Progres baru ${kills}/${goal.target}. Kalahkan lebih banyak monster di Gua Tambang!`, sfx: 'ui_no' };
  }
  if (!addItem(player, goal.rewardItemId, goal.rewardQty)) {
    return { ok: false, message: 'Tas penuh! Kosongkan 1 slot untuk klaim hadiah Guild.', sfx: 'ui_no' };
  }
  world.guildClaimedIds.push(goalId);
  world.gold += goal.rewardGold;
  addMemory(world, `guild_${goal.id}`, '🛡️', `Menuntaskan Misi Guild: ${goal.title}`);
  return {
    ok: true,
    message: `🛡️ Misi Guild "${goal.title}" selesai! Mendapat ${ITEM_BY_ID[goal.rewardItemId]?.name} & +${goal.rewardGold}g! ✨`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

// ---------- v6 Pulau Kenangan (Boat Repair & Mercusuar Sunset) ----------
export function repairIslandBoat(world: WorldState, playerId: string, useGoldShortcut = false): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.boatRepaired) {
    return { ok: true, message: '⛵ Perahu sudah siap berlayar ke Pulau Kenangan!', sfx: 'ui_ok' };
  }
  if (useGoldShortcut) {
    if (world.gold < BOAT_REPAIR_COST.goldShortcut) {
      return { ok: false, message: `Uang bersama kurang! Butuh ${BOAT_REPAIR_COST.goldShortcut}g.`, sfx: 'ui_no' };
    }
    world.gold -= BOAT_REPAIR_COST.goldShortcut;
  } else {
    if (countItem(player, 'wood') < BOAT_REPAIR_COST.wood) {
      return { ok: false, message: `Butuh ${BOAT_REPAIR_COST.wood}× Kayu di tasmu!`, sfx: 'ui_no' };
    }
    if (countItem(player, 'hardwood') < BOAT_REPAIR_COST.hardwood) {
      return { ok: false, message: `Butuh ${BOAT_REPAIR_COST.hardwood}× Kayu Keras di tasmu!`, sfx: 'ui_no' };
    }
    if (countItem(player, 'bar_iron') < BOAT_REPAIR_COST.bar_iron) {
      return { ok: false, message: `Butuh ${BOAT_REPAIR_COST.bar_iron}× Batang Besi di tasmu!`, sfx: 'ui_no' };
    }
    removeItemById(player, 'wood', BOAT_REPAIR_COST.wood);
    removeItemById(player, 'hardwood', BOAT_REPAIR_COST.hardwood);
    removeItemById(player, 'bar_iron', BOAT_REPAIR_COST.bar_iron);
  }
  world.boatRepaired = true;
  addMemory(world, 'island_unlock', '🏝️', 'Memperbaiki Perahu & Berlayar ke Pulau Kenangan!');
  return {
    ok: true,
    message: '⛵ Perahu Kayu berhasil diperbaiki! Kini kalian bisa berlayar ke 🏝️ Pulau Kenangan & membeli benih Nanas/Kopi/Mangga di Toko Pak Budi!',
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function doLighthouseSunset(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  world.story.visitedIsland = true;
  world.story.visitedLighthouse = true;

  // If Chapter 4 is complete & Chapter 5 Finale is ready -> light the Lighthouse!
  if (world.story.chapter === 5 && !world.story.epilogueUnlocked && world.story.completedChapters.includes(4)) {
    return completeStoryChapter(world, playerId, 5);
  }

  let pbNote = '';
  if (grantPowerBerry(world, 'pb_island')) {
    pbNote = ' + 🍓 POWER BERRY Pulau Kenangan (+15 Max⚡)!';
  }

  const firstToday = world.sunsetLighthouseDoneDay !== world.day;
  world.sunsetLighthouseDoneDay = world.day;
  if (firstToday) {
    for (const p of Object.values(world.players)) {
      p.energy = Math.min(p.maxEnergy, p.energy + 35);
      p.hp = Math.min(p.maxHp, p.hp + 35);
      p.fatigue = 0;
      p.picnicBuffDay = world.day;
    }
    addMemory(world, 'lighthouse_sunset', '🌅', 'Menyaksikan Sunset Romantis di Mercusuar Pulau Kenangan');
    return {
      ok: true,
      message: `🌅 Menikmati senja keemasan di Mercusuar Pulau Kenangan berdua! (+35⚡, +35❤️, & Buff Lari +15% seharian~ 💕)${pbNote}`,
      sfx: 'emote',
      effect: { kind: 'heart', map: 'island', tx: 20, ty: 8, text: '🌅💕' },
      worldChanged: true,
    };
  }
  return {
    ok: true,
    message: `🌅 Angin laut Pulau Kenangan bertiup lembut menemani kalian di Mercusuar~ 💕${pbNote}`,
    sfx: 'emote',
    effect: { kind: 'heart', map: 'island', tx: 20, ty: 8 },
    worldChanged: Boolean(pbNote),
  };
}

// ---------- v6 House Styles & Free Decor Relocate ----------
export function setHouseStyle(
  world: WorldState,
  playerId: string,
  wallStyle?: HouseWallStyle,
  floorStyle?: HouseFloorStyle
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (wallStyle) {
    const def = HOUSE_WALL_STYLES.find((w) => w.id === wallStyle);
    if (!def) return { ok: false };
    if (world.houseWallStyle === wallStyle) return { ok: true, message: `Dinding ${def.name} sudah dipakai.` };
    if (def.price > 0 && world.gold < def.price) {
      return { ok: false, message: `Uang bersama kurang! Butuh ${def.price}g.`, sfx: 'ui_no' };
    }
    world.gold -= def.price;
    world.houseWallStyle = wallStyle;
    return {
      ok: true,
      message: `🎨 Mengganti dinding Rumah Kita menjadi "${def.name}"! ✨`,
      sfx: 'craft',
      worldChanged: true,
    };
  }
  if (floorStyle) {
    const def = HOUSE_FLOOR_STYLES.find((f) => f.id === floorStyle);
    if (!def) return { ok: false };
    if (world.houseFloorStyle === floorStyle) return { ok: true, message: `Lantai ${def.name} sudah dipakai.` };
    if (def.price > 0 && world.gold < def.price) {
      return { ok: false, message: `Uang bersama kurang! Butuh ${def.price}g.`, sfx: 'ui_no' };
    }
    world.gold -= def.price;
    world.houseFloorStyle = floorStyle;
    return {
      ok: true,
      message: `🪵 Mengganti lantai Rumah Kita menjadi "${def.name}"! ✨`,
      sfx: 'craft',
      worldChanged: true,
    };
  }
  return { ok: false };
}

export function pickupHouseFurniture(world: WorldState, playerId: string, key: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const furn = world.houseFurniture?.[key];
  if (!furn) return { ok: false };
  if (!addItem(player, furn.itemId, 1)) {
    return { ok: false, message: 'Tas penuh! Kosongkan 1 slot untuk memindahkan furnitur.', sfx: 'ui_no' };
  }
  delete world.houseFurniture[key];
  return {
    ok: true,
    message: `🛋️ Mengambil ${ITEM_BY_ID[furn.itemId]?.name || 'Furnitur'} ke tas — pilih di hotbar lalu pasang di petak baru!`,
    sfx: 'ui_ok',
    worldChanged: true,
  };
}

// ---------- v6 Smart Inventory Auto-Sort & Chest Quick Stack ----------
const CATEGORY_SORT_ORDER: Record<string, number> = {
  tool: 0,
  weapon: 1,
  seed: 2,
  sapling: 3,
  crop: 4,
  food: 5,
  fish: 6,
  resource: 7,
  artifact: 8,
  ring: 9,
  placeable: 10,
  furniture: 11,
  animal: 12,
};

export function sortInventorySlots(slots: (InventorySlot | null)[], preserveHotbarCount = 0): void {
  const head = slots.slice(0, preserveHotbarCount);
  const tail = slots.slice(preserveHotbarCount).filter((s): s is InventorySlot => s !== null && s.qty > 0);

  // Merge stackables cleanly first
  const merged: InventorySlot[] = [];
  for (const s of tail) {
    const def = ITEM_BY_ID[s.itemId];
    const q = s.quality || 0;
    if (def?.stackable) {
      const existing = merged.find((m) => m.itemId === s.itemId && (m.quality || 0) === q);
      if (existing) {
        existing.qty += s.qty;
        continue;
      }
    }
    merged.push({ ...s });
  }

  merged.sort((a, b) => {
    const da = ITEM_BY_ID[a.itemId];
    const db = ITEM_BY_ID[b.itemId];
    const ca = CATEGORY_SORT_ORDER[da?.category || 'resource'] ?? 99;
    const cb = CATEGORY_SORT_ORDER[db?.category || 'resource'] ?? 99;
    if (ca !== cb) return ca - cb;
    const na = da?.name || a.itemId;
    const nb = db?.name || b.itemId;
    const cmp = na.localeCompare(nb, 'id');
    if (cmp !== 0) return cmp;
    return (b.quality || 0) - (a.quality || 0);
  });

  for (let i = 0; i < slots.length; i++) {
    if (i < preserveHotbarCount) {
      slots[i] = head[i];
    } else {
      slots[i] = merged[i - preserveHotbarCount] || null;
    }
  }
}

export function sortPlayerOrChest(world: WorldState, playerId: string, chestKey?: string): ActionResult {
  migrateWorldState(world);
  if (chestKey) {
    const chest = world.chests?.[chestKey];
    if (!chest) return { ok: false };
    sortInventorySlots(chest, 0);
    return { ok: true, message: '✨ Peti Bersama dirapikan otomatis!', sfx: 'slot', worldChanged: true };
  }
  const player = world.players[playerId];
  if (!player) return { ok: false };
  // Keep slots 0..8 (hotbar tools) intact, neatly sort backpack slots 9+
  sortInventorySlots(player.inventory, 9);
  return { ok: true, message: '✨ Isi Tas (Slot 10+) dirapikan otomatis!', sfx: 'slot', worldChanged: true };
}

export function quickStackToChest(world: WorldState, playerId: string, chestKey: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  const chest = world.chests?.[chestKey];
  if (!player || !chest) return { ok: false };

  const chestItemIds = new Set(chest.filter((s): s is InventorySlot => s !== null).map((s) => s.itemId));
  let movedCount = 0;
  for (let i = 0; i < player.inventory.length; i++) {
    const slot = player.inventory[i];
    if (!slot || !chestItemIds.has(slot.itemId)) continue;
    const def = ITEM_BY_ID[slot.itemId];
    if (!def || def.category === 'tool' || def.category === 'weapon') continue;
    if (addItemToSlots(chest, slot.itemId, slot.qty, slot.quality || 0)) {
      movedCount += slot.qty;
      player.inventory[i] = null;
    }
  }
  if (movedCount === 0) {
    return { ok: false, message: 'Tidak ada item sejenis di tas yang cocok dengan isi peti ini.', sfx: 'ui_no' };
  }
  return {
    ok: true,
    message: `📥 Tumpuk Cepat! Memindahkan ${movedCount} item sejenis ke Peti Bersama! ✨`,
    sfx: 'slot',
    worldChanged: true,
  };
}

// ---------- v6 Couple Interactive Actions (Hug, High-Five, Hold Hands, Polaroid) & Pets ----------
export function performPartnerAction(world: WorldState, playerId: string, action: PartnerActionKind): ActionResult {
  migrateWorldState(world);
  const me = world.players[playerId];
  if (!me) return { ok: false };
  const partner = Object.values(world.players).find((p) => p.id !== playerId);

  if (action === 'hold_hands') {
    if (!partner) {
      return { ok: false, message: 'Undang pasangan ke room co-op untuk bergandengan tangan 💕', sfx: 'ui_no' };
    }
    if (me.holdingHandsWith === partner.id) {
      me.holdingHandsWith = null;
      partner.holdingHandsWith = null;
      return { ok: true, message: 'Melepas gandengan tangan~', sfx: 'ui_ok', worldChanged: true };
    }
    if (me.map !== partner.map || Math.hypot(me.x - partner.x, me.y - partner.y) > 72) {
      return { ok: false, message: `Dekati ${partner.name} dulu untuk bergandengan tangan 🤝`, sfx: 'ui_no' };
    }
    me.holdingHandsWith = partner.id;
    partner.holdingHandsWith = me.id;
    addMemory(world, 'first_hold_hands', '🤝', 'Bergandengan Tangan Menyusuri Our Village');
    return {
      ok: true,
      message: `🤝 Bergandengan tangan dengan ${partner.name}! Jalan bareng yuk~ 💕`,
      sfx: 'emote',
      effect: { kind: 'heart', map: me.map, tx: Math.floor(me.x / TILE_SIZE), ty: Math.floor(me.y / TILE_SIZE), text: '🤝💕' },
      worldChanged: true,
    };
  }

  if (action === 'hug') {
    if (partner && (partner.map !== me.map || Math.hypot(me.x - partner.x, me.y - partner.y) > 76)) {
      return { ok: false, message: `Dekati ${partner.name} dulu untuk memeluk! 🤗`, sfx: 'ui_no' };
    }
    const firstToday = me.huggedPartnerDay !== world.day;
    me.huggedPartnerDay = world.day;
    if (firstToday) {
      me.energy = Math.min(me.maxEnergy, me.energy + 8);
      if (partner) partner.energy = Math.min(partner.maxEnergy, partner.energy + 8);
    }
    addMemory(world, 'first_hug', '🤗', 'Pelukan Hangat Pertama Berdua di Desa');
    return {
      ok: true,
      message: partner
        ? `🤗 ${me.name} memeluk ${partner.name} erat-erat!${firstToday ? ' (+8⚡ Energi hangat berdua~ 💕)' : ' 💕'}`
        : '🤗 Mengirim pelukan hangat penuh cinta~ 💕',
      sfx: 'emote',
      effect: { kind: 'heart', map: me.map, tx: Math.floor(me.x / TILE_SIZE), ty: Math.floor(me.y / TILE_SIZE), text: '🤗💕' },
      worldChanged: true,
    };
  }

  // highfive
  if (partner && (partner.map !== me.map || Math.hypot(me.x - partner.x, me.y - partner.y) > 76)) {
    return { ok: false, message: `Dekati ${partner.name} dulu untuk Tos! 🙌`, sfx: 'ui_no' };
  }
  me.highFivedDay = world.day;
  me.highFiveBuffUntil = world.minutes + 45;
  if (partner) {
    partner.highFivedDay = world.day;
    partner.highFiveBuffUntil = world.minutes + 45;
  }
  return {
    ok: true,
    message: partner
      ? `🙌 Tos kompak bersama ${partner.name}! (+18% Semangat Lari sebentar! ✨)`
      : '🙌 Tos semangat hari ini! (+18% Semangat Lari sebentar! ✨)',
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: me.map, tx: Math.floor(me.x / TILE_SIZE), ty: Math.floor(me.y / TILE_SIZE), text: '🙌✨' },
    worldChanged: true,
  };
}

export function addPolaroidPhoto(world: WorldState, photo: PolaroidPhoto): ActionResult {
  migrateWorldState(world);
  if (!world.couple.polaroids) world.couple.polaroids = [];
  world.couple.polaroids.unshift(photo);
  // Cap to 12 photos so localStorage save stays fast & light
  if (world.couple.polaroids.length > 12) {
    world.couple.polaroids = world.couple.polaroids.slice(0, 12);
  }
  addMemory(world, 'first_polaroid', '📸', 'Mengabadikan Foto Polaroid Pertama di Album Kenangan');
  return {
    ok: true,
    message: '📸 Cekrek! Foto Polaroid tersimpan di 💕 Buku Kita → Album Polaroid!',
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function togglePetFollow(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  player.petFollowing = !player.petFollowing;
  const petName = world.couple?.petName || 'Miko';
  return {
    ok: true,
    message: player.petFollowing
      ? `🐾 ${petName} ikut jalan-jalan menemanimu keliling desa! 💕`
      : `🐾 ${petName} kembali bermain santai di halaman Kebun Kita.`,
    sfx: 'emote',
    worldChanged: true,
  };
}

export function adoptSecondPet(world: WorldState, rawName: string): ActionResult {
  migrateWorldState(world);
  if (world.couple.secondPetAdopted) {
    world.couple.secondPetName = rawName.trim().slice(0, 14) || 'Bobi';
    return {
      ok: true,
      message: `🐶 Nama anak anjing diubah menjadi ${world.couple.secondPetName}!`,
      sfx: 'emote',
      worldChanged: true,
    };
  }
  const cost = 450;
  if (world.gold < cost) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${cost}g untuk mengadopsi anak anjing.`, sfx: 'ui_no' };
  }
  world.gold -= cost;
  world.couple.secondPetAdopted = true;
  world.couple.secondPetName = rawName.trim().slice(0, 14) || 'Bobi';
  addMemory(world, 'adopt_dog', '🐶', `Mengadopsi Anak Anjing Lucu Bernama ${world.couple.secondPetName}!`);
  return {
    ok: true,
    message: `🐶 Selamat! ${world.couple.secondPetName} kini resmi tinggal di Kebun Kita menemani ${world.couple.petName}! 💕`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function claimMailGift(world: WorldState, playerId: string, mailId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const mail = world.mailGifts.find((m) => m.id === mailId && !m.claimed);
  if (!mail) return { ok: false, message: 'Bingkisan ini sudah diambil.', sfx: 'ui_no' };
  if (!addItem(player, mail.itemId, mail.qty)) {
    return { ok: false, message: 'Tas penuh! Kosongkan 1 slot untuk mengambil bingkisan.', sfx: 'ui_no' };
  }
  mail.claimed = true;
  return {
    ok: true,
    message: `🎁 Menerima ${mail.qty}× ${ITEM_BY_ID[mail.itemId]?.name || mail.itemId} dari ${mail.fromName}!`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

// ---------- v6 4 Seasonal Festivals (Summer Soup, Autumn Grange, Winter Secret Santa) ----------
export function donateFestivalSoup(world: WorldState, playerId: string, slotIndex: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || !['crop', 'food', 'fish'].includes(def.category)) {
    return { ok: false, message: 'Masukkan hasil panen, ikan, atau masakan ke Kuali Sup Desa! 🍲', sfx: 'ui_no' };
  }
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  world.festivalSoupDonated[playerId] = { itemId: slot.itemId, quality: slot.quality || 0 };
  return {
    ok: true,
    message: `🍲 ${player.name} memasukkan ${def.name}${getQualityLabel(slot.quality)} ke Kuali Sup Desa!`,
    sfx: 'water',
    worldChanged: true,
  };
}

export function setFestivalGrangeSlot(
  world: WorldState,
  playerId: string,
  grangeIndex: number,
  slotIndex: number
): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || grangeIndex < 0 || grangeIndex >= 6) return { ok: false };
  // Return existing item in grange slot if clicking to clear (-1)
  if (slotIndex < 0) {
    const prev = world.festivalGrangeSlots[grangeIndex];
    if (!prev) return { ok: false };
    if (!addItem(player, prev.itemId, prev.qty, prev.quality || 0)) {
      return { ok: false, message: 'Tas penuh!', sfx: 'ui_no' };
    }
    world.festivalGrangeSlots[grangeIndex] = null;
    return { ok: true, message: 'Mengambil item dari meja Pameran.', sfx: 'slot', worldChanged: true };
  }
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || def.category === 'tool' || def.category === 'weapon' || def.sellPrice <= 0) {
    return { ok: false, message: 'Pilih hasil panen, olahan, ikan, permata, atau artefak untuk dipajang!', sfx: 'ui_no' };
  }
  const prev = world.festivalGrangeSlots[grangeIndex];
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  if (prev) addItem(player, prev.itemId, prev.qty, prev.quality || 0);
  world.festivalGrangeSlots[grangeIndex] = { itemId: slot.itemId, qty: 1, quality: slot.quality || 0 };
  return {
    ok: true,
    message: `🏆 Memajang ${def.name}${getQualityLabel(slot.quality)} di Pameran Hasil Kebun!`,
    sfx: 'slot',
    worldChanged: true,
  };
}

export function scoreGrangeDisplay(slots: (InventorySlot | null)[]): number {
  const filled = slots.filter((s): s is InventorySlot => s !== null);
  if (filled.length === 0) return 0;
  const cats = new Set<string>();
  let pts = 14; // base participation
  for (const s of filled) {
    const def = ITEM_BY_ID[s.itemId];
    if (!def) continue;
    cats.add(def.category);
    const val = getItemSellPrice(s.itemId, s.quality || 0);
    pts += val >= 250 ? 9 : val >= 140 ? 7 : val >= 70 ? 5 : 3;
    pts += (s.quality || 0) * 3;
  }
  pts += Math.min(5, cats.size) * 5; // category diversity bonus!
  return Math.min(100, pts);
}

export function scoreVillageSoup(donated: Record<string, { itemId: string; quality: ItemQuality }>): number {
  const vals = Object.values(donated);
  if (vals.length === 0) return 0;
  let score = 0;
  for (const d of vals) {
    const val = getItemSellPrice(d.itemId, d.quality || 0);
    score += val >= 220 ? 12 : val >= 120 ? 9 : val >= 60 ? 6 : 4;
    score += (d.quality || 0) * 4;
  }
  return Math.min(30, Math.round(score / vals.length) + (vals.length >= 2 ? 6 : 0));
}

export function getSeasonalFestivalForWorld(world: WorldState) {
  return SEASON_FESTIVALS[world.season] || SEASON_FESTIVALS['Musim Semi'];
}

export function serializeWorld(world: WorldState): string {
  return JSON.stringify(world);
}

export function deserializeWorld(raw: string): WorldState | null {
  try {
    const parsed = JSON.parse(raw) as WorldState;
    if (!parsed || typeof parsed.day !== 'number' || typeof parsed.gold !== 'number' || !parsed.players) {
      return null;
    }
    return migrateWorldState(parsed);
  } catch {
    return null;
  }
}

export interface SaveSlotSummary {
  slot: 0 | 1 | 2;
  exists: boolean;
  villageName?: string;
  hostName?: string;
  hostAvatar?: string;
  day?: number;
  year?: number;
  season?: SeasonId;
  gold?: number;
  married?: boolean;
  bundlesDone?: number;
  museumCount?: number;
}

export function saveWorldToSlot(world: WorldState, slot: 0 | 1 | 2 = 0): boolean {
  try {
    const key = SAVE_SLOT_KEYS[slot] || SAVE_STORAGE_KEY;
    localStorage.setItem(key, serializeWorld(world));
    return true;
  } catch {
    return false;
  }
}

export function loadWorldFromSlot(slot: 0 | 1 | 2 = 0): WorldState | null {
  try {
    const key = SAVE_SLOT_KEYS[slot] || SAVE_STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return deserializeWorld(raw);
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slot: 0 | 1 | 2): boolean {
  try {
    const key = SAVE_SLOT_KEYS[slot];
    if (!key) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  return ([0, 1, 2] as const).map((slot) => {
    const w = loadWorldFromSlot(slot);
    if (!w) return { slot, exists: false };
    const firstPlayer = Object.values(w.players || {})[0];
    const bundlesDone = COMMUNITY_BUNDLES.filter((b) => (w.bundles?.[b.id]?.length || 0) >= b.slots.length).length;
    return {
      slot,
      exists: true,
      villageName: w.villageName || 'Our Village',
      hostName: firstPlayer?.name || 'Petani',
      hostAvatar: firstPlayer?.avatar || 'Boy',
      day: w.day,
      year: w.year || 1,
      season: w.season,
      gold: w.gold,
      married: Boolean(w.couple?.married),
      bundlesDone,
      museumCount: (w.museumDonated || []).length,
    };
  });
}

export function saveWorldToStorage(world: WorldState): boolean {
  return saveWorldToSlot(world, 0);
}

export function loadWorldFromStorage(): WorldState | null {
  return loadWorldFromSlot(0);
}

// =========================================================================
// v7 HARVEST HERITAGE ENGINE — Harvest Moon Systems + Main Storyline (5 Bab)
// =========================================================================

export function grantPowerBerry(world: WorldState, berryId: string): boolean {
  if (!POWER_BERRIES.some((b) => b.id === berryId)) return false;
  if (!Array.isArray(world.powerBerries)) world.powerBerries = [];
  if (world.powerBerries.includes(berryId)) return false;
  world.powerBerries.push(berryId);
  const newMaxE = getDesiredMaxEnergy(world);
  for (const p of Object.values(world.players || {})) {
    p.maxEnergy = newMaxE;
    p.energy = Math.min(newMaxE, p.energy + 25);
    p.fatigue = 0;
  }
  const bDef = POWER_BERRIES.find((b) => b.id === berryId);
  addMemory(world, `pb_${berryId}`, '🍓', `Menemukan ${bDef?.name || 'Power Berry'} (${world.powerBerries.length}/10)`);
  return true;
}

export function addToolXp(player: PlayerProfile, toolId: UpgradeableToolId, amount: number) {
  if (!player.toolXp) player.toolXp = { hoe: 0, watering_can: 0, axe: 0, pickaxe: 0 };
  const curLv = player.toolLevels?.[toolId] ?? 0;
  if (curLv >= 4) return;
  player.toolXp[toolId] = Math.min(TOOL_MASTERY_MAX_XP, (player.toolXp[toolId] || 0) + amount);
}

export function consumeEnergyWithFatigue(
  world: WorldState,
  player: PlayerProfile,
  cost: number
): { ok: boolean; message?: string; fatigueWarn?: string } {
  const curF = player.fatigue || 0;
  if (curF >= 100) {
    return { ok: false, message: '🥶 Kelelahan 100%! Makan bekal, berendam di Onsen Hutan, atau tidur dulu!' };
  }
  const weatherStrain =
    (player.map === 'farm' || player.map === 'forest' || player.map === 'beach' || player.map === 'island') &&
    (world.weather === 'hujan' || world.weather === 'salju')
      ? 2
      : 0;
  const lateStrain = world.minutes >= 1320 ? 3 : 0; // After 22:00 like Harvest Moon!

  if (player.energy >= cost) {
    player.energy -= cost;
    if (weatherStrain + lateStrain > 0) {
      player.fatigue = Math.min(99, curF + weatherStrain + lateStrain);
    }
    return { ok: true };
  }
  // Overwork mode (Harvest Moon Fatigue layer!) — allows finishing chores with rising Fatigue!
  const deficit = cost - player.energy;
  player.energy = 0;
  const fAdd = Math.max(10, deficit * 7 + weatherStrain + lateStrain);
  player.fatigue = Math.min(100, curF + fAdd);
  if (player.fatigue >= 100) {
    return {
      ok: true,
      fatigueWarn: '🥶 Kelelahan memuncak! Segera makan bekal atau berendam di Onsen!',
    };
  }
  if (player.fatigue >= 70) {
    return { ok: true, fatigueWarn: `😓 Wajah pucat! Kelelahan ${player.fatigue}% — makan / ke Onsen ya!` };
  }
  return { ok: true, fatigueWarn: `💦 Energi habis — kerja paksa (Kelelahan ${player.fatigue}%)` };
}

export function boilSpaEggAtOnsen(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (countItem(player, 'egg') <= 0) {
    return { ok: false, message: 'Bawa minimal 1 Telur Segar untuk direbus di Kolam Onsen! 🥚', sfx: 'ui_no' };
  }
  removeItemById(player, 'egg', 1);
  if (!addItem(player, 'spa_egg', 1)) {
    addItem(player, 'egg', 1);
    return { ok: false, message: 'Tas penuh! Kosongkan 1 slot dulu.', sfx: 'ui_no' };
  }
  addMemory(world, 'first_spa_egg', '♨️', 'Membuat Telur Rebus Onsen (Rahasia Klasik Harvest Moon!)');
  return {
    ok: true,
    message: '♨️🥚 Berhasil merebus 1× Telur Rebus Onsen (+60⚡, +40❤️, hapus kelelahan)!',
    sfx: 'water',
    effect: { kind: 'steam', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE), text: '🥚♨️' },
    worldChanged: true,
  };
}

// ---------- 📺 Interactive House TV (Cooking Show & TV Shopping!) ----------
export function watchTvCookingShow(world: WorldState, playerId: string, recipeId: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  const ep = TV_COOKING_SHOWS.find((e) => e.recipeId === recipeId);
  if (!ep) return { ok: false };
  const already = world.tvUnlockedRecipes.includes(recipeId);
  if (!already) {
    world.tvUnlockedRecipes.push(recipeId);
    addMemory(world, `tv_recipe_${recipeId}`, '📺', `Belajar Resep TV: ${ep.title}`);
  }
  return {
    ok: true,
    message: already ? `📺 Menonton ulang ${ep.title}!` : `📺✨ ${ep.tip}`,
    sfx: already ? 'ui_ok' : 'harvest',
    worldChanged: !already,
  };
}

export function buyTvShopItem(world: WorldState, playerId: string, tvItemId: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  const def = TV_SHOP_CATALOG.find((i) => i.id === tvItemId);
  if (!def) return { ok: false };
  if (world.tvOwnedItems.includes(tvItemId)) {
    return { ok: false, message: `${def.name} sudah kamu miliki! ✨`, sfx: 'ui_no' };
  }
  if (world.tvPendingOrders.some((o) => o.itemId === tvItemId)) {
    return { ok: false, message: `${def.name} sedang dalam perjalanan kurir besok pagi! 📬`, sfx: 'ui_no' };
  }
  if (world.gold < def.price) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${def.price}g.`, sfx: 'ui_no' };
  }
  world.gold -= def.price;
  world.tvPendingOrders.push({ itemId: def.id, name: def.name, arriveDay: world.day + 1 });
  addMemory(world, 'first_tv_shop', '📺', `Belanja Pertama di TV Shopping: ${def.name}`);
  return {
    ok: true,
    message: `📺✅ Memesan ${def.name} (-${def.price}g)! Akan diantar kurir desa BESOK PAGI! 📬✨`,
    sfx: 'coin',
    worldChanged: true,
  };
}

// ---------- 🧚 Harvest Sprites (Kurcaci Kebun AI Helpers!) ----------
export function getSpriteHearts(world: WorldState, spriteId: SpriteId): number {
  const sp = world.sprites?.[spriteId];
  if (!sp) return 0;
  return Math.min(6, Math.floor((sp.points || 0) / 50));
}

export function giftHarvestSprite(world: WorldState, playerId: string, spriteId: SpriteId, slotIndex: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  const sp = world.sprites?.[spriteId];
  const def = HARVEST_SPRITE_BY_ID[spriteId];
  if (!player || !sp || !def) return { ok: false };
  if (sp.giftedToday) {
    return { ok: false, message: `${def.name} sudah menerima hadiah hari ini! Besok lagi ya ✨`, sfx: 'ui_no' };
  }
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const item = ITEM_BY_ID[slot.itemId];
  if (!item || item.category === 'tool' || item.category === 'weapon') {
    return { ok: false, message: 'Pilih hasil panen, madu, makanan, atau bunga untuk diberikan ke Kurcaci!', sfx: 'ui_no' };
  }
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  const loved = def.loves.includes(item.id);
  const pts = loved ? 55 : 28;
  sp.points = Math.min(300, sp.points + pts);
  sp.giftedToday = true;
  const hearts = getSpriteHearts(world, spriteId);
  let pbNote = '';
  if (hearts >= 3 && grantPowerBerry(world, 'pb_sprites')) {
    pbNote = ' + 🍓 POWER BERRY Kurcaci (+15 Max⚡)!';
  }
  addMemory(world, 'first_sprite_friend', '🧚', `Berteman dengan ${def.name}`);
  return {
    ok: true,
    message: `${loved ? '💖 Wah favoritnya! ' : '✨ '}${def.name} senang menerima ${item.name}! (${hearts}/6 ❤️)${pbNote}`,
    sfx: loved ? 'catch' : 'emote',
    worldChanged: true,
  };
}

export function hireHarvestSprite(world: WorldState, playerId: string, spriteId: SpriteId, days: 3 | 7): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  const sp = world.sprites?.[spriteId];
  const def = HARVEST_SPRITE_BY_ID[spriteId];
  if (!sp || !def) return { ok: false };
  const hearts = getSpriteHearts(world, spriteId);
  if (hearts < 1) {
    return {
      ok: false,
      message: `Beri hadiah dulu hingga minimal 1❤️ agar ${def.name} mau membantu di kebun! (Sekarang ${sp.points}/50 poin)`,
      sfx: 'ui_no',
    };
  }
  sp.contractDays = Math.min(7, Math.max(sp.contractDays, days));
  addMemory(world, 'first_sprite_hire', '🧚', `Mengajak ${def.name} Membantu Kebun!`);
  return {
    ok: true,
    message: `🧚✨ ${def.name} siap ${def.jobLabel} di Kebun Kita selama ${sp.contractDays} hari ke depan!`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

function runHarvestSpritesMorningWork(world: WorldState): string {
  if (!world.sprites) return '';
  const actions: string[] = [];

  // Biru (Aqua): Waters Farm crops automatically!
  const biru = world.sprites.biru;
  if (biru) {
    biru.giftedToday = false;
    if (biru.contractDays > 0) {
      biru.contractDays -= 1;
      const cap = 8 + biru.skillLevel * 8;
      let watered = 0;
      for (const plot of Object.values(world.plots)) {
        if (watered >= cap) break;
        if (plot.tilled && !plot.watered) {
          plot.watered = true;
          watered++;
        }
      }
      biru.skillXp += Math.max(10, watered * 3);
      biru.skillLevel = Math.min(5, 1 + Math.floor(biru.skillXp / 60));
      if (watered > 0) actions.push(`💧 Biru menyiram ${watered} petak`);
      else actions.push('💧 Biru berjaga di kebun');
    }
  }

  // Hijau (Rimbo): Harvests ripe Farm crops straight into Shipping Bin!
  const hijau = world.sprites.hijau;
  if (hijau) {
    hijau.giftedToday = false;
    if (hijau.contractDays > 0) {
      hijau.contractDays -= 1;
      const cap = 6 + hijau.skillLevel * 6;
      let harvested = 0;
      for (const plot of Object.values(world.plots)) {
        if (harvested >= cap) break;
        if (plot.cropId && plot.ripe) {
          const cDef = CROP_BY_ID[plot.cropId];
          if (!cDef) continue;
          const q: ItemQuality = hijau.skillLevel >= 4 ? 2 : hijau.skillLevel >= 2 ? 1 : 0;
          const sKey = q > 0 ? `${cDef.cropItemId}@q${q}` : cDef.cropItemId;
          world.shippingBin[sKey] = (world.shippingBin[sKey] || 0) + 1;
          world.totalHarvested = (world.totalHarvested || 0) + 1;
          if (cDef.regrowDays > 0) {
            plot.ripe = false;
            plot.daysGrown = Math.max(0, cDef.growDays - cDef.regrowDays);
            plot.stage = 2;
          } else {
            delete plot.cropId;
            plot.daysGrown = 0;
            plot.stage = 0;
            plot.ripe = false;
          }
          harvested++;
        }
      }
      hijau.skillXp += Math.max(10, harvested * 4);
      hijau.skillLevel = Math.min(5, 1 + Math.floor(hijau.skillXp / 60));
      if (harvested > 0) actions.push(`🌾 Hijau memanen ${harvested} tanaman ke Kotak Kirim`);
    }
  }

  // Merah (Bara): Feeds, brushes, and collects ripe products from Farm Animals into Shipping Bin!
  const merah = world.sprites.merah;
  if (merah) {
    merah.giftedToday = false;
    if (merah.contractDays > 0) {
      merah.contractDays -= 1;
      let tended = 0;
      let shippedProd = 0;
      for (const ani of world.animals) {
        ani.fedToday = true;
        ani.brushedToday = true;
        ani.pettedToday = true;
        ani.hearts = Math.min(5, ani.hearts + 1);
        tended++;
        if (ani.productReady && ani.isAdult !== false) {
          const def = ANIMAL_BY_KIND[ani.kind];
          if (def) {
            const q: ItemQuality = ani.isChampion ? 2 : merah.skillLevel >= 3 ? 1 : 0;
            const sKey = q > 0 ? `${def.productId}@q${q}` : def.productId;
            world.shippingBin[sKey] = (world.shippingBin[sKey] || 0) + 1;
            ani.productReady = false;
            if (ani.kind === 'sheep') ani.woolCooldown = 2;
            shippedProd++;
          }
        }
      }
      merah.skillXp += Math.max(10, tended * 6);
      merah.skillLevel = Math.min(5, 1 + Math.floor(merah.skillXp / 60));
      if (tended > 0) actions.push(`🐄 Merah merawat ${tended} ternak${shippedProd > 0 ? ` (+${shippedProd} kirim)` : ''}`);
    }
  }

  return actions.length ? `🧚 Kurcaci Kebun: ${actions.join(', ')}!` : '';
}

// ---------- ✨ Harvest Goddess Pond Offerings ----------
export function offerToHarvestGoddess(world: WorldState, playerId: string, slotIndex: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.goddessOfferedToday) {
    return { ok: false, message: '✨ Dewi Panen sudah menerima persembahanmu hari ini! Datang lagi besok ya~', sfx: 'ui_no' };
  }
  const slot = player.inventory[slotIndex];
  if (!slot) return { ok: false };
  const def = ITEM_BY_ID[slot.itemId];
  if (!def || !['crop', 'food', 'fish', 'resource'].includes(def.category) || def.sellPrice <= 0) {
    return { ok: false, message: 'Persembahkan hasil panen, bunga, madu, atau ikan segar ke Dewi Panen! ✨', sfx: 'ui_no' };
  }
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  world.goddessOfferedToday = true;
  world.goddessOfferings = (world.goddessOfferings || 0) + 1;

  // Heal full stamina & fatigue on every offering!
  player.energy = player.maxEnergy;
  player.fatigue = 0;
  addMemory(world, 'first_goddess', '✨', 'Bertemu Dewi Panen di Mata Air Desa!');

  if (world.goddessOfferings === 3 && grantPowerBerry(world, 'pb_goddess')) {
    return {
      ok: true,
      message: '✨🧚‍♀️ Ta-daaa~! Dewi Panen menghadiahkan 🍓 POWER BERRY Dewi Panen (+15 Max⚡ permanen) atas 3× persembahanmu!',
      sfx: 'catch',
      effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE), text: '🍓 Dewi Panen!' },
      worldChanged: true,
    };
  }
  if (world.goddessOfferings === 5 && !world.story.foundLanternCrystal) {
    world.story.foundLanternCrystal = true;
    addItem(player, 'lantern_crystal', 1);
    return {
      ok: true,
      message: '✨🧚‍♀️ Dewi Panen terharu oleh ketulusanmu & memunculkan 💎 KRISTAL LENTERA PURBA dari mata air!',
      sfx: 'catch',
      worldChanged: true,
    };
  }
  const bonusSeed = world.season === 'Musim Panas' ? 'seed_semangka' : world.season === 'Musim Gugur' ? 'seed_labu' : 'seed_stroberi';
  if (world.goddessOfferings % 2 === 0) {
    addItem(player, bonusSeed, 2);
  }
  return {
    ok: true,
    message: `✨ Dewi Panen tersenyum menerima ${def.name} (Total ${world.goddessOfferings}×)! Energi pulih penuh & kelelahan hilang${world.goddessOfferings % 2 === 0 ? ` + 2× ${ITEM_BY_ID[bonusSeed]?.name}` : ''}!`,
    sfx: 'harvest',
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE), text: '✨ Berkah!' },
    worldChanged: true,
  };
}

// ---------- 🐎 Horse & Harvest Moon Livestock Husbandry (Brush, Feed, Graze Bell, Incubator, Chicken Sumo) ----------
export function adoptHorse(world: WorldState, playerId: string, rawName: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  if (world.horse.owned) {
    world.horse.name = rawName.trim().slice(0, 14) || world.horse.name;
    return { ok: true, message: `🐎 Nama kuda diubah menjadi "${world.horse.name}"!`, sfx: 'emote', worldChanged: true };
  }
  if (world.gold < HORSE_ADOPT_COST) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${HORSE_ADOPT_COST}g untuk mengadopsi Anak Kuda.`, sfx: 'ui_no' };
  }
  world.gold -= HORSE_ADOPT_COST;
  world.horse = {
    owned: true,
    name: rawName.trim().slice(0, 14) || 'Bayu',
    hearts: 1,
    daysOld: 0,
    isAdult: false,
    brushedToday: false,
    tx: 19,
    ty: 7,
    map: 'farm',
  };
  addMemory(world, 'adopt_horse', '🐎', `Mengadopsi Anak Kuda Bernama ${world.horse.name}!`);
  return {
    ok: true,
    message: `🐎 Selamat! Anak Kuda "${world.horse.name}" tiba di Kebun! Sikat setiap hari — tumbuh dewasa dalam 3 hari (atau sikat 3×)!`,
    sfx: 'harvest',
    effect: { kind: 'heart', map: 'farm', tx: 19, ty: 7, text: '🐎💕' },
    worldChanged: true,
  };
}

export function brushHorse(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId] || !world.horse?.owned) return { ok: false, message: 'Kamu belum memiliki Kuda.', sfx: 'ui_no' };
  if (world.horse.brushedToday) {
    return {
      ok: true,
      message: `🐎 ${world.horse.name} sudah disikat hari ini & bulunya berkilau! (${world.horse.hearts}/5 ❤️${world.horse.isAdult ? ' · Dewasa' : ` · ${Math.max(1, 3 - world.horse.daysOld)}h lagi dewasa`})`,
      sfx: 'emote',
    };
  }
  world.horse.brushedToday = true;
  const heartGain = world.tvOwnedItems?.includes('tv_brush') ? 2 : 1;
  world.horse.hearts = Math.min(5, world.horse.hearts + heartGain);
  // Brushing also helps pony mature faster!
  if (!world.horse.isAdult && world.horse.hearts >= 4) {
    world.horse.isAdult = true;
    addMemory(world, 'horse_adult', '🐎', `${world.horse.name} Tumbuh Menjadi Kuda Dewasa!`);
    return {
      ok: true,
      message: `🐎✨ ${world.horse.name} tumbuh menjadi KUDA DEWASA karena perawatan penuh kasih! Sekarang kamu bisa menungganginya (+60% kecepatan)!`,
      sfx: 'catch',
      effect: { kind: 'sparkle', map: 'farm', tx: world.horse.tx, ty: world.horse.ty, text: '🐎 Dewasa!' },
      worldChanged: true,
    };
  }
  return {
    ok: true,
    message: `🧴 Menyikat ${world.horse.name}! Bulunya berkilau bersih (+${heartGain}❤️ → ${world.horse.hearts}/5 ❤️)`,
    sfx: 'emote',
    effect: { kind: 'sparkle', map: 'farm', tx: world.horse.tx, ty: world.horse.ty, text: '✨🐎' },
    worldChanged: true,
  };
}

export function toggleRideHorse(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || !world.horse?.owned) return { ok: false, message: 'Adopsi Kuda dulu di Kandang Ternak! 🐎', sfx: 'ui_no' };
  if (!world.horse.isAdult) {
    return {
      ok: false,
      message: `🐎 ${world.horse.name} masih Anak Kuda (${world.horse.daysOld}/3 hari). Sikat tiap hari hingga dewasa atau 4❤️!`,
      sfx: 'ui_no',
    };
  }
  if (player.map === 'house' || player.map === 'mine' || player.map === 'greenhouse') {
    player.ridingHorse = false;
    return { ok: false, message: 'Kuda hanya bisa ditunggangi di luar ruangan! 🐎', sfx: 'ui_no' };
  }
  player.ridingHorse = !player.ridingHorse;
  if (!player.ridingHorse) {
    world.horse.map = player.map;
    world.horse.tx = Math.floor(player.x / TILE_SIZE);
    world.horse.ty = Math.floor(player.y / TILE_SIZE);
  }
  return {
    ok: true,
    message: player.ridingHorse
      ? `🐎 Menaiki ${world.horse.name}! Kecepatan lari +60% di seluruh alam terbuka! 💨`
      : `🐎 Turun dari ${world.horse.name}.`,
    sfx: 'emote',
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE) },
    worldChanged: true,
  };
}

export function whistleHorse(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player || !world.horse?.owned) return { ok: false, message: 'Kamu belum memiliki Kuda.', sfx: 'ui_no' };
  if (player.map === 'house' || player.map === 'mine' || player.map === 'greenhouse') {
    return { ok: false, message: 'Peluit Kuda hanya bisa dipakai di luar ruangan!', sfx: 'ui_no' };
  }
  world.horse.map = player.map;
  world.horse.tx = Math.floor(player.x / TILE_SIZE);
  world.horse.ty = Math.floor(player.y / TILE_SIZE);
  if (world.horse.isAdult) player.ridingHorse = true;
  return {
    ok: true,
    message: world.horse.isAdult
      ? `🎵 *Fiuuuuit!* ${world.horse.name} berlari menghampirimu & langsung siap ditunggangi! 🐎💨`
      : `🎵 *Fiuuuuit!* Anak kuda ${world.horse.name} berlari ceria menghampirimu! 🐎`,
    sfx: 'emote',
    worldChanged: true,
  };
}

export function brushAnimal(world: WorldState, playerId: string, animalId: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  const ani = world.animals.find((a) => a.id === animalId);
  if (!ani) return { ok: false };
  if (ani.brushedToday) {
    return { ok: true, message: `🧴 ${ani.name} sudah disikat hari ini & tampak kinclong! ✨`, sfx: 'emote' };
  }
  ani.brushedToday = true;
  const gain = world.tvOwnedItems?.includes('tv_brush') ? 2 : 1;
  ani.hearts = Math.min(5, ani.hearts + gain);
  if (ani.hearts >= 5) ani.isChampion = true;
  return {
    ok: true,
    message: `🧴 Menyikat ${ani.name}! (+${gain}❤️ → ${ani.hearts}/5 ❤️${ani.isChampion ? ' 🏆 Juara!' : ''})`,
    sfx: 'emote',
    effect: { kind: 'sparkle', map: 'farm', tx: ani.tx, ty: ani.ty, text: '✨🧴' },
    worldChanged: true,
  };
}

export function feedAllAnimals(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const hungry = world.animals.filter((a) => !a.fedToday && !a.grazingOutside);
  if (hungry.length === 0) {
    return { ok: true, message: '🌾 Semua hewan ternak sudah kenyang hari ini!', sfx: 'ui_ok' };
  }
  let usedFodder = 0;
  let paidGold = 0;
  for (const ani of hungry) {
    if (countItem(player, 'fodder') > 0) {
      removeItemById(player, 'fodder', 1);
      usedFodder++;
    } else if (world.gold >= 10) {
      world.gold -= 10;
      paidGold += 10;
    } else {
      break;
    }
    ani.fedToday = true;
  }
  const fedNow = usedFodder + Math.floor(paidGold / 10);
  if (fedNow === 0) {
    return { ok: false, message: 'Butuh Pakan Jerami (sabit rumput) atau 10g per ekor!', sfx: 'ui_no' };
  }
  return {
    ok: true,
    message: `🌾 Memberi makan ${fedNow} ternak! (${usedFodder > 0 ? `${usedFodder} Jerami` : ''}${usedFodder > 0 && paidGold > 0 ? ' + ' : ''}${paidGold > 0 ? `${paidGold}g` : ''})`,
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function toggleGrazeBell(world: WorldState, playerId: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  if (world.animals.length === 0) {
    return { ok: false, message: 'Kamu belum punya ternak untuk digembalakan!', sfx: 'ui_no' };
  }
  const anyOutside = world.animals.some((a) => a.grazingOutside);
  if (!anyOutside && world.weather !== 'cerah') {
    return { ok: false, message: '🌧️ Cuaca sedang tidak cerah! Sebaiknya ternak tetap di dalam kandang agar tidak sakit.', sfx: 'ui_no' };
  }
  const nextOutside = !anyOutside;
  const hasTvBell = world.tvOwnedItems?.includes('tv_bell');
  for (const ani of world.animals) {
    ani.grazingOutside = nextOutside;
    if (nextOutside) {
      ani.fedToday = true;
      if (hasTvBell && !ani.pettedToday) {
        ani.hearts = Math.min(5, ani.hearts + 1);
      }
    }
  }
  return {
    ok: true,
    message: nextOutside
      ? `🔔 *Ting-ting!* ${world.animals.length} ternak keluar merumput ceria & makan rumput alami gratis!${hasTvBell ? ' (+❤️ Lonceng Emas!)' : ''}`
      : `🔔 *Ting-ting!* Memanggil seluruh ternak kembali beristirahat ke dalam kandang.`,
    sfx: 'emote',
    worldChanged: true,
  };
}

export function startIncubator(world: WorldState, playerId: string, rawName?: string): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  if (world.incubator.active) {
    return { ok: false, message: `🥚 Inkubator sedang mengerami telur (${world.incubator.daysLeft} hari lagi menetas)!`, sfx: 'ui_no' };
  }
  if (world.animals.length >= MAX_ANIMALS) {
    return { ok: false, message: `Kandang sudah penuh (${MAX_ANIMALS}/${MAX_ANIMALS} hewan)!`, sfx: 'ui_no' };
  }
  if (countItem(player, 'egg') <= 0) {
    return { ok: false, message: 'Butuh 1× Telur Segar di tasmu untuk dimasukkan ke Inkubator! 🥚', sfx: 'ui_no' };
  }
  removeItemById(player, 'egg', 1);
  world.incubator = {
    active: true,
    daysLeft: 2,
    chickName: (rawName || '').trim().slice(0, 14) || undefined,
  };
  return {
    ok: true,
    message: '🥚✨ Telur dimasukkan ke Inkubator Kandang! Anak ayam akan menetas gratis dalam 2 hari! 🐣',
    sfx: 'harvest',
    worldChanged: true,
  };
}

export function winChickenSumo(world: WorldState, playerId: string, animalId?: string): ActionResult {
  migrateWorldState(world);
  if (!world.players[playerId]) return { ok: false };
  const chicken =
    (animalId ? world.animals.find((a) => a.id === animalId && a.kind === 'chicken') : null) ||
    world.animals.find((a) => a.kind === 'chicken');
  world.chickenSumoWon = true;
  world.gold += 300;
  let champTxt = '';
  if (chicken) {
    chicken.isChampion = true;
    chicken.hearts = 5;
    champTxt = ` ${chicken.name} kini menjadi 🏆 AYAM JUARA (rutin bertelur 🌟 Emas!)`;
  }
  let pbNote = '';
  if (grantPowerBerry(world, 'pb_festival')) {
    pbNote = ' + 🍓 POWER BERRY Juara (+15 Max⚡)!';
  }
  addMemory(world, 'chicken_sumo_win', '🐓', 'Menjuarai Festival Adu Ayam (Chicken Sumo) Desa!');
  return {
    ok: true,
    message: `🐓🏆 JUARA ADU AYAM DESA! (+300g)${champTxt}${pbNote}`,
    sfx: 'catch',
    worldChanged: true,
  };
}

// ---------- 📖 Main Storyline Engine (Prolog + 5 Chapters + Epilogue + 0-100% Farm Rating) ----------
export function recordMapVisit(world: WorldState, mapId: MapId): boolean {
  migrateWorldState(world);
  let changed = false;
  if (mapId === 'forest' && !world.story.visitedForest) {
    world.story.visitedForest = true;
    changed = true;
  }
  if (mapId === 'island' && !world.story.visitedIsland) {
    world.story.visitedIsland = true;
    changed = true;
  }
  return changed;
}

export interface StoryObjectiveItem {
  label: string;
  done: boolean;
  progressText: string;
}

export interface StoryChapterStatus {
  chapter: number;
  title: string;
  subtitle: string;
  cutsceneId: string;
  objectives: StoryObjectiveItem[];
  readyToClaim: boolean;
  epilogueUnlocked: boolean;
}

export function evaluateStoryChapterStatus(world: WorldState): StoryChapterStatus {
  migrateWorldState(world);
  const ch = Math.min(5, Math.max(1, world.story.chapter || 1));
  const meta = STORY_CHAPTERS.find((c) => c.chapter === ch) || STORY_CHAPTERS[0];

  if (world.story.epilogueUnlocked) {
    return {
      chapter: 5,
      title: '✨ Epilog: Era Keemasan Our Village',
      subtitle: 'Mercusuar Pulau Kenangan menyala abadi menerangi desa!',
      cutsceneId: 'story_ch5',
      objectives: [
        { label: 'Semua 4 Cahaya Desa menyala & Mercusuar bersinar', done: true, progressText: '4/4 ✨' },
        { label: 'Mode Bebas: Kumpulkan 10 Power Berry & Rapor Desa 100%', done: world.powerBerries.length >= 10, progressText: `${world.powerBerries.length}/10 🍓` },
      ],
      readyToClaim: false,
      epilogueUnlocked: true,
    };
  }

  let objectives: StoryObjectiveItem[] = [];
  if (ch === 1) {
    const metCount = (world.metNpcIds || []).length;
    const harv = world.totalHarvested || 0;
    const ship = (world.totalShipped || 0) + Object.values(world.shippingBin || {}).reduce((a, b) => a + b, 0);
    objectives = [
      { label: 'Sapa minimal 3 Warga Desa', done: metCount >= 3, progressText: `${Math.min(3, metCount)}/3` },
      { label: 'Petik minimal 1 hasil panen kebun', done: harv >= 1, progressText: `${Math.min(1, harv)}/1` },
      { label: 'Kirim minimal 1 barang di Kotak Kirim', done: ship >= 1, progressText: `${Math.min(1, ship)}/1` },
    ];
  } else if (ch === 2) {
    const bundlesDone = COMMUNITY_BUNDLES.filter((b) => (world.bundles?.[b.id]?.length || 0) >= b.slots.length).length;
    const closeFriends =
      VILLAGERS.filter((v) => getNpcHearts(world, v.id) >= 2).length +
      HARVEST_SPRITES.filter((s) => getSpriteHearts(world, s.id) >= 2).length;
    const animalOrHorse = world.animals.length + (world.horse?.owned ? 1 : 0);
    objectives = [
      { label: 'Tuntaskan minimal 1 Bundel Balai Desa', done: bundlesDone >= 1, progressText: `${Math.min(1, bundlesDone)}/1` },
      { label: 'Capai ≥2❤️ dengan 2 Warga / Kurcaci', done: closeFriends >= 2, progressText: `${Math.min(2, closeFriends)}/2` },
      { label: 'Pelihara minimal 1 Hewan Ternak atau Kuda', done: animalOrHorse >= 1, progressText: `${Math.min(1, animalOrHorse)}/1` },
    ];
  } else if (ch === 3) {
    const visitedForest = Boolean(world.story.visitedForest || world.forestUnlocked);
    const mine5 = (world.maxMineFloorUnlocked || 1) >= 5;
    const hasCrystal = Boolean(world.story.foundLanternCrystal || (world.bossDefeatedFloors || []).length > 0);
    objectives = [
      { label: 'Buka & kunjungi Hutan Rahasia / Onsen', done: visitedForest, progressText: visitedForest ? '✓' : '0/1' },
      { label: 'Capai Gua Tambang Lantai 5 atau lebih', done: mine5, progressText: `Lt.${world.maxMineFloorUnlocked}/5` },
      { label: 'Dapatkan 💎 Kristal Lentera (Kalahkan Boss Gua / 5× Dewi Panen)', done: hasCrystal, progressText: hasCrystal ? '✓' : '0/1' },
    ];
  } else if (ch === 4) {
    const boat = Boolean(world.boatRepaired);
    const island = Boolean(world.story.visitedIsland);
    const lh = Boolean(world.story.visitedLighthouse || world.sunsetLighthouseDoneDay);
    objectives = [
      { label: 'Perbaiki Perahu Tua di Pantai Selatan', done: boat, progressText: boat ? '✓' : '0/1' },
      { label: 'Berlayar ke Pulau Kenangan', done: island, progressText: island ? '✓' : '0/1' },
      { label: 'Kunjungi Mercusuar Sunset untuk Surat Kakek', done: lh, progressText: lh ? '✓' : '0/1' },
    ];
  } else {
    const all4 = world.story.lightsLit.length >= 4;
    objectives = [
      { label: '4 Cahaya Desa telah menyatu', done: all4, progressText: `${world.story.lightsLit.length}/4 ✨` },
      { label: 'Nyalakan Puncak Mercusuar Pulau Kenangan (E di Mercusuar / Tombol Finale)', done: world.story.epilogueUnlocked, progressText: 'Siap!' },
    ];
  }

  const readyToClaim =
    ch === 5
      ? world.story.lightsLit.length >= 4 && !world.story.epilogueUnlocked
      : objectives.every((o) => o.done) && !world.story.completedChapters.includes(ch);

  return {
    chapter: ch,
    title: meta.title,
    subtitle: meta.subtitle,
    cutsceneId: meta.cutsceneId,
    objectives,
    readyToClaim,
    epilogueUnlocked: false,
  };
}

export function completeStoryChapter(world: WorldState, playerId: string, chapter: number): ActionResult {
  migrateWorldState(world);
  const player = world.players[playerId];
  if (!player) return { ok: false };
  const status = evaluateStoryChapterStatus(world);
  if (world.story.completedChapters.includes(chapter)) {
    return { ok: true, openStoryCutscene: `story_ch${chapter}`, sfx: 'ui_ok' };
  }
  if (status.chapter !== chapter || !status.readyToClaim) {
    return { ok: false, message: 'Selesaikan semua langkah Bab cerita ini terlebih dahulu! 📖', sfx: 'ui_no' };
  }

  world.story.completedChapters.push(chapter);
  let msg = '';
  if (chapter === 1) {
    world.gold += 150;
    addItem(player, 'seed_stroberi', 3);
    grantPowerBerry(world, 'pb_story_ch1');
    world.story.chapter = 2;
    addMemory(world, 'story_ch1', '🌱', 'Bab 1 Selesai: Menemukan Catatan Harian Kakek #1!');
    msg = '📖 Bab 1 Tuntas! +🍓 Power Berry Warisan, 3× Benih Stroberi, & +150g!';
  } else if (chapter === 2) {
    world.gold += 400;
    addItem(player, 'fertilizer', 3);
    if (!world.story.lightsLit.includes('farm')) world.story.lightsLit.push('farm');
    world.story.chapter = 3;
    addMemory(world, 'story_ch2', '🏛️', 'Bab 2 Selesai: 🌱 Cahaya Kebun Menyala!');
    msg = '📖 Bab 2 Tuntas! ✨ Cahaya Kebun menyala (+400g & 3× Pupuk Subur)!';
  } else if (chapter === 3) {
    addItem(player, 'bar_gold', 2);
    grantPowerBerry(world, 'pb_story_ch3');
    if (!world.story.lightsLit.includes('nature')) world.story.lightsLit.push('nature');
    if (!world.story.lightsLit.includes('fire')) world.story.lightsLit.push('fire');
    world.story.chapter = 4;
    addMemory(world, 'story_ch3', '🔥', 'Bab 3 Selesai: 🌲 Cahaya Alam & 🔥 Cahaya Api Menyala!');
    msg = '📖 Bab 3 Tuntas! ✨ Cahaya Alam & Api menyala (+🍓 Power Berry & 2× Batang Emas)!';
  } else if (chapter === 4) {
    world.gold += 500;
    if (!world.story.lightsLit.includes('sea')) world.story.lightsLit.push('sea');
    world.story.chapter = 5;
    addMemory(world, 'story_ch4', '⛵', 'Bab 4 Selesai: Membaca Surat Terakhir Kakek & ⛵ Cahaya Laut!');
    msg = '📖 Bab 4 Tuntas! ✨ Semua 4 Cahaya menyala (+500g)! Siap untuk Bab 5 Malam Lentera!';
  } else if (chapter === 5) {
    world.gold += 1000;
    addItem(player, 'furn_grandpa_statue', 1);
    world.story.epilogueUnlocked = true;
    world.story.chapter = 6;
    for (const v of VILLAGERS) {
      addFriendshipPoints(world, v.id, 60);
    }
    addMemory(world, 'story_finale', '🎆', 'Menyalakan Mercusuar Pulau Kenangan — Epilog Our Village!');
    msg = '🎆✨ SELAMAT! Mercusuar Pulau Kenangan bersinar abadi! (+🏆 Patung Lentera Kakek & +1000g)';
  }

  return {
    ok: true,
    message: msg,
    sfx: 'catch',
    openStoryCutscene: `story_ch${chapter}`,
    effect: { kind: 'sparkle', map: player.map, tx: Math.floor(player.x / TILE_SIZE), ty: Math.floor(player.y / TILE_SIZE), text: `📖 Bab ${chapter}!` },
    worldChanged: true,
  };
}

export function markStoryCutsceneSeen(world: WorldState, cutsceneId: string, choiceNote?: string): boolean {
  migrateWorldState(world);
  if (cutsceneId === 'story_prolog') world.story.prologSeen = true;
  if (!world.story.seenCutscenes.includes(cutsceneId)) {
    world.story.seenCutscenes.push(cutsceneId);
  }
  if (choiceNote && !world.story.choiceNotes.includes(choiceNote)) {
    world.story.choiceNotes.push(choiceNote);
  }
  return true;
}

export interface FarmRatingReport {
  totalPct: number;
  rankTitle: string;
  categories: { label: string; score: number; max: number; detail: string }[];
}

export function computeFarmRating(world: WorldState): FarmRatingReport {
  migrateWorldState(world);
  const firstPlayer = Object.values(world.players || {})[0];

  const storyScore = Math.min(20, world.story.completedChapters.length * 4);
  const farmScore = Math.min(15, Math.round(Math.min(1, (world.totalHarvested || 0) / 35) * 10) + Math.min(5, Object.keys(world.fruitTrees || {}).length * 2));
  const ranchScore = Math.min(
    15,
    Math.min(8, world.animals.length * 2) + (world.horse?.owned ? 4 : 0) + (world.chickenSumoWon ? 3 : 0)
  );
  const totalHearts =
    VILLAGERS.reduce((acc, v) => acc + getNpcHearts(world, v.id), 0) +
    HARVEST_SPRITES.reduce((acc, s) => acc + getSpriteHearts(world, s.id), 0);
  const socialScore = Math.min(15, Math.round((totalHearts / 36) * 15));
  const bundlesDone = COMMUNITY_BUNDLES.filter((b) => (world.bundles?.[b.id]?.length || 0) >= b.slots.length).length;
  const villageScore = Math.min(15, bundlesDone * 2 + Math.min(7, Math.round(((world.museumDonated || []).length / 16) * 7)));
  const maxToolLv = firstPlayer
    ? Math.max(...Object.values(firstPlayer.toolLevels || { hoe: 0 }))
    : 0;
  const gearScore = Math.min(10, Math.min(6, Math.round((world.powerBerries.length / 10) * 6)) + Math.min(4, maxToolLv));
  const homeScore = Math.min(
    10,
    (world.houseLevel - 1) * 3 + (world.couple.married ? 3 : 0) + (world.tvOwnedItems.length >= 2 ? 1 : 0)
  );

  const totalPct = Math.min(100, storyScore + farmScore + ranchScore + socialScore + villageScore + gearScore + homeScore);
  const rankTitle =
    totalPct >= 90
      ? '👑 Legenda Abadi Our Village'
      : totalPct >= 70
        ? '🌟 Pahlawan Kebun & Desa'
        : totalPct >= 45
          ? '🌾 Penjaga Warisan Kakek'
          : totalPct >= 20
            ? '🌱 Petani Harapan Baru'
            : '🐾 Pendatang Baru Kebun Senja';

  return {
    totalPct,
    rankTitle,
    categories: [
      { label: '📖 Kisah Desa (5 Bab)', score: storyScore, max: 20, detail: `${world.story.completedChapters.length}/5 Bab` },
      { label: '🌾 Pertanian & Pohon Buah', score: farmScore, max: 15, detail: `${world.totalHarvested} panen` },
      { label: '🐎 Peternakan & Kuda', score: ranchScore, max: 15, detail: `${world.animals.length} ternak${world.horse?.owned ? ' + Kuda' : ''}` },
      { label: '💖 Warga & Kurcaci Kebun', score: socialScore, max: 15, detail: `${totalHearts} total ❤️` },
      { label: '🏛️ Balai Desa & Museum', score: villageScore, max: 15, detail: `${bundlesDone}/4 Bundel · ${world.museumDonated.length}/16 Museum` },
      { label: '🍓 Power Berry & Alat', score: gearScore, max: 10, detail: `${world.powerBerries.length}/10 Berry · Alat Lv.${maxToolLv}` },
      { label: '🏡 Rumah & Romansa', score: homeScore, max: 10, detail: `Rumah Lv.${world.houseLevel}${world.couple.married ? ' · Menikah' : ''}` },
    ],
  };
}

