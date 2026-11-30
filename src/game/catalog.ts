import avatarsData from '../data/avatars.json';
import calendarData from '../data/calendar.json';
import cropsData from '../data/crops.json';
import fishData from '../data/fish.json';
import itemsData from '../data/items.json';
import npcsData from '../data/npcs.json';
import recipesData from '../data/recipes.json';
import type {
  AnimalKind,
  BundleRoomId,
  CalendarEventDef,
  CropDef,
  FishDef,
  FruitTreeKind,
  ItemDef,
  ItemQuality,
  MonsterKind,
  PetKind,
  RecipeDef,
  SeasonId,
  SkillId,
  VillagerDef,
  WorldState,
} from './types';

export const SEASONS: SeasonId[] = ['Musim Semi', 'Musim Panas', 'Musim Gugur', 'Musim Dingin'];

export interface AvatarDef {
  id: string;
  label: string;
  unlockId?: 'mine_10' | 'forest' | 'all_bundles' | 'romance';
  unlockHint?: string;
}

export const CROPS: CropDef[] = cropsData as CropDef[];
export const ITEMS: ItemDef[] = itemsData as ItemDef[];
export const AVATARS: AvatarDef[] = avatarsData as AvatarDef[];
export const VILLAGERS: VillagerDef[] = npcsData as VillagerDef[];
export const CALENDAR_EVENTS: CalendarEventDef[] = calendarData as CalendarEventDef[];
export const FISH_LIST: FishDef[] = fishData as FishDef[];

const parsedRecipes = recipesData as { cooking: RecipeDef[]; crafting: RecipeDef[]; artisan: RecipeDef[] };
export const COOKING_RECIPES: RecipeDef[] = parsedRecipes.cooking;
export const CRAFTING_RECIPES: RecipeDef[] = parsedRecipes.crafting;
export const ARTISAN_RECIPES: RecipeDef[] = parsedRecipes.artisan;

export const CROP_BY_ID: Record<string, CropDef> = Object.fromEntries(CROPS.map((c) => [c.id, c]));
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const VILLAGER_BY_ID: Record<string, VillagerDef> = Object.fromEntries(VILLAGERS.map((v) => [v.id, v]));
export const FISH_BY_ID: Record<string, FishDef> = Object.fromEntries(FISH_LIST.map((f) => [f.id, f]));

export const SHOP_ITEMS: ItemDef[] = ITEMS.filter(
  (i) => typeof i.buyPrice === 'number' && i.buyPrice > 0 && i.category !== 'furniture' && i.id !== 'wedding_ring'
);
export const FURNITURE_SHOP_ITEMS: ItemDef[] = ITEMS.filter(
  (i) => i.category === 'furniture' && typeof i.buyPrice === 'number' && i.buyPrice > 0
);

export function getSeasonalShopItems(
  season: SeasonId,
  opts?: { fruitTreesUnlocked?: boolean; farmingLevel?: number; boatRepaired?: boolean }
): ItemDef[] {
  const canBuyTrees = Boolean(opts?.fruitTreesUnlocked || (opts?.farmingLevel || 1) >= 4);
  const hasIsland = Boolean(opts?.boatRepaired);
  return SHOP_ITEMS.filter((i) => {
    if (i.id === 'sapling_mango' && !hasIsland && !canBuyTrees) return false;
    if (i.category === 'sapling' && !canBuyTrees && !(i.id === 'sapling_mango' && hasIsland)) return false;
    if (hasIsland && (i.id === 'seed_nanas' || i.id === 'seed_kopi')) return true;
    return !i.seasons || i.seasons.includes(season);
  });
}

export interface AnimalShopDef {
  kind: AnimalKind;
  name: string;
  price: number;
  productId: string;
  face: string;
  description: string;
}

