// Static catalog + game constants, mirroring API_CONTRACT.md "Catalog (static...)".
// The frontend must implement these identically.
const fs = require('fs');
const path = require('path');

const GROUPS = {
  goldfish: ['sakura_goldfish', 'azure_tang', 'ember_clownfish', 'lemon_drop_goldfish', 'midnight_moor',
    'twilight_goldfish', 'sunset_goldfish', 'tidepool_goldfish', 'duskfin_goldfish', 'blaze_goldfish',
    'orchid_goldfish', 'cinder_goldfish', 'gilded_goldfish', 'nebula_goldfish', 'ember_night_goldfish',
    'swordtail_blue', 'swordtail_gold', 'swordtail_red'],
  betta: ['autumn_fish', 'fullmoon_betta', 'crowntail_betta', 'veiltail_betta', 'female_betta', 'plakat_betta',
    'maple_rose_betta', 'maple_ember_betta', 'maple_dusk_betta', 'maple_storm_betta',
    'maple_lilac_betta', 'maple_petal_betta', 'maple_tide_betta', 'maple_coral_betta',
    'maple_veil_betta',
    'golden_veil_betta', 'rose_halfmoon_betta', 'ember_crown_betta', 'bloom_maple_betta', 'azure_plakat_betta',
    'oldflower_betta'],
  shrimp: ['red_shrimp', 'blue_shrimp', 'yellow_shrimp', 'royal_shrimp'],
  snail: ['snail'],
  bottom_fish: ['bottom_fish', 'pleco', 'blackleaf', 'pleco_cory'],
  danio: ['danio_zebra', 'danio_tetra', 'opal_guppy', 'spring_rasbora'],
  tetra: ['tetra_neon', 'crystal_tetra'],
  gourami: ['gourami_pearl', 'prism_rainbowfish', 'stardust_veilfish'],
};

// Goldfish hybrid mixes: sorted "speciesA+speciesB" -> blended offspring species.
// Every cross-species goldfish pair has its own mix art (breed-only, not sold in the shop).
const HYBRID_MIXES = {
  'azure_tang+sakura_goldfish': 'twilight_goldfish',
  'lemon_drop_goldfish+sakura_goldfish': 'sunset_goldfish',
  'azure_tang+ember_clownfish': 'tidepool_goldfish',
  'azure_tang+lemon_drop_goldfish': 'duskfin_goldfish',
  'ember_clownfish+sakura_goldfish': 'blaze_goldfish',
  'midnight_moor+sakura_goldfish': 'orchid_goldfish',
  'ember_clownfish+lemon_drop_goldfish': 'cinder_goldfish',
  'lemon_drop_goldfish+midnight_moor': 'gilded_goldfish',
  'azure_tang+midnight_moor': 'nebula_goldfish',
  'ember_clownfish+midnight_moor': 'ember_night_goldfish',
  'bottom_fish+pleco': 'pleco_cory',
  'danio_zebra+tetra_neon': 'danio_tetra',
};

// Maple Betta crosses: betta parent species -> the two hybrid offspring (50/50 on hatch).
const MAPLE_CROSSES = {
  fullmoon_betta: ['maple_rose_betta', 'maple_ember_betta'],
  crowntail_betta: ['maple_dusk_betta', 'maple_storm_betta'],
  female_betta: ['maple_lilac_betta', 'maple_petal_betta'],
  plakat_betta: ['maple_tide_betta', 'maple_coral_betta'],
  veiltail_betta: ['maple_veil_betta'],
};

// Female Betta crosses: the other betta parent species -> the hybrid offspring.
// (Checked before MAPLE_CROSSES in hatchEgg, so maple x female yields the bloom hybrid.)
const FEMALE_CROSSES = {
  veiltail_betta: 'golden_veil_betta',
  fullmoon_betta: 'rose_halfmoon_betta',
  crowntail_betta: 'ember_crown_betta',
  autumn_fish: 'bloom_maple_betta',
  plakat_betta: 'azure_plakat_betta',
};

