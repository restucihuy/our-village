import type { Direction, MapId, WorldState } from './types';

export const TILE_SIZE = 16;

export interface TileStamp {
  sheet:
    | 'floor'
    | 'water'
    | 'nature'
    | 'house'
    | 'element'
    | 'bed'
    | 'interior_floor'
    | 'interior_wall'
    | 'desert'
    | 'camp'
    | 'interior_dungeon';
  tx: number;
  ty: number;
  frame: number;
  layer: 'ground' | 'decor' | 'over';
  solid?: boolean;
}

export interface Portal {
  tx: number;
  ty: number;
  toMap: MapId;
  toTx: number;
  toTy: number;
  toDir: Direction;
}

export interface InteractablePoint {
  tx: number;
  ty: number;
  kind:
    | 'shipping_bin'
    | 'bed'
    | 'shop'
    | 'sign'
    | 'board'
    | 'well'
    | 'kitchen'
    | 'barn'
    | 'mailbox'
    | 'blacksmith'
    | 'furnace_public'
    | 'festival'
    | 'mine_ladder'
    | 'mine_chest'
    | 'campfire'
    | 'community_hall'
    | 'forest_gate'
    | 'greenhouse_locked'
    | 'onsen'
    | 'picnic'
    | 'museum'
    | 'guild'
    | 'island_boat'
    | 'lighthouse'
    | 'house_decor'
    | 'tv'
    | 'sprites_hut'
    | 'goddess_shrine'
    | 'story_book';
  title?: string;
  text?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  sprite: string;
  face?: string;
  tx: number;
  ty: number;
  dir: Direction;
  role: 'shopkeeper' | 'villager';
  greeting: string;
}

export interface MapDefinition {
  id: MapId;
  title: string;
  width: number;
  height: number;
  stamps: TileStamp[];
  solid: boolean[][];
  water: boolean[][];
  tillable: boolean[][];
  onsen?: boolean[][];
  portals: Portal[];
  interactables: InteractablePoint[];
  npcs: NpcDef[];
  spawn: { tx: number; ty: number };
}

function makeGrid<T>(w: number, h: number, val: T): T[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => val));
}

function stampRect(
  stamps: TileStamp[],
  solidGrid: boolean[][],
  sheet: TileStamp['sheet'],
  tx: number,
  ty: number,
  rows: number[][],
  layer: TileStamp['layer'],
  solidRowsFrom = 0
) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const frame = rows[r][c];
      if (frame < 0) continue;
      const isSolid = r >= solidRowsFrom;
      stamps.push({ sheet, tx: tx + c, ty: ty + r, frame, layer, solid: isSolid });
      if (isSolid && solidGrid[ty + r]?.[tx + c] !== undefined) {
        solidGrid[ty + r][tx + c] = true;
      }
    }
  }
}