export const ANIMAL_CATALOG: AnimalShopDef[] = [
  {
    kind: 'chicken',
    name: 'Ayam Kampung',
    price: 250,
    productId: 'egg',
    face: 'assets/animals/chicken_face.png',
    description: 'Menghasilkan Telur Segar (70g) setiap pagi! Olah jadi Mayones Krim (175g).',
  },
  {
    kind: 'cow',
    name: 'Sapi Perah',
    price: 550,
    productId: 'milk',
    face: 'assets/animals/cow_face.png',
    description: 'Menghasilkan Susu Murni (120g) setiap pagi! Olah jadi Keju Desa (290g).',
  },
  {
    kind: 'pig',
    name: 'Babi Lucu',
    price: 850,
    productId: 'truffle',
    face: 'assets/animals/pig_face.png',
    description: 'Mencari Jamur Truffle langka (260g) di hari cerah!',
  },
  {
    kind: 'sheep',
    name: 'Domba Lembut',
    price: 720,
    productId: 'wool',
    face: 'assets/animals/sheep_face.png',
    description: 'Menghasilkan Wol Lembut (155g) tiap 2 hari! Pintal di Mesin Benang jadi Benang Wol (340g) 🐑',
  },
];

export const ANIMAL_BY_KIND: Record<AnimalKind, AnimalShopDef> = Object.fromEntries(
  ANIMAL_CATALOG.map((a) => [a.kind, a])
) as Record<AnimalKind, AnimalShopDef>;

export const PET_CATALOG: { kind: PetKind; label: string; defaultName: string; face: string }[] = [
  { kind: 'cat', label: 'Kucing Oren', defaultName: 'Miko', face: 'assets/animals/cat_face.png' },
  { kind: 'cat_black', label: 'Kucing Hitam', defaultName: 'Kuro', face: 'assets/animals/cat_black_face.png' },
  { kind: 'cat_white', label: 'Kucing Putih', defaultName: 'Salju', face: 'assets/animals/cat_white_face.png' },
  { kind: 'dog', label: 'Anak Anjing', defaultName: 'Bobi', face: 'assets/animals/dog_face.png' },
];

export const TOOL_TIER_NAMES = ['Dasar', 'Tembaga', 'Besi', 'Emas', 'Mystrile'] as const;
export const TOOL_UPGRADE_COSTS: { level: number; barId: string; barQty: number; gold: number; label: string }[] = [
  { level: 1, barId: 'bar_copper', barQty: 3, gold: 300, label: 'Tembaga (3 petak / +1 tenaga)' },
  { level: 2, barId: 'bar_iron', barQty: 3, gold: 650, label: 'Besi (5 petak / +2 tenaga)' },
  { level: 3, barId: 'bar_gold', barQty: 3, gold: 1200, label: 'Emas (3×3 petak / +3 tenaga)' },
  { level: 4, barId: 'bar_iridium', barQty: 3, gold: 2000, label: '💎 Mystrile (3×5 luas / +4 tenaga!)' },
];

export interface SwordCraftDef {
  id: string;
  barId: string;
  barQty: number;
  extraId?: string;
  extraQty?: number;
  gold: number;
  damage: number;
  description: string;
}

export const SWORD_FORGE_CATALOG: SwordCraftDef[] = [
  {
    id: 'sword_copper',
    barId: 'bar_copper',
    barQty: 4,
    extraId: 'slime_gel',
    extraQty: 3,
    gold: 350,
    damage: 24,
    description: 'Pedang tembaga tajam (24 DMG) — sangat membantu menembus Lantai 3–5 Gua!',
  },
  {
    id: 'sword_steel',
    barId: 'bar_iron',
    barQty: 5,
    extraId: 'bat_wing',
    extraQty: 4,
    gold: 750,
    damage: 38,
    description: 'Pedang baja kuat (38 DMG) — bisa juga didapat gratis dari Peti Harta Lantai 5!',
  },
];

// ---------- v5 Skills (Stardew Progression) ----------
export interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  description: string;
  milestones: { level: number; perk: string }[];
}