const SPECIES_NAMES = {
  sakura_goldfish: 'Sakura Goldfish', azure_tang: 'Azure Tang', ember_clownfish: 'Ember Goldfish',
  lemon_drop_goldfish: 'Lemon Drop Goldfish', midnight_moor: 'Midnight Moor',
  swordtail_blue: 'Blue Swordtail', swordtail_gold: 'Gold Swordtail', swordtail_red: 'Red Swordtail',
  autumn_fish: 'Maple Betta',
  fullmoon_betta: 'Halfmoon Betta', crowntail_betta: 'Crown-tail Betta', veiltail_betta: 'Veil Tail Betta',
  female_betta: 'Female Betta', plakat_betta: 'Plakat Betta',
  maple_rose_betta: 'Rose Maple Betta', maple_ember_betta: 'Ember Maple Betta',
  maple_dusk_betta: 'Dusk Maple Betta', maple_storm_betta: 'Storm Maple Betta',
  maple_lilac_betta: 'Lilac Maple Betta', maple_petal_betta: 'Petal Maple Betta',
  maple_tide_betta: 'Tide Maple Betta', maple_coral_betta: 'Coral Maple Betta',
  maple_veil_betta: 'Veil Maple Betta',
  golden_veil_betta: 'Golden Veil Betta', rose_halfmoon_betta: 'Rose Halfmoon Betta',
  ember_crown_betta: 'Ember Crown Betta', bloom_maple_betta: 'Bloom Maple Betta',
  azure_plakat_betta: 'Azure Plakat Betta',
  oldflower_betta: 'Oldflower Betta',
  twilight_goldfish: 'Twilight Goldfish', sunset_goldfish: 'Sunset Goldfish',
  tidepool_goldfish: 'Tidepool Goldfish', duskfin_goldfish: 'Duskfin Goldfish',
  blaze_goldfish: 'Blaze Goldfish', orchid_goldfish: 'Orchid Goldfish',
  cinder_goldfish: 'Cinder Goldfish', gilded_goldfish: 'Gilded Goldfish',
  nebula_goldfish: 'Nebula Goldfish', ember_night_goldfish: 'Ember Night Goldfish',
  red_shrimp: 'Red Shrimp', blue_shrimp: 'Blue Shrimp', yellow_shrimp: 'Yellow Shrimp',
  royal_shrimp: 'Royal Shrimp',
  snail: 'Snail', bottom_fish: 'Cory Fish', pleco: 'Pleco', blackleaf: 'Blackleaf',
  pleco_cory: 'Pleco Cory',
  danio_zebra: 'Zebra Danio',
  danio_tetra: 'Danio Tetra',
  tetra_neon: 'Neon Tetra',
  gourami_pearl: 'Pearl Gourami',
  opal_guppy: 'Opal Guppy', crystal_tetra: 'Crystal Tetra',
  spring_rasbora: 'Spring Rasbora', prism_rainbowfish: 'Prism Rainbowfish',
  stardust_veilfish: 'Stardust Veilfish',
};

// price_coins / price_gems(null if not purchasable with gems)
// species with BOTH null are event-exclusive: never sold in the shop.
const SPECIES_PRICES = {
  sakura_goldfish: { coins: 800, gems: null }, azure_tang: { coins: 800, gems: null },
  ember_clownfish: { coins: 800, gems: null }, lemon_drop_goldfish: { coins: 800, gems: null },
  midnight_moor: { coins: 800, gems: null },
  swordtail_blue: { coins: 1500, gems: null }, swordtail_gold: { coins: 1500, gems: null },
  swordtail_red: { coins: 1500, gems: null },
  autumn_fish: { coins: null, gems: null },
  red_shrimp: { coins: 200, gems: null }, blue_shrimp: { coins: 200, gems: null },
  yellow_shrimp: { coins: 200, gems: null },
  royal_shrimp: { coins: null, gems: 500 },
  snail: { coins: 250, gems: null }, bottom_fish: { coins: 3000, gems: null }, pleco: { coins: null, gems: 500 },
  blackleaf: { coins: null, gems: null }, pleco_cory: { coins: null, gems: null },
  danio_zebra: { coins: 900, gems: null },
  danio_tetra: { coins: null, gems: null },
  tetra_neon: { coins: 1200, gems: null },
  gourami_pearl: { coins: 2000, gems: null },
  opal_guppy: { coins: 1200, gems: null }, crystal_tetra: { coins: 1500, gems: null },
  spring_rasbora: { coins: 1500, gems: null }, prism_rainbowfish: { coins: 2500, gems: null },
  stardust_veilfish: { coins: null, gems: null }, // Christmas event exclusive
  fullmoon_betta: { coins: 1000, gems: null }, crowntail_betta: { coins: 1000, gems: null },
  female_betta: { coins: 1000, gems: null },
  veiltail_betta: { coins: 1400, gems: 8 }, plakat_betta: { coins: 1400, gems: 8 },
  // maple hybrids: bred-only, never sold in the shop
  maple_rose_betta: { coins: null, gems: null }, maple_ember_betta: { coins: null, gems: null },
  maple_dusk_betta: { coins: null, gems: null }, maple_storm_betta: { coins: null, gems: null },
  maple_lilac_betta: { coins: null, gems: null }, maple_petal_betta: { coins: null, gems: null },
  maple_veil_betta: { coins: null, gems: null },
  maple_tide_betta: { coins: null, gems: null }, maple_coral_betta: { coins: null, gems: null },
  // female hybrids: bred-only, never sold in the shop
  golden_veil_betta: { coins: null, gems: null }, rose_halfmoon_betta: { coins: null, gems: null },
  ember_crown_betta: { coins: null, gems: null }, bloom_maple_betta: { coins: null, gems: null },
  azure_plakat_betta: { coins: null, gems: null },
  oldflower_betta: { coins: null, gems: null },
  // goldfish hybrids: bred-only, never sold in the shop
  twilight_goldfish: { coins: null, gems: null }, sunset_goldfish: { coins: null, gems: null },
  tidepool_goldfish: { coins: null, gems: null }, duskfin_goldfish: { coins: null, gems: null },
  blaze_goldfish: { coins: null, gems: null }, orchid_goldfish: { coins: null, gems: null },
  cinder_goldfish: { coins: null, gems: null }, gilded_goldfish: { coins: null, gems: null },
  nebula_goldfish: { coins: null, gems: null }, ember_night_goldfish: { coins: null, gems: null },
};