function buildFarmMap(forestUnlocked = false, greenhouseUnlocked = false): MapDefinition {
  const W = 34;
  const H = 24;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  let seed = 42;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = rnd();
      const frame = r < 0.72 ? 264 : r < 0.8 ? 265 : r < 0.87 ? 266 : r < 0.94 ? 267 : 268;
      stamps.push({ sheet: 'floor', tx: x, ty: y, frame, layer: 'ground' });
      if (x >= 2 && x <= W - 3 && y >= 2 && y <= H - 3) {
        tillable[y][x] = true;
      }
    }
  }

  // Perimeter solid boundary (North exit x=14..16 to Forest when unlocked; East y=10..12 to Village; South x=14..16 to Beach)
  for (let x = 0; x < W; x++) {
    if (!forestUnlocked || x < 14 || x > 16) {
      solid[0][x] = true;
      solid[1][x] = true;
    }
    if (x < 14 || x > 16) {
      solid[H - 1][x] = true;
      solid[H - 2][x] = true;
    }
  }
  for (let y = 0; y < H; y++) {
    solid[y][0] = true;
    solid[y][1] = true;
    if (y < 10 || y > 12) {
      solid[y][W - 1] = true;
      solid[y][W - 2] = true;
    }
  }

  const tree2x2 = (kind: 'green' | 'pine' | 'sakura') =>
    kind === 'green'
      ? [[0, 1], [24, 25]]
      : kind === 'pine'
        ? [[2, 3], [26, 27]]
        : [[14, 15], [38, 39]];

  for (let x = 0; x < W; x += 2) {
    if (x < 14 || x > 16) {
      stampRect(stamps, solid, 'nature', x, 0, tree2x2(x % 6 === 0 ? 'sakura' : x % 4 === 0 ? 'pine' : 'green'), 'decor', 0);
    }
    if (x < 14 || x > 16) {
      stampRect(stamps, solid, 'nature', x, H - 2, tree2x2(x % 4 === 0 ? 'green' : 'pine'), 'decor', 0);
    }
  }
  for (let y = 2; y < H - 2; y += 2) {
    stampRect(stamps, solid, 'nature', 0, y, tree2x2(y % 4 === 0 ? 'pine' : 'green'), 'decor', 0);
    if (y < 9 || y > 12) {
      stampRect(stamps, solid, 'nature', W - 2, y, tree2x2(y % 6 === 0 ? 'sakura' : 'green'), 'decor', 0);
    }
  }

  const setDirt = (x: number, y: number) => {
    stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 177, layer: 'ground' });
    if (tillable[y]?.[x] !== undefined) tillable[y][x] = false;
  };
  for (let y = 7; y <= 11; y++) {
    setDirt(7, y);
    setDirt(8, y);
  }
  for (let x = 7; x < W; x++) {
    setDirt(x, 10);
    setDirt(x, 11);
  }
  // North path toward Hutan Rahasia & Onsen (x=14..16, y=0..3)
  for (let y = 0; y <= 3; y++) {
    setDirt(14, y);
    setDirt(15, y);
    setDirt(16, y);
  }
  // If Forest Bridge is locked, show boulder barricade at y=1
  if (!forestUnlocked) {
    for (const bx of [14, 15, 16]) {
      stamps.push({ sheet: 'nature', tx: bx, ty: 1, frame: 256, layer: 'decor', solid: true });
      solid[1][bx] = true;
    }
  }
  // Forest signpost at (13, 2)
  stamps.push({ sheet: 'element', tx: 13, ty: 2, frame: 32, layer: 'decor', solid: true });
  solid[2][13] = true;
  tillable[2][13] = false;

  // Path to pond
  for (let y = 12; y <= 15; y++) setDirt(25, y);
  // Path south to Pantai Selatan (Beach)
  for (let y = 18; y < H; y++) {
    setDirt(14, y);
    setDirt(15, y);
    setDirt(16, y);
  }

  // Couple's Cottage at (6, 4) size 4x3 (door at tx=7, ty=6)
  stampRect(
    stamps,
    solid,
    'house',
    6,
    4,
    [
      [0, 1, 2, 3],
      [33, 34, 35, 36],
      [66, 67, 68, 69],
    ],
    'decor',
    0
  );
  solid[6][7] = false;
  for (let y = 3; y <= 7; y++) {
    for (let x = 5; x <= 12; x++) {
      if (tillable[y]?.[x] !== undefined) tillable[y][x] = false;
    }
  }

  // Cozy Animal Barn / Coop Shed at (22..24, 3..5) + Barn Sign at (21, 6)
  stampRect(
    stamps,
    solid,
    'house',
    22,
    3,
    [
      [26, 27, 28],
      [59, 60, 61],
      [92, 93, 94],
    ],
    'decor',
    0
  );
  stamps.push({ sheet: 'element', tx: 21, ty: 6, frame: 33, layer: 'decor', solid: true });
  solid[6][21] = true;
  for (let y = 3; y <= 7; y++) {
    for (let x = 21; x <= 25; x++) {
      if (tillable[y]?.[x] !== undefined) tillable[y][x] = false;
    }
  }

  // Greenhouse Building (Rumah Kaca) at (27..30, 3..5), door at (28, 5)
  stampRect(
    stamps,
    solid,
    'house',
    27,
    3,
    [
      [12, 13, 14, 15],
      [45, 46, 47, 48],
      [78, 79, 80, 81],
    ],
    'decor',
    0
  );
  if (greenhouseUnlocked) {
    solid[5][28] = false;
  }
  for (let y = 3; y <= 7; y++) {
    for (let x = 26; x <= 31; x++) {
      if (tillable[y]?.[x] !== undefined) tillable[y][x] = false;
    }
  }
  setDirt(28, 6);
  setDirt(28, 7);
  setDirt(28, 8);
  setDirt(28, 9);

  // Shipping Bin right next to cottage at (11, 6)
  stamps.push({ sheet: 'element', tx: 11, ty: 6, frame: 19, layer: 'decor', solid: true });
  solid[6][11] = true;

  // Couple's Mailbox & Memory Book at (5, 6)
  stamps.push({ sheet: 'element', tx: 5, ty: 6, frame: 32, layer: 'decor', solid: true });
  solid[6][5] = true;

  // Village direction sign near east road at (30, 9)
  stamps.push({ sheet: 'element', tx: 30, ty: 9, frame: 32, layer: 'decor', solid: true });
  solid[9][30] = true;
  tillable[9][30] = false;

  // Beach direction sign near south path at (13, 21)
  stamps.push({ sheet: 'element', tx: 13, ty: 21, frame: 32, layer: 'decor', solid: true });
  solid[21][13] = true;
  tillable[21][13] = false;

  // Cozy Pond at (23..28, 16..20)
  for (let y = 16; y <= 20; y++) {
    for (let x = 23; x <= 28; x++) {
      let f = 197;
      if (y === 16 && x === 23) f = 168;
      else if (y === 16 && x === 28) f = 170;
      else if (y === 20 && x === 23) f = 224;
      else if (y === 20 && x === 28) f = 226;
      else if (y === 16) f = 169;
      else if (y === 20) f = 225;
      else if (x === 23) f = 196;
      else if (x === 28) f = 198;
      stamps.push({ sheet: 'water', tx: x, ty: y, frame: f, layer: 'ground', solid: true });
      solid[y][x] = true;
      water[y][x] = true;
      tillable[y][x] = false;
    }
  }
  stamps.push({ sheet: 'water', tx: 25, ty: 18, frame: 95, layer: 'decor' });
  stamps.push({ sheet: 'water', tx: 27, ty: 17, frame: 123, layer: 'decor' });

  // Scarecrow at (16, 13)
  stamps.push({ sheet: 'element', tx: 16, ty: 13, frame: 15, layer: 'decor', solid: true });
  solid[13][16] = true;
  tillable[13][16] = false;

  const flowers: [number, number, number][] = [
    [4, 5, 267], [4, 7, 270], [12, 5, 264], [22, 16, 270], [29, 17, 267], [24, 15, 264], [19, 8, 267],
  ];
  for (const [fx, fy, fr] of flowers) {
    stamps.push({ sheet: 'nature', tx: fx, ty: fy, frame: fr, layer: 'decor' });
    tillable[fy][fx] = false;
  }

  const portals: Portal[] = [
    { tx: 7, ty: 6, toMap: 'house', toTx: 6, toTy: 7, toDir: 'up' },
    { tx: W - 1, ty: 10, toMap: 'village', toTx: 1, toTy: 9, toDir: 'right' },
    { tx: W - 1, ty: 11, toMap: 'village', toTx: 1, toTy: 10, toDir: 'right' },
    { tx: W - 1, ty: 12, toMap: 'village', toTx: 1, toTy: 11, toDir: 'right' },
    { tx: 14, ty: H - 1, toMap: 'beach', toTx: 12, toTy: 1, toDir: 'down' },
    { tx: 15, ty: H - 1, toMap: 'beach', toTx: 13, toTy: 1, toDir: 'down' },
    { tx: 16, ty: H - 1, toMap: 'beach', toTx: 14, toTy: 1, toDir: 'down' },
  ];
  if (forestUnlocked) {
    portals.push(
      { tx: 14, ty: 0, toMap: 'forest', toTx: 12, toTy: 18, toDir: 'up' },
      { tx: 15, ty: 0, toMap: 'forest', toTx: 13, toTy: 18, toDir: 'up' },
      { tx: 16, ty: 0, toMap: 'forest', toTx: 14, toTy: 18, toDir: 'up' }
    );
  }
  if (greenhouseUnlocked) {
    portals.push({ tx: 28, ty: 5, toMap: 'greenhouse', toTx: 7, toTy: 10, toDir: 'up' });
  }

  // Altar Dewi Panen by Pond at (26, 15)
  stamps.push({ sheet: 'element', tx: 26, ty: 15, frame: 33, layer: 'decor', solid: true });
  solid[15][26] = true;
  tillable[15][26] = false;

  const interactables: InteractablePoint[] = [
    { tx: 11, ty: 6, kind: 'shipping_bin', title: 'Kotak Kirim' },
    { tx: 5, ty: 6, kind: 'mailbox', title: 'Kotak Pos & Buku Kita' },
    { tx: 21, ty: 6, kind: 'barn', title: 'Kandang Ternak' },
    { tx: 23, ty: 5, kind: 'barn', title: 'Kandang Ternak' },
    { tx: 26, ty: 15, kind: 'goddess_shrine', title: '✨ Altar Dewi Panen' },
    {
      tx: 13,
      ty: 2,
      kind: forestUnlocked ? 'sign' : 'forest_gate',
      title: 'Arah Hutan Rahasia & Onsen',
      text: '🌲 Ke Utara: Hutan Rahasia & Kolam Air Panas (Onsen)!\nKumpulkan Kayu Keras, Jamur Langka, & berendam berdua untuk memulihkan energi & HP!',
    },
    {
      tx: 30,
      ty: 9,
      kind: 'sign',
      title: 'Penunjuk Jalan',
      text: '➡️ Ke Timur: Alun-Alun Desa, Balai Desa (Bundel), Bengkel & Gua Tambang\n⬆️ Ke Utara: Hutan Rahasia & Onsen\n⬇️ Ke Selatan: Pantai Selatan',
    },
    {
      tx: 13,
      ty: 21,
      kind: 'sign',
      title: 'Jalan ke Pantai Selatan',
      text: '🏖️ Ke Selatan: Pantai Selatan!\nPancing ikan laut di dermaga, kumpulkan Kerang Mutiara, & gelar Piknik Romantis berdua.',
    },
  ];
  if (!forestUnlocked) {
    for (const bx of [14, 15, 16]) {
      interactables.push({ tx: bx, ty: 1, kind: 'forest_gate', title: 'Jembatan Hutan Rahasia (Terkunci)' });
    }
  }
  if (!greenhouseUnlocked) {
    interactables.push(
      { tx: 28, ty: 5, kind: 'greenhouse_locked', title: 'Rumah Kaca (Terkunci)' },
      { tx: 29, ty: 5, kind: 'greenhouse_locked', title: 'Rumah Kaca (Terkunci)' }
    );
  }

  return {
    id: 'farm',
    title: 'Kebun Kita',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 7, ty: 8 },
  };
}

