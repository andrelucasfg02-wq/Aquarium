// libSQL (@libsql/client) setup — single code path for local file + Turso.
// - TURSO_DATABASE_URL + TURSO_AUTH_TOKEN set -> remote Turso database
//   (URL looks like libsql://<db>-<org>.turso.io).
// - otherwise -> local SQLite file (DB_PATH or ./data/aquarium.db), created on boot.
//
// All queries use `?` placeholders (SQLite dialect on both backends).
// Everything is async: db.get / db.all / db.run, and db.tx for transactions.
const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');

const SCHEMA = `
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE,
      password_hash TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY, user_id INTEGER,
      created_at INTEGER, expires_at INTEGER);
    CREATE TABLE IF NOT EXISTS wallets(
      user_id INTEGER PRIMARY KEY, coins INTEGER, gems INTEGER,
      food INTEGER, xp INTEGER, level INTEGER, medicine INTEGER NOT NULL DEFAULT 0,
      food_special INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS user_tanks(
      user_id INTEGER PRIMARY KEY, small INTEGER, medium INTEGER,
      large INTEGER, active TEXT,
      small_extra INTEGER NOT NULL DEFAULT 0,
      medium_extra INTEGER NOT NULL DEFAULT 0,
      large_extra INTEGER NOT NULL DEFAULT 0);
    -- animated background FX: owned unlocks + equipped effect per tank tier
    CREATE TABLE IF NOT EXISTS bgfx_owned(
      user_id INTEGER, fx_id TEXT, PRIMARY KEY(user_id, fx_id));
    CREATE TABLE IF NOT EXISTS bgfx_equipped(
      user_id INTEGER, tank TEXT, fx_id TEXT, PRIMARY KEY(user_id, tank));
    -- 7-day login rewards: streak_day = next day to claim (1-7)
    CREATE TABLE IF NOT EXISTS login_streak(
      user_id INTEGER PRIMARY KEY, streak_day INTEGER, last_claim_date TEXT);
    -- visit guestbook: hearts on a player's tanks + short visitor notes
    CREATE TABLE IF NOT EXISTS tank_hearts(
      visitor_id INTEGER, owner_id INTEGER, created_at INTEGER,
      PRIMARY KEY(visitor_id, owner_id));
    CREATE TABLE IF NOT EXISTS guestbook(
      id INTEGER PRIMARY KEY, owner_id INTEGER, visitor_id INTEGER,
      message TEXT, created_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_guestbook_owner ON guestbook(owner_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS fish(
      id INTEGER PRIMARY KEY, user_id INTEGER, species_id TEXT, grp TEXT,
      variant TEXT, gender TEXT, location TEXT, tank TEXT,
      x REAL, y REAL, born_at INTEGER, fed_at INTEGER, lineage TEXT,
      nickname TEXT, origin TEXT, event_id TEXT, sick_at INTEGER,
      coin_pending INTEGER NOT NULL DEFAULT 0, coin_at INTEGER,
      gem_pending INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS eggs(
      id INTEGER PRIMARY KEY, user_id INTEGER, grp TEXT,
      variant_a TEXT, variant_b TEXT, hybrid INTEGER,
      generation INTEGER, hatch_at INTEGER, created_at INTEGER, event_id TEXT);
    CREATE TABLE IF NOT EXISTS decor_owned(
      user_id INTEGER, deco_id TEXT, qty INTEGER, PRIMARY KEY(user_id,deco_id));
    CREATE TABLE IF NOT EXISTS decor_placements(
      id INTEGER PRIMARY KEY, user_id INTEGER, deco_id TEXT,
      tank TEXT, x REAL, y REAL);
    CREATE TABLE IF NOT EXISTS dirt_spots(
      id INTEGER PRIMARY KEY, user_id INTEGER, x REAL, y REAL, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS dirt_state(
      user_id INTEGER PRIMARY KEY, last_cleaned_at INTEGER);
    CREATE TABLE IF NOT EXISTS quests(
      user_id INTEGER, quest_id TEXT, period TEXT, progress INTEGER,
      claimed INTEGER, PRIMARY KEY(user_id,quest_id,period));
    CREATE TABLE IF NOT EXISTS collection(
      user_id INTEGER, species_id TEXT, count INTEGER, PRIMARY KEY(user_id,species_id));
    CREATE TABLE IF NOT EXISTS settings(
      user_id INTEGER PRIMARY KEY, music INTEGER, sfx INTEGER, quality TEXT);
    CREATE TABLE IF NOT EXISTS daily_shell(
      user_id INTEGER PRIMARY KEY, last_played_at INTEGER);
    CREATE TABLE IF NOT EXISTS chat_messages(
      id INTEGER PRIMARY KEY, user_id INTEGER, name TEXT, text TEXT,
      created_at INTEGER);
    CREATE TABLE IF NOT EXISTS rewarded_ads(
      id INTEGER PRIMARY KEY, user_id INTEGER, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS event_progress(
      user_id INTEGER, event_id TEXT, run INTEGER NOT NULL DEFAULT 1,
      score INTEGER, level INTEGER, moves INTEGER,
      updated_at INTEGER, PRIMARY KEY(user_id,event_id,run));
    CREATE TABLE IF NOT EXISTS event_rewards(
      user_id INTEGER, event_id TEXT, run INTEGER NOT NULL DEFAULT 1,
      claimed_at INTEGER,
      PRIMARY KEY(user_id,event_id,run));
    -- Starlight Festival: Star Fragment wallet + farmable Starfall token bucket
    -- (a new collectible star roughly every minute, banked up to 10)
    CREATE TABLE IF NOT EXISTS starlight_wallet(
      user_id INTEGER PRIMARY KEY, fragments INTEGER NOT NULL DEFAULT 0,
      total_earned INTEGER NOT NULL DEFAULT 0,
      star_tokens REAL NOT NULL DEFAULT 5, last_token_at INTEGER,
      updated_at INTEGER);
    CREATE TABLE IF NOT EXISTS event_level_rewards(
      user_id INTEGER, event_id TEXT, run INTEGER NOT NULL DEFAULT 1,
      level INTEGER, claimed_at INTEGER,
      PRIMARY KEY(user_id,event_id,run,level));
    CREATE TABLE IF NOT EXISTS market_listings(
      id INTEGER PRIMARY KEY, seller_id INTEGER, fish_id INTEGER UNIQUE,
      price_diamonds INTEGER, listed_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_market_seller ON market_listings(seller_id);
    CREATE INDEX IF NOT EXISTS idx_market_fish ON market_listings(fish_id);
    CREATE TABLE IF NOT EXISTS password_resets(
      id INTEGER PRIMARY KEY, user_id INTEGER, token_hash TEXT UNIQUE,
      expires_at INTEGER, used INTEGER, created_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_resets_token ON password_resets(token_hash);
    CREATE TABLE IF NOT EXISTS stripe_events(
      event_id TEXT PRIMARY KEY, created_at INTEGER);
    -- house (Casa): isometric room layout per user, saved as JSON
    CREATE TABLE IF NOT EXISTS house_layout(
      user_id INTEGER PRIMARY KEY, layout TEXT, updated_at INTEGER);
    -- house multiplayer presence: one row per player currently inside a
    -- house (house_id = the room OWNER's user id). Clients heartbeat ~1.5s;
    -- readers filter by updated_at so stale rows vanish without a cron.
    CREATE TABLE IF NOT EXISTS house_presence(
      user_id INTEGER PRIMARY KEY, house_id INTEGER NOT NULL,
      x REAL, y REAL, dir INTEGER NOT NULL DEFAULT 1,
      north INTEGER NOT NULL DEFAULT 0, state TEXT,
      chat_text TEXT, chat_until INTEGER, updated_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_house_presence_house ON house_presence(house_id, updated_at);
    -- meadow (Prado): Room Decorator port, gated to user_id 2 and 6 only.
    -- meadow_state holds the saved rooms JSON + a SEPARATE gold balance
    -- (starts at 50,000 like the test version; never the real coin wallet).
    CREATE TABLE IF NOT EXISTS meadow_state(
      user_id INTEGER PRIMARY KEY, state TEXT, gold INTEGER NOT NULL DEFAULT 50000, updated_at INTEGER);
    -- meadow multiplayer presence: one row per player inside a meadow
    -- (owner_id = the meadow OWNER's user id). Same pattern as house_presence.
    CREATE TABLE IF NOT EXISTS meadow_presence(
      user_id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, room TEXT NOT NULL DEFAULT 'home',
      char TEXT NOT NULL DEFAULT 'lyh',
      x REAL, y REAL, facing INTEGER NOT NULL DEFAULT 1,
      north INTEGER NOT NULL DEFAULT 0, state TEXT,
      chat_text TEXT, chat_until INTEGER, animals TEXT, updated_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_meadow_presence_owner ON meadow_presence(owner_id, room, updated_at);
    -- Ocean Journey: realm chest claimed once per realm
    CREATE TABLE IF NOT EXISTS journey_chests(
      user_id INTEGER, realm_id TEXT, claimed_at INTEGER,
      PRIMARY KEY(user_id, realm_id));
    CREATE TABLE IF NOT EXISTS friends(
      user_id INTEGER, friend_id INTEGER, status TEXT, created_at INTEGER,
      PRIMARY KEY(user_id, friend_id));
    CREATE INDEX IF NOT EXISTS idx_fish_user ON fish(user_id);
    CREATE INDEX IF NOT EXISTS idx_eggs_user ON eggs(user_id);
    CREATE INDEX IF NOT EXISTS idx_dirt_user ON dirt_spots(user_id);
    CREATE INDEX IF NOT EXISTS idx_placements_user ON decor_placements(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `;