export const SKILL_DEFS: SkillDef[] = [
  {
    id: 'farming',
    name: 'Bertani',
    icon: '🌱',
    description: 'Panen tanaman, merawat ternak, & memetik pohon buah. Menaikkan peluang panen ⭐/🌟!',
    milestones: [
      { level: 2, perk: 'Buka resep Sprinkler Dasar & Mesin Mayones' },
      { level: 3, perk: 'Buka resep Mesin Keju & Mesin Selai' },
      { level: 4, perk: 'Buka resep Sprinkler Super & Bibit Pohon Buah di Toko' },
    ],
  },
  {
    id: 'mining',
    name: 'Menambang',
    icon: '⛏️',
    description: 'Memecah batu, bijih logam, & permata di Gua Tambang. Peluang bijih ekstra & tangga lebih besar!',
    milestones: [
      { level: 2, perk: 'Buka resep Tungku Peleburan & Bom Tambang (3×3)' },
      { level: 3, perk: '+15% peluang drop bijih ganda' },
      { level: 4, perk: 'Hemat energi menambang -25%' },
    ],
  },
  {
    id: 'fishing',
    name: 'Memancing',
    icon: '🎣',
    description: 'Menangkap ikan kolam & laut. Memperlebar zona tangkap & peluang ikan ⭐/🌟!',
    milestones: [
      { level: 2, perk: 'Buka resep Umpan Ikan (sambar 2× cepat)' },
      { level: 3, perk: 'Zona tangkap mini-game makin lebar' },
      { level: 5, perk: '+25% peluang ikan langka & bintang emas' },
    ],
  },
  {
    id: 'foraging',
    name: 'Merambah',
    icon: '🌲',
    description: 'Menebang pohon, kayu keras hutan, & memungut hasil alam. Peluang drop kayu & jamur ⭐/🌟!',
    milestones: [
      { level: 2, perk: 'Buka resep Jalan Batu, Pagar Batu, & Ramuan Herbal' },
      { level: 3, perk: '+20% peluang ekstra kayu & hasil liar ganda' },
    ],
  },
  {
    id: 'combat',
    name: 'Tempur',
    icon: '⚔️',
    description: 'Mengalahkan monster di Gua Tambang. +10 Max HP & +15% damage pedang tiap naik level!',
    milestones: [
      { level: 2, perk: '+10 Max HP & +15% Damage Pedang' },
      { level: 4, perk: '+30 Max HP & peluang drop langka monster naik' },
      { level: 6, perk: 'Prajurit Gua sejati (+50 Max HP & +75% Damage)' },
    ],
  },
];

export const SKILL_BY_ID: Record<SkillId, SkillDef> = Object.fromEntries(SKILL_DEFS.map((s) => [s.id, s])) as Record<
  SkillId,
  SkillDef
>;

// ---------- v5 Fruit Trees ----------
export const FRUIT_TREES: Record<FruitTreeKind, { name: string; fruitId: string; saplingId: string; color: string }> = {
  apple: { name: 'Pohon Apel', fruitId: 'fruit_apple', saplingId: 'sapling_apple', color: '#e11d48' },
  orange: { name: 'Pohon Jeruk', fruitId: 'fruit_orange', saplingId: 'sapling_orange', color: '#f97316' },
  peach: { name: 'Pohon Persik', fruitId: 'fruit_peach', saplingId: 'sapling_peach', color: '#f472b6' },
  mango: { name: 'Pohon Mangga', fruitId: 'fruit_mango', saplingId: 'sapling_mango', color: '#facc15' },
};

// ---------- v5 & v6 Mine Monsters & Co-op Bosses ----------
export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  sprite: string;
  hp: number;
  damage: number;
  speed: number;
  dropId: string;
  xp: number;
  minFloor: number;
  maxFloor: number;
  isBoss?: boolean;
  scale?: number;
}

