import {
  ANIMAL_BY_KIND,
  ARTISAN_RECIPES,
  AVATARS,
  BUNDLE_BY_ID,
  CALENDAR_EVENTS,
  COMMUNITY_BUNDLES,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  CROP_BY_ID,
  FISH_BY_ID,
  FISH_LIST,
  FRUIT_TREES,
  ITEM_BY_ID,
  MONSTER_DEFS,
  PET_CATALOG,
  SEASONS,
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
  InventorySlot,
  ItemQuality,
  MapId,
  MineMonsterState,
  MineNodeState,
  MonsterKind,
  NpcFriendship,
  NpcScheduleStep,
  ObstacleState,
  PetKind,
  PlayerProfile,
  PlotState,
  QuestState,
  RecipeDef,
  SeasonId,
  ShippingEntry,
  SkillId,
  SkillProgress,
  UpgradeableToolId,
  VillagerDef,
  WeatherId,
  WorldState,
} from './types';

export const SAVE_STORAGE_KEY = 'our_village_save_v1';
export const INVENTORY_SIZE = 24;
export const CHEST_SIZE = 18;
export const START_MINUTES = 360; // 06:00
export const PASSOUT_MINUTES = 1560; // 02:00 next day
export const MAX_FRIENDSHIP_POINTS = 500;
export const MAX_ANIMALS = 8;
export const MAX_MINE_FLOOR = 10;
export const HOUSE_UPGRADE_COST = { gold: 800, wood: 25, stone: 15 };
export const FOREST_MANUAL_UNLOCK_COST = 500;
export const WEDDING_RING_PRICE = 1000;
export const WATERING_CAP_BY_LEVEL = [20, 30, 45, 60] as const;
export const SKILL_XP_THRESHOLDS = [0, 80, 200, 380, 620, 950, 1380, 1920, 2600, 3450] as const;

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
  return Math.min(5, Math.floor(pts / 100));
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