const SPECIES_RARITY = {
  sakura_goldfish: 'rare', azure_tang: 'rare', ember_clownfish: 'rare',
  lemon_drop_goldfish: 'rare', midnight_moor: 'rare',
  autumn_fish: 'legendary',
  fullmoon_betta: 'epic', crowntail_betta: 'epic', veiltail_betta: 'epic',
  female_betta: 'epic', plakat_betta: 'epic',
  maple_rose_betta: 'legendary', maple_ember_betta: 'legendary',
  maple_dusk_betta: 'legendary', maple_storm_betta: 'legendary',
  maple_lilac_betta: 'legendary', maple_petal_betta: 'legendary',
  maple_tide_betta: 'legendary', maple_coral_betta: 'legendary',
  maple_veil_betta: 'legendary',
  golden_veil_betta: 'legendary', rose_halfmoon_betta: 'legendary',
  ember_crown_betta: 'legendary', bloom_maple_betta: 'legendary',
  azure_plakat_betta: 'legendary',
  oldflower_betta: 'epic',
  twilight_goldfish: 'epic', sunset_goldfish: 'epic', tidepool_goldfish: 'epic',
  duskfin_goldfish: 'epic', blaze_goldfish: 'epic', orchid_goldfish: 'epic',
  cinder_goldfish: 'epic', gilded_goldfish: 'epic', nebula_goldfish: 'epic',
  ember_night_goldfish: 'epic',
  swordtail_blue: 'epic', swordtail_gold: 'epic', swordtail_red: 'epic',
  red_shrimp: 'common', blue_shrimp: 'common', yellow_shrimp: 'common',
  royal_shrimp: 'epic',
  snail: 'common', bottom_fish: 'uncommon', pleco: 'epic',
  blackleaf: 'epic', pleco_cory: 'epic',
  danio_zebra: 'epic',
  danio_tetra: 'epic',
  tetra_neon: 'epic',
  gourami_pearl: 'epic',
  opal_guppy: 'rare', crystal_tetra: 'epic', spring_rasbora: 'rare', prism_rainbowfish: 'epic',
  stardust_veilfish: 'legendary',
};

function speciesGroup(speciesId) {
  for (const [g, list] of Object.entries(GROUPS)) if (list.includes(speciesId)) return g;
  return null;
}

// Breeding families: which species can breed together.
// Swordtails only with swordtails (not other goldfish); tetras and danios
// are the same kind and can cross-breed.
const SWORDTAILS = ['swordtail_blue', 'swordtail_gold', 'swordtail_red'];
function breedFamily(speciesId) {
  if (SWORDTAILS.includes(speciesId)) return 'swordtail';
  const g = speciesGroup(speciesId);
  if (g === 'danio' || g === 'tetra') return 'tetra_danio';
  return g;
}