function buildHouseMap(level: 1 | 2 | 3 = 1): MapDefinition {
  const W = level === 3 ? 20 : level === 2 ? 16 : 12;
  const H = level === 3 ? 15 : level === 2 ? 12 : 10;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: (x + y) % 2 === 0 ? 137 : 159, layer: 'ground' });
    }
  }
  // Cozy center rug
  const rugX1 = level === 3 ? 6 : level === 2 ? 5 : 4;
  const rugX2 = level === 3 ? 13 : level === 2 ? 10 : 7;
  const rugY1 = level === 3 ? 6 : level === 2 ? 5 : 4;
  const rugY2 = level === 3 ? 10 : level === 2 ? 8 : 6;
  for (let y = rugY1; y <= rugY2; y++) {
    for (let x = rugX1; x <= rugX2; x++) {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 12, layer: 'ground' });
    }
  }
  // Lv.3 Mansion north-east trophy sunroom alcove rug
  if (level === 3) {
    for (let y = 2; y <= 4; y++) {
      for (let x = 11; x <= 14; x++) {
        stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 12, layer: 'ground' });
      }
    }
  }

  // Walls
  for (let x = 0; x < W; x++) {
    solid[0][x] = true;
    solid[H - 1][x] = true;
    stamps.push({ sheet: 'interior_wall', tx: x, ty: 0, frame: x === 0 ? 5 : x === W - 1 ? 9 : 6, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_wall', tx: x, ty: H - 1, frame: x === 0 ? 45 : x === W - 1 ? 49 : 46, layer: 'ground', solid: true });
  }
  for (let y = 1; y < H - 1; y++) {
    solid[y][0] = true;
    solid[y][W - 1] = true;
    stamps.push({ sheet: 'interior_wall', tx: 0, ty: y, frame: 15, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_wall', tx: W - 1, ty: y, frame: 19, layer: 'ground', solid: true });
  }

  // Exit doormat
  const doorX = level === 3 ? 9 : level === 2 ? 7 : 6;
  solid[H - 1][doorX] = false;
  stamps.push({ sheet: 'interior_floor', tx: doorX, ty: H - 1, frame: 137, layer: 'ground' });
  stamps.push({ sheet: 'element', tx: doorX, ty: H - 2, frame: 150, layer: 'decor' });

  // Double couple bed
  const bedX = level === 3 ? 16 : level === 2 ? 12 : 8;
  stampRect(
    stamps,
    solid,
    'bed',
    bedX,
    2,
    [
      [42, 43],
      [56, 57],
      [70, 71],
    ],
    'decor',
    0
  );

  // Bookshelf & dresser (Dresser at x=5..6 acts as Interior Decor & Wallpaper Catalog!)
  stampRect(stamps, solid, 'element', 2, 1, [[120, 121], [136, 137]], 'decor', 0);
  stampRect(stamps, solid, 'element', 5, 1, [[118, 119], [134, 135]], 'decor', 0);
  if (level >= 2) {
    stampRect(stamps, solid, 'element', 8, 1, [[122, 123], [138, 139]], 'decor', 0);
  }
  if (level === 3) {
    stampRect(stamps, solid, 'element', 12, 1, [[120, 121], [136, 137]], 'decor', 0);
    stampRect(stamps, solid, 'element', W - 2, H - 4, [[112], [128]], 'decor', 1);
  }

  // 📺 Harvest Moon Interactive TV at (4, 1)
  stamps.push({ sheet: 'element', tx: 4, ty: 1, frame: 118, layer: 'decor', solid: true });
  solid[1][4] = true;

  // Cozy Kitchen Stove & Cooking Pot at (1, 3..4)
  stamps.push({ sheet: 'element', tx: 1, ty: 3, frame: 12, layer: 'decor', solid: true });
  stamps.push({ sheet: 'element', tx: 1, ty: 4, frame: 24, layer: 'decor', solid: true });
  solid[3][1] = true;
  solid[4][1] = true;

  // Dining table
  stampRect(stamps, solid, 'element', 3, 5, [[162, 163, 164]], 'decor', 0);
  // Potted plant
  stampRect(stamps, solid, 'element', 1, H - 4, [[112], [128]], 'decor', 1);

  const portals: Portal[] = [
    { tx: doorX, ty: H - 1, toMap: 'farm', toTx: 7, toTy: 7, toDir: 'down' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 1, ty: 3, kind: 'kitchen', title: 'Dapur Kita' },
    { tx: 1, ty: 4, kind: 'kitchen', title: 'Dapur Kita' },
    { tx: 2, ty: 2, kind: 'story_book', title: '📖 Buku Kisah Desa & Rapor' },
    { tx: 3, ty: 2, kind: 'story_book', title: '📖 Buku Kisah Desa & Rapor' },
    { tx: 4, ty: 1, kind: 'tv', title: '📺 TV Rumah (Cuaca, Masak, Shopping)' },
    { tx: 5, ty: 2, kind: 'house_decor', title: 'Katalog Gaya & Dekorasi Rumah' },
    { tx: 6, ty: 2, kind: 'house_decor', title: 'Katalog Gaya & Dekorasi Rumah' },
  ];
  for (let by = 2; by <= 4; by++) {
    for (let bx = bedX; bx <= bedX + 1; bx++) {
      interactables.push({ tx: bx, ty: by, kind: 'bed', title: 'Kasur Berdua' });
    }
  }

  return {
    id: 'house',
    title: level === 3 ? 'Mansion Kita (Lv.3)' : level === 2 ? 'Villa Kita (Lv.2)' : 'Rumah Kita',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: doorX, ty: H - 3 },
  };
}

function buildVillageMap(): MapDefinition {
  const W = 26;
  const H = 20;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  let seed = 99;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = rnd();
      const frame = r < 0.78 ? 264 : r < 0.88 ? 266 : 268;
      stamps.push({ sheet: 'floor', tx: x, ty: y, frame, layer: 'ground' });
    }
  }

  // Borders (West opening y=9..11 back to Farm; North opening x=13..14 to Gua Tambang!)
  for (let x = 0; x < W; x++) {
    if (x < 13 || x > 14) {
      solid[0][x] = true;
      solid[1][x] = true;
    }
    solid[H - 1][x] = true;
    solid[H - 2][x] = true;
  }
  for (let y = 0; y < H; y++) {
    solid[y][W - 1] = true;
    solid[y][W - 2] = true;
    if (y < 9 || y > 11) {
      solid[y][0] = true;
      solid[y][1] = true;
    }
  }

  const tree2x2 = (kind: 'green' | 'sakura') =>
    kind === 'sakura' ? [[14, 15], [38, 39]] : [[0, 1], [24, 25]];

  for (let x = 0; x < W; x += 2) {
    if (x < 12 || x > 14) {
      stampRect(stamps, solid, 'nature', x, 0, tree2x2(x % 4 === 0 ? 'sakura' : 'green'), 'decor', 0);
    }
    stampRect(stamps, solid, 'nature', x, H - 2, tree2x2(x % 6 === 0 ? 'sakura' : 'green'), 'decor', 0);
  }
  for (let y = 2; y < H - 2; y += 2) {
    stampRect(stamps, solid, 'nature', W - 2, y, tree2x2(y % 4 === 0 ? 'sakura' : 'green'), 'decor', 0);
    if (y < 8 || y > 11) {
      stampRect(stamps, solid, 'nature', 0, y, tree2x2('green'), 'decor', 0);
    }
  }

  const setDirt = (x: number, y: number) => {
    stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 177, layer: 'ground' });
  };
  for (let x = 0; x <= 19; x++) {
    setDirt(x, 9);
    setDirt(x, 10);
    setDirt(x, 11);
  }
  for (let y = 7; y <= 14; y++) {
    for (let x = 8; x <= 17; x++) {
      setDirt(x, y);
    }
  }
  // North path to Gua Tambang (Mine)
  for (let y = 0; y <= 7; y++) {
    setDirt(13, y);
    setDirt(14, y);
  }
  for (let y = 14; y <= 17; y++) setDirt(13, y);
  for (let x = 13; x <= 22; x++) setDirt(x, 17);
  for (let x = 5; x <= 8; x++) setDirt(x, 14);
  for (let x = 15; x <= 23; x++) setDirt(x, 7);
  for (let x = 20; x <= 23; x++) setDirt(x, 6);

  // Toko Benih Pak Budi (9..11, 3..5)
  stampRect(stamps, solid, 'house', 9, 3, [[16, 17, 18], [49, 50, 51], [82, 83, 84]], 'decor', 0);
  // Rumah Bu Siti (16..19, 3..5)
  stampRect(stamps, solid, 'house', 16, 3, [[12, 13, 14, 15], [45, 46, 47, 48], [78, 79, 80, 81]], 'decor', 0);
  // Balai Desa / Community Center (21..23, 3..5)
  stampRect(stamps, solid, 'house', 21, 3, [[0, 1, 2], [33, 34, 35], [66, 67, 68]], 'decor', 0);
  // Bengkel & Balai Kayu Kang Joko (15..17, 14..16)
  stampRect(stamps, solid, 'house', 15, 14, [[26, 27, 28], [59, 60, 61], [92, 93, 94]], 'decor', 0);
  // Museum & Koleksi Desa (20..22, 14..16)
  stampRect(stamps, solid, 'house', 20, 14, [[16, 17, 18], [49, 50, 51], [82, 83, 84]], 'decor', 0);

  // Public Smelting Furnace right next to Kang Joko's Workshop at (18, 15)
  stamps.push({ sheet: 'element', tx: 18, ty: 15, frame: 12, layer: 'decor', solid: true });
  solid[15][18] = true;

  // Village well in center square (12, 9..10)
  stampRect(stamps, solid, 'element', 12, 9, [[23], [39]], 'decor', 0);
  water[9][12] = true;
  water[10][12] = true;

  // Community quest & calendar board at (7, 7)
  stamps.push({ sheet: 'element', tx: 7, ty: 7, frame: 33, layer: 'decor', solid: true });
  solid[7][7] = true;

  // Cozy Festival Stall / Stand in south-west plaza (9..10, 12..13)
  stampRect(stamps, solid, 'desert', 9, 12, [[202, 203], [222, 223]], 'decor', 0);

  // Mine signpost at (12, 2) & Adventurer Guild Board at (15, 2)
  stamps.push({ sheet: 'element', tx: 12, ty: 2, frame: 32, layer: 'decor', solid: true });
  solid[2][12] = true;
  stamps.push({ sheet: 'element', tx: 15, ty: 2, frame: 33, layer: 'decor', solid: true });
  solid[2][15] = true;

  stampRect(stamps, solid, 'nature', 4, 4, tree2x2('sakura'), 'decor', 0);
  stampRect(stamps, solid, 'nature', 21, 9, tree2x2('sakura'), 'decor', 0);
  for (const [fx, fy, fr] of [
    [5, 13, 267], [6, 13, 270], [5, 15, 264], [7, 15, 267], [19, 12, 264], [20, 8, 270],
  ] as [number, number, number][]) {
    stamps.push({ sheet: 'nature', tx: fx, ty: fy, frame: fr, layer: 'decor' });
  }

  // 🧚 Pondok Kurcaci Kebun (Harvest Sprites Hut) at south-west garden (3..4, 15..16)
  setDirt(4, 14);
  stampRect(stamps, solid, 'house', 3, 15, [[26, 28], [92, 94]], 'decor', 0);
  stamps.push({ sheet: 'element', tx: 5, ty: 16, frame: 32, layer: 'decor', solid: true });
  solid[16][5] = true;

  const portals: Portal[] = [
    { tx: 0, ty: 9, toMap: 'farm', toTx: 32, toTy: 10, toDir: 'left' },
    { tx: 0, ty: 10, toMap: 'farm', toTx: 32, toTy: 11, toDir: 'left' },
    { tx: 0, ty: 11, toMap: 'farm', toTx: 32, toTy: 12, toDir: 'left' },
    { tx: 13, ty: 0, toMap: 'mine', toTx: 9, toTy: 13, toDir: 'up' },
    { tx: 14, ty: 0, toMap: 'mine', toTx: 10, toTy: 13, toDir: 'up' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 10, ty: 5, kind: 'shop', title: 'Toko Benih Pak Budi' },
    { tx: 12, ty: 10, kind: 'well', title: 'Sumur Desa' },
    { tx: 7, ty: 7, kind: 'board', title: 'Papan Pesanan & Kalender' },
    { tx: 3, ty: 15, kind: 'sprites_hut', title: '🧚 Pondok Kurcaci Kebun' },
    { tx: 4, ty: 15, kind: 'sprites_hut', title: '🧚 Pondok Kurcaci Kebun' },
    { tx: 3, ty: 16, kind: 'sprites_hut', title: '🧚 Pondok Kurcaci Kebun' },
    { tx: 4, ty: 16, kind: 'sprites_hut', title: '🧚 Pondok Kurcaci Kebun' },
    { tx: 5, ty: 16, kind: 'sprites_hut', title: '🧚 Pondok Kurcaci Kebun' },
    { tx: 21, ty: 5, kind: 'community_hall', title: 'Balai Desa (Bundel)' },
    { tx: 22, ty: 5, kind: 'community_hall', title: 'Balai Desa (Bundel)' },
    { tx: 23, ty: 5, kind: 'community_hall', title: 'Balai Desa (Bundel)' },
    { tx: 15, ty: 16, kind: 'blacksmith', title: 'Bengkel Kang Joko' },
    { tx: 16, ty: 16, kind: 'blacksmith', title: 'Bengkel Kang Joko' },
    { tx: 17, ty: 16, kind: 'blacksmith', title: 'Bengkel Kang Joko' },
    { tx: 20, ty: 16, kind: 'museum', title: 'Museum & Koleksi Desa' },
    { tx: 21, ty: 16, kind: 'museum', title: 'Museum & Koleksi Desa' },
    { tx: 22, ty: 16, kind: 'museum', title: 'Museum & Koleksi Desa' },
    { tx: 18, ty: 15, kind: 'furnace_public', title: 'Tungku Peleburan Desa' },
    { tx: 9, ty: 13, kind: 'festival', title: 'Panggung Festival Desa' },
    { tx: 10, ty: 13, kind: 'festival', title: 'Panggung Festival Desa' },
    { tx: 15, ty: 2, kind: 'guild', title: 'Papan Buruan Guild Petualang' },
    {
      tx: 12,
      ty: 2,
      kind: 'sign',
      title: 'Arah Gua Tambang',
      text: '⛏️ Ke Utara: Gua Tambang Our Village (10 Lantai + Boss Co-op!)\nBawa Beliung & Pedang — kalahkan Slime/Monster, temukan Tangga Turun, & hadapi Boss di Lantai 5 & 10!',
    },
  ];

  return {
    id: 'village',
    title: 'Alun-Alun Desa',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 3, ty: 10 },
  };
}

