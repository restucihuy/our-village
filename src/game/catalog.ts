import avatarsData from '../data/avatars.json';
import calendarData from '../data/calendar.json';
import cropsData from '../data/crops.json';
import fishData from '../data/fish.json';
import itemsData from '../data/items.json';
import npcsData from '../data/npcs.json';
import recipesData from '../data/recipes.json';
import type {
  AnimalKind,
  CalendarEventDef,
  CropDef,
  FishDef,
  ItemDef,
  PetKind,
  RecipeDef,
  SeasonId,
  VillagerDef,
} from './types';

export const SEASONS: SeasonId[] = ['Musim Semi', 'Musim Panas', 'Musim Gugur', 'Musim Dingin'];

export const CROPS: CropDef[] = cropsData as CropDef[];
export const ITEMS: ItemDef[] = itemsData as ItemDef[];
export const AVATARS: { id: string; label: string }[] = avatarsData;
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
export const FURNITURE_SHOP_ITEMS: ItemDef[] = ITEMS.filter((i) => i.category === 'furniture');

export function getSeasonalShopItems(season: SeasonId): ItemDef[] {
  return SHOP_ITEMS.filter((i) => !i.seasons || i.seasons.includes(season));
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

export const TOOL_TIER_NAMES = ['Dasar', 'Tembaga', 'Besi', 'Emas'] as const;
export const TOOL_UPGRADE_COSTS: { level: number; barId: string; barQty: number; gold: number; label: string }[] = [
  { level: 1, barId: 'bar_copper', barQty: 3, gold: 300, label: 'Tembaga (3 petak / +1 tenaga)' },
  { level: 2, barId: 'bar_iron', barQty: 3, gold: 650, label: 'Besi (5 petak / +2 tenaga)' },
  { level: 3, barId: 'bar_gold', barQty: 3, gold: 1200, label: 'Emas (3×3 petak / +3 tenaga)' },
];
