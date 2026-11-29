import { describe, expect, it } from 'vitest';
import { COOKING_RECIPES, VILLAGER_BY_ID, getSeasonalShopItems } from './catalog';
import {
  acceptQuest,
  addItem,
  advanceDay,
  buyAnimal,
  buyFromShop,
  canMakeRecipe,
  catchFish,
  celebrateWedding,
  changeMineFloor,
  changePet,
  chestDeposit,
  chestWithdraw,
  completeFestival,
  completeQuest,
  cookRecipe,
  countItem,
  craftRecipe,
  createInitialWorld,
  deserializeWorld,
  eatSlot,
  ensurePlayerInWorld,
  formatClock,
  getFestivalInfo,
  getNpcHearts,
  getSeasonAndYear,
  getShopBuyPrice,
  getVillagerScheduleTarget,
  giftItemToNpc,
  giftItemToPartner,
  interactAt,
  isTileSolid,
  petAnimal,
  processArtisan,
  sellToShop,
  sendLoveLetter,
  serializeWorld,
  shipItem,
  talkToNpc,
  tickWorldClock,
  toggleSleep,
  upgradeHouse,
  upgradeTool,
  useActiveItemAt,
} from './worldLogic';

describe('Our Village worldLogic', () => {
  it('supports full farming loop: hoe -> plant -> water -> grow -> harvest -> ship -> earn gold', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.tomorrowWeather = 'cerah'; // keep day 2 dry for dry-reset assertion
    const host = world.players.host;

    host.selectedSlot = 0; // hoe
    const till = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(till.ok).toBe(true);
    expect(world.plots['10,15']?.tilled).toBe(true);
    expect(host.energy).toBe(98);

    host.selectedSlot = 6; // seed_lobak
    const plant = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(plant.ok).toBe(true);
    expect(world.plots['10,15']?.cropId).toBe('lobak');
    expect(countItem(host, 'seed_lobak')).toBe(5);

    host.selectedSlot = 1; // watering_can
    const water1 = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(water1.ok).toBe(true);
    expect(world.plots['10,15']?.watered).toBe(true);
    expect(host.waterLevel).toBe(19);

    advanceDay(world, false, () => 0.9);
    expect(world.day).toBe(2);
    expect(world.plots['10,15']?.daysGrown).toBe(1);
    expect(world.plots['10,15']?.ripe).toBe(false);
    expect(world.plots['10,15']?.watered).toBe(false);

    world.daySummary = null;
    useActiveItemAt(world, 'host', 'farm', 10, 15);
    advanceDay(world, false, () => 0.9);
    expect(world.plots['10,15']?.ripe).toBe(true);

    world.daySummary = null;
    const harv = useActiveItemAt(world, 'host', 'farm', 10, 15, () => 0.9);
    expect(harv.ok).toBe(true);
    expect(countItem(host, 'crop_lobak')).toBe(1);
    expect(world.plots['10,15']?.cropId).toBeUndefined();

    const slotIdx = host.inventory.findIndex((s) => s?.itemId === 'crop_lobak');
    const shipped = shipItem(world, 'host', slotIdx, 1);
    expect(shipped.ok).toBe(true);
    const goldBefore = world.gold;

    const summary = advanceDay(world, false, () => 0.9);
    expect(summary.totalGold).toBe(50);
    expect(world.gold).toBe(goldBefore + 50);
  });

  it('supports regrowing crops like Strawberry', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    const bought = buyFromShop(world, 'host', 'seed_stroberi', 1);
    expect(bought.ok).toBe(true);
    expect(world.gold).toBe(270);

    const seedSlot = host.inventory.findIndex((s) => s?.itemId === 'seed_stroberi');
    host.selectedSlot = seedSlot;
    useActiveItemAt(world, 'host', 'farm', 7, 14);

    host.selectedSlot = 1;
    for (let d = 0; d < 5; d++) {
      world.daySummary = null;
      useActiveItemAt(world, 'host', 'farm', 7, 14);
      advanceDay(world, false, () => 0.9);
    }
    expect(world.plots['7,14']?.ripe).toBe(true);

    world.daySummary = null;
    const h1 = interactAt(world, 'host', 'farm', 7, 14);
    expect(h1.ok).toBe(true);
    expect(world.plots['7,14']?.cropId).toBe('stroberi');
    expect(world.plots['7,14']?.ripe).toBe(false);

    for (let d = 0; d < 2; d++) {
      world.daySummary = null;
      useActiveItemAt(world, 'host', 'farm', 7, 14);
      advanceDay(world, false, () => 0.9);
    }
    expect(world.plots['7,14']?.ripe).toBe(true);
  });

  it('handles chopping trees, mining rocks, refilling watering can, eating, and selling', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    host.selectedSlot = 2; // axe
    useActiveItemAt(world, 'host', 'farm', 15, 4);
    useActiveItemAt(world, 'host', 'farm', 15, 4);
    const fell = useActiveItemAt(world, 'host', 'farm', 15, 4);
    expect(fell.ok).toBe(true);
    expect(world.obstacles['15,4']?.kind).toBe('stump');
    expect(countItem(host, 'wood')).toBe(4);

    host.selectedSlot = 3; // pickaxe
    useActiveItemAt(world, 'host', 'farm', 14, 7);
    useActiveItemAt(world, 'host', 'farm', 14, 7);
    expect(world.obstacles['14,7']).toBeUndefined();
    expect(countItem(host, 'stone')).toBe(2);

    host.waterLevel = 3;
    host.selectedSlot = 1;
    const refill = useActiveItemAt(world, 'host', 'farm', 25, 16);
    expect(refill.ok).toBe(true);
    expect(host.waterLevel).toBe(20);

    host.energy = 60;
    const ate = eatSlot(world, 'host', 8); // snack_tea
    expect(ate.ok).toBe(true);
    expect(host.energy).toBe(85);

    const woodSlot = host.inventory.findIndex((s) => s?.itemId === 'wood');
    const g0 = world.gold;
    const sold = sellToShop(world, 'host', woodSlot, 4);
    expect(sold.ok).toBe(true);
    expect(world.gold).toBe(g0 + 24);
  });

  it('requires both players in bed to advance day in 2-player co-op and supports gifting', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');

    const s1 = toggleSleep(world, 'host', true);
    expect(s1.ok).toBe(true);
    expect(world.day).toBe(1);
    expect(world.players.host.inBed).toBe(true);

    const s2 = toggleSleep(world, 'guest', true);
    expect(s2.ok).toBe(true);
    expect(world.day).toBe(2);
    expect(world.daySummary?.passedOut).toBe(false);
    expect(world.players.host.inBed).toBe(false);
    expect(world.players.guest.inBed).toBe(false);

    world.daySummary = null;
    const gift = giftItemToPartner(world, 'host', 'guest', 7); // seed_tulip
    expect(gift.ok).toBe(true);
    expect(countItem(world.players.host, 'seed_tulip')).toBe(1);
    expect(countItem(world.players.guest, 'seed_tulip')).toBe(3);
  });

  it('passes out players at 02:00 with half energy and round-trips save serialization', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    expect(formatClock(360)).toBe('06:00');
    expect(formatClock(1440)).toBe('00:00');

    const summary = tickWorldClock(world, 1200);
    expect(summary?.passedOut).toBe(true);
    expect(world.day).toBe(2);
    expect(world.players.host.energy).toBe(50);

    const restored = deserializeWorld(serializeWorld(world));
    expect(restored?.day).toBe(2);
    expect(restored?.players.host.energy).toBe(50);
  });

  it('supports v2 villager schedules, friendship hearts, birthday 2x gifts, perks & shop discount', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Schedule changes over time
    const budi = VILLAGER_BY_ID.pak_budi;
    expect(getVillagerScheduleTarget(budi, 400).place).toBe('Depan Toko Benih');
    expect(getVillagerScheduleTarget(budi, 1100).place).toBe('Dekat Sumur Desa');

    // Talk grants +20 pts once per day
    const t1 = talkToNpc(world, 'host', 'pak_budi');
    expect(t1.ok).toBe(true);
    expect(world.friendships.pak_budi.points).toBe(20);
    talkToNpc(world, 'host', 'pak_budi');
    expect(world.friendships.pak_budi.points).toBe(20);

    // Birthday gift on Day 5 (Pak Budi's birthday) with loved item snack_tea (slot 8) -> +160 pts!
    world.day = 5;
    const g1 = giftItemToNpc(world, 'host', 'pak_budi', 8);
    expect(g1.ok).toBe(true);
    expect(world.friendships.pak_budi.points).toBe(180);
    expect(world.friendships.pak_budi.knownLoves).toContain('snack_tea');

    // Second gift same day blocked
    expect(giftItemToNpc(world, 'host', 'pak_budi', 8).ok).toBe(false);

    // Next day talk -> hits 200 pts (2 hearts) -> triggers 2-heart giftPerk (+2 seed_stroberi!)
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    const t2 = talkToNpc(world, 'host', 'pak_budi');
    expect(t2.ok).toBe(true);
    expect(getNpcHearts(world, 'pak_budi')).toBe(2);
    expect(world.friendships.pak_budi.perkClaimed).toBe(true);
    expect(countItem(host, 'seed_stroberi')).toBe(2);

    // Reaching 3 hearts with Pak Budi unlocks 10% shop discount
    world.friendships.pak_budi.points = 300;
    expect(getShopBuyPrice(world, 'seed_stroberi')).toBe(72); // 10% off 80g
  });

  it('supports v2 story quests, daily delivery quests, and v1->v3 save migration', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Meet 4 villagers -> completes story_meet_4 requirement
    for (const id of ['pak_budi', 'bu_siti', 'kang_joko', 'teh_mei']) {
      talkToNpc(world, 'host', id);
    }
    const talkArga = talkToNpc(world, 'host', 'tuan_arga');
    expect(talkArga.dialogue?.completableQuestId).toBe('story_meet_4');

    const gold0 = world.gold;
    const doneStory = completeQuest(world, 'host', 'story_meet_4');
    expect(doneStory.ok).toBe(true);
    expect(world.gold).toBe(gold0 + 150);
    expect(world.completedQuestCount).toBe(1);

    // Accept and complete a daily delivery quest
    const avail = world.quests.find((q) => q.kind === 'delivery' && q.status === 'available');
    expect(avail).toBeTruthy();
    expect(acceptQuest(world, avail!.id).ok).toBe(true);
    addItem(host, avail!.itemId!, avail!.targetQty);
    const gold1 = world.gold;
    const doneDaily = completeQuest(world, 'host', avail!.id);
    expect(doneDaily.ok).toBe(true);
    expect(world.gold).toBe(gold1 + avail!.rewardGold);

    // v1 save missing friendships/quests/fishing_rod migrates cleanly to v3
    const legacyPlayers = JSON.parse(JSON.stringify(world.players));
    legacyPlayers.host.inventory[5] = null; // simulate old save without fishing_rod
    const v1Raw = JSON.stringify({
      version: 1,
      villageName: 'Our Village',
      day: 3,
      season: 'Musim Semi',
      minutes: 420,
      gold: 500,
      plots: {},
      obstacles: {},
      shippingBin: {},
      catPettedToday: false,
      daySummary: null,
      players: legacyPlayers,
    });
    const migrated = deserializeWorld(v1Raw);
    expect(migrated?.version).toBe(4);
    expect(Object.keys(migrated?.friendships || {}).length).toBe(6);
    expect((migrated?.quests || []).length).toBeGreaterThanOrEqual(5);
    expect(countItem(migrated!.players.host, 'fishing_rod')).toBe(1);
    expect(migrated?.placedObjects).toEqual({});
    expect(migrated?.chests).toEqual({});
    expect(migrated?.animals).toEqual([]);
    expect(migrated?.houseLevel).toBe(1);
    expect(migrated?.couple.petKind).toBe('cat');
    expect(Object.keys(migrated?.mineNodes || {}).length).toBeGreaterThan(0);
    expect(Object.keys(migrated?.beachForage || {}).length).toBeGreaterThan(0);
    expect(migrated?.players.host.toolLevels.hoe).toBe(0);
  });

  it('supports v3 4-season rollover, seasonal planting rules, and rainy auto-watering', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Day 1 -> Day 2 has default tomorrowWeather = 'hujan' -> auto-waters tilled plots!
    const sum2 = advanceDay(world, false, () => 0.9);
    expect(world.weather).toBe('hujan');
    expect(sum2.tomorrowWeather).toBe('hujan');
    expect(world.plots['7,14']?.watered).toBe(true);

    // Hoeing new plot during rain immediately marks it watered
    world.daySummary = null;
    host.selectedSlot = 0;
    const rainTill = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(rainTill.ok).toBe(true);
    expect(world.plots['10,15']?.watered).toBe(true);

    // Plant spring-only lobak on Day 28, then advance to Day 29 (Musim Panas)
    host.selectedSlot = 6; // seed_lobak
    expect(useActiveItemAt(world, 'host', 'farm', 7, 14).ok).toBe(true);
    world.day = 28;
    const sumSummer = advanceDay(world, false, () => 0.9);
    expect(world.season).toBe('Musim Panas');
    expect(sumSummer.seasonChangedTo).toBe('Musim Panas');
    expect(world.plots['7,14']?.cropId).toBeUndefined(); // Spring crop withered on season change

    // Planting Spring seed in Summer is blocked
    world.daySummary = null;
    const wrongSeason = useActiveItemAt(world, 'host', 'farm', 7, 14);
    expect(wrongSeason.ok).toBe(false);

    // Seasonal shop stocks Summer seeds (semangka) instead of Spring-only lobak
    const summerShopIds = getSeasonalShopItems('Musim Panas').map((i) => i.id);
    expect(summerShopIds).toContain('seed_semangka');
    expect(summerShopIds).not.toContain('seed_lobak');

    // Buying & planting semangka succeeds in Summer
    expect(buyFromShop(world, 'host', 'seed_semangka', 1).ok).toBe(true);
    const wmSlot = host.inventory.findIndex((s) => s?.itemId === 'seed_semangka');
    host.selectedSlot = wmSlot;
    expect(useActiveItemAt(world, 'host', 'farm', 7, 14).ok).toBe(true);

    // Year rollover: Day 113 -> Musim Semi Tahun 2
    expect(getSeasonAndYear(113)).toEqual({ season: 'Musim Semi', year: 2, dayOfSeason: 1 });
  });

  it('supports v3 fishing mini-game trigger, catching fish, and story_fish_3 quest', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    host.selectedSlot = 5; // fishing_rod
    // Casting on land fails
    expect(useActiveItemAt(world, 'host', 'farm', 8, 10).ok).toBe(false);

    // Casting on pond water triggers mini-game
    const cast = useActiveItemAt(world, 'host', 'farm', 25, 16, () => 0.1);
    expect(cast.ok).toBe(true);
    expect(cast.sfx).toBe('cast');
    expect(cast.startFishing?.fishId).toBeTruthy();
    expect(host.energy).toBe(97);

    // Catching 3 fish completes story_fish_3 progress for Rino
    expect(catchFish(world, 'host', 'fish_mas').ok).toBe(true);
    expect(catchFish(world, 'host', 'fish_nila').ok).toBe(true);
    expect(catchFish(world, 'host', 'fish_udang').ok).toBe(true);
    expect(world.totalFishCaught).toBe(3);

    const talkRino = talkToNpc(world, 'host', 'rino');
    expect(talkRino.dialogue?.completableQuestId).toBe('story_fish_3');
  });

  it('supports v3 kitchen cooking (ANY_FISH + specific fish) and crafting', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Kitchen interactable inside house opens 'kitchen'
    const openKit = interactAt(world, 'host', 'house', 1, 3);
    expect(openKit.ok).toBe(true);
    expect(openKit.openModal).toBe('kitchen');

    // Sushi requires 1 ANY_FISH + 1 fish_udang (2 fish total)
    const sushiRecipe = COOKING_RECIPES.find((r) => r.id === 'cook_sushi')!;
    addItem(host, 'fish_udang', 1);
    expect(canMakeRecipe(host, sushiRecipe)).toBe(false);

    addItem(host, 'fish_mas', 1);
    expect(canMakeRecipe(host, sushiRecipe)).toBe(true);
    const cooked = cookRecipe(world, 'host', 'cook_sushi');
    expect(cooked.ok).toBe(true);
    expect(cooked.sfx).toBe('cook');
    expect(countItem(host, 'dish_sushi')).toBe(1);
    expect(countItem(host, 'fish_udang')).toBe(0);
    expect(countItem(host, 'fish_mas')).toBe(0);

    // Crafting Sprinkler & Shared Chest
    addItem(host, 'wood', 20);
    addItem(host, 'stone', 10);
    expect(craftRecipe(world, 'host', 'craft_sprinkler').ok).toBe(true);
    expect(craftRecipe(world, 'host', 'craft_chest').ok).toBe(true);
    expect(countItem(host, 'place_sprinkler')).toBe(1);
    expect(countItem(host, 'place_chest')).toBe(1);
  });

  it('supports v3 placed sprinklers auto-watering and shared co-op chest deposit/withdraw/pickup', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.tomorrowWeather = 'cerah';
    const host = world.players.host;
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');

    // Place basic sprinkler at (8, 14) between tilled plots (7, 14) and (9, 14)
    addItem(host, 'place_sprinkler', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'place_sprinkler');
    const placedSp = useActiveItemAt(world, 'host', 'farm', 8, 14);
    expect(placedSp.ok).toBe(true);
    expect(world.plots['7,14']?.watered).toBe(true);
    expect(world.plots['9,14']?.watered).toBe(true);

    // Place super sprinkler at (12, 15) and verify diagonal plot (11, 14) gets watered
    world.plots['11,14'] = { tilled: true, watered: false, daysGrown: 0, stage: 0, ripe: false };
    addItem(host, 'place_sprinkler_super', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'place_sprinkler_super');
    expect(useActiveItemAt(world, 'host', 'farm', 12, 15).ok).toBe(true);
    expect(world.plots['11,14']?.watered).toBe(true);

    // Place shared chest at (10, 10)
    addItem(host, 'place_chest', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'place_chest');
    expect(useActiveItemAt(world, 'host', 'farm', 10, 10).ok).toBe(true);

    // Interacting with chest opens chest modal with chestKey
    const openChest = interactAt(world, 'host', 'farm', 10, 10);
    expect(openChest.openModal).toBe('chest');
    expect(openChest.chestKey).toBe('10,10');

    // Host deposits 3 seed_lobak (slot 6), Guest withdraws 2 from shared chest
    expect(chestDeposit(world, 'host', '10,10', 6, 3).ok).toBe(true);
    expect(countItem(host, 'seed_lobak')).toBe(3);
    expect(chestWithdraw(world, 'guest', '10,10', 0, 2).ok).toBe(true);
    expect(countItem(world.players.guest, 'seed_lobak')).toBe(8);

    // Trying to pick up non-empty chest with axe is blocked
    host.selectedSlot = 2; // axe
    expect(useActiveItemAt(world, 'host', 'farm', 10, 10).ok).toBe(false);

    // Empty remaining 1 item -> axe picks chest back up!
    expect(chestWithdraw(world, 'host', '10,10', 0, 1).ok).toBe(true);
    const pickedUp = useActiveItemAt(world, 'host', 'farm', 10, 10);
    expect(pickedUp.ok).toBe(true);
    expect(world.placedObjects['10,10']).toBeUndefined();
    expect(countItem(host, 'place_chest')).toBe(1);
  });

  it('supports v4 Pillar 1: buying & petting animals, daily egg/milk/truffle production, and artisan processing', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.gold = 2000;
    world.tomorrowWeather = 'cerah';
    const host = world.players.host;

    // Interacting with barn sign opens barn modal
    const openBarn = interactAt(world, 'host', 'farm', 21, 6);
    expect(openBarn.ok).toBe(true);
    expect(openBarn.openModal).toBe('barn');

    // Buy Chicken, Cow, and Pig
    expect(buyAnimal(world, 'host', 'chicken', 'Ciko').ok).toBe(true);
    expect(buyAnimal(world, 'host', 'cow', 'Momo').ok).toBe(true);
    expect(buyAnimal(world, 'host', 'pig', 'Truf').ok).toBe(true);
    expect(world.animals.length).toBe(3);
    expect(world.gold).toBe(2000 - 250 - 550 - 850);

    // Advance to sunny Day 2 -> all 3 animals produce!
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(world.animals.every((a) => a.productReady)).toBe(true);

    // Pet & collect egg, milk, truffle
    for (const ani of world.animals) {
      expect(petAnimal(world, 'host', ani.id).ok).toBe(true);
      expect(ani.productReady).toBe(false);
      expect(ani.hearts).toBe(2);
    }
    expect(countItem(host, 'egg')).toBe(1);
    expect(countItem(host, 'milk')).toBe(1);
    expect(countItem(host, 'truffle')).toBe(1);

    // Process Egg -> Mayo, Milk -> Cheese, Stroberi -> Jam, and cook Omelet Keju!
    expect(processArtisan(world, 'host', 'make_mayo').ok).toBe(true);
    expect(countItem(host, 'art_mayo')).toBe(1);
    expect(processArtisan(world, 'host', 'make_cheese').ok).toBe(true);
    expect(countItem(host, 'art_cheese')).toBe(1);

    addItem(host, 'egg', 1);
    expect(cookRecipe(world, 'host', 'cook_omelet').ok).toBe(true);
    expect(countItem(host, 'dish_omelet')).toBe(1);

    // Rainy day: Pig skips truffle, Chicken & Cow still produce
    world.tomorrowWeather = 'hujan';
    advanceDay(world, false, () => 0.9);
    const pig = world.animals.find((a) => a.kind === 'pig')!;
    const cow = world.animals.find((a) => a.kind === 'cow')!;
    expect(pig.productReady).toBe(false);
    expect(cow.productReady).toBe(true);
  });

  it('supports v4 Pillar 2: Gua Tambang ore/gem mining, smelting bars, and 3/5/9-tile upgraded tools', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.gold = 3000;
    const host = world.players.host;

    // Mine Floor 1 has guaranteed copper nodes; Floor 5 has gold + emerald
    expect(Object.keys(world.mineNodes).length).toBeGreaterThan(10);
    const copperEntry = Object.entries(world.mineNodes).find(([, n]) => n.kind === 'copper')!;
    expect(copperEntry).toBeTruthy();
    const [cx, cy] = copperEntry[0].split(',').map(Number);

    host.selectedSlot = 3; // pickaxe
    expect(useActiveItemAt(world, 'host', 'mine', cx, cy).ok).toBe(true);
    expect(useActiveItemAt(world, 'host', 'mine', cx, cy).ok).toBe(true);
    expect(useActiveItemAt(world, 'host', 'mine', cx, cy).ok).toBe(true);
    expect(world.mineNodes[copperEntry[0]]).toBeUndefined();
    expect(countItem(host, 'ore_copper')).toBe(2);
    expect(world.totalMined).toBe(1);

    // Change to Mine Floor 5 & check guaranteed emerald gem node
    expect(changeMineFloor(world, 5).ok).toBe(true);
    expect(world.mineFloor).toBe(5);
    const gemEntry = Object.entries(world.mineNodes).find(([, n]) => n.kind === 'gem')!;
    expect(gemEntry[1].gemId).toBe('gem_emerald');

    // Smelt 3 Copper Ore + 1 Wood -> 1 Copper Bar
    addItem(host, 'ore_copper', 10);
    addItem(host, 'wood', 5);
    expect(processArtisan(world, 'host', 'smelt_copper').ok).toBe(true);
    expect(countItem(host, 'bar_copper')).toBe(1);

    // Upgrade Hoe Lv.0 -> Lv.1 (Tembaga: 3-tile line)
    addItem(host, 'bar_copper', 2); // total 3
    expect(upgradeTool(world, 'host', 'hoe').ok).toBe(true);
    expect(host.toolLevels.hoe).toBe(1);

    // Hoe facing right at (5, 16) tills 3 tiles: (5,16), (6,16), (7,16)!
    host.dir = 'right';
    host.selectedSlot = 0; // hoe
    const till3 = useActiveItemAt(world, 'host', 'farm', 5, 16);
    expect(till3.ok).toBe(true);
    expect(world.plots['5,16']?.tilled).toBe(true);
    expect(world.plots['6,16']?.tilled).toBe(true);
    expect(world.plots['7,16']?.tilled).toBe(true);

    // Upgrade Watering Can to Lv.3 (Emas: 60 maxWater + 3x3 AoE)
    addItem(host, 'bar_copper', 3);
    addItem(host, 'bar_iron', 3);
    addItem(host, 'bar_gold', 3);
    expect(upgradeTool(world, 'host', 'watering_can').ok).toBe(true);
    expect(upgradeTool(world, 'host', 'watering_can').ok).toBe(true);
    expect(upgradeTool(world, 'host', 'watering_can').ok).toBe(true);
    expect(host.toolLevels.watering_can).toBe(3);
    expect(host.maxWater).toBe(60);

    // Watering Can Lv.3 waters all 3 tilled plots at once in its 3x3 zone!
    host.dir = 'right';
    host.selectedSlot = 1;
    expect(useActiveItemAt(world, 'host', 'farm', 5, 16).ok).toBe(true);
    expect(world.plots['5,16']?.watered).toBe(true);
    expect(world.plots['6,16']?.watered).toBe(true);
    expect(world.plots['7,16']?.watered).toBe(true);
  });

  it('supports v4 Pillar 3: House Lv.2 expansion, walkable rugs vs solid furniture, pet adoption, love letters & wedding', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');
    world.gold = 3000;
    const host = world.players.host;

    // Upgrade House Lv.1 -> Lv.2 (16x12)
    addItem(host, 'wood', 25);
    addItem(host, 'stone', 15);
    expect(upgradeHouse(world, 'host').ok).toBe(true);
    expect(world.houseLevel).toBe(2);

    // Buy & place Rug (walkable) and Bookshelf (solid) inside expanded house
    expect(buyFromShop(world, 'host', 'furn_rug_rose', 1).ok).toBe(true);
    expect(buyFromShop(world, 'host', 'furn_bookshelf', 1).ok).toBe(true);

    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'furn_rug_rose');
    expect(useActiveItemAt(world, 'host', 'house', 6, 7).ok).toBe(true);
    expect(isTileSolid(world, 'house', 6, 7)).toBe(false); // Rugs are walkable!

    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'furn_bookshelf');
    expect(useActiveItemAt(world, 'host', 'house', 10, 4).ok).toBe(true);
    expect(isTileSolid(world, 'house', 10, 4)).toBe(true); // Bookshelf is solid!

    // Pick up furniture with axe
    host.selectedSlot = 2; // axe
    expect(useActiveItemAt(world, 'host', 'house', 10, 4).ok).toBe(true);
    expect(world.houseFurniture['10,4']).toBeUndefined();
    expect(countItem(host, 'furn_bookshelf')).toBe(1);

    // Adopt puppy Bobi & send love letter
    expect(changePet(world, 'dog', 'Bobi').ok).toBe(true);
    expect(world.couple.petKind).toBe('dog');
    expect(world.couple.petName).toBe('Bobi');

    expect(sendLoveLetter(world, 'host', 'Selamat pagi sayang, kebun kita makin indah!').ok).toBe(true);
    expect(world.couple.loveLetters.length).toBe(1);
    expect(world.couple.loveLetters[0].fromName).toBe('Raka');

    // Celebrate Wedding -> +15 maxEnergy for BOTH players & +50 friendship all villagers!
    expect(celebrateWedding(world, 'host').ok).toBe(true);
    expect(world.couple.married).toBe(true);
    expect(world.players.host.maxEnergy).toBe(115);
    expect(world.players.guest.maxEnergy).toBe(115);
    expect(world.friendships.bu_siti.points).toBe(50);
    expect(world.couple.memories.some((m) => m.id === 'wedding')).toBe(true);
  });

  it('supports v4 Pillar 4: Pantai Selatan sea fishing, beach foraging, campfire warm-up & interactive village festival', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Beach ocean fishing from pier
    host.selectedSlot = 5; // fishing_rod
    const seaCast = useActiveItemAt(world, 'host', 'beach', 12, 15, () => 0.1);
    expect(seaCast.ok).toBe(true);
    expect(['fish_cumi', 'fish_gurita', 'fish_tuna', 'fish_bintang']).toContain(seaCast.startFishing?.fishId);
    expect(catchFish(world, 'host', 'fish_cumi').ok).toBe(true);
    expect(world.couple.memories.some((m) => m.id === 'first_ocean_fish')).toBe(true);

    // Beach foraging pickup
    const forageKeys = Object.keys(world.beachForage);
    expect(forageKeys.length).toBeGreaterThanOrEqual(3);
    const [fx, fy] = forageKeys[0].split(',').map(Number);
    const expectedItem = world.beachForage[forageKeys[0]].itemId;
    const picked = interactAt(world, 'host', 'beach', fx, fy);
    expect(picked.ok).toBe(true);
    expect(countItem(host, expectedItem)).toBe(1);

    // Beach campfire warm-up restores +15 energy once per day
    host.energy = 70;
    const warm1 = interactAt(world, 'host', 'beach', 8, 7);
    expect(warm1.ok).toBe(true);
    expect(host.energy).toBe(85);
    expect(world.couple.campfireUsedToday).toBe(true);
    const warm2 = interactAt(world, 'host', 'beach', 8, 7);
    expect(warm2.ok).toBe(true);
    expect(host.energy).toBe(85); // already used today

    // Village Festival Day 14 grants 2x gold & +45 friendship to all villagers
    world.day = 14;
    expect(getFestivalInfo(14).isOfficialDay).toBe(true);
    const gold0 = world.gold;
    const fest = completeFestival(world, 'host', 12);
    expect(fest.ok).toBe(true);
    expect(world.gold).toBe(gold0 + 300);
    expect(world.friendships.teh_mei.points).toBe(45);
  });
});