function buildMineMap(): MapDefinition {
  const W = 20;
  const H = 16;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  let seed = 77;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Dark stone cavern floor
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const r = rnd();
      const f = r < 0.65 ? 298 : r < 0.8 ? 320 : r < 0.9 ? 321 : 344;
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: f, layer: 'ground' });
    }
  }

  // Stone dungeon/mine walls around perimeter (south exit at x=9..10)
  for (let x = 0; x < W; x++) {
    solid[0][x] = true;
    solid[1][x] = true;
    stamps.push({ sheet: 'interior_dungeon', tx: x, ty: 0, frame: 163, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_dungeon', tx: x, ty: 1, frame: 179, layer: 'ground', solid: true });
    if (x < 9 || x > 10) {
      solid[H - 1][x] = true;
      stamps.push({ sheet: 'interior_dungeon', tx: x, ty: H - 1, frame: 307, layer: 'ground', solid: true });
    } else {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: H - 1, frame: 298, layer: 'ground' });
    }
  }
  for (let y = 1; y < H - 1; y++) {
    solid[y][0] = true;
    solid[y][W - 1] = true;
    stamps.push({ sheet: 'interior_dungeon', tx: 0, ty: y, frame: 209, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_dungeon', tx: W - 1, ty: y, frame: 214, layer: 'ground', solid: true });
  }

  // Stairs / Ladder to switch mine floors (1..5) at (10, 2)
  stamps.push({ sheet: 'element', tx: 10, ty: 2, frame: 182, layer: 'decor', solid: true });
  solid[2][10] = true;

  // Warm torches flanking cave entrance & ladder
  for (const [tx, ty] of [[8, 2], [12, 2], [8, 13], [11, 13]] as [number, number][]) {
    stamps.push({ sheet: 'camp', tx, ty, frame: 174, layer: 'decor', solid: true });
    solid[ty][tx] = true;
  }

  const portals: Portal[] = [
    { tx: 9, ty: H - 1, toMap: 'village', toTx: 13, toTy: 2, toDir: 'down' },
    { tx: 10, ty: H - 1, toMap: 'village', toTx: 14, toTy: 2, toDir: 'down' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 10, ty: 2, kind: 'mine_ladder', title: 'Tangga Gua Tambang' },
  ];

  return {
    id: 'mine',
    title: 'Gua Tambang',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 9, ty: 13 },
  };
}