function fishCatalog() {
  const items = [];
  for (const [group, list] of Object.entries(GROUPS)) {
    for (const species_id of list) {
      const p = SPECIES_PRICES[species_id] || {};
      items.push({
        species_id,
        name: SPECIES_NAMES[species_id] || species_id,
        group,
        rarity: SPECIES_RARITY[species_id] || 'common',
        grow_level: growLevel(species_id),
        price_coins: p.coins,
        price_gems: p.gems,
        unlock_level: fishUnlockLevel(species_id),
        unlock_realm: unlockRealm('fish', species_id),
        desc: species_id === 'stardust_veilfish'
          ? 'Starlight Festival exclusive — 500 ⭐ in the festival shop!'
          : species_id === 'pleco'
          ? 'Cleans 4 dirt per hour. The tank he\'s in stays clean!'
          : species_id === 'royal_shrimp'
          ? 'Collects banked coins from 1 fish every hour.'
          : species_id === 'oldflower_betta'
          ? 'Does a graceful barrel roll every so often while swimming.'
          : `${SPECIES_NAMES[species_id] || species_id} — ${group.replace('_', ' ')}.`,
      });
    }
  }
  return items;
}

// ---- breeding: hatch hours / growth days per stage ----
const HATCH_HOURS = { goldfish: 1, shrimp: 2, betta: 3, snail: 4, bottom_fish: 5, danio: 1, tetra: 1, gourami: 2 };
const GROWTH_DAYS = { goldfish: 1, betta: 2, bottom_fish: 3, shrimp: 1, snail: 1, danio: 1, tetra: 1, gourami: 1 };
const HYBRID_HATCH_HOURS = 24;
const HYBRID_GROWTH_DAYS = 3;

// ---- growth: the level at which each critter becomes a grown adult ----
// Small critters grow fast, rare/legendary ones take longer.
const GROW_LEVEL = {
  red_shrimp: 4, blue_shrimp: 4, yellow_shrimp: 4, snail: 4,
  bottom_fish: 5, pleco: 5,
  sakura_goldfish: 6, azure_tang: 6, ember_clownfish: 6,
  lemon_drop_goldfish: 6, midnight_moor: 6,
  twilight_goldfish: 7, sunset_goldfish: 7, tidepool_goldfish: 7, duskfin_goldfish: 7,
  blaze_goldfish: 7, orchid_goldfish: 7, cinder_goldfish: 7, gilded_goldfish: 7,
  nebula_goldfish: 7, ember_night_goldfish: 7,
  fullmoon_betta: 7, crowntail_betta: 7, veiltail_betta: 7,
  female_betta: 7, plakat_betta: 7,
  maple_rose_betta: 8, maple_ember_betta: 8, maple_dusk_betta: 8, maple_storm_betta: 8,
  maple_lilac_betta: 8, maple_petal_betta: 8, maple_tide_betta: 8, maple_coral_betta: 8,
  maple_veil_betta: 8,
  golden_veil_betta: 8, rose_halfmoon_betta: 8, ember_crown_betta: 8,
  bloom_maple_betta: 8, azure_plakat_betta: 8,
  opal_guppy: 6, crystal_tetra: 7, spring_rasbora: 6, prism_rainbowfish: 7,
  stardust_veilfish: 8,
  autumn_fish: 10, // Maple Betta — the rarest takes the full journey
};
function growLevel(speciesId) { return GROW_LEVEL[speciesId] || 10; }

// stage is driven by the fish's level vs its own grow level
function growthStage(speciesId, level) {
  const grow = growLevel(speciesId);
  if (level >= grow) return 'adult';
  if (level >= Math.max(2, Math.ceil(grow / 2))) return 'juvenile';
  return 'baby';
}