export const MONSTER_DEFS: Record<MonsterKind, MonsterDef> = {
  slime: {
    kind: 'slime',
    name: 'Slime Hijau',
    sprite: 'Slime',
    hp: 34,
    damage: 8,
    speed: 22,
    dropId: 'slime_gel',
    xp: 16,
    minFloor: 1,
    maxFloor: 4,
  },
  slime_ice: {
    kind: 'slime_ice',
    name: 'Slime Kristal',
    sprite: 'Slime2',
    hp: 56,
    damage: 12,
    speed: 26,
    dropId: 'slime_gel',
    xp: 24,
    minFloor: 4,
    maxFloor: 8,
  },
  bat: {
    kind: 'bat',
    name: 'Kelelawar Gua',
    sprite: 'BlueBat',
    hp: 46,
    damage: 13,
    speed: 34,
    dropId: 'bat_wing',
    xp: 26,
    minFloor: 4,
    maxFloor: 8,
  },
  skull: {
    kind: 'skull',
    name: 'Tengkorak Gua',
    sprite: 'Skull',
    hp: 82,
    damage: 18,
    speed: 30,
    dropId: 'shadow_essence',
    xp: 38,
    minFloor: 7,
    maxFloor: 10,
  },
  flam: {
    kind: 'flam',
    name: 'Roh Api Dalam',
    sprite: 'Flam',
    hp: 104,
    damage: 22,
    speed: 34,
    dropId: 'shadow_essence',
    xp: 48,
    minFloor: 8,
    maxFloor: 10,
  },
  slime_king: {
    kind: 'slime_king',
    name: '👑 Raja Slime Kristal',
    sprite: 'SlimeKing',
    hp: 210,
    damage: 18,
    speed: 25,
    dropId: 'gem_emerald',
    xp: 95,
    minFloor: 5,
    maxFloor: 5,
    isBoss: true,
    scale: 1.9,
  },
  flam_boss: {
    kind: 'flam_boss',
    name: '🔥 Penjaga Api Purba',
    sprite: 'FlamBoss',
    hp: 360,
    damage: 26,
    speed: 30,
    dropId: 'ore_iridium',
    xp: 160,
    minFloor: 10,
    maxFloor: 10,
    isBoss: true,
    scale: 2.15,
  },
};

// ---------- v5 Community Hall (Balai Desa — 4 Bundles) ----------
export interface BundleSlotDef {
  id: string;
  label: string;
  acceptedItemIds: string[]; // any of these items qualifies
  qty: number;
  minQuality?: ItemQuality;
  previewIcon: string;
}

export interface BundleRoomDef {
  id: BundleRoomId;
  name: string;
  icon: string;
  description: string;
  rewardTitle: string;
  rewardGold: number;
  slots: BundleSlotDef[];
}