function buildBeachMap(): MapDefinition {
  const W = 26;
  const H = 18;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  let seed = 123;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Top grassy border (y=0..2), golden beach sand (y=3..10), shimmering ocean (y=11..17)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y <= 2) {
        const f = rnd() < 0.75 ? 264 : 266;
        stamps.push({ sheet: 'floor', tx: x, ty: y, frame: f, layer: 'ground' });
      } else if (y <= 10) {
        const r = rnd();
        const f = r < 0.75 ? 23 : r < 0.9 ? 64 : 65;
        stamps.push({ sheet: 'floor', tx: x, ty: y, frame: f, layer: 'ground' });
      } else {
        const f = y === 11 ? 1 : 29;
        stamps.push({ sheet: 'water', tx: x, ty: y, frame: f, layer: 'ground', solid: true });
        solid[y][x] = true;
        water[y][x] = true;
      }
    }
  }

  // Side walls & north trees (north exit x=12..14 back to Farm)
  for (let x = 0; x < W; x++) {
    if (x < 12 || x > 14) {
      solid[0][x] = true;
      solid[1][x] = true;
    }
  }
  for (let y = 0; y < H; y++) {
    solid[y][0] = true;
    solid[y][W - 1] = true;
  }

  // North lush border trees
  const tree2x2 = [[0, 1], [24, 25]];
  for (let x = 0; x < W; x += 2) {
    if (x < 11 || x > 14) {
      stampRect(stamps, solid, 'nature', x, 0, tree2x2, 'decor', 0);
    }
  }

  // Dirt entry path at x=12..14, y=0..3
  for (let y = 0; y <= 3; y++) {
    for (let x = 12; x <= 14; x++) {
      stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 177, layer: 'ground' });
    }
  }

  // Tropical Palm Trees along the beach
  const palm2x2 = [[90, 91], [110, 111]];
  stampRect(stamps, solid, 'desert', 3, 3, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 20, 3, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 22, 6, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 2, 7, palm2x2, 'decor', 0);

  // Romantic Beach Picnic Blanket (walkable decor!) at (5..6, 7..8)
  stamps.push({ sheet: 'camp', tx: 5, ty: 7, frame: 123, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 6, ty: 7, frame: 124, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 5, ty: 8, frame: 146, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 6, ty: 8, frame: 147, layer: 'decor' });

  // Crackling Beach Campfire at (8..9, 7..8)
  stampRect(stamps, solid, 'camp', 8, 7, [[127, 128], [150, 151]], 'decor', 0);

  // Cozy Beach Tent at (18..20, 5..7)
  stampRect(stamps, solid, 'camp', 18, 5, [[4, 5, 6], [27, 28, 29], [50, 51, 52]], 'decor', 0);

  // Wooden Fishing Pier extending into Ocean at x=12..14, y=10..14!
  for (let y = 10; y <= 14; y++) {
    for (let x = 12; x <= 14; x++) {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 137, layer: 'ground' });
      solid[y][x] = false;
      water[y][x] = false;
    }
  }
  // East Wooden Boat Pier for Pulau Kenangan at x=19..20, y=10..13!
  for (let y = 10; y <= 13; y++) {
    for (let x = 19; x <= 20; x++) {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 137, layer: 'ground' });
      solid[y][x] = false;
      water[y][x] = false;
    }
  }
  // Pier lantern posts
  stamps.push({ sheet: 'camp', tx: 11, ty: 10, frame: 144, layer: 'decor', solid: true });
  solid[10][11] = true;
  stamps.push({ sheet: 'camp', tx: 15, ty: 10, frame: 144, layer: 'decor', solid: true });
  solid[10][15] = true;
  stamps.push({ sheet: 'camp', tx: 21, ty: 10, frame: 144, layer: 'decor', solid: true });
  solid[10][21] = true;

  const portals: Portal[] = [
    { tx: 12, ty: 0, toMap: 'farm', toTx: 14, toTy: 21, toDir: 'up' },
    { tx: 13, ty: 0, toMap: 'farm', toTx: 15, toTy: 21, toDir: 'up' },
    { tx: 14, ty: 0, toMap: 'farm', toTx: 16, toTy: 21, toDir: 'up' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 8, ty: 7, kind: 'campfire', title: 'Api Unggun Pantai' },
    { tx: 9, ty: 7, kind: 'campfire', title: 'Api Unggun Pantai' },
    { tx: 8, ty: 8, kind: 'campfire', title: 'Api Unggun Pantai' },
    { tx: 9, ty: 8, kind: 'campfire', title: 'Api Unggun Pantai' },
    { tx: 5, ty: 7, kind: 'picnic', title: 'Selimut Piknik Pantai' },
    { tx: 6, ty: 7, kind: 'picnic', title: 'Selimut Piknik Pantai' },
    { tx: 5, ty: 8, kind: 'picnic', title: 'Selimut Piknik Pantai' },
    { tx: 6, ty: 8, kind: 'picnic', title: 'Selimut Piknik Pantai' },
    { tx: 19, ty: 13, kind: 'island_boat', title: 'Perahu ke Pulau Kenangan' },
    { tx: 20, ty: 13, kind: 'island_boat', title: 'Perahu ke Pulau Kenangan' },
    { tx: 19, ty: 14, kind: 'island_boat', title: 'Perahu ke Pulau Kenangan' },
    { tx: 20, ty: 14, kind: 'island_boat', title: 'Perahu ke Pulau Kenangan' },
  ];

  return {
    id: 'beach',
    title: 'Pantai Selatan',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 13, ty: 2 },
  };
}