// ---- fish care: hunger, mood, sickness, levels ----
const HUNGER_FULL_SECS = 6 * 3600;   // hunger stays 100% for 6h after feeding
const HUNGER_EMPTY_SECS = 24 * 3600;  // hunger hits 0% 24h after feeding
// sickness runs on a weekly cycle, staggered per fish: a fish gets sick about
// once a week, and curing it schedules the next bout ~a week later
const SICK_CYCLE_MIN_SECS = 6 * 24 * 3600;   // next sickness no earlier than 6d after cure
const SICK_CYCLE_MAX_SECS = 8 * 24 * 3600;   // ... and no later than 8d after cure
// when a fish is cured, its next sickness lands 6-8 days out
function nextSickAt(from) {
  return from + SICK_CYCLE_MIN_SECS + Math.floor(Math.random() * (SICK_CYCLE_MAX_SECS - SICK_CYCLE_MIN_SECS));
}
// a newborn/bought fish (or a pre-existing one at migration) gets its first
// sickness at a random point in the coming week, so fish never all fall sick together
function initialSickAt(from) {
  return from + Math.floor(Math.random() * SICK_CYCLE_MAX_SECS);
}
const MEDICINE_PRICE = 250;          // coins per medicine
const SPECIAL_FOOD_PRICE = 20;      // coins per special food (bottom fish)
const SPECIAL_FOOD_PACKS = [1, 10];   // only packs sold for bottom food

// ---- coin farming: fish earn coins over time; a finished cycle waits until
// collected, then restarts. stage -> {coins, secs}
const COIN_FARM = {
  baby:     { coins: 50,  secs: 60 * 60 },
  juvenile: { coins: 75,  secs: 60 * 60 },
  adult:    { coins: 100, secs: 60 * 60 },
};
// event fish: 1 diamond per day (banked on its own daily cycle, separate from coins);
// gold farming stays hourly like every other fish (COIN_FARM above)
const EVENT_DIAMOND_DAILY = 1;
const EVENT_DIAMOND_SECS = 24 * 60 * 60;

function hungerPct(fedAt, now) {
  if (!fedAt) return 100;
  const age = now - fedAt;
  if (age <= HUNGER_FULL_SECS) return 100;
  if (age >= HUNGER_EMPTY_SECS) return 0;
  return Math.round(100 * (1 - (age - HUNGER_FULL_SECS) / (HUNGER_EMPTY_SECS - HUNGER_FULL_SECS)));
}

function fishMood(sick, hunger) {
  if (sick) return 'sick';
  if (hunger < 30) return 'hungry';
  return 'happy';
}

// level 1-10 from age: 1-4 baby, 5-9 teen, 10 adult
function fishLevel(grp, hybrid, bornAt, now) {
  const daysPerStage = hybrid ? HYBRID_GROWTH_DAYS : (GROWTH_DAYS[grp] || 1);
  const ageDays = Math.max(0, (now - bornAt) / 86400);
  return 1 + Math.floor(9 * Math.min(1, ageDays / (2 * daysPerStage)));
}

// ---- tanks ----
const TANK_CAPACITY = { small: 12, medium: 22, large: 35, xl: 50, nursery: 15 };
const DECOR_SLOTS = { small: 10, medium: 20, large: 30, xl: 40, nursery: 12 };
const TANK_PRICES = { small: 0, medium: 5000, large: 10000, xl: 20000, nursery: 2500 };
// extra decor slots per tank, bought with diamonds (10 each)
const DECOR_EXTRA_SLOT_MAX = { small: 30, medium: 60, large: 100 };
const DECOR_EXTRA_SLOT_COST = 10; // diamonds per extra slot

// Glass bounds (fractions of artwork)
const GLASS = {
  small:  { left: 0.171, right: 0.821, top: 0.380, bottom: 0.800 },
  medium: { left: 0.040, right: 0.960, top: 0.290, bottom: 0.800 },
  large:  { left: 0.036, right: 0.964, top: 0.320, bottom: 0.790 },
};