export const COMMUNITY_BUNDLES: BundleRoomDef[] = [
  {
    id: 'farm_bundle',
    name: 'Bundel Panen & Kebun',
    icon: '🌱',
    description: 'Sumbangkan hasil kebun berkualitas & olahan ternak bersama pasanganmu.',
    rewardTitle: '🌿 Membuka RUMAH KACA (tanam segala musim termasuk Musim Dingin!) + 500g',
    rewardGold: 500,
    slots: [
      {
        id: 'silver_crop',
        label: '3× Hasil Panen ⭐ Perak+',
        acceptedItemIds: [
          'crop_lobak',
          'crop_wortel',
          'crop_kentang',
          'crop_stroberi',
          'crop_tomat',
          'crop_jagung',
          'crop_semangka',
          'crop_labu',
          'crop_terong',
        ],
        qty: 3,
        minQuality: 1,
        previewIcon: 'assets/items/crop_kentang.png',
      },
      {
        id: 'sweet_harvest',
        label: '3× Stroberi / Semangka / Labu',
        acceptedItemIds: ['crop_stroberi', 'crop_semangka', 'crop_labu', 'crop_tomat'],
        qty: 3,
        previewIcon: 'assets/items/crop_stroberi.png',
      },
      {
        id: 'fresh_egg',
        label: '2× Telur Segar',
        acceptedItemIds: ['egg'],
        qty: 2,
        previewIcon: 'assets/items/egg.png',
      },
      {
        id: 'artisan_mayo',
        label: '1× Mayones Krim',
        acceptedItemIds: ['art_mayo'],
        qty: 1,
        previewIcon: 'assets/items/art_mayo.png',
      },
    ],
  },
  {
    id: 'mine_bundle',
    name: 'Bundel Tambang & Tempa',
    icon: '⛏️',
    description: 'Jelajahi Gua Tambang, lebur bijih logam, dan kumpulkan drop monster.',
    rewardTitle: '🌲 Membuka JEMBATAN HUTAN RAHASIA & KOLAM AIR PANAS (ONSEN) + 600g',
    rewardGold: 600,
    slots: [
      {
        id: 'copper_bars',
        label: '3× Batang Tembaga',
        acceptedItemIds: ['bar_copper'],
        qty: 3,
        previewIcon: 'assets/items/bar_copper.png',
      },
      {
        id: 'iron_bars',
        label: '2× Batang Besi',
        acceptedItemIds: ['bar_iron'],
        qty: 2,
        previewIcon: 'assets/items/bar_iron.png',
      },
      {
        id: 'mine_gems',
        label: '2× Permata Gua',
        acceptedItemIds: ['gem_topaz', 'gem_amethyst', 'gem_ruby', 'gem_emerald'],
        qty: 2,
        previewIcon: 'assets/items/gem_amethyst.png',
      },
      {
        id: 'slime_gels',
        label: '3× Gel Slime',
        acceptedItemIds: ['slime_gel'],
        qty: 3,
        previewIcon: 'assets/items/slime_gel.png',
      },
    ],
  },
  {
    id: 'fish_bundle',
    name: 'Bundel Sungai & Laut',
    icon: '🎣',
    description: 'Kumpulkan tangkapan dari Kolam Kebun dan Dermaga Pantai Selatan.',
    rewardTitle: '🍎 Membuka BIBIT POHON BUAH + Bonus Zona Pancing +10% + 600g',
    rewardGold: 600,
    slots: [
      {
        id: 'pond_fish',
        label: '2× Ikan Kolam',
        acceptedItemIds: ['fish_mas', 'fish_lele', 'fish_nila', 'fish_udang', 'fish_koi', 'fish_hujan'],
        qty: 2,
        previewIcon: 'assets/items/fish_mas.png',
      },
      {
        id: 'ocean_fish',
        label: '2× Ikan Laut Pantai',
        acceptedItemIds: ['fish_cumi', 'fish_gurita', 'fish_tuna', 'fish_bintang'],
        qty: 2,
        previewIcon: 'assets/items/fish_tuna.png',
      },
      {
        id: 'pearls',
        label: '2× Kerang Mutiara / Karang',
        acceptedItemIds: ['shell_pearl', 'shell_coral'],
        qty: 2,
        previewIcon: 'assets/items/shell_pearl.png',
      },
      {
        id: 'star_fish',
        label: '1× Ikan ⭐ Perak+',
        acceptedItemIds: [
          'fish_mas',
          'fish_lele',
          'fish_nila',
          'fish_udang',
          'fish_koi',
          'fish_hujan',
          'fish_cumi',
          'fish_gurita',
          'fish_tuna',
          'fish_bintang',
        ],
        qty: 1,
        minQuality: 1,
        previewIcon: 'assets/items/fish_koi.png',
      },
    ],
  },
  {
    id: 'love_bundle',
    name: 'Bundel Kuliner & Cinta',
    icon: '💕',
    description: 'Hidangan hangat & kerajinan dapur terbaik hasil kerja sama kalian berdua.',
    rewardTitle: '🧺 Membuka PIKNIK ROMANTIS + +10⚡ Max Energi + 800g',
    rewardGold: 800,
    slots: [
      {
        id: 'love_pie',
        label: '1× Pai Stroberi / Sup Lobak / Tumis',
        acceptedItemIds: ['dish_pai_stroberi', 'dish_sup_lobak', 'dish_tumis', 'dish_pai_apel', 'dish_omelet'],
        qty: 1,
        previewIcon: 'assets/items/dish_pai_stroberi.png',
      },
      {
        id: 'cheese_slot',
        label: '1× Keju Desa',
        acceptedItemIds: ['art_cheese'],
        qty: 1,
        previewIcon: 'assets/items/art_cheese.png',
      },
      {
        id: 'jam_slot',
        label: '1× Selai Buah Kebun',
        acceptedItemIds: ['art_jam'],
        qty: 1,
        previewIcon: 'assets/items/art_jam.png',
      },
      {
        id: 'flower_slot',
        label: '2× Bunga Kebun',
        acceptedItemIds: ['crop_tulip', 'crop_matahari', 'crop_salju'],
        qty: 2,
        previewIcon: 'assets/items/crop_tulip.png',
      },
    ],
  },
];