function buildForestMap(): MapDefinition {
  const W = 26;
  const H = 20;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);
  const onsen = makeGrid(W, H, false);

  let seed = 314;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Deep forest moss & grass floor
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = rnd();
      const f = r < 0.65 ? 264 : r < 0.82 ? 265 : r < 0.92 ? 266 : 268;
      stamps.push({ sheet: 'floor', tx: x, ty: y, frame: f, layer: 'ground' });
    }
  }

  // Solid lush perimeter (south opening x=12..14 back to Farm)
  for (let x = 0; x < W; x++) {
    solid[0][x] = true;
    solid[1][x] = true;
    if (x < 12 || x > 14) {
      solid[H - 1][x] = true;
      solid[H - 2][x] = true;
    }
  }
  for (let y = 0; y < H; y++) {
    solid[y][0] = true;
    solid[y][1] = true;
    solid[y][W - 1] = true;
    solid[y][W - 2] = true;
  }

  const tree2x2 = (kind: 'pine' | 'sakura' | 'green') =>
    kind === 'pine' ? [[2, 3], [26, 27]] : kind === 'sakura' ? [[14, 15], [38, 39]] : [[0, 1], [24, 25]];

  for (let x = 0; x < W; x += 2) {
    stampRect(stamps, solid, 'nature', x, 0, tree2x2(x % 6 === 0 ? 'sakura' : 'pine'), 'decor', 0);
    if (x < 12 || x > 14) {
      stampRect(stamps, solid, 'nature', x, H - 2, tree2x2(x % 4 === 0 ? 'pine' : 'green'), 'decor', 0);
    }
  }
  for (let y = 2; y < H - 2; y += 2) {
    stampRect(stamps, solid, 'nature', 0, y, tree2x2('pine'), 'decor', 0);
    stampRect(stamps, solid, 'nature', W - 2, y, tree2x2(y % 4 === 0 ? 'sakura' : 'pine'), 'decor', 0);
  }

  // Forest dirt trail: south entry up to central clearing, west to Picnic & Stumps, east to Onsen!
  const setDirt = (x: number, y: number) => {
    stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 177, layer: 'ground' });
  };
  for (let y = 6; y < H; y++) {
    setDirt(12, y);
    setDirt(13, y);
    setDirt(14, y);
  }
  for (let x = 6; x <= 16; x++) {
    setDirt(x, 12);
    setDirt(x, 13);
  }
  for (let x = 12; x <= 16; x++) {
    setDirt(x, 7);
    setDirt(x, 8);
  }

  // ♨️ Steaming Hot Spring (Kolam Air Panas / Onsen) at x=16..22, y=4..9
  // Outer rocky wooden rim on top/bottom/east, open walkable shallow warm pool at x=17..21, y=5..8!
  for (let y = 4; y <= 9; y++) {
    for (let x = 16; x <= 22; x++) {
      const isEdge = y === 4 || y === 9 || x === 16 || x === 22;
      const isEntry = x === 16 && (y === 6 || y === 7);
      if (isEntry) {
        stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 137, layer: 'ground' });
        solid[y][x] = false;
      } else if (isEdge) {
        let f = 197;
        if (y === 4 && x === 16) f = 168;
        else if (y === 4 && x === 22) f = 170;
        else if (y === 9 && x === 16) f = 224;
        else if (y === 9 && x === 22) f = 226;
        else if (y === 4) f = 169;
        else if (y === 9) f = 225;
        else if (x === 16) f = 196;
        else if (x === 22) f = 198;
        stamps.push({ sheet: 'water', tx: x, ty: y, frame: f, layer: 'ground', solid: true });
        solid[y][x] = true;
      } else {
        // Walkable steaming warm Onsen water!
        stamps.push({ sheet: 'water', tx: x, ty: y, frame: 197, layer: 'ground' });
        solid[y][x] = false;
        onsen[y][x] = true;
      }
    }
  }
  // Onsen lanterns flanking entrance
  stamps.push({ sheet: 'camp', tx: 15, ty: 5, frame: 144, layer: 'decor', solid: true });
  solid[5][15] = true;
  stamps.push({ sheet: 'camp', tx: 15, ty: 8, frame: 144, layer: 'decor', solid: true });
  solid[8][15] = true;

  // Romantic Forest Picnic Blanket at (5..6, 13..14)
  stamps.push({ sheet: 'camp', tx: 5, ty: 13, frame: 123, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 6, ty: 13, frame: 124, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 5, ty: 14, frame: 146, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 6, ty: 14, frame: 147, layer: 'decor' });

  // Scenic Sakura & Pine trees inside forest (leaving clearings for stumps & forage)
  stampRect(stamps, solid, 'nature', 3, 2, tree2x2('sakura'), 'decor', 0);
  stampRect(stamps, solid, 'nature', 9, 2, tree2x2('pine'), 'decor', 0);
  stampRect(stamps, solid, 'nature', 3, 15, tree2x2('sakura'), 'decor', 0);
  stampRect(stamps, solid, 'nature', 21, 14, tree2x2('sakura'), 'decor', 0);

  // Wildflowers
  for (const [fx, fy, fr] of [
    [7, 11, 267], [8, 14, 270], [11, 6, 264], [15, 11, 267], [18, 11, 270],
  ] as [number, number, number][]) {
    stamps.push({ sheet: 'nature', tx: fx, ty: fy, frame: fr, layer: 'decor' });
  }

  // ✨ Kolam Dewi Panen (Harvest Goddess Pond) at north-west clearing (6..8, 4..5)
  for (let gy = 4; gy <= 5; gy++) {
    for (let gx = 6; gx <= 8; gx++) {
      stamps.push({ sheet: 'water', tx: gx, ty: gy, frame: 197, layer: 'ground', solid: true });
      solid[gy][gx] = true;
      water[gy][gx] = true;
    }
  }
  stamps.push({ sheet: 'element', tx: 7, ty: 6, frame: 33, layer: 'decor', solid: true });
  solid[6][7] = true;

  // Onsen welcome sign at (15, 9)
  stamps.push({ sheet: 'element', tx: 15, ty: 9, frame: 32, layer: 'decor', solid: true });
  solid[9][15] = true;

  const portals: Portal[] = [
    { tx: 12, ty: H - 1, toMap: 'farm', toTx: 14, toTy: 2, toDir: 'down' },
    { tx: 13, ty: H - 1, toMap: 'farm', toTx: 15, toTy: 2, toDir: 'down' },
    { tx: 14, ty: H - 1, toMap: 'farm', toTx: 16, toTy: 2, toDir: 'down' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 6, ty: 5, kind: 'goddess_shrine', title: '✨ Kolam Dewi Panen' },
    { tx: 7, ty: 5, kind: 'goddess_shrine', title: '✨ Kolam Dewi Panen' },
    { tx: 8, ty: 5, kind: 'goddess_shrine', title: '✨ Kolam Dewi Panen' },
    { tx: 7, ty: 6, kind: 'goddess_shrine', title: '✨ Kolam Dewi Panen' },
    {
      tx: 15,
      ty: 9,
      kind: 'onsen',
      title: '♨️ Kolam Air Panas (Onsen)',
      text: 'Masuk ke kolam air panas untuk berendam! Energi ⚡ & HP ❤️ pulih otomatis — bawa Telur Segar ke sini untuk merebus Telur Rebus Onsen! 🥚♨️',
    },
    { tx: 5, ty: 13, kind: 'picnic', title: 'Selimut Piknik Hutan' },
    { tx: 6, ty: 13, kind: 'picnic', title: 'Selimut Piknik Hutan' },
    { tx: 5, ty: 14, kind: 'picnic', title: 'Selimut Piknik Hutan' },
    { tx: 6, ty: 14, kind: 'picnic', title: 'Selimut Piknik Hutan' },
  ];

  return {
    id: 'forest',
    title: 'Hutan Rahasia & Onsen',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    onsen,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 13, ty: 17 },
  };
}

