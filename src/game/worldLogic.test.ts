import { describe, expect, it } from 'vitest';
import { COMMUNITY_BUNDLES, COOKING_RECIPES, MUSEUM_ITEMS, VILLAGER_BY_ID, getSeasonalShopItems } from './catalog';
import {
  acceptQuest,
  addItem,
  addPolaroidPhoto,
  addSkillXp,
  adoptHorse,
  adoptSecondPet,
  advanceDay,
  attackMineMonsters,
  boilSpaEggAtOnsen,
  brushAnimal,
  brushHorse,
  buyAnimal,
  buyFromShop,
  buyTvShopItem,
  canMakeRecipe,
  catchFish,
  celebrateWedding,
  changeMineFloor,
  changePet,
  changePlayerAvatar,
  chestDeposit,
  chestWithdraw,
  claimGuildReward,
  claimMailGift,
  claimMuseumMilestone,
  completeFestival,
  completeQuest,
  completeStoryChapter,
  computeFarmRating,
  contributeBundle,
  cookRecipe,
  countItem,
  craftRecipe,
  craftSword,
  createInitialWorld,
  damagePlayerInMine,
  descendMineFloor,
  deserializeWorld,
  doLighthouseSunset,
  doRomanticPicnic,
  donateFestivalSoup,
  donateToMuseum,
  eatSlot,
  ensurePlayerInWorld,
  equipRing,
  evaluateStoryChapterStatus,
  feedAllAnimals,
  formatClock,
  getFestivalInfo,
  getItemSellPrice,
  getNpcHearts,
  getSeasonAndYear,
  getSeasonalFestivalForWorld,
  getShopBuyPrice,
  getSkillLevel,
  getSpriteHearts,
  getVillagerScheduleTarget,
  giftHarvestSprite,
  giftItemToNpc,
  giftItemToPartner,
  hasRing,
  healInOnsen,
  hireHarvestSprite,
  interactAt,
  isTileSolid,
  markStoryCutsceneSeen,
  offerToHarvestGoddess,
  openMineChest,
  performPartnerAction,
  petAnimal,
  pickupHouseFurniture,
  processArtisan,
  quickStackToChest,
  recordMapVisit,
  repairIslandBoat,
  scoreGrangeDisplay,
  scoreVillageSoup,
  sellToShop,
  sendLoveLetter,
  serializeWorld,
  setFestivalGrangeSlot,
  setHouseStyle,
  shipItem,
  sortPlayerOrChest,
  startIncubator,
  talkToNpc,
  tickWorldClock,
  toggleGrazeBell,
  togglePetFollow,
  toggleRideHorse,
  toggleSleep,
  unequipRing,
  unlockForestManual,
  upgradeHouse,
  upgradeTool,
  useActiveItemAt,
  useBombInMine,
  useChargedToolAt,
  watchTvCookingShow,
  whistleHorse,
  winChickenSumo,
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

    // Schedule changes over time & across maps
    const budi = VILLAGER_BY_ID.pak_budi;
    expect(getVillagerScheduleTarget(budi, 400, world).place).toBe('Membuka Toko Benih');
    const beachSched = getVillagerScheduleTarget(budi, 1100, world);
    expect(beachSched.map).toBe('beach');
    expect(beachSched.place).toBe('Menikmati Senja Pantai');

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
    expect(migrated?.version).toBe(7);
    expect(Object.keys(migrated?.friendships || {}).length).toBe(6);
    expect((migrated?.quests || []).length).toBeGreaterThanOrEqual(5);
    expect(countItem(migrated!.players.host, 'fishing_rod')).toBe(1);
    expect(countItem(migrated!.players.host, 'sword_wood')).toBe(1);
    expect(migrated?.placedObjects).toEqual({});
    expect(migrated?.chests).toEqual({});
    expect(migrated?.animals).toEqual([]);
    expect(migrated?.houseLevel).toBe(1);
    expect(migrated?.couple.petKind).toBe('cat');
    expect(Object.keys(migrated?.mineNodes || {}).length).toBeGreaterThan(0);
    expect(Object.keys(migrated?.beachForage || {}).length).toBeGreaterThan(0);
    expect(migrated?.players.host.toolLevels.hoe).toBe(0);
    expect(migrated?.players.host.skills.farming.level).toBe(1);
    expect(migrated?.maxMineFloorUnlocked).toBe(1);
    expect(migrated?.greenhouseUnlocked).toBe(false);
    expect(migrated?.forestUnlocked).toBe(false);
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

    // Crafting Shared Chest works at Lv.1; Sprinkler requires Farming Lv.2 + bar_copper!
    addItem(host, 'wood', 20);
    addItem(host, 'stone', 10);
    addItem(host, 'bar_copper', 2);
    expect(craftRecipe(world, 'host', 'craft_chest').ok).toBe(true);
    expect(craftRecipe(world, 'host', 'craft_sprinkler').ok).toBe(false); // locked at Farming Lv.1!
    addSkillXp(host, 'farming', 120); // level up to Farming Lv.2
    expect(getSkillLevel(host, 'farming')).toBeGreaterThanOrEqual(2);
    expect(craftRecipe(world, 'host', 'craft_sprinkler').ok).toBe(true);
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

  it('supports v5 Star Quality (Silver/Gold), Fertilizer boost, and quality-multiplied shipping & selling', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.tomorrowWeather = 'cerah';
    const host = world.players.host;

    // Apply Pupuk Subur (fertilizer) on tilled plot (7,14) and plant lobak
    addItem(host, 'fertilizer', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'fertilizer');
    expect(useActiveItemAt(world, 'host', 'farm', 7, 14).ok).toBe(true);
    expect(world.plots['7,14']?.fertilized).toBe(true);

    host.selectedSlot = 6; // seed_lobak
    expect(useActiveItemAt(world, 'host', 'farm', 7, 14).ok).toBe(true);

    // Water & grow 2 days -> ripe
    host.selectedSlot = 1;
    for (let i = 0; i < 2; i++) {
      world.daySummary = null;
      useActiveItemAt(world, 'host', 'farm', 7, 14);
      advanceDay(world, false, () => 0.9);
    }
    expect(world.plots['7,14']?.ripe).toBe(true);

    // Low RNG with fertilizer produces Gold 🌟 quality (quality = 2, 1.5x sell price = 75g!)
    world.daySummary = null;
    const harv = useActiveItemAt(world, 'host', 'farm', 7, 14, () => 0.02);
    expect(harv.ok).toBe(true);
    const goldSlotIdx = host.inventory.findIndex((s) => s?.itemId === 'crop_lobak' && s.quality === 2);
    expect(goldSlotIdx).toBeGreaterThanOrEqual(0);
    expect(getItemSellPrice('crop_lobak', 2)).toBe(75);
    expect(getItemSellPrice('crop_lobak', 1)).toBe(63);

    // Ship Gold Lobak -> pays 75g on day summary!
    expect(shipItem(world, 'host', goldSlotIdx, 1).ok).toBe(true);
    const sum = advanceDay(world, false, () => 0.9);
    expect(sum.totalGold).toBe(75);
    expect(sum.entries[0]?.quality).toBe(2);
  });

  it('supports v5 Balai Desa 4 Bundles unlocking Greenhouse, Forest, Fruit Trees, +10 Energy & Sultan costume', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');
    const host = world.players.host;

    // Interacting with Balai Desa in village opens community_hall
    const openHall = interactAt(world, 'host', 'village', 22, 5);
    expect(openHall.openModal).toBe('community_hall');

    // Bundle slot with minQuality=1 rejects Normal quality, accepts 3x Silver ⭐!
    addItem(host, 'crop_stroberi', 3, 0);
    expect(contributeBundle(world, 'host', 'farm_bundle', 'silver_crop').ok).toBe(false);
    addItem(host, 'crop_stroberi', 3, 1);
    expect(contributeBundle(world, 'host', 'farm_bundle', 'silver_crop').ok).toBe(true);

    // Complete all 4 bundles cleanly!
    for (const bundle of COMMUNITY_BUNDLES) {
      for (const slot of bundle.slots) {
        if (world.bundles[bundle.id].includes(slot.id)) continue;
        addItem(host, slot.acceptedItemIds[0], slot.qty, slot.minQuality || 0);
        const res = contributeBundle(world, 'host', bundle.id, slot.id);
        expect(res.ok).toBe(true);
      }
    }

    expect(world.greenhouseUnlocked).toBe(true);
    expect(world.forestUnlocked).toBe(true);
    expect(world.fruitTreesUnlocked).toBe(true);
    expect(world.picnicGazeboUnlocked).toBe(true);
    expect(world.players.host.maxEnergy).toBe(110);
    expect(world.players.guest.maxEnergy).toBe(110);
    expect(countItem(host, 'trophy_hall')).toBe(1);
    expect(changePlayerAvatar(world, 'host', 'Sultan').ok).toBe(true);
    expect(host.avatar).toBe('Sultan');
  });

  it('supports v5 Greenhouse all-season farming (survives Winter!) and permanent Fruit Trees', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.greenhouseUnlocked = true;
    world.fruitTreesUnlocked = true;
    const host = world.players.host;

    // Fruit tree saplings appear in Pak Budi shop once unlocked
    const shopIds = getSeasonalShopItems('Musim Semi', { fruitTreesUnlocked: true }).map((i) => i.id);
    expect(shopIds).toContain('sapling_apple');

    // Plant Spring seed_lobak inside Greenhouse during Winter (Day 85) -> grows & NEVER withers!
    world.day = 85;
    world.season = 'Musim Dingin';
    host.selectedSlot = 0; // hoe
    expect(useActiveItemAt(world, 'host', 'greenhouse', 5, 5).ok).toBe(true);
    host.selectedSlot = 6; // seed_lobak
    expect(useActiveItemAt(world, 'host', 'greenhouse', 5, 5).ok).toBe(true);
    host.selectedSlot = 1; // watering_can
    expect(useActiveItemAt(world, 'host', 'greenhouse', 5, 5).ok).toBe(true);

    // Cross Winter -> Spring year rollover: greenhouse crop stays alive & grows!
    world.day = 112;
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(world.greenhousePlots['5,5']?.cropId).toBe('lobak');
    expect(world.greenhousePlots['5,5']?.daysGrown).toBe(1);

    // Plant Fruit Tree sapling on Farm grass (18, 15) -> 6 days to adult + fruit!
    addItem(host, 'sapling_apple', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'sapling_apple');
    expect(useActiveItemAt(world, 'host', 'farm', 18, 15).ok).toBe(true);
    expect(world.fruitTrees['18,15']?.stage).toBe(0);

    for (let d = 0; d < 6; d++) {
      advanceDay(world, false, () => 0.9);
      world.daySummary = null;
    }
    expect(world.fruitTrees['18,15']?.stage).toBe(3);
    expect(world.fruitTrees['18,15']?.fruitReady).toBe(true);

    // Pick Apple from Fruit Tree!
    const pick = interactAt(world, 'host', 'farm', 18, 15, () => 0.9);
    expect(pick.ok).toBe(true);
    expect(countItem(host, 'fruit_apple')).toBe(1);
    expect(world.fruitTrees['18,15']?.fruitReady).toBe(false);
  });

  it('supports v5 Gua Tambang 10 floors, staircase discovery, monster combat, bombs, swords & Floor 5/10 chests', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.gold = 2000;
    const host = world.players.host;
    host.map = 'mine';

    // Progressive floor lock blocks jumping straight to Floor 5 when only Floor 1 is unlocked!
    expect(changeMineFloor(world, 5, Math.random, true).ok).toBe(false);
    expect(world.mineFloor).toBe(1);

    // Descending via revealed staircase unlocks Floor 2!
    world.mineStairKey = '8,8';
    world.mineStairRevealed = true;
    expect(descendMineFloor(world, 'host').ok).toBe(true);
    expect(world.mineFloor).toBe(2);
    expect(world.maxMineFloorUnlocked).toBe(2);

    // Sword combat damages monsters & knockback works
    expect(world.mineMonsters.length).toBeGreaterThan(0);
    const mon = world.mineMonsters[0];
    const mtx = Math.floor(mon.x / 16);
    const mty = Math.floor(mon.y / 16);
    const hpBefore = mon.hp;
    const hit1 = attackMineMonsters(world, 'host', mtx, mty, 'sword_wood', () => 0.9);
    expect(hit1.ok).toBe(true);
    expect(mon.hp).toBeLessThan(hpBefore);

    // Bomb 3x3 blast breaks rocks & hurts monsters
    addItem(host, 'bomb', 1);
    const nodesBefore = Object.keys(world.mineNodes).length;
    const [bx, by] = Object.keys(world.mineNodes)[0].split(',').map(Number);
    expect(useBombInMine(world, 'host', bx, by, () => 0.9).ok).toBe(true);
    expect(Object.keys(world.mineNodes).length).toBeLessThan(nodesBefore);

    // Forge Copper Sword at Kang Joko's Blacksmith
    addItem(host, 'bar_copper', 4);
    addItem(host, 'slime_gel', 3);
    expect(craftSword(world, 'host', 'sword_copper').ok).toBe(true);
    expect(countItem(host, 'sword_copper')).toBe(1);

    // Floor 5 & Floor 10 Treasure Chests grant Steel Sword & Katana Bintang + KnightGold costume!
    changeMineFloor(world, 5);
    expect(openMineChest(world, 'host').ok).toBe(true);
    expect(countItem(host, 'sword_steel')).toBe(1);

    changeMineFloor(world, 10);
    expect(openMineChest(world, 'host').ok).toBe(true);
    expect(countItem(host, 'sword_star')).toBe(1);
    expect(countItem(host, 'bar_iridium')).toBe(2);
    expect(changePlayerAvatar(world, 'host', 'KnightGold').ok).toBe(true);

    // Knocking player HP to 0 safely rescues them to House without losing tools
    host.hp = 10;
    const ko = damagePlayerInMine(world, 'host', 25);
    expect(ko.ok).toBe(true);
    expect(host.map).toBe('house');
    expect(host.hp).toBe(host.maxHp);
    expect(countItem(host, 'sword_star')).toBe(1);
  });

  it('supports v5 Secret Forest, Onsen healing, Hardwood chopping, Multi-map NPC fallback, Picnic buff & costumes', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.gold = 1000;
    const host = world.players.host;

    // Rino's Forest schedule (15:00+) falls back safely to village when Forest is still locked!
    const rino = VILLAGER_BY_ID.rino;
    const lockedTarget = getVillagerScheduleTarget(rino, 930, world);
    expect(lockedTarget.map).not.toBe('forest');

    // Manual forest unlock requires Axe Lv.2 + 500g
    expect(unlockForestManual(world, 'host').ok).toBe(false);
    host.toolLevels.axe = 2;
    expect(unlockForestManual(world, 'host').ok).toBe(true);
    expect(world.forestUnlocked).toBe(true);
    expect(getVillagerScheduleTarget(rino, 930, world).map).toBe('forest');

    // NinjaLeaf costume unlocks when Forest opens!
    expect(changePlayerAvatar(world, 'host', 'NinjaLeaf').ok).toBe(true);

    // Hardwood stump chopping yields hardwood + foraging XP
    const stumpKey = Object.keys(world.forestNodes)[0];
    const [sx, sy] = stumpKey.split(',').map(Number);
    host.selectedSlot = 2; // axe Lv.2
    useActiveItemAt(world, 'host', 'forest', sx, sy, () => 0.9);
    useActiveItemAt(world, 'host', 'forest', sx, sy, () => 0.9);
    expect(countItem(host, 'hardwood')).toBeGreaterThanOrEqual(2);

    // Onsen restores both Energy & HP!
    host.map = 'forest';
    host.energy = 50;
    host.hp = 60;
    expect(healInOnsen(world, 'host').ok).toBe(true);
    expect(host.energy).toBeGreaterThan(50);
    expect(host.hp).toBeGreaterThan(60);

    // Romantic Picnic consumes 1 snack, grants speed buff + Noble costume unlock!
    expect(changePlayerAvatar(world, 'host', 'Noble').ok).toBe(false);
    expect(doRomanticPicnic(world, 'host').ok).toBe(true);
    expect(host.picnicBuffDay).toBe(world.day);
    expect(changePlayerAvatar(world, 'host', 'Noble').ok).toBe(true);
  });

  it('supports v6 Pillar 1: Boat repair, Pulau Kenangan tropical all-season farming, Lighthouse Sunset, Artifact digging & Museum 4 milestones', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');
    world.gold = 3500;
    const host = world.players.host;

    // Repair boat via gold shortcut & verify beach pier opens island_boat modal
    expect(interactAt(world, 'host', 'beach', 20, 13).openModal).toBe('island_boat');
    expect(repairIslandBoat(world, 'host', true).ok).toBe(true);
    expect(world.boatRepaired).toBe(true);

    // Tropical all-season soil on Pulau Kenangan grows Nanas even in Winter!
    world.season = 'Musim Dingin';
    world.day = 90;
    host.selectedSlot = 0; // hoe
    expect(useActiveItemAt(world, 'host', 'island', 9, 10).ok).toBe(true);
    expect(world.islandPlots['9,10']?.tilled).toBe(true);

    addItem(host, 'seed_nanas', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'seed_nanas');
    expect(useActiveItemAt(world, 'host', 'island', 9, 10).ok).toBe(true);
    expect(world.islandPlots['9,10']?.cropId).toBe('nanas');

    // Lighthouse Sunset boosts energy & friendship!
    host.energy = 60;
    expect(doLighthouseSunset(world, 'host').ok).toBe(true);
    expect(host.energy).toBeGreaterThan(60);

    // Dig sparkling artifact spot with Hoe!
    world.artifactSpots['farm:10,15'] = 'artifact_fossil';
    host.selectedSlot = 0; // hoe
    const dig = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(dig.ok).toBe(true);
    expect(countItem(host, 'artifact_fossil')).toBe(1);
    expect(world.artifactSpots['farm:10,15']).toBeUndefined();

    // Donate all 16 Museum items and claim all 4 milestones (Magnet Ring, 36-Slot Bag, Iridium Rod, Golden Statue)!
    for (const mi of MUSEUM_ITEMS) {
      if (countItem(host, mi.itemId) === 0) addItem(host, mi.itemId, 1);
      expect(donateToMuseum(world, 'host', mi.itemId).ok).toBe(true);
    }
    expect(world.museumDonated.length).toBe(16);

    expect(claimMuseumMilestone(world, 'host', 4).ok).toBe(true);
    expect(countItem(host, 'ring_magnet')).toBe(1);

    expect(claimMuseumMilestone(world, 'host', 8).ok).toBe(true);
    expect(world.extraBagUnlocked).toBe(true);
    expect(host.inventory.length).toBe(36);
    expect(world.players.guest.inventory.length).toBe(36);

    expect(claimMuseumMilestone(world, 'host', 12).ok).toBe(true);
    expect(world.iridiumRodUnlocked).toBe(true);

    expect(claimMuseumMilestone(world, 'host', 16).ok).toBe(true);
    expect(countItem(host, 'furn_couple_statue')).toBe(1);
  });

  it('supports v6 Pillar 2: 4 distinct seasonal festivals (Egg Hunt, Summer Soup, Autumn Grange, Winter Santa) & NPC 3/6 heart events + Mail Gifts', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    expect(getSeasonalFestivalForWorld(world).mode).toBe('egg_hunt');

    // Summer Village Soup Co-op scoring
    world.season = 'Musim Panas';
    expect(getSeasonalFestivalForWorld(world).mode).toBe('village_soup');
    addItem(host, 'crop_semangka', 1, 2); // Gold Watermelon!
    const wmSlot = host.inventory.findIndex((s) => s?.itemId === 'crop_semangka');
    expect(donateFestivalSoup(world, 'host', wmSlot).ok).toBe(true);
    expect(scoreVillageSoup(world.festivalSoupDonated)).toBeGreaterThanOrEqual(16);

    // Autumn 6-Slot Grange Display scoring (diversity + quality)
    world.season = 'Musim Gugur';
    expect(getSeasonalFestivalForWorld(world).mode).toBe('grange_display');
    const grangeItems = ['crop_labu', 'fish_tuna', 'art_cheese', 'gem_emerald', 'dish_omelet', 'artifact_relic'];
    grangeItems.forEach((id, idx) => {
      addItem(host, id, 1, 2);
      const sIdx = host.inventory.findIndex((s) => s?.itemId === id);
      expect(setFestivalGrangeSlot(world, 'host', idx, sIdx).ok).toBe(true);
    });
    expect(scoreGrangeDisplay(world.festivalGrangeSlots)).toBeGreaterThanOrEqual(75);
    // Returning item from slot 0 works cleanly
    expect(setFestivalGrangeSlot(world, 'host', 0, -1).ok).toBe(true);
    expect(world.festivalGrangeSlots[0]).toBeNull();
    expect(countItem(host, 'crop_labu')).toBe(1);

    // Winter Secret Santa
    world.season = 'Musim Dingin';
    expect(getSeasonalFestivalForWorld(world).mode).toBe('secret_santa');

    // NPC 3-heart & 6-heart cutscene events trigger + Mail Gift claim!
    world.friendships.bu_siti.points = 300;
    const ev3 = talkToNpc(world, 'host', 'bu_siti');
    expect(ev3.ok).toBe(true);
    expect(world.npcHeartEventsSeen).toContain('bu_siti:3');

    world.friendships.bu_siti.points = 600;
    const ev6 = talkToNpc(world, 'host', 'bu_siti');
    expect(ev6.ok).toBe(true);
    expect(world.npcHeartEventsSeen).toContain('bu_siti:6');

    world.mailGifts.push({
      id: 'mail_test_1',
      fromNpcId: 'bu_siti',
      fromName: 'Bu Siti',
      text: 'Kue hangat untuk kalian berdua!',
      itemId: 'dish_pai_nanas',
      qty: 1,
      day: world.day,
      claimed: false,
    });
    const paiBefore = countItem(host, 'dish_pai_nanas');
    expect(claimMailGift(world, 'host', 'mail_test_1').ok).toBe(true);
    expect(countItem(host, 'dish_pai_nanas')).toBe(paiBefore + 1);
    expect(world.mailGifts[0].claimed).toBe(true);
  });

  it('supports v6 Pillar 3: Hold-to-Charge AoE, Bee House Flower Honey, Coffee +28% Buff, House Lv.3 Mansion & Styles, Smart Sort & Quick Stack', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    world.gold = 5000;
    const host = world.players.host;

    // Hold-to-Charge Hoe at Lv.0 gets +1 tier (3-tile line)!
    host.selectedSlot = 0; // hoe Lv.0
    const charged = useChargedToolAt(world, 'host', 'farm', 5, 16, 'right');
    expect(charged.ok).toBe(true);
    expect(world.plots['5,16']?.tilled).toBe(true);
    expect(world.plots['6,16']?.tilled).toBe(true);
    expect(world.plots['7,16']?.tilled).toBe(true);

    // Place Bee House near a ripe Tulip -> yields Madu Bunga after 2 sunny days!
    world.plots['10,14'] = { tilled: true, watered: true, cropId: 'tulip', daysGrown: 3, stage: 3, ripe: true };
    addItem(host, 'place_bee_house', 1);
    host.selectedSlot = host.inventory.findIndex((s) => s?.itemId === 'place_bee_house');
    expect(useActiveItemAt(world, 'host', 'farm', 11, 14).ok).toBe(true);
    world.tomorrowWeather = 'cerah';
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    world.tomorrowWeather = 'cerah';
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(world.beeHouses['11,14']?.readyItem).toBe('honey_flower');
    expect(interactAt(world, 'host', 'farm', 11, 14).ok).toBe(true);
    expect(countItem(host, 'honey_flower')).toBe(1);

    // Coffee Maker brews Kopi Hangat -> drinking grants Coffee Speed Buff!
    addItem(host, 'crop_kopi', 2);
    expect(processArtisan(world, 'host', 'brew_coffee').ok).toBe(true);
    const cofSlot = host.inventory.findIndex((s) => s?.itemId === 'coffee_cup');
    expect(cofSlot).toBeGreaterThanOrEqual(0);
    expect(eatSlot(world, 'host', cofSlot).ok).toBe(true);
    expect(host.coffeeBuffDay).toBe(world.day);
    expect(host.coffeeBuffUntil).toBeGreaterThan(world.minutes);

    // House Lv.1 -> Lv.2 -> Lv.3 Mansion (20x15), Wall/Floor Styles & Furniture Pickup!
    addItem(host, 'wood', 80);
    addItem(host, 'stone', 20);
    addItem(host, 'hardwood', 15);
    addItem(host, 'bar_iron', 6);
    expect(upgradeHouse(world, 'host').ok).toBe(true);
    expect(world.houseLevel).toBe(2);
    expect(upgradeHouse(world, 'host').ok).toBe(true);
    expect(world.houseLevel).toBe(3);

    expect(setHouseStyle(world, 'host', 'sakura', undefined).ok).toBe(true);
    expect(setHouseStyle(world, 'host', undefined, 'marble').ok).toBe(true);
    expect(world.houseWallStyle).toBe('sakura');
    expect(world.houseFloorStyle).toBe('marble');

    world.houseFurniture['5,5'] = { itemId: 'furn_lamp' };
    expect(pickupHouseFurniture(world, 'host', '5,5').ok).toBe(true);
    expect(world.houseFurniture['5,5']).toBeUndefined();
    expect(countItem(host, 'furn_lamp')).toBe(1);

    // Smart Auto-Sort & Quick Stack to Shared Chest!
    world.chests['9,10'] = Array.from({ length: 18 }, () => null);
    world.chests['9,10'][0] = { itemId: 'wood', qty: 5 };
    expect(quickStackToChest(world, 'host', '9,10').ok).toBe(true);
    expect(world.chests['9,10'][0]?.qty).toBeGreaterThan(5);
    expect(sortPlayerOrChest(world, 'host').ok).toBe(true);
    expect(sortPlayerOrChest(world, 'host', '9,10').ok).toBe(true);
  });

  it('supports v6 Pillar 4: Mine Floor 5 & Floor 10 Co-op Bosses, 2 Ring Equipment Slots (Vampire Heal) & Adventurer Guild', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;
    host.map = 'mine';

    // Floor 5 spawns Raja Slime Kristal Boss; Floor 10 spawns Penjaga Api Purba Boss!
    changeMineFloor(world, 5);
    const slimeKing = world.mineMonsters.find((m) => m.kind === 'slime_king');
    expect(slimeKing).toBeTruthy();

    changeMineFloor(world, 10);
    const flamBoss = world.mineMonsters.find((m) => m.kind === 'flam_boss');
    expect(flamBoss).toBeTruthy();

    // Equip Vampire Ring in Slot 0 & Glow Ring in Slot 1
    addItem(host, 'ring_vampire', 1);
    addItem(host, 'ring_glow', 1);
    const vampIdx = host.inventory.findIndex((s) => s?.itemId === 'ring_vampire');
    expect(equipRing(world, 'host', vampIdx, 0).ok).toBe(true);
    const glowIdx = host.inventory.findIndex((s) => s?.itemId === 'ring_glow');
    expect(equipRing(world, 'host', glowIdx, 1).ok).toBe(true);
    expect(hasRing(host, 'ring_vampire')).toBe(true);
    expect(hasRing(host, 'ring_glow')).toBe(true);

    // Slaying Boss heals via Vampire Ring (+ Combat Lv-Up!) & counts toward Guild Boss Goal!
    host.hp = 60;
    flamBoss!.hp = 10;
    const btx = Math.floor(flamBoss!.x / 16);
    const bty = Math.floor(flamBoss!.y / 16);
    const killRes = attackMineMonsters(world, 'host', btx, bty, 'sword_star', () => 0.9);
    expect(killRes.ok).toBe(true);
    expect(host.hp).toBeGreaterThanOrEqual(66);
    expect(world.monsterKills.flam_boss).toBe(1);

    // Claim Guild Boss Goal reward (+1 trophy_boss + 1200g)!
    const g0 = world.gold;
    const trophyBefore = countItem(host, 'trophy_boss');
    expect(claimGuildReward(world, 'host', 'guild_boss').ok).toBe(true);
    expect(countItem(host, 'trophy_boss')).toBe(trophyBefore + 1);
    expect(world.gold).toBe(g0 + 1200);

    // Unequip Ring returns it cleanly to bag
    expect(unequipRing(world, 'host', 0).ok).toBe(true);
    expect(hasRing(host, 'ring_vampire')).toBe(false);
    expect(countItem(host, 'ring_vampire')).toBe(1);
  });

  it('supports v6 Pillar 5: Couple Hug/High-Five/Hold-Hands, Polaroid Album, Pet Follow & Adopting 2nd Pet Bobi', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');
    world.gold = 1000;
    const host = world.players.host;
    const guest = world.players.guest;
    guest.x = host.x + 12;
    guest.y = host.y;

    // Hug restores +8 energy for both!
    host.energy = 70;
    guest.energy = 70;
    expect(performPartnerAction(world, 'host', 'hug').ok).toBe(true);
    expect(host.energy).toBe(78);
    expect(guest.energy).toBe(78);

    // High-Five grants speed buff!
    expect(performPartnerAction(world, 'host', 'highfive').ok).toBe(true);
    expect(host.highFivedDay).toBe(world.day);
    expect(host.highFiveBuffUntil).toBeGreaterThan(world.minutes);

    // Hold Hands toggles cleanly
    expect(performPartnerAction(world, 'host', 'hold_hands').ok).toBe(true);
    expect(host.holdingHandsWith).toBe('guest');
    expect(performPartnerAction(world, 'host', 'hold_hands').ok).toBe(true);
    expect(host.holdingHandsWith).toBeNull();

    // Polaroid Album stores snapshot
    expect(
      addPolaroidPhoto(world, {
        id: 'pol_1',
        dataUrl: 'data:image/jpeg;base64,test',
        caption: 'Sunset di Pulau Kenangan',
        day: 14,
        season: 'Musim Semi',
        map: 'island',
      }).ok
    ).toBe(true);
    expect(world.couple.polaroids?.length).toBe(1);

    // Pet Follow toggle & Adopting 2nd Pet Bobi!
    expect(togglePetFollow(world, 'host').ok).toBe(true);
    expect(host.petFollowing).toBe(true);
    expect(adoptSecondPet(world, 'Bobi').ok).toBe(true);
    expect(world.couple.secondPetAdopted).toBe(true);
    expect(world.couple.secondPetName).toBe('Bobi');
    expect(world.gold).toBe(550);
  });

  it('supports v7 Main Storyline (Prolog + Chapters 1..5 + 4 Lights + Epilogue) & Farm Rating 0-100%', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;
    expect(world.version).toBe(7);
    expect(world.story.prologSeen).toBe(false);
    expect(world.story.chapter).toBe(1);

    markStoryCutsceneSeen(world, 'story_prolog', 'Berjanji menghidupkan kembali Kebun Kakek');
    expect(world.story.prologSeen).toBe(true);
    expect(world.story.choiceNotes).toContain('Berjanji menghidupkan kembali Kebun Kakek');

    // Chapter 1: meet 3 villagers, harvest 1 crop, ship 1 item
    expect(evaluateStoryChapterStatus(world).readyToClaim).toBe(false);
    world.metNpcIds = ['pak_budi', 'bu_siti', 'teh_mei'];
    world.totalHarvested = 1;
    world.totalShipped = 1;
    expect(evaluateStoryChapterStatus(world).readyToClaim).toBe(true);
    const ch1 = completeStoryChapter(world, 'host', 1);
    expect(ch1.ok).toBe(true);
    expect(ch1.openStoryCutscene).toBe('story_ch1');
    expect(world.story.chapter).toBe(2);
    expect(world.powerBerries).toContain('pb_story_ch1');
    expect(host.maxEnergy).toBe(115);

    // Chapter 2: 1 bundle done, 2 villagers >= 2 hearts, 1 animal/horse
    world.bundles.farm_bundle = COMMUNITY_BUNDLES[0].slots.map((s) => s.id);
    world.friendships.pak_budi.points = 200;
    world.friendships.bu_siti.points = 200;
    world.gold = 2000;
    expect(adoptHorse(world, 'host', 'Bayu').ok).toBe(true);
    expect(evaluateStoryChapterStatus(world).readyToClaim).toBe(true);
    const ch2 = completeStoryChapter(world, 'host', 2);
    expect(ch2.ok).toBe(true);
    expect(world.story.lightsLit).toContain('farm');
    expect(world.story.chapter).toBe(3);

    // Chapter 3: visit forest, Mine Floor 5+, Lantern Crystal
    recordMapVisit(world, 'forest');
    world.maxMineFloorUnlocked = 5;
    world.story.foundLanternCrystal = true;
    const ch3 = completeStoryChapter(world, 'host', 3);
    expect(ch3.ok).toBe(true);
    expect(world.story.lightsLit).toEqual(expect.arrayContaining(['farm', 'nature', 'fire']));
    expect(world.powerBerries).toContain('pb_story_ch3');
    expect(host.maxEnergy).toBe(130);

    // Chapter 4: boat repaired, visited island & lighthouse
    world.boatRepaired = true;
    recordMapVisit(world, 'island');
    world.story.visitedLighthouse = true;
    const ch4 = completeStoryChapter(world, 'host', 4);
    expect(ch4.ok).toBe(true);
    expect(world.story.lightsLit).toHaveLength(4);
    expect(world.story.chapter).toBe(5);

    // Chapter 5 Finale -> Epilogue + Grandpa Lantern Statue + 1000g!
    const gBefore = world.gold;
    const ch5 = completeStoryChapter(world, 'host', 5);
    expect(ch5.ok).toBe(true);
    expect(ch5.openStoryCutscene).toBe('story_ch5');
    expect(world.story.epilogueUnlocked).toBe(true);
    expect(countItem(host, 'furn_grandpa_statue')).toBe(1);
    expect(world.gold).toBe(gBefore + 1000);

    const rating = computeFarmRating(world);
    expect(rating.totalPct).toBeGreaterThanOrEqual(25);
    expect(rating.categories).toHaveLength(7);
  });

  it('supports v7 Stamina + Fatigue overwork, Onsen Fatigue heal & Spa-Boiled Egg, and Power Berry Max Energy preservation', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    ensurePlayerInWorld(world, 'guest', 'Nadia', 'Princess');
    const host = world.players.host;

    // Working at 0 energy builds Fatigue instead of hard blocking immediately!
    host.energy = 0;
    host.fatigue = 0;
    host.selectedSlot = 0; // hoe
    const overwork = useActiveItemAt(world, 'host', 'farm', 10, 15);
    expect(overwork.ok).toBe(true);
    expect(host.fatigue).toBeGreaterThan(0);

    // Onsen heals Energy, HP, AND clears Fatigue back to 0!
    host.map = 'forest';
    host.hp = 60;
    expect(healInOnsen(world, 'host').ok).toBe(true);
    expect(host.fatigue).toBe(0);

    // Boil Egg at Onsen -> Spa-Boiled Egg!
    addItem(host, 'egg', 1);
    const boiled = boilSpaEggAtOnsen(world, 'host');
    expect(boiled.ok).toBe(true);
    expect(countItem(host, 'spa_egg')).toBe(1);
    host.energy = 30;
    host.fatigue = 50;
    const spaIdx = host.inventory.findIndex((s) => s?.itemId === 'spa_egg');
    expect(eatSlot(world, 'host', spaIdx).ok).toBe(true);
    expect(host.energy).toBeGreaterThan(70);
    expect(host.fatigue).toBe(0);

    // Power Berry Max Energy persists across Wedding AND Day Advance!
    world.powerBerries.push('pb_story_ch1', 'pb_goddess');
    world.gold = 1000;
    expect(celebrateWedding(world, 'host').ok).toBe(true);
    expect(host.maxEnergy).toBe(145); // 100 base + 15 wedding + 2*15 power berries!
    advanceDay(world, false, () => 0.9);
    expect(host.maxEnergy).toBe(145);
  });

  it('supports v7 Interactive 4-Channel House TV: Cooking Show unlocks, TV Shopping next-morning delivery & perks', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;
    world.gold = 3500;

    // House TV & Story Book interactables open the right modals
    expect(interactAt(world, 'host', 'house', 4, 1).openModal).toBe('tv');
    expect(interactAt(world, 'host', 'house', 2, 2).openModal).toBe('story');

    // Watch TV Cooking Show unlocks secret recipe
    expect(watchTvCookingShow(world, 'host', 'cook_ramen_onsen').ok).toBe(true);
    expect(world.tvUnlockedRecipes).toContain('cook_ramen_onsen');
    addItem(host, 'spa_egg', 1);
    addItem(host, 'crop_wortel', 1);
    expect(cookRecipe(world, 'host', 'cook_ramen_onsen').ok).toBe(true);
    expect(countItem(host, 'dish_ramen_onsen')).toBe(1);

    // Order TV Shopping items -> pending until next morning -> delivered on advanceDay!
    expect(buyTvShopItem(world, 'host', 'tv_vase').ok).toBe(true);
    expect(buyTvShopItem(world, 'host', 'tv_basket').ok).toBe(true);
    expect(buyTvShopItem(world, 'host', 'tv_seasoning').ok).toBe(true);
    expect(buyTvShopItem(world, 'host', 'tv_power_berry').ok).toBe(true);
    expect(world.tvPendingOrders).toHaveLength(4);

    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(world.tvPendingOrders).toHaveLength(0);
    expect(world.tvOwnedItems).toEqual(expect.arrayContaining(['tv_vase', 'tv_basket', 'tv_seasoning', 'tv_power_berry']));
    expect(world.powerBerries).toContain('pb_tv_shop');
    expect(host.maxEnergy).toBe(115);

    // TV Basket adds +12% shipping gold!
    addItem(host, 'crop_lobak', 1); // base 50g -> 56g with +12%
    const lobSlot = host.inventory.findIndex((s) => s?.itemId === 'crop_lobak');
    expect(shipItem(world, 'host', lobSlot, 1).ok).toBe(true);
    const sum = advanceDay(world, false, () => 0.9);
    expect(sum.totalGold).toBe(56);

    // TV Seasoning boosts cooked kitchen dishes energy restore by +25%!
    world.daySummary = null;
    host.energy = 20;
    addItem(host, 'dish_sup_lobak', 1); // base 45 or 50 -> +25% boost!
    const dishIdx = host.inventory.findIndex((s) => s?.itemId === 'dish_sup_lobak');
    expect(eatSlot(world, 'host', dishIdx).ok).toBe(true);
    expect(host.energy).toBeGreaterThan(70);
  });

  it('supports v7 Harvest Sprites AI Helpers (gift, hire, morning auto-chores) & Harvest Goddess Offerings', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;

    // Village Sprites Hut & Farm Goddess Shrine interactables
    expect(interactAt(world, 'host', 'village', 3, 15).openModal).toBe('sprites');
    expect(interactAt(world, 'host', 'farm', 26, 15).openModal).toBe('goddess');

    // Hiring blocked before 1 heart
    expect(hireHarvestSprite(world, 'host', 'biru', 3).ok).toBe(false);

    // Gift loved item (honey_flower) gives 55 pts -> >= 1 heart immediately -> unlocks hiring!
    addItem(host, 'honey_flower', 5);
    const hSlot = host.inventory.findIndex((s) => s?.itemId === 'honey_flower');
    expect(giftHarvestSprite(world, 'host', 'biru', hSlot).ok).toBe(true);
    expect(getSpriteHearts(world, 'biru')).toBeGreaterThanOrEqual(1);
    expect(hireHarvestSprite(world, 'host', 'biru', 3).ok).toBe(true);
    expect(world.sprites.biru.contractDays).toBe(3);

    // Also hire Hijau (harvest) and Merah (animals) after raising hearts
    world.sprites.hijau.points = 100;
    world.sprites.merah.points = 100;
    expect(hireHarvestSprite(world, 'host', 'hijau', 3).ok).toBe(true);
    expect(hireHarvestSprite(world, 'host', 'merah', 3).ok).toBe(true);

    // Reaching 3 hearts with a sprite grants pb_sprites Power Berry!
    world.sprites.hijau.points = 120;
    const hSlot2 = host.inventory.findIndex((s) => s?.itemId === 'honey_flower');
    expect(giftHarvestSprite(world, 'host', 'hijau', hSlot2).ok).toBe(true);
    expect(world.powerBerries).toContain('pb_sprites');

    // Setup unwatered plot, ripe plot, and hungry animal -> advanceDay runs all 3 sprites!
    world.tomorrowWeather = 'cerah';
    world.plots['10,15'] = { tilled: true, watered: false, cropId: 'lobak', daysGrown: 0, stage: 1, ripe: false };
    world.plots['11,15'] = { tilled: true, watered: false, cropId: 'lobak', daysGrown: 2, stage: 3, ripe: true };
    world.gold = 1000;
    expect(buyAnimal(world, 'host', 'chicken', 'Ciko').ok).toBe(true);
    world.animals[0].isAdult = true;
    world.animals[0].productReady = true;
    world.animals[0].fedToday = false;

    const sum = advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(world.plots['10,15']?.watered).toBe(true); // watered by Biru!
    expect(world.plots['11,15']?.cropId).toBeUndefined(); // harvested to shipping bin by Hijau!
    expect(world.animals[0].fedToday).toBe(true); // tended by Merah!
    expect(sum.eventNote).toContain('Kurcaci Kebun');

    // Harvest Goddess Offerings: 3x grants Power Berry, 5x grants Lantern Crystal!
    addItem(host, 'crop_lobak', 6);
    for (let i = 1; i <= 5; i++) {
      world.goddessOfferedToday = false;
      host.energy = 20;
      host.fatigue = 40;
      const idx = host.inventory.findIndex((s) => s?.itemId === 'crop_lobak');
      expect(offerToHarvestGoddess(world, 'host', idx).ok).toBe(true);
      expect(host.energy).toBe(host.maxEnergy);
      expect(host.fatigue).toBe(0);
    }
    expect(world.powerBerries).toContain('pb_goddess');
    expect(world.story.foundLanternCrystal).toBe(true);
    expect(countItem(host, 'lantern_crystal')).toBe(1);
  });

  it('supports v7 Horse, Sheep & Yarn Loom, Husbandry (Feed/Bell/Incubator), Chicken Sumo Champion, Tier 4 Mystrile & v6 Migration', () => {
    const world = createInitialWorld('host', 'Raka', 'Boy');
    const host = world.players.host;
    world.gold = 8000;

    // Adopt Horse pony -> brush up to 4 hearts matures it -> ride outdoors, whistle, block indoors!
    expect(adoptHorse(world, 'host', 'Angin').ok).toBe(true);
    expect(world.horse.owned).toBe(true);
    expect(world.horse.isAdult).toBe(false);
    expect(toggleRideHorse(world, 'host').ok).toBe(false);
    world.horse.hearts = 3;
    expect(brushHorse(world, 'host').ok).toBe(true);
    expect(world.horse.isAdult).toBe(true);

    host.map = 'farm';
    expect(toggleRideHorse(world, 'host').ok).toBe(true);
    expect(host.ridingHorse).toBe(true);
    expect(toggleRideHorse(world, 'host').ok).toBe(true);
    expect(host.ridingHorse).toBe(false);
    expect(whistleHorse(world, 'host').ok).toBe(true);
    expect(host.ridingHorse).toBe(true);
    host.map = 'house';
    expect(toggleRideHorse(world, 'host').ok).toBe(false);
    expect(host.ridingHorse).toBe(false);

    // Adopt Sheep -> produces wool next morning -> Loom spins art_yarn & triggers 2-day wool regrow!
    expect(buyAnimal(world, 'host', 'sheep', 'Woli').ok).toBe(true);
    const sheep = world.animals.find((a) => a.kind === 'sheep')!;
    expect(sheep.isAdult).toBe(true);
    world.tomorrowWeather = 'cerah';
    advanceDay(world, false, () => 0.9);
    world.daySummary = null;
    expect(sheep.productReady).toBe(true);
    expect(petAnimal(world, 'host', sheep.id, () => 0.9).ok).toBe(true);
    expect(sheep.woolCooldown).toBe(2);
    expect(countItem(host, 'wool')).toBe(1);
    expect(processArtisan(world, 'host', 'make_yarn').ok).toBe(true);
    expect(countItem(host, 'art_yarn')).toBe(1);

    // Feed All Animals, Brush Animal, Graze Bell (blocked in rain, works in sun), & Egg Incubator!
    sheep.fedToday = false;
    addItem(host, 'fodder', 2);
    expect(feedAllAnimals(world, 'host').ok).toBe(true);
    expect(sheep.fedToday).toBe(true);
    expect(brushAnimal(world, 'host', sheep.id).ok).toBe(true);

    world.weather = 'hujan';
    expect(toggleGrazeBell(world, 'host').ok).toBe(false);
    world.weather = 'cerah';
    expect(toggleGrazeBell(world, 'host').ok).toBe(true);
    expect(sheep.grazingOutside).toBe(true);

    addItem(host, 'egg', 1);
    expect(startIncubator(world, 'host', 'Piyo').ok).toBe(true);
    expect(world.incubator.active).toBe(true);
    for (let d = 0; d < 2; d++) {
      world.tomorrowWeather = 'cerah';
      advanceDay(world, false, () => 0.9);
      world.daySummary = null;
    }
    expect(world.incubator.active).toBe(false);
    const chick = world.animals.find((a) => a.name === 'Piyo');
    expect(chick).toBeTruthy();
    expect(chick!.isAdult).toBe(false); // Hatches as adorable baby chick!
    for (let d = 0; d < 2; d++) {
      world.tomorrowWeather = 'cerah';
      advanceDay(world, false, () => 0.9);
      world.daySummary = null;
    }
    expect(chick!.isAdult).toBe(true); // Matures into adult after 2 days!

    // Chicken Sumo Victory crowns Champion Chicken (+300g + Power Berry) -> lays Gold Eggs!
    const g0 = world.gold;
    expect(winChickenSumo(world, 'host', chick!.id).ok).toBe(true);
    expect(chick!.isChampion).toBe(true);
    expect(world.gold).toBe(g0 + 300);
    expect(world.powerBerries).toContain('pb_festival');
    chick!.isAdult = true;
    chick!.productReady = true;
    expect(petAnimal(world, 'host', chick!.id, () => 0.9).ok).toBe(true);
    expect(host.inventory.some((s) => s?.itemId === 'egg' && s.quality === 2)).toBe(true);

    // Tool Mastery 100% -> -20% upgrade discount + Tier 4 Mystrile (80 water & 3x5 AoE)!
    host.toolLevels.watering_can = 3;
    host.toolXp!.watering_can = 100;
    addItem(host, 'bar_iridium', 5);
    const gPre = world.gold;
    expect(upgradeTool(world, 'host', 'watering_can').ok).toBe(true);
    expect(host.toolLevels.watering_can).toBe(4);
    expect(host.maxWater).toBe(80);
    expect(world.gold).toBe(gPre - 1600); // 2000g * 0.8 = 1600g!

    // v6 Legacy Save Migration preserves data & fills all v7 defaults!
    const legacyV6 = JSON.parse(serializeWorld(world));
    legacyV6.version = 6;
    delete legacyV6.story;
    delete legacyV6.horse;
    delete legacyV6.sprites;
    delete legacyV6.powerBerries;
    delete legacyV6.tvOwnedItems;
    const migrated = deserializeWorld(JSON.stringify(legacyV6));
    expect(migrated?.version).toBe(7);
    expect(migrated?.story.chapter).toBe(1);
    expect(migrated?.sprites.biru).toBeTruthy();
    expect(migrated?.horse.owned).toBe(false);
    expect(migrated?.powerBerries).toEqual([]);
  });
});