export const BUNDLE_BY_ID: Record<BundleRoomId, BundleRoomDef> = Object.fromEntries(
  COMMUNITY_BUNDLES.map((b) => [b.id, b])
) as Record<BundleRoomId, BundleRoomDef>;

export const QUICK_CHAT_PRESETS: string[] = [
  'Ayo ke Gua Tambang! ⛏️',
  'Ayo mancing bareng! 🎣',
  'Kangen nih 💕',
  'Bantu siram kebun yuk 💧',
  'Yuk berendam di Onsen ♨️',
  'Mau tidur yuk 🌙',
];

export function isAvatarUnlocked(avatar: AvatarDef, world?: WorldState | null): boolean {
  if (!avatar.unlockId) return true;
  if (!world) return false;
  if (avatar.unlockId === 'mine_10') return (world.mineChestClaimedFloors || []).includes(10);
  if (avatar.unlockId === 'forest') return Boolean(world.forestUnlocked);
  if (avatar.unlockId === 'romance') return Boolean(world.couple?.married || world.picnicDoneDay);
  if (avatar.unlockId === 'all_bundles') {
    return COMMUNITY_BUNDLES.every((b) => (world.bundles?.[b.id]?.length || 0) >= b.slots.length);
  }
  return false;
}

// ---------- v6 Museum & Collection ----------
export interface MuseumItemDef {
  itemId: string;
  category: 'artifact' | 'gem' | 'fish';
  hint: string;
}

export const MUSEUM_ITEMS: MuseumItemDef[] = [
  { itemId: 'artifact_fossil', category: 'artifact', hint: 'Cangkul titik tanah berkilau di Kebun/Pantai' },
  { itemId: 'artifact_scroll', category: 'artifact', hint: 'Gali titik berkilau di Desa/Hutan Rahasia' },
  { itemId: 'artifact_flute', category: 'artifact', hint: 'Gali titik berkilau di Hutan/Pulau Kenangan' },
  { itemId: 'artifact_hourglass', category: 'artifact', hint: 'Gali titik berkilau atau drop dari Gua Lt.5+' },
  { itemId: 'artifact_relic', category: 'artifact', hint: 'Gali titik berkilau langka di Pulau Kenangan' },
  { itemId: 'starfish', category: 'artifact', hint: 'Temukan di pasir pantai Pulau Kenangan' },
  { itemId: 'gem_topaz', category: 'gem', hint: 'Tambang di Gua Tambang Lt.2+' },
  { itemId: 'gem_amethyst', category: 'gem', hint: 'Tambang di Gua Tambang Lt.3+' },
  { itemId: 'gem_ruby', category: 'gem', hint: 'Tambang di Gua Tambang Lt.4+' },
  { itemId: 'gem_emerald', category: 'gem', hint: 'Tambang di Gua Tambang Lt.5+ / Raja Slime' },
  { itemId: 'ore_iridium', category: 'gem', hint: 'Tambang di Gua Tambang Lt.8–10 / Boss Api' },
  { itemId: 'shell_pearl', category: 'gem', hint: 'Pungut di Pantai Selatan' },
  { itemId: 'fish_koi', category: 'fish', hint: 'Pancing di Kolam Kebun' },
  { itemId: 'fish_hujan', category: 'fish', hint: 'Pancing saat hari Hujan' },
  { itemId: 'fish_tuna', category: 'fish', hint: 'Pancing di Dermaga Pantai Selatan' },
  { itemId: 'fish_bintang', category: 'fish', hint: 'Pancing ikan langka di Pantai / Pulau' },
];

export interface MuseumMilestoneDef {
  count: number;
  title: string;
  rewardText: string;
  rewardItemId?: string;
  rewardGold: number;
}