function buildGreenhouseMap(): MapDefinition {
  const W = 14;
  const H = 12;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  // Warm sunlit wood floor around perimeter + rich fertile soil bed at (4..9, 4..7) = 24 all-season plots!
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const inBed = x >= 4 && x <= 9 && y >= 4 && y <= 7;
      if (inBed) {
        stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 264, layer: 'ground' });
        tillable[y][x] = true;
      } else {
        stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: (x + y) % 2 === 0 ? 137 : 159, layer: 'ground' });
      }
    }
  }

  // Walls
  for (let x = 0; x < W; x++) {
    solid[0][x] = true;
    solid[H - 1][x] = true;
    stamps.push({ sheet: 'interior_wall', tx: x, ty: 0, frame: x === 0 ? 5 : x === W - 1 ? 9 : 6, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_wall', tx: x, ty: H - 1, frame: x === 0 ? 45 : x === W - 1 ? 49 : 46, layer: 'ground', solid: true });
  }
  for (let y = 1; y < H - 1; y++) {
    solid[y][0] = true;
    solid[y][W - 1] = true;
    stamps.push({ sheet: 'interior_wall', tx: 0, ty: y, frame: 15, layer: 'ground', solid: true });
    stamps.push({ sheet: 'interior_wall', tx: W - 1, ty: y, frame: 19, layer: 'ground', solid: true });
  }

  // Exit doormat at (7, H - 1)
  solid[H - 1][7] = false;
  stamps.push({ sheet: 'interior_floor', tx: 7, ty: H - 1, frame: 137, layer: 'ground' });
  stamps.push({ sheet: 'element', tx: 7, ty: H - 2, frame: 150, layer: 'decor' });

  // Water basin for refilling watering can at (2, 2..3)
  stampRect(stamps, solid, 'element', 2, 2, [[23], [39]], 'decor', 0);
  water[2][2] = true;
  water[3][2] = true;

  // Decorative plants inside greenhouse
  stampRect(stamps, solid, 'element', 11, 2, [[112], [128]], 'decor', 1);
  stampRect(stamps, solid, 'element', 11, 7, [[112], [128]], 'decor', 1);
  stampRect(stamps, solid, 'element', 2, 7, [[112], [128]], 'decor', 1);

  // Greenhouse info sign at (6, 2)
  stamps.push({ sheet: 'element', tx: 6, ty: 2, frame: 32, layer: 'decor', solid: true });
  solid[2][6] = true;

  const portals: Portal[] = [
    { tx: 7, ty: H - 1, toMap: 'farm', toTx: 28, toTy: 6, toDir: 'down' },
  ];

  const interactables: InteractablePoint[] = [
    { tx: 2, ty: 3, kind: 'well', title: 'Bak Air Rumah Kaca' },
    {
      tx: 6,
      ty: 2,
      kind: 'sign',
      title: 'Rumah Kaca Segala Musim',
      text: '🌿 Selamat datang di Rumah Kaca Kita!\nTanam benih dari MUSIM APA SAJA (termasuk Stroberi, Semangka, & Labu saat Musim Dingin!) — tanaman di sini tidak akan pernah layu!',
    },
  ];

  return {
    id: 'greenhouse',
    title: 'Rumah Kaca Kita',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 7, ty: H - 2 },
  };
}