// Wrap a libsql client (or an open transaction, which exposes .execute too)
// in the db facade used across the codebase.
function wrap(handle) {
  return {
    // one row (object) or undefined
    get: async (sql, ...args) => (await handle.execute({ sql, args })).rows[0],
    // array of row objects
    all: async (sql, ...args) => (await handle.execute({ sql, args })).rows,
    // { lastInsertRowid: Number|undefined, changes: Number }
    run: async (sql, ...args) => {
      const r = await handle.execute({ sql, args });
      return {
        lastInsertRowid: r.lastInsertRowid == null ? undefined : Number(r.lastInsertRowid),
        changes: r.rowsAffected,
      };
    },
    // atomic multi-statement block; fn receives a tx-scoped facade
    tx: async (fn) => {
      const t = await handle.transaction('write');
      try {
        const out = await fn(wrap(t));
        await t.commit();
        return out;
      } catch (e) {
        try { await t.rollback(); } catch (_) { /* ignore */ }
        throw e;
      } finally {
        try { await t.close(); } catch (_) { /* ignore */ }
      }
    },
  };
}

async function openDb() {
  const tursoUrl = process.env.TURSO_DATABASE_URL;
  const tursoToken = process.env.TURSO_AUTH_TOKEN;
  const remote = !!(tursoUrl && tursoToken);

  let url;
  let describe;
  if (remote) {
    url = tursoUrl;
    describe = `turso (${tursoUrl})`;
  } else {
    const dbPath = process.env.DB_PATH || './data/aquarium.db';
    const resolved = path.resolve(process.cwd(), dbPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    url = 'file:' + resolved;
    describe = `local file (${resolved})`;
  }

  const client = remote
    ? createClient({ url, authToken: tursoToken })
    : createClient({ url });

  if (!remote) {
    // WAL is a local-file optimisation; meaningless (and rejected) on remote.
    try { await client.execute('PRAGMA journal_mode=WAL'); } catch (_) { /* non-fatal */ }
  }
  await client.executeMultiple(SCHEMA);

  // lightweight migrations for databases created before a column existed
  try {
    const ucols = await client.execute('PRAGMA table_info(users)');
    if (!ucols.rows.some((c) => c.name === 'is_guest')) {
      await client.execute('ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0');
    }
    if (!ucols.rows.some((c) => c.name === 'avatar')) {
      await client.execute('ALTER TABLE users ADD COLUMN avatar TEXT');
    }
    if (!ucols.rows.some((c) => c.name === 'look')) {
      await client.execute("ALTER TABLE users ADD COLUMN look TEXT NOT NULL DEFAULT ''");
    }
    // chibi avatar config (JSON). NOT users.avatar — that older column is
    // the uploaded profile photo (data URL). NULL = the default look.
    if (!ucols.rows.some((c) => c.name === 'avatar_cfg')) {
      await client.execute('ALTER TABLE users ADD COLUMN avatar_cfg TEXT');
    }
    if (!ucols.rows.some((c) => c.name === 'bio')) {
      await client.execute('ALTER TABLE users ADD COLUMN bio TEXT');
    }
    if (!ucols.rows.some((c) => c.name === 'welcome100_seen')) {
      await client.execute('ALTER TABLE users ADD COLUMN welcome100_seen INTEGER NOT NULL DEFAULT 0');
      // accounts created before the 100-diamond welcome bonus existed never got
      // it: mark them seen so the promo ad only shows to new accounts
      const nowSec = Math.floor(Date.now() / 1000);
      await client.execute({ sql: 'UPDATE users SET welcome100_seen=1 WHERE created_at < ?', args: [nowSec] });
    }
    const cols = await client.execute('PRAGMA table_info(fish)');
    if (!cols.rows.some((c) => c.name === 'nickname')) {
      await client.execute('ALTER TABLE fish ADD COLUMN nickname TEXT');
    }
    // marketplace: fish origin ('shop'|'bred'|'event') + source event id
    if (!cols.rows.some((c) => c.name === 'origin')) {
      await client.execute('ALTER TABLE fish ADD COLUMN origin TEXT');
    }
    if (!cols.rows.some((c) => c.name === 'event_id')) {
      await client.execute('ALTER TABLE fish ADD COLUMN event_id TEXT');
    }
    // fish care: sickness tracking
    if (!cols.rows.some((c) => c.name === 'sick_at')) {
      await client.execute('ALTER TABLE fish ADD COLUMN sick_at INTEGER');
      // grace start (one-time, for fish created before sickness existed):
      // fish unfed for 20h+ wake up hungry (not instantly sick)
      const _t = Math.floor(Date.now() / 1000);
      await client.execute({
        sql: 'UPDATE fish SET fed_at=? WHERE fed_at IS NOT NULL AND fed_at < ?',
        args: [_t - 20 * 3600, _t - 20 * 3600],
      });
    }
    // weekly sickness cycle: each fish carries its next scheduled sickness time.
    // staggered so fish never all fall sick together; curing reschedules ~a week out.
    if (!cols.rows.some((c) => c.name === 'sick_next_at')) {
      await client.execute('ALTER TABLE fish ADD COLUMN sick_next_at INTEGER');
      // one-time stagger for pre-existing fish: first sickness at a random
      // point in the coming week (healthy fish only; sick ones reschedule on cure)
      const _t = Math.floor(Date.now() / 1000);
      const existing = await client.execute(
        'SELECT id FROM fish WHERE sick_at IS NULL AND sick_next_at IS NULL');
      for (const fr of existing.rows) {
        const jitter = Math.floor(Math.random() * 8 * 24 * 3600);
        await client.execute({ sql: 'UPDATE fish SET sick_next_at=? WHERE id=?', args: [_t + jitter, fr.id] });
      }
    }
    if (!cols.rows.some((c) => c.name === 'coin_pending')) {
      await client.execute('ALTER TABLE fish ADD COLUMN coin_pending INTEGER NOT NULL DEFAULT 0');
    }
    if (!cols.rows.some((c) => c.name === 'coin_at')) {
      await client.execute('ALTER TABLE fish ADD COLUMN coin_at INTEGER');
      // existing fish start their first coin cycle now
      const _t = Math.floor(Date.now() / 1000);
      await client.execute({ sql: 'UPDATE fish SET coin_at=? WHERE coin_at IS NULL', args: [_t] });
    }
    // diamonds banked daily for event fish (1/day); cycle start for the daily timer
    if (!cols.rows.some((c) => c.name === 'gem_pending')) {
      await client.execute('ALTER TABLE fish ADD COLUMN gem_pending INTEGER NOT NULL DEFAULT 0');
    }
    if (!cols.rows.some((c) => c.name === 'gem_at')) {
      await client.execute('ALTER TABLE fish ADD COLUMN gem_at INTEGER');
      // existing fish start their first diamond cycle now
      const _t = Math.floor(Date.now() / 1000);
      await client.execute({ sql: 'UPDATE fish SET gem_at=? WHERE gem_at IS NULL', args: [_t] });
    }
    // cory cleaning cooldown: last time this fish cleaned a dirt spot (1/hour)
    if (!cols.rows.some((c) => c.name === 'clean_at')) {
      await client.execute('ALTER TABLE fish ADD COLUMN clean_at INTEGER');
    }
    const wcols = await client.execute('PRAGMA table_info(wallets)');
    if (!wcols.rows.some((c) => c.name === 'medicine')) {
      await client.execute('ALTER TABLE wallets ADD COLUMN medicine INTEGER NOT NULL DEFAULT 0');
    }
    // special food for bottom-dwelling fish
    if (!wcols.rows.some((c) => c.name === 'food_special')) {
      await client.execute('ALTER TABLE wallets ADD COLUMN food_special INTEGER NOT NULL DEFAULT 0');
    }
    // decor slots: extra slots bought per tank with diamonds
    const tcols = await client.execute('PRAGMA table_info(user_tanks)');
    for (const col of ['xl', 'nursery', 'small_extra', 'medium_extra', 'large_extra', 'xl_extra', 'nursery_extra']) {
      if (!tcols.rows.some((c) => c.name === col)) {
        await client.execute(`ALTER TABLE user_tanks ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
      }
    }
    // Multiple tanks per tier (up to 3 each): tier columns become counts,
    // fish.tank_num (1-3) identifies the instance, user_tanks.active_num the active one.
    // Existing 0/1 values work as counts; default instance is 1.
    const fcols = await client.execute('PRAGMA table_info(fish)');
    if (!fcols.rows.some((c) => c.name === 'tank_num')) {
      await client.execute('ALTER TABLE fish ADD COLUMN tank_num INTEGER NOT NULL DEFAULT 1');
    }
    if (!tcols.rows.some((c) => c.name === 'active_num')) {
      await client.execute('ALTER TABLE user_tanks ADD COLUMN active_num INTEGER NOT NULL DEFAULT 1');
    }
    // Decorations are per tank instance too
    const dcols = await client.execute('PRAGMA table_info(decor_placements)');
    if (!dcols.rows.some((c) => c.name === 'tank_num')) {
      await client.execute('ALTER TABLE decor_placements ADD COLUMN tank_num INTEGER NOT NULL DEFAULT 1');
    }
    // New players start with small + nursery
    // (handled in user creation; existing users keep their tanks)
    // grace start is a one-time migration: see the sick_at block above.
    // backfill origin for fish created before the marketplace:
    // event fish first, then bred (has parents in lineage) vs shop-bought.
    await client.execute(
      "UPDATE fish SET origin='event', event_id='autumn1' WHERE origin IS NULL AND species_id='autumn_fish'");
    await client.execute(
      `UPDATE fish SET origin=CASE
         WHEN lineage IS NOT NULL AND json_extract(lineage,'$.mother') IS NOT NULL THEN 'bred'
         ELSE 'shop' END
       WHERE origin IS NULL`);
    const eggCols = await client.execute('PRAGMA table_info(eggs)');
    if (!eggCols.rows.some((c) => c.name === 'event_id')) {
      await client.execute('ALTER TABLE eggs ADD COLUMN event_id TEXT');
    }
    // egg icon+name: resolved species stored at breed time (maple 50/50 rolled here)
    if (!eggCols.rows.some((c) => c.name === 'species')) {
      await client.execute('ALTER TABLE eggs ADD COLUMN species TEXT');
    }
    // 2026-10-01: betta gender rule — only the female_betta species is female,
    // every other betta is male (except autumn_fish, the event Maple, which is 50/50).
    // One-time: force existing non-female bettas male.
    await client.execute(
      `UPDATE fish SET gender='male' WHERE grp='betta' AND species_id NOT IN ('female_betta','autumn_fish') AND gender!='male'`);
    // 2026-10-01: autumn_fish (event Maple Betta) is the only betta besides
    // female_betta that can be female (50/50). Fix existing maples (idempotent):
    // - 2+ maples, all male -> oldest becomes female (event "finish twice = both sexes")
    // - 2+ maples, all female -> oldest becomes male
    // - single maple -> deterministic 50/50 by id
    await client.execute(
      `UPDATE fish SET gender='female' WHERE id IN (
         SELECT MIN(id) FROM fish WHERE species_id='autumn_fish'
         GROUP BY user_id HAVING COUNT(*)>=2 AND SUM(CASE WHEN gender='female' THEN 1 ELSE 0 END)=0
       )`);
    await client.execute(
      `UPDATE fish SET gender='male' WHERE id IN (
         SELECT MIN(id) FROM fish WHERE species_id='autumn_fish'
         GROUP BY user_id HAVING COUNT(*)>=2 AND SUM(CASE WHEN gender='male' THEN 1 ELSE 0 END)=0
       )`);
    await client.execute(
      `UPDATE fish SET gender=CASE WHEN (id % 2)=0 THEN 'female' ELSE 'male' END
       WHERE species_id='autumn_fish' AND user_id IN (
         SELECT user_id FROM fish WHERE species_id='autumn_fish' GROUP BY user_id HAVING COUNT(*)=1
       )`);
    // dirt spawn billing: spawned_at marks up to when hourly dirt was generated,
    // so maintain() only ever spawns each hour's dirt once (no flood on refresh)
    const dsCols = await client.execute('PRAGMA table_info(dirt_state)');
    if (!dsCols.rows.some((c) => c.name === 'spawned_at')) {
      await client.execute('ALTER TABLE dirt_state ADD COLUMN spawned_at INTEGER');
      await client.execute('UPDATE dirt_state SET spawned_at=last_cleaned_at WHERE spawned_at IS NULL');
    }
    // event re-runs: each event can grant up to EVENT_MAX_RUNS prizes, one per
    // run. Progress and rewards are tracked per (user_id,event_id,run).
    const evpCols = await client.execute('PRAGMA table_info(event_progress)');
    if (!evpCols.rows.some((c) => c.name === 'run')) {
      await client.execute(`CREATE TABLE IF NOT EXISTS event_progress_new(
        user_id INTEGER, event_id TEXT, run INTEGER NOT NULL DEFAULT 1,
        score INTEGER, level INTEGER, moves INTEGER, updated_at INTEGER,
        PRIMARY KEY(user_id,event_id,run))`);
      await client.execute(`INSERT OR IGNORE INTO event_progress_new
        (user_id,event_id,run,score,level,moves,updated_at)
        SELECT user_id,event_id,1,score,level,moves,updated_at FROM event_progress`);
      await client.execute('DROP TABLE event_progress');
      await client.execute('ALTER TABLE event_progress_new RENAME TO event_progress');
      await client.execute(`CREATE TABLE IF NOT EXISTS event_rewards_new(
        user_id INTEGER, event_id TEXT, run INTEGER NOT NULL DEFAULT 1,
        claimed_at INTEGER, PRIMARY KEY(user_id,event_id,run))`);
      await client.execute(`INSERT OR IGNORE INTO event_rewards_new
        (user_id,event_id,run,claimed_at)
        SELECT user_id,event_id,1,claimed_at FROM event_rewards`);
      await client.execute('DROP TABLE event_rewards');
      await client.execute('ALTER TABLE event_rewards_new RENAME TO event_rewards');
    }
    // Maple Betta moved from the goldfish group to the betta group (it breeds with bettas)
    await client.execute("UPDATE fish SET grp='betta' WHERE species_id='autumn_fish' AND grp='goldfish'");
    await client.execute("UPDATE eggs SET grp='betta' WHERE grp='goldfish' AND (variant_a='autumn_fish' OR variant_b='autumn_fish')");
  } catch (_) { /* non-fatal */ }

  const db = wrap(client);
  db.mode = remote ? 'turso' : 'local';
  db.describe = () => describe;
  db.close = () => client.close();
  return db;
}

module.exports = { openDb };