function clamp01(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

// Clamp decor center into the glass rect. Server doesn't know each PNG's
// rendered size, so use a 0.03 margin when size is unknown (per contract).
function clampDecor(tank, x, y, halfW = 0.03, halfH = 0.03) {
  const g = GLASS[tank] || GLASS.small;
  return {
    x: clamp01(Number(x) || 0, g.left + halfW, g.right - halfW),
    y: clamp01(Number(y) || 0, g.top + halfH, g.bottom - halfH),
  };
}

function randomPointInGlass(tank, margin = 0.05) {
  const g = GLASS[tank] || GLASS.small;
  const x = g.left + margin + Math.random() * Math.max(0.01, (g.right - g.left) - margin * 2);
  const y = g.top + margin + Math.random() * Math.max(0.01, (g.bottom - g.top) - margin * 2);
  return { x, y };
}

// ---- decor catalog: items from public/assets/furniture/manifest.json ----
// Price = tiered by manifest order: idx 0-30 -> 120, 31-61 -> 300, 62-92 -> 600.
let _decorCache = null;
function decorCatalog() {
  if (_decorCache) return _decorCache;
  const manifestPath = path.resolve(process.cwd(), 'public/assets/furniture/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  // manifest has duplicate ids (old art + replacement art, e.g. gray rocks):
  // keep only the LAST entry per id so shop/rendering use the newest art
  const lastIdx = {};
  manifest.items.forEach((it, idx) => { lastIdx[it.id] = idx; });
  _decorCache = manifest.items.filter((it, idx) => lastIdx[it.id] === idx).map((it) => {
    const idx = lastIdx[it.id];
    return {
    id: it.id,
    name: it.name,
    file: `assets/furniture/${it.file}`,
    // Journey furniture prices rise by realm: Pond 200 ... Crystal Springs 600
    price: (decorUnlockLevel(it.id) && decorUnlockLevel(it.id) <= 50)
      ? 200 + 100 * Math.floor((decorUnlockLevel(it.id) - 1) / 10)
      : (idx <= 30 ? 120 : idx <= 61 ? 300 : 600),
    index: idx,
    event: it.event || null,
    // legacy items (shop:false) stay owned but unbuyable, unless the Journey
    // brings them back as a level unlock
    shop: it.shop !== false || decorUnlockLevel(it.id) != null,
    unlock_level: decorUnlockLevel(it.id),
    unlock_realm: unlockRealm('decor', it.id),
    };
  });
  return _decorCache;
}
function decorItem(decoId) {
  return decorCatalog().find((d) => d.id === decoId) || null;
}

// ---- Ocean Journey: level unlocks (Freshwater Lv 1-50 live; Saltwater later) ----
// Odd levels unlock furniture, even levels unlock a fish. Lv x10 = signature
// fish + realm chest. Starter pair (Sakura/Azure) unlocks at Lv 1, outside
// the 50. Retired decor in this list returns to the shop as a level unlock.
const JOURNEY_REALMS = [
  { id: 'pond_meadow', name: 'Pond Meadow', zone: 'Freshwater', from: 1, to: 10, chest: { coins: 500, gems: 5 }, unlocks: [
    [1, 'decor', 'deco_grass_stone_tuft'], [2, 'fish', 'red_shrimp'],
    [3, 'decor', 'deco_lush_leaf_plant'], [4, 'fish', 'snail'],
    [5, 'decor', 'deco_log_tunnel'], [6, 'fish', 'lemon_drop_goldfish'],
    [7, 'decor', 'deco_lily_leaf_plant'], [8, 'fish', 'blue_shrimp'],
    [9, 'decor', 'deco_lily_flower'], [10, 'fish', 'danio_zebra'],
  ] },
  { id: 'river_stream', name: 'River Stream', zone: 'Freshwater', from: 11, to: 20, chest: { coins: 750, gems: 8 }, unlocks: [
    [11, 'decor', 'deco_flat_stone_stack'], [12, 'fish', 'tetra_neon'],
    [13, 'decor', 'deco_stone_bridge'], [14, 'fish', 'bottom_fish'],
    [15, 'decor', 'deco_wood_driftwood'], [16, 'fish', 'swordtail_blue'],
    [17, 'decor', 'deco_waterwheel'], [18, 'fish', 'swordtail_gold'],
    [19, 'decor', 'deco_dock'], [20, 'fish', 'swordtail_red'],
  ] },
  { id: 'lakeside_grove', name: 'Lakeside Grove', zone: 'Freshwater', from: 21, to: 30, chest: { coins: 1000, gems: 10 }, unlocks: [
    [21, 'decor', 'deco_leaf_arch_cave'], [22, 'fish', 'gourami_pearl'],
    [23, 'decor', 'deco_lush_fern_plant'], [24, 'fish', 'fullmoon_betta'],
    [25, 'decor', 'deco_red_leaf_plant'], [26, 'fish', 'female_betta'],
    [27, 'decor', 'deco_lantern_stone'], [28, 'fish', 'veiltail_betta'],
    [29, 'decor', 'deco_hut'], [30, 'fish', 'plakat_betta'],
  ] },
  { id: 'swamp_hollow', name: 'Swamp Hollow', zone: 'Freshwater', from: 31, to: 40, chest: { coins: 1500, gems: 15 }, unlocks: [
    [31, 'decor', 'deco_stump'], [32, 'fish', 'yellow_shrimp'],
    [33, 'decor', 'deco_mossy_log_cave'], [34, 'fish', 'ember_clownfish'],
    [35, 'decor', 'deco_hollow_mossy_log'], [36, 'fish', 'crowntail_betta'],
    [37, 'decor', 'deco_wood_tree_bare'], [38, 'fish', 'midnight_moor'],
    [39, 'decor', 'deco_duckweed'], [40, 'fish', 'pleco'],
  ] },
  { id: 'crystal_springs', name: 'Crystal Springs', zone: 'Freshwater', from: 41, to: 50, chest: { coins: 2500, gems: 25 }, unlocks: [
    [41, 'decor', 'deco_rocks_gray'], [42, 'fish', 'opal_guppy'],
    [43, 'decor', 'deco_rocks_purple'], [44, 'fish', 'crystal_tetra'],
    [45, 'decor', 'deco_crystal_blue'], [46, 'fish', 'spring_rasbora'],
    [47, 'decor', 'deco_waterfall'], [48, 'fish', 'prism_rainbowfish'],
    [49, 'decor', 'deco_crystal_cluster'], [50, 'fish', 'royal_shrimp'],
  ] },
];
// Saltwater realms are on the map but not open yet (Lv 51-130, art pending).
const JOURNEY_SALTWATER = ['Coral Garden', 'Jelly Abyss', 'Volcanic Vents', 'Sunken Ruins',
  'Crystal Trench', 'Frozen Depths', 'Abyssal Bloom', 'Ocean Nexus'];

const FISH_UNLOCK = { sakura_goldfish: 1, azure_tang: 1 };
const DECOR_UNLOCK = {};
const UNLOCK_REALM = {}; // "fish:<id>" / "decor:<id>" -> realm name
for (const realm of JOURNEY_REALMS) {
  for (const [level, kind, id] of realm.unlocks) {
    if (kind === 'fish') FISH_UNLOCK[id] = level; else DECOR_UNLOCK[id] = level;
    UNLOCK_REALM[`${kind}:${id}`] = realm.name;
  }
}
DECOR_UNLOCK.deco_purple_pumice_rock = 77;
UNLOCK_REALM['decor:deco_purple_pumice_rock'] = 'Volcanic Vents';
function fishUnlockLevel(speciesId) { return FISH_UNLOCK[speciesId] || null; }
function decorUnlockLevel(decoId) { return DECOR_UNLOCK[decoId] || null; }
function unlockRealm(kind, id) { return UNLOCK_REALM[`${kind}:${id}`] || null; }

// Player XP curve for the Journey: fast early, slower later. Total XP is
// cumulative; past XP earned under the old 100/level curve counts in full,
// so nobody is demoted (effective level never drops below the stored level).
function xpNeed(level) { // XP to go from `level` to level+1
  if (level < 11) return 25;
  if (level < 51) return 50;
  if (level < 101) return 100;
  return 150;
}
function xpThreshold(level) { // total XP needed to reach `level`
  let total = 0;
  for (let l = 1; l < level; l++) total += xpNeed(l);
  return total;
}
function levelFromXp(xp) {
  let level = 1;
  while (level < 200 && xp >= xpThreshold(level + 1)) level++;
  return level;
}
function effectiveLevel(wallet) {
  if (!wallet) return 1;
  return Math.max(wallet.level || 1, levelFromXp(wallet.xp || 0));
}
// Permanent Ocean Journey event (match-3): win a node to level up and unlock.
// 3 featured fish per island are shown in the event card; furniture unlocks
// stay as they are. Skipping a node costs gems (Cat's 50-100 range).
const JOURNEY_SKIP_GEMS = 75;
const JOURNEY_MOVES = 18;
function journeyTarget(node) {
  // Candy-Crush-style 1-star score target (mirrored in client ojLevelInfo)
  const isl = Math.floor((node - 1) / 10), p = (node - 1) % 10;
  const types = ['score','order','jelly','order','pearl','jelly','timed','mixed','pearl','boss'];
  const type = types[p];
  let target = type === 'timed' ? 2000 + isl * 500 : 500 + node * 400;
  if (type === 'jelly') target += (10 + isl * 2 + (p === 5 ? 4 : 0)) * 800;
  if (type === 'mixed') target += (10 + isl * 2) * 800 + (12 + isl * 2) * 150;
  if (type === 'boss') target += (14 + isl * 2) * 800 + 2000;
  if (type === 'order') target += ((12 + isl * 2) + (8 + isl)) * 150;
  if (type === 'pearl') target += (p === 8 ? 2 : 1) * 2000;
  return Math.round(target / 100) * 100;
}
function journeyUnlock(node) {
  for (const realm of JOURNEY_REALMS)
    for (const [level, kind, id] of realm.unlocks)
      if (level === node) return { level, kind, id, realm: realm.name,
        name: kind === 'fish' ? (SPECIES_NAMES[id] || id)
          : ((decorItem(id) || {}).name || id),
        file: kind === 'decor' ? ((decorItem(id) || {}).file || null) : null };
  return null;
}
function xpProgress(wallet) {
  const level = effectiveLevel(wallet);
  const need = xpNeed(level);
  const into = Math.max(0, Math.min(need, (wallet.xp || 0) - xpThreshold(level)));
  return { level, xp: wallet.xp || 0, into, need };
}

// ---- quests ----
const QUEST_DEFS = [
  { id: 'feed_3',       title: 'Feed your fish 3 times', desc: 'Use the Feed button 3 times.',   period: 'daily',  target: 3, reward_coins: 100, reward_gems: 0 },
  { id: 'wipe_5',       title: 'Wipe 5 dirt spots',      desc: 'Clean 5 dirt spots with the sponge.', period: 'daily',  target: 5, reward_coins: 80,  reward_gems: 0 },
  { id: 'minigame_1',   title: 'Play the minigame',      desc: 'Finish a minigame round.',       period: 'daily',  target: 1, reward_coins: 50,  reward_gems: 0 },
  { id: 'breed_1',      title: 'Breed a pair',           desc: 'Breed any compatible pair once.', period: 'weekly', target: 1, reward_coins: 0,   reward_gems: 5 },
  { id: 'buy_decor_1',  title: 'Buy 1 decoration',       desc: 'Buy any item from the Decoration Shop.', period: 'weekly', target: 1, reward_coins: 200, reward_gems: 0 },
  { id: 'own_8_fish',   title: 'Own 8 fish',             desc: 'Have 8 fish at once.',           period: 'weekly', target: 8, reward_coins: 300, reward_gems: 0 },
];

// Diamond -> coin exchange packs (server-authoritative; bulk bonus grows with size)
const COIN_PACKS = [
  { gems: 10,  coins: 1200  },
  { gems: 25,  coins: 3250  },
  { gems: 50,  coins: 7000  },
  { gems: 100, coins: 15000 },
  { gems: 200, coins: 32000 },
];

function periodKey(period, nowSec) {
  const d = new Date(nowSec * 1000);
  const ymd = d.toISOString().slice(0, 10);
  if (period === 'daily') return ymd;
  // weekly: Monday (UTC) of the current week
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
  return monday.toISOString().slice(0, 10);
}

module.exports = {
  GROUPS, MAPLE_CROSSES, FEMALE_CROSSES, HYBRID_MIXES, SPECIES_NAMES, SPECIES_PRICES, SPECIES_RARITY,
  speciesGroup, breedFamily, fishCatalog,
  HATCH_HOURS, GROWTH_DAYS, HYBRID_HATCH_HOURS, HYBRID_GROWTH_DAYS, growthStage,
  GROW_LEVEL, growLevel,
  HUNGER_FULL_SECS, HUNGER_EMPTY_SECS, SICK_CYCLE_MIN_SECS, SICK_CYCLE_MAX_SECS,
  nextSickAt, initialSickAt, MEDICINE_PRICE, SPECIAL_FOOD_PRICE,
  SPECIAL_FOOD_PACKS,
  hungerPct, fishMood, fishLevel, COIN_FARM, EVENT_DIAMOND_DAILY, EVENT_DIAMOND_SECS,
  TANK_CAPACITY, DECOR_SLOTS, TANK_PRICES, DECOR_EXTRA_SLOT_MAX, DECOR_EXTRA_SLOT_COST,
  GLASS, clampDecor, randomPointInGlass,
  decorCatalog, decorItem,
  QUEST_DEFS, periodKey,
  COIN_PACKS,
  JOURNEY_REALMS, JOURNEY_SALTWATER, FISH_UNLOCK, DECOR_UNLOCK,
  fishUnlockLevel, decorUnlockLevel, unlockRealm,
  xpNeed, xpThreshold, levelFromXp, effectiveLevel, xpProgress,
  JOURNEY_SKIP_GEMS, JOURNEY_MOVES, journeyTarget, journeyUnlock,
};