export const MUSEUM_MILESTONES: MuseumMilestoneDef[] = [
  {
    count: 4,
    title: 'Kolektor Pemula (4 Item)',
    rewardText: '🧲 Cincin Magnet (tarik forage/drop otomatis!) + 350g',
    rewardItemId: 'ring_magnet',
    rewardGold: 350,
  },
  {
    count: 8,
    title: 'Kurator Desa (8 Item)',
    rewardText: '🎒 Ransel Ekstra (+9 Slot Tas → 36 Slot permanen!) + 600g',
    rewardGold: 600,
  },
  {
    count: 12,
    title: 'Ahli Sejarah (12 Item)',
    rewardText: '🎣 Pancing Iridium (Zona pancing +20% & peluang 🌟 Emas naik!) + 900g',
    rewardGold: 900,
  },
  {
    count: 16,
    title: 'Museum Sempurna (16/16)',
    rewardText: '🏆 Patung Emas Pasangan + 2.000g + Kenangan Abadi!',
    rewardItemId: 'furn_couple_statue',
    rewardGold: 2000,
  },
];

// ---------- v6 Adventurer Guild Goals ----------
export interface GuildGoalDef {
  id: string;
  title: string;
  monsterKinds: MonsterKind[];
  target: number;
  rewardItemId: string;
  rewardQty: number;
  rewardGold: number;
  description: string;
}

export const GUILD_GOALS: GuildGoalDef[] = [
  {
    id: 'guild_slime',
    title: 'Pemburu Slime (8 Slime)',
    monsterKinds: ['slime', 'slime_ice', 'slime_king'],
    target: 8,
    rewardItemId: 'ring_glow',
    rewardQty: 1,
    rewardGold: 300,
    description: 'Kalahkan 8 Slime di Gua Tambang → Hadiah 🕯️ Cincin Cahaya + 300g!',
  },
  {
    id: 'guild_bat',
    title: 'Penjaga Malam (6 Kelelawar)',
    monsterKinds: ['bat'],
    target: 6,
    rewardItemId: 'ring_vampire',
    rewardQty: 1,
    rewardGold: 450,
    description: 'Kalahkan 6 Kelelawar Gua → Hadiah 🩸 Cincin Vampir (+6 HP/kill) + 450g!',
  },
  {
    id: 'guild_deep',
    title: 'Penakluk Kedalaman (6 Tengkorak/Api)',
    monsterKinds: ['skull', 'flam', 'flam_boss'],
    target: 6,
    rewardItemId: 'ring_luck',
    rewardQty: 1,
    rewardGold: 750,
    description: 'Kalahkan 6 monster Lt.7–10 → Hadiah 🍀 Cincin Keberuntungan + 750g!',
  },
  {
    id: 'guild_boss',
    title: 'Juara Co-op Boss Gua',
    monsterKinds: ['slime_king', 'flam_boss'],
    target: 1,
    rewardItemId: 'trophy_boss',
    rewardQty: 1,
    rewardGold: 1200,
    description: 'Kalahkan Boss Raja Slime (Lt.5) atau Penjaga Api (Lt.10) → Hadiah 👑 Mahkota Raja Gua + 1.200g!',
  },
];

// ---------- v6 House Wallpapers & Floors ----------
export const HOUSE_WALL_STYLES: { id: 'warm' | 'sakura' | 'stone' | 'night'; name: string; color: string; tint: number; price: number }[] = [
  { id: 'warm', name: 'Kayu Hangat (Bawaan)', color: '#c98a52', tint: 0xffffff, price: 0 },
  { id: 'sakura', name: 'Sakura Pastel', color: '#f9a8d4', tint: 0xffd1e8, price: 250 },
  { id: 'stone', name: 'Batu Villa Klasik', color: '#94a3b8', tint: 0xcbd5e1, price: 300 },
  { id: 'night', name: 'Langit Berbintang', color: '#4f46e5', tint: 0x9fa8ff, price: 350 },
];

export const HOUSE_FLOOR_STYLES: { id: 'wood' | 'tatami' | 'marble' | 'pastel'; name: string; color: string; tint: number; price: number }[] = [
  { id: 'wood', name: 'Papan Ek Hangat (Bawaan)', color: '#d4a373', tint: 0xffffff, price: 0 },
  { id: 'tatami', name: 'Tatami Hijau Damai', color: '#a3c987', tint: 0xd9f2c4, price: 250 },
  { id: 'marble', name: 'Marmer Krem Elegan', color: '#f1f5f9', tint: 0xf1f5f9, price: 320 },
  { id: 'pastel', name: 'Mawar Lembut', color: '#fbcfe8', tint: 0xffe4ec, price: 280 },
];