export function getArtisanKindForRecipe(recipeId: string): 'furnace' | 'mayo' | 'cheese' | 'jam' {
  if (recipeId.startsWith('smelt_')) return 'furnace';
  if (recipeId.startsWith('make_mayo')) return 'mayo';
  if (recipeId.startsWith('make_cheese')) return 'cheese';
  return 'jam';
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
    (k) => safeFloor >= MONSTER_DEFS[k].minFloor && safeFloor <= MONSTER_DEFS[k].maxFloor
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

  const count = Math.min(spots.length, 2 + Math.floor(safeFloor / 2));
  const list: MineMonsterState[] = [];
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
    hp: 100,
    maxHp: 100,
    waterLevel: 20,
    maxWater: 20,
    selectedSlot: 0,
    inventory: createStarterInventory(),
    toolLevels: createDefaultToolLevels(),
    skills: createDefaultSkills(),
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
    version: 5,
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
    fruitTrees: {},
    obstacles,
    placedObjects: {},
    chests: {},
    animals: [],
    mineFloor: 1,
    maxMineFloorUnlocked: 1,
    mineNodes,
    mineStairKey,
    mineStairRevealed: false,
    mineMonsters,
    mineChestClaimedFloors: [],
    beachForage: generateBeachForage(),
    forestNodes: generateForestNodes(),
    forestForage: generateForestForage(),
    greenhouseUnlocked: false,
    forestUnlocked: false,
    fruitTreesUnlocked: false,
    picnicGazeboUnlocked: false,
    bundles: createInitialBundles(),
    houseLevel: 1,
    houseFurniture: {},
    couple: createInitialCoupleState(),
    shippingBin: {},
    catPettedToday: false,
    friendships: createInitialFriendships(),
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
  if (!world.fruitTrees) world.fruitTrees = {};
  if (!world.placedObjects) world.placedObjects = {};
  if (!world.chests) world.chests = {};
  if (!Array.isArray(world.animals)) world.animals = [];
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
  if (!world.beachForage) world.beachForage = generateBeachForage();
  if (!world.forestNodes) world.forestNodes = generateForestNodes();
  if (!world.forestForage) world.forestForage = generateForestForage();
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
  if (world.houseLevel !== 1 && world.houseLevel !== 2) world.houseLevel = 1;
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
  if (!Array.isArray(world.metNpcIds)) world.metNpcIds = [];
  if (typeof world.completedQuestCount !== 'number') world.completedQuestCount = 0;
  if (typeof world.totalHarvested !== 'number') world.totalHarvested = 0;
  if (typeof world.totalShipped !== 'number') world.totalShipped = 0;
  if (!Array.isArray(world.quests) || world.quests.length === 0) {
    world.quests = generateDailyQuests(world.day || 1, createStarterStoryQuests());
  } else if (!world.quests.some((q) => q.id === 'story_fish_3') && world.totalFishCaught === 0) {
    world.quests.push(createStarterStoryQuests()[2]);
  }

  // Ensure every player from older saves gets fishing_rod, sword_wood, skills, HP, toolLevels & maxEnergy bonuses
  for (const p of Object.values(world.players || {})) {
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
    if (!p.skills) {
      p.skills = createDefaultSkills();
    } else {
      for (const sk of ['farming', 'mining', 'fishing', 'foraging', 'combat'] as SkillId[]) {
        if (!p.skills[sk]) p.skills[sk] = { xp: 0, level: 1 };
      }
    }
    const combatLv = getSkillLevel(p, 'combat');
    const desiredMaxHp = 100 + (combatLv - 1) * 10;
    if (typeof p.maxHp !== 'number' || p.maxHp < desiredMaxHp) p.maxHp = desiredMaxHp;
    if (typeof p.hp !== 'number' || p.hp <= 0) p.hp = p.maxHp;
    const desiredMaxWater = WATERING_CAP_BY_LEVEL[Math.min(3, Math.max(0, p.toolLevels.watering_can))];
    if (p.maxWater < desiredMaxWater) p.maxWater = desiredMaxWater;
    const desiredMaxEnergy = 100 + (world.couple.married ? 15 : 0) + (world.picnicGazeboUnlocked ? 10 : 0);
    if (p.maxEnergy < desiredMaxEnergy) p.maxEnergy = desiredMaxEnergy;
  }

  world.version = 5;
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
    if (!existing.skills) existing.skills = createDefaultSkills();
    if (typeof existing.maxHp !== 'number') existing.maxHp = 100;
    if (typeof existing.hp !== 'number') existing.hp = existing.maxHp;
    return existing;
  }
  const offset = Object.keys(world.players).length % 2 === 0 ? 0 : 1;
  const p = createPlayer(id, name, avatar, offset);
  const desiredMaxEnergy = 100 + (world.couple?.married ? 15 : 0) + (world.picnicGazeboUnlocked ? 10 : 0);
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
  if (fish.location === 'ocean') {
    addMemory(world, 'first_ocean_fish', '🦑', 'Memancing Ikan Laut di Pantai Selatan');
  }
  syncStoryQuestProgress(world);
  const qTag = getQualityLabel(quality);
  return {
    ok: true,
    message: lvUp || `🎣 Berhasil memancing ${fish.name}${qTag}! (+${xpGain} XP) ✨`,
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
  };
  world.animals.push(animal);
  addMemory(world, 'first_animal', '🐄', `Hewan Ternak Pertama: ${cleanName}`);

  return {
    ok: true,
    message: `🎉 ${cleanName} (${def.name}) kini tinggal di padang rumput Kebun Kita! (-${def.price}g)`,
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
  if (animal.productReady && def) {
    const prodDef = ITEM_BY_ID[def.productId];
    const q = rollItemQuality(getSkillLevel(player, 'farming') + Math.floor(animal.hearts / 2), false, rng);
    if (!addItem(player, def.productId, 1, q)) {
      return { ok: false, message: `Tas penuh! Kosongkan dulu untuk mengambil ${prodDef?.name || 'hasil ternak'}.`, sfx: 'ui_no' };
    }
    animal.productReady = false;
    lvUp = addSkillXp(player, 'farming', 12);
    collectedMsg = ` & memanen 1× ${prodDef?.name || 'hasil ternak'}${getQualityLabel(q)}`;
  }

  if (!animal.pettedToday) {
    animal.pettedToday = true;
    animal.hearts = Math.min(5, animal.hearts + 1);
    const petLvUp = addSkillXp(player, 'farming', 5);
    return {
      ok: true,
      message: lvUp || petLvUp || `💕 Mengelus ${animal.name}${collectedMsg}! (${animal.hearts}/5 ❤️)`,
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

  return {
    ok: true,
    message: `${animal.name} tampak senang & sehat hari ini! (${animal.hearts}/5 ❤️)`,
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

  const hitX = tx * TILE_SIZE + TILE_SIZE / 2;
  const hitY = ty * TILE_SIZE + TILE_SIZE / 2;
  let hitAny = false;
  let slainMsg = '';
  let lvUpMsg: string | null = null;
  let stairMsg = '';

  const survivors: MineMonsterState[] = [];
  for (const m of world.mineMonsters) {
    const dist = Math.hypot(m.x - hitX, m.y - hitY);
    if (dist <= 30) {
      hitAny = true;
      m.hp -= dmg;
      // Knockback away from player
      const kdx = m.x - player.x;
      const kdy = m.y - player.y;
      const klen = Math.hypot(kdx, kdy) || 1;
      const nx = m.x + (kdx / klen) * 14;
      const ny = m.y + (kdy / klen) * 14;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (!isTileSolid(world, 'mine', ntx, nty)) {
        m.x = nx;
        m.y = ny;
      }

      if (m.hp <= 0) {
        const mdef = MONSTER_DEFS[m.kind];
        world.totalMonstersSlain = (world.totalMonstersSlain || 0) + 1;
        addItem(player, m.dropId, 1);
        const dropName = ITEM_BY_ID[m.dropId]?.name || 'Loot';
        let bonusTxt = '';
        if (rng() < 0.25 + (combatLv - 1) * 0.04) {
          const extra = world.mineFloor >= 9 ? 'ore_iridium' : world.mineFloor >= 6 ? 'ore_gold' : 'ore_copper';
          addItem(player, extra, 1);
          bonusTxt = ` & 1× ${ITEM_BY_ID[extra]?.name}`;
        }
        const lu = addSkillXp(player, 'combat', mdef?.xp || 18);
        if (lu) lvUpMsg = lu;
        addMemory(world, 'first_monster', '⚔️', 'Mengalahkan Monster Pertama di Gua Tambang');
        slainMsg = `⚔️ Mengalahkan ${mdef?.name || 'Monster'}! (+1 ${dropName}${bonusTxt})`;

        // Defeating monsters has a chance to reveal the hidden staircase (guaranteed if all monsters & rocks nearly gone)
        if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR && rng() < 0.35) {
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
    const wakeTx = world.houseLevel === 2 ? 7 : 6;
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
  if (player.energy >= player.maxEnergy && player.hp >= player.maxHp) {
    return { ok: false };
  }
  const partnerInForest = Object.values(world.players).some((p) => p.id !== playerId && p.map === 'forest');
  const eGain = partnerInForest ? 12 : 8;
  const hpGain = partnerInForest ? 18 : 12;
  player.energy = Math.min(player.maxEnergy, player.energy + eGain);
  player.hp = Math.min(player.maxHp, player.hp + hpGain);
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
  if (cur >= 3) {
    return { ok: false, message: 'Alat ini sudah mencapai tingkat Emas (maksimal)! ✨', sfx: 'ui_no' };
  }
  const cost = TOOL_UPGRADE_COSTS[cur];
  const barDef = ITEM_BY_ID[cost.barId];
  if (world.gold < cost.gold) {
    return { ok: false, message: `Uang bersama kurang! Butuh ${cost.gold}g.`, sfx: 'ui_no' };
  }
  if (countItem(player, cost.barId) < cost.barQty) {
    return { ok: false, message: `Butuh ${cost.barQty}× ${barDef?.name || cost.barId} di tasmu!`, sfx: 'ui_no' };
  }

  world.gold -= cost.gold;
  removeItemById(player, cost.barId, cost.barQty);
  player.toolLevels[toolId] = cur + 1;

  if (toolId === 'watering_can') {
    player.maxWater = WATERING_CAP_BY_LEVEL[cur + 1];
    player.waterLevel = player.maxWater;
  }

  const toolDef = ITEM_BY_ID[toolId];
  const tierName = TOOL_TIER_NAMES[cur + 1];
  addMemory(world, 'first_upgrade', '⚒️', `Upgrade ${toolDef?.name || toolId} ke ${tierName}`);

  return {
    ok: true,
    message: `⚒️ ${toolDef?.name || toolId} di-upgrade ke tingkat ${tierName} (Lv.${cur + 1})! ✨`,
    sfx: 'craft',
    worldChanged: true,
  };
}

export function upgradeHouse(world: WorldState, playerId: string): ActionResult {
  const player = world.players[playerId];
  if (!player) return { ok: false };
  migrateWorldState(world);

  if (world.houseLevel >= 2) {
    return { ok: false, message: 'Rumah Kita sudah diperluas menjadi Villa Lv.2! 🏡', sfx: 'ui_no' };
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

  for (const p of Object.values(world.players)) {
    p.maxEnergy = 115;
    p.energy = 115;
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

  return {
    ok: true,
    message: `🎉 ${info.title} selesai! Skor ${score} → +${goldReward}g uang bersama & +${friendBoost}❤️ semua warga!`,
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
  if (def.giftPerk && hearts >= def.giftPerk.hearts && !fr.perkClaimed) {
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
    sfx: 'ui_ok',
    worldChanged,
    dialogue: {
      speaker: def.name,
      subtitle: def.title,
      face: def.face,
      text,
      npcId: def.id,
      hearts,
      isBirthday,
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
  return mapId === 'greenhouse' ? world.greenhousePlots : world.plots;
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
  const quality = rollItemQuality(getSkillLevel(player, 'farming'), Boolean(plot.fertilized), rng);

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
  const q = rollItemQuality(getSkillLevel(player, 'farming') + 1, false, rng);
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
  const fLv = getSkillLevel(player, 'foraging');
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
  const fLv = getSkillLevel(player, 'foraging');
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
    if (placed && (placed.kind === 'furnace' || placed.kind === 'mayo' || placed.kind === 'cheese' || placed.kind === 'jam')) {
      return { ok: true, openModal: 'artisan', artisanKind: placed.kind, sfx: 'ui_ok' };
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

  if (mapId === 'beach') {
    const picked = tryPickupBeachForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  if (mapId === 'forest') {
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
            ? '🕯️ Lampu meja memancarkan cahaya hangat di Rumah Kita~ (Gunakan Kapak/Beliung untuk memindahkan)'
            : `🛋️ ${def?.name || 'Furnitur'} mempercantik Rumah Kita! (Gunakan Kapak/Beliung untuk memindahkan)`,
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
    if (
      placed &&
      (placed.kind === 'furnace' || placed.kind === 'mayo' || placed.kind === 'cheese' || placed.kind === 'jam') &&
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

  // Beach & Forest foraging pickup on click/Space
  if (mapId === 'beach') {
    const picked = tryPickupBeachForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }
  if (mapId === 'forest') {
    const picked = tryPickupForestForage(world, player, tx, ty, rng);
    if (picked) return picked;
  }

  // Fishing rod on Farm Pond OR Beach Ocean (auto-uses Bait if available!)
  if (item?.id === 'fishing_rod') {
    if ((mapId === 'farm' || mapId === 'beach') && map.water[ty]?.[tx]) {
      if (player.energy < 3) return { ok: false, message: 'Energi kurang untuk memancing! Makan bekal dulu.', sfx: 'ui_no' };
      player.energy -= 3;
      const usedBait = removeItemById(player, 'bait', 1);
      const loc = mapId === 'beach' ? 'ocean' : 'pond';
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
    return { ok: false, message: 'Hadap ke kolam Kebun Kita atau laut di Pantai Selatan untuk memancing! 🎣', sfx: 'ui_no' };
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
      if (player.energy < eCost) {
        return { ok: false, message: 'Energi habis! Makan bekal dulu sebelum menambang.', sfx: 'ui_no' };
      }
      player.energy -= eCost;
      const power = 1 + (player.toolLevels?.pickaxe || 0);
      node.hp -= power;
      if (node.hp <= 0) {
        delete world.mineNodes[key];
        world.totalMined = (world.totalMined || 0) + 1;
        addMemory(world, 'first_mine', '⛏️', 'Menambang Bijih Pertama di Gua Tambang');

        const bonusOre = miningLv >= 3 && rng() < 0.15 ? 1 : 0;
        let stairFound = false;
        if (!world.mineStairRevealed && world.mineFloor < MAX_MINE_FLOOR) {
          if (key === world.mineStairKey || Object.keys(world.mineNodes).length <= 3) {
            world.mineStairKey = key;
            world.mineStairRevealed = true;
            stairFound = true;
          }
        }
        const stairTxt = stairFound ? ' 🪜 Tangga Turun ditemukan!' : '';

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
      const doorX = world.houseLevel === 2 ? 7 : 6;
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

  // Farming logic shared cleanly across Farm & Greenhouse!
  if (mapId !== 'farm' && mapId !== 'greenhouse') {
    if (item.category === 'furniture') {
      return { ok: false, message: 'Furnitur hanya bisa dipasang di dalam Rumah Kita 🏡', sfx: 'ui_no' };
    }
    return { ok: false, message: 'Alat & benda kebun hanya bisa digunakan di Kebun Kita atau Rumah Kaca.', sfx: 'ui_no' };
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
    if (player.energy < 2) return { ok: false, message: 'Energi habis! Makan bekal atau tidur dulu.', sfx: 'ui_no' };
    player.energy -= 2;
    for (const [cx, cy] of validTargets) {
      plotsMap[tileKey(cx, cy)] = {
        tilled: true,
        watered: mapId === 'farm' && world.weather === 'hujan',
        daysGrown: 0,
        stage: 0,
        ripe: false,
      };
    }
    const lvUp = addSkillXp(player, 'farming', validTargets.length * 2);
    return {
      ok: true,
      message: lvUp || (validTargets.length > 1 ? `Mencangkul ${validTargets.length} petak sekaligus! ✨` : undefined),
      sfx: 'hoe',
      effect: { kind: 'dirt', map: mapId, tx, ty },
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
    if (player.energy < 1) return { ok: false, message: 'Energi habis! Istirahat atau makan dulu.', sfx: 'ui_no' };
    player.energy -= 1;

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
      message: lvUp || (wateredCount > 1 ? `Menyiram ${wateredCount} petak sekaligus! 💧✨` : undefined),
      sfx: 'water',
      effect: { kind: 'water', map: mapId, tx, ty },
      worldChanged: true,
    };
  }

  if (item.id === 'axe' && mapId === 'farm') {
    if (!obs || (obs.kind !== 'tree' && obs.kind !== 'stump')) return { ok: false };
    if (player.energy < 3) return { ok: false, message: 'Energi tidak cukup untuk menebang.', sfx: 'ui_no' };
    player.energy -= 3;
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
    return { ok: true, sfx: 'chop', effect: { kind: 'wood', map: 'farm', tx, ty }, worldChanged: true };
  }

  if (item.id === 'pickaxe') {
    if (mapId === 'farm' && obs?.kind === 'rock') {
      if (player.energy < 3) return { ok: false, message: 'Energi tidak cukup untuk memecah batu.', sfx: 'ui_no' };
      player.energy -= 3;
      obs.hp -= 1 + (player.toolLevels?.pickaxe || 0);
      if (obs.hp <= 0) {
        delete world.obstacles[key];
        addItem(player, 'stone', 2);
        const lvUp = addSkillXp(player, 'mining', 5);
        return { ok: true, message: lvUp || '+2 Batu 🪨', sfx: 'chop', effect: { kind: 'stone', map: 'farm', tx, ty }, worldChanged: true };
      }
      return { ok: true, sfx: 'chop', effect: { kind: 'stone', map: 'farm', tx, ty }, worldChanged: true };
    }
    if (plot && plot.tilled && !plot.cropId) {
      delete plotsMap[key];
      return { ok: true, sfx: 'hoe', effect: { kind: 'dirt', map: mapId, tx, ty }, worldChanged: true };
    }
    return { ok: false };
  }

  if (item.id === 'sickle' && mapId === 'farm') {
    if (obs?.kind === 'weed') {
      if (player.energy < 1) return { ok: false, message: 'Energi habis!', sfx: 'ui_no' };
      player.energy -= 1;
      delete world.obstacles[key];
      addItem(player, 'fiber', 1);
      const lvUp = addSkillXp(player, 'foraging', 3);
      let msg = '+1 Serat Rumput 🌿';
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
        msg = `Dapat Serat & 1 ${ITEM_BY_ID[seasonalSeed].name} gratis! 🌱`;
      }
      return { ok: true, message: lvUp || msg, sfx: 'grass', effect: { kind: 'leaf', map: 'farm', tx, ty }, worldChanged: true };
    }
    return { ok: false };
  }

  if (item.category === 'seed' && item.cropId) {
    const crop = CROP_BY_ID[item.cropId];
    if (!crop) return { ok: false };
    // Greenhouse allows planting crops from ANY season!
    if (mapId !== 'greenhouse' && !crop.seasons.includes(world.season)) {
      return { ok: false, message: `${crop.name} hanya bisa ditanam di ${crop.seasons.join(' / ')} (atau di Rumah Kaca)!`, sfx: 'ui_no' };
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
  const needEnergy = player.energy < player.maxEnergy;
  const needHp = player.hp < player.maxHp;
  if (!needEnergy && !needHp) {
    return { ok: false, message: 'Energi & HP-mu sudah penuh!', sfx: 'ui_no' };
  }
  const q: ItemQuality = slot.quality || 0;
  const qMult = q === 2 ? 1.4 : q === 1 ? 1.2 : 1;
  if (!removeItemFromSlot(player, slotIndex, 1)) return { ok: false };
  const beforeE = player.energy;
  const beforeHp = player.hp;
  const eAdd = Math.round((def.energyRestore || 0) * qMult);
  const hpAdd = Math.round((def.hpRestore ?? Math.round((def.energyRestore || 0) * 0.5)) * qMult);
  player.energy = Math.min(player.maxEnergy, player.energy + eAdd);
  player.hp = Math.min(player.maxHp, player.hp + hpAdd);
  const gainedE = player.energy - beforeE;
  const gainedHp = player.hp - beforeHp;
  const parts: string[] = [];
  if (gainedE > 0) parts.push(`+${gainedE}⚡`);
  if (gainedHp > 0) parts.push(`+${gainedHp}❤️`);
  return {
    ok: true,
    message: `Makan ${def.name}${getQualityLabel(q)} (${parts.join(' & ')}) ✨`,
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

  // 1b. Grow permanent Fruit Trees (6 days to mature -> fruit every 2 days!)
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

  // 2. Process shipping bin (supports quality-tagged keys itemId@q1 / itemId@q2)
  const entries: ShippingEntry[] = [];
  let totalGold = 0;
  let shippedCount = 0;
  for (const [rawKey, qty] of Object.entries(world.shippingBin)) {
    if (qty <= 0) continue;
    const [itemId, qPart] = rawKey.split('@q');
    const quality: ItemQuality = qPart === '2' ? 2 : qPart === '1' ? 1 : 0;
    const def = ITEM_BY_ID[itemId];
    if (!def) continue;
    const unitPrice = getItemSellPrice(itemId, quality);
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
  world.catPettedToday = false;

  // Clear out-of-season Farm crops on season transition (Greenhouse crops NEVER wither!)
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

  // 4. Reset NPC daily talk/gift, refresh daily quests, animals, mine, beach & forest!
  for (const fr of Object.values(world.friendships)) {
    fr.talkedToday = false;
    fr.giftedToday = false;
  }
  let animalProduced = 0;
  for (const ani of world.animals) {
    ani.pettedToday = false;
    const ready = ani.kind === 'pig' ? world.weather === 'cerah' : true;
    ani.productReady = ready;
    if (ready) animalProduced++;
  }
  world.mineNodes = generateMineNodes(world.mineFloor, rng);
  world.mineStairKey = world.mineFloor < MAX_MINE_FLOOR ? pickMineStairKey(world.mineNodes, rng) : null;
  world.mineStairRevealed = false;
  world.mineMonsters = generateMineMonsters(world.mineFloor, world.mineNodes, rng);
  world.beachForage = generateBeachForage(rng);
  world.forestNodes = generateForestNodes();
  world.forestForage = generateForestForage(rng);
  world.couple.campfireUsedToday = false;

  world.quests = generateDailyQuests(world.day, world.quests);
  syncStoryQuestProgress(world);

  const notes: string[] = [];
  if (seasonChanged) notes.push(`🗓️ Musim berganti ke ${world.season} (Tahun ${world.year})!`);
  const bdays = getBirthdayVillagers(world.day);
  if (bdays.length > 0) notes.push(`🎂 Besok ulang tahun ${bdays.map((b) => b.name).join(' & ')}!`);
  const ev = getCalendarEvent(world.day);
  if (ev) notes.push(`✨ Besok ${ev.title}!`);
  if (world.weather === 'hujan') notes.push('🌧️ Besok hujan — semua tanaman kebun tersiram otomatis!');
  if (animalProduced > 0) notes.push(`🥚 ${animalProduced} hewan ternak siap dipanen pagi ini!`);
  if (ripeTreesCount > 0) notes.push(`🍎 ${ripeTreesCount} Pohon Buah siap dipetik!`);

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

  // 5. Wake players beside double bed (Lv.1 bedX=8 -> x=7; Lv.2 bedX=12 -> x=11)
  const wakeTx = world.houseLevel === 2 ? 11 : 7;
  const players = Object.values(world.players);
  players.forEach((p, idx) => {
    p.map = 'house';
    p.x = wakeTx * TILE_SIZE + TILE_SIZE / 2;
    p.y = (3 + (idx % 2)) * TILE_SIZE + TILE_SIZE / 2;
    p.dir = 'left';
    p.moving = false;
    p.inBed = false;
    const combatLv = getSkillLevel(p, 'combat');
    p.maxHp = 100 + (combatLv - 1) * 10;
    p.hp = p.maxHp;
    p.maxEnergy = 100 + (world.couple.married ? 15 : 0) + (world.picnicGazeboUnlocked ? 10 : 0);
    p.energy = passedOut ? Math.floor(p.maxEnergy * 0.5) : p.maxEnergy;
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

export function saveWorldToStorage(world: WorldState): boolean {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, serializeWorld(world));
    return true;
  } catch {
    return false;
  }
}

export function loadWorldFromStorage(): WorldState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return deserializeWorld(raw);
  } catch {
    return null;
  }
}