function buildIslandMap(): MapDefinition {
  const W = 26;
  const H = 20;
  const stamps: TileStamp[] = [];
  const solid = makeGrid(W, H, false);
  const water = makeGrid(W, H, false);
  const tillable = makeGrid(W, H, false);

  let seed = 404;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Surrounding sparkling turquoise ocean, golden tropical sand ring, lush inner tropical meadow
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const isOcean = x <= 1 || x >= W - 2 || y <= 1 || y >= H - 2;
      const isSand = !isOcean && (x <= 4 || x >= W - 5 || y <= 3 || y >= H - 4);
      if (isOcean) {
        const f = y === 1 || y === H - 2 ? 1 : 29;
        stamps.push({ sheet: 'water', tx: x, ty: y, frame: f, layer: 'ground', solid: true });
        solid[y][x] = true;
        water[y][x] = true;
      } else if (isSand) {
        const r = rnd();
        stamps.push({ sheet: 'floor', tx: x, ty: y, frame: r < 0.78 ? 23 : r < 0.9 ? 64 : 65, layer: 'ground' });
      } else {
        const r = rnd();
        stamps.push({ sheet: 'floor', tx: x, ty: y, frame: r < 0.78 ? 264 : r < 0.9 ? 266 : 268, layer: 'ground' });
      }
    }
  }

  // West wooden boat pier connecting back to Pantai Selatan (x=1..4, y=10..11)
  for (let y = 10; y <= 11; y++) {
    for (let x = 1; x <= 4; x++) {
      stamps.push({ sheet: 'interior_floor', tx: x, ty: y, frame: 137, layer: 'ground' });
      solid[y][x] = false;
      water[y][x] = false;
    }
  }

  // Fertile Tropical Soil Patch (all-season! x=7..14, y=8..13)
  for (let y = 8; y <= 13; y++) {
    for (let x = 7; x <= 14; x++) {
      tillable[y][x] = true;
      stamps.push({ sheet: 'floor', tx: x, ty: y, frame: 177, layer: 'ground' });
    }
  }

  // Natural Freshwater Spring Well for watering crops at (6, 8)
  stampRect(stamps, solid, 'element', 6, 7, [[23], [39]], 'decor', 0);
  water[7][6] = true;
  water[8][6] = true;

  // Lush Tropical Palm Trees
  const palm2x2 = [[90, 91], [110, 111]];
  stampRect(stamps, solid, 'desert', 4, 4, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 10, 4, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 15, 4, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 5, 14, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 16, 14, palm2x2, 'decor', 0);
  stampRect(stamps, solid, 'desert', 20, 12, palm2x2, 'decor', 0);

  // Mercusuar Sunset (Romantic Sunset Lighthouse Tower & Deck) at (19..21, 5..7)
  stampRect(stamps, solid, 'house', 19, 5, [[0, 1, 2], [33, 34, 35], [66, 67, 68]], 'decor', 0);
  // Lantern posts lighting the sunset cliff
  stamps.push({ sheet: 'camp', tx: 18, ty: 8, frame: 144, layer: 'decor', solid: true });
  solid[8][18] = true;
  stamps.push({ sheet: 'camp', tx: 22, ty: 8, frame: 144, layer: 'decor', solid: true });
  solid[8][22] = true;

  // Tropical Beach Blanket & Flowers
  stamps.push({ sheet: 'camp', tx: 18, ty: 9, frame: 123, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 19, ty: 9, frame: 124, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 18, ty: 10, frame: 146, layer: 'decor' });
  stamps.push({ sheet: 'camp', tx: 19, ty: 10, frame: 147, layer: 'decor' });

  for (const [fx, fy, fr] of [
    [8, 6, 267], [13, 6, 270], [16, 10, 264], [11, 15, 267], [18, 13, 270],
  ] as [number, number, number][]) {
    stamps.push({ sheet: 'nature', tx: fx, ty: fy, frame: fr, layer: 'decor' });
  }

  const portals: Portal[] = [];
  const interactables: InteractablePoint[] = [
    { tx: 1, ty: 10, kind: 'island_boat', title: 'Berlayar Kembali ke Pantai Selatan' },
    { tx: 1, ty: 11, kind: 'island_boat', title: 'Berlayar Kembali ke Pantai Selatan' },
    { tx: 2, ty: 10, kind: 'island_boat', title: 'Berlayar Kembali ke Pantai Selatan' },
    { tx: 2, ty: 11, kind: 'island_boat', title: 'Berlayar Kembali ke Pantai Selatan' },
    { tx: 6, ty: 8, kind: 'well', title: 'Mata Air Tropis' },
    { tx: 19, ty: 7, kind: 'lighthouse', title: 'Mercusuar Sunset Romantis' },
    { tx: 20, ty: 7, kind: 'lighthouse', title: 'Mercusuar Sunset Romantis' },
    { tx: 21, ty: 7, kind: 'lighthouse', title: 'Mercusuar Sunset Romantis' },
    { tx: 18, ty: 9, kind: 'lighthouse', title: 'Dek Sunset Pulau Kenangan' },
    { tx: 19, ty: 9, kind: 'lighthouse', title: 'Dek Sunset Pulau Kenangan' },
  ];

  return {
    id: 'island',
    title: 'Pulau Kenangan',
    width: W,
    height: H,
    stamps,
    solid,
    water,
    tillable,
    portals,
    interactables,
    npcs: [],
    spawn: { tx: 4, ty: 10 },
  };
}

export const HOUSE_LV2_MAP: MapDefinition = buildHouseMap(2);
export const HOUSE_LV3_MAP: MapDefinition = buildHouseMap(3);
const FARM_VARIANTS: Record<string, MapDefinition> = {
  '00': buildFarmMap(false, false),
  '10': buildFarmMap(true, false),
  '01': buildFarmMap(false, true),
  '11': buildFarmMap(true, true),
};

export const MAPS: Record<MapId, MapDefinition> = {
  farm: FARM_VARIANTS['00'],
  house: buildHouseMap(1),
  village: buildVillageMap(),
  mine: buildMineMap(),
  beach: buildBeachMap(),
  forest: buildForestMap(),
  greenhouse: buildGreenhouseMap(),
  island: buildIslandMap(),
};

export function getMapDef(
  mapId: MapId,
  world?: Pick<WorldState, 'houseLevel' | 'forestUnlocked' | 'greenhouseUnlocked'> | null
): MapDefinition {
  if (mapId === 'house') {
    if (world?.houseLevel === 3) return HOUSE_LV3_MAP;
    if (world?.houseLevel === 2) return HOUSE_LV2_MAP;
  }
  if (mapId === 'farm' && world) {
    const key = `${world.forestUnlocked ? '1' : '0'}${world.greenhouseUnlocked ? '1' : '0'}`;
    return FARM_VARIANTS[key] || FARM_VARIANTS['00'];
  }
  return MAPS[mapId];
}

export function tileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isInBounds(map: MapDefinition, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < map.width && ty < map.height;
}