// ---------- v6 4 Distinct Seasonal Festivals (Day 14 each season) ----------
export interface SeasonalFestivalDef {
  season: SeasonId;
  mode: 'egg_hunt' | 'village_soup' | 'grange_display' | 'secret_santa';
  name: string;
  icon: string;
  subtitle: string;
  description: string;
  accent: string;
}

export const SEASON_FESTIVALS: Record<SeasonId, SeasonalFestivalDef> = {
  'Musim Semi': {
    season: 'Musim Semi',
    mode: 'egg_hunt',
    name: 'Festival Berburu Telur Bunga',
    icon: '🌸🥚',
    subtitle: 'Hari ke-14 Musim Semi • Alun-Alun Desa',
    description: 'Kumpulkan sebanyak mungkin Telur Bunga berwarna-warni dalam 20 detik sebelum waktu habis untuk memenangkan Trofi Festival & Emas!',
    accent: '#f472b6',
  },
  'Musim Panas': {
    season: 'Musim Panas',
    mode: 'village_soup',
    name: 'Festival Pesta Sup & Lampion',
    icon: '☀️🍲',
    subtitle: 'Hari ke-14 Musim Panas • Panggung Desa',
    description: 'Masukkan bahan kebun/ikan/masakan terbaikmu (kualitas ⭐/🌟 sangat dihargai!) ke Kuali Sup Desa bersama pasangan untuk dinilai Tuan Arga!',
    accent: '#f59e0b',
  },
  'Musim Gugur': {
    season: 'Musim Gugur',
    mode: 'grange_display',
    name: 'Pameran Hasil Kebun (Grange)',
    icon: '🍂🏆',
    subtitle: 'Hari ke-14 Musim Gugur • Alun-Alun Desa',
    description: 'Pajang hingga 6 barang terbaik dari berbagai kategori (panen, olahan, ikan, permata, masakan) untuk dinilai juri desa hingga 100 poin!',
    accent: '#ea580c',
  },
  'Musim Dingin': {
    season: 'Musim Dingin',
    mode: 'secret_santa',
    name: 'Festival Cahaya Salju & Tukar Kado',
    icon: '❄️🎁',
    subtitle: 'Hari ke-14 Musim Dingin • Alun-Alun Desa',
    description: 'Berikan hadiah manis ke warga rahasia di bawah lampu salju desa dan dapatkan bingkisan langka misterius sebagai balasan!',
    accent: '#38bdf8',
  },
};

export const BOAT_REPAIR_COST = {
  wood: 30,
  hardwood: 5,
  bar_iron: 4,
  goldShortcut: 2000,
};

export const LOADING_TIPS: string[] = [
  '💡 Tahan tombol Pakai / Space saat memegang Cangkul atau Penyiram Lv.1+ untuk menggarap 3 hingga 9 petak sekaligus!',
  '🐝 Letakkan Sarang Lebah di dekat Bunga Tulip atau Matahari untuk memanen Madu Bunga bernilai tinggi!',
  '🏛️ Cangkul titik tanah berkilau di kebun, pantai, atau hutan untuk menggali Fosil & Relik Museum Desa!',
  '☕ Minum Kopi Hangat untuk mendapatkan kecepatan lari +28% saat menjelajah desa atau tambang!',
  '💕 Dekati pasangan lalu tekan tombol Peluk, Tos, Gandeng Tangan, atau 📸 Foto Polaroid untuk Album Kenangan!',
  '🏝️ Perbaiki Perahu di dermaga timur Pantai Selatan untuk berlayar ke Pulau Kenangan & Mercusuar Sunset!',
  '👑 Hati-hati! Raja Slime menjaga Gua Lt.5 dan Penjaga Api Purba menunggu kalian berdua di Gua Lt.10!',
  '🎛️ Main di HP? Buka ⚙️ Pengaturan → Atur Tombol Layar untuk menggeser & mengatur ukuran joystick/tombol sesukamu!',
];
