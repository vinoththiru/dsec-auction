const fs = require('node:fs');
const path = require('node:path');

const USE_PG = Boolean(process.env.DATABASE_URL);
const DEFAULT_ADMIN_PIN = process.env.ADMIN_PIN || '8689';

function toPgParams(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

let pgPool = null;
let sqliteDb = null;

if (USE_PG) {
  const { Pool } = require('pg');
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  });
} else {
  const { DatabaseSync } = require('node:sqlite');
  const DATA_DIR = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const DB_PATH = process.env.DSEC_DB_PATH || path.join(DATA_DIR, 'auction.db');
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
}

function makeClient(pgClient) {
  if (USE_PG) {
    return {
      async get(sql, params = []) {
        const res = await pgClient.query(toPgParams(sql), params);
        return res.rows[0] || undefined;
      },
      async getForUpdate(sql, params = []) {
        const res = await pgClient.query(toPgParams(`${sql} FOR UPDATE`), params);
        return res.rows[0] || undefined;
      },
      async all(sql, params = []) {
        const res = await pgClient.query(toPgParams(sql), params);
        return res.rows;
      },
      async run(sql, params = []) {
        return pgClient.query(toPgParams(sql), params);
      },
      async exec(sql) {
        return pgClient.query(sql);
      },
    };
  }

  return {
    async get(sql, params = []) {
      return sqliteDb.prepare(sql).get(...params);
    },
    async getForUpdate(sql, params = []) {
      return sqliteDb.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return sqliteDb.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      return sqliteDb.prepare(sql).run(...params);
    },
    async exec(sql) {
      return sqliteDb.exec(sql);
    },
  };
}

const db = makeClient(pgPool);

async function withTx(fn) {
  if (USE_PG) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(makeClient(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } else {
    sqliteDb.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(db);
      sqliteDb.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK');
      } catch (_) {}
      throw err;
    }
  }
}

async function initDb() {
  const numType = USE_PG ? 'DOUBLE PRECISION' : 'REAL';

  await db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      admin_pin TEXT NOT NULL DEFAULT '8689',
      spectator_pin TEXT NOT NULL DEFAULT '5555',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seasons (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      year INTEGER,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS season_states (
      season_id TEXT PRIMARY KEY REFERENCES seasons(id),
      status TEXT NOT NULL DEFAULT 'setup',
      current_set_id TEXT,
      current_player_id TEXT,
      current_bid ${numType},
      highest_bidder_team_id TEXT,
      pending_bid_team_id TEXT,
      pending_bid_amount ${numType},
      bid_increment ${numType} NOT NULL DEFAULT 25,
      timer_seconds INTEGER NOT NULL DEFAULT 60,
      bid_deadline TEXT,
      admin_pin TEXT NOT NULL DEFAULT '8689',
      spectator_pin TEXT NOT NULL DEFAULT '5555',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sets (
      id TEXT PRIMARY KEY,
      season_id TEXT,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      season_id TEXT,
      name TEXT NOT NULL,
      short_code TEXT NOT NULL,
      primary_color TEXT NOT NULL DEFAULT '#1e40af',
      secondary_color TEXT NOT NULL DEFAULT '#f59e0b',
      logo_url TEXT,
      total_purse ${numType} NOT NULL,
      remaining_purse ${numType} NOT NULL,
      initial_remaining_purse ${numType},
      total_slots INTEGER NOT NULL,
      remaining_slots INTEGER NOT NULL,
      initial_remaining_slots INTEGER,
      foreign_slot_limit INTEGER NOT NULL,
      remaining_foreign_slots INTEGER NOT NULL,
      initial_remaining_foreign_slots INTEGER,
      access_pin TEXT NOT NULL DEFAULT '0000'
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      season_id TEXT,
      name TEXT NOT NULL,
      set_id TEXT NOT NULL REFERENCES sets(id),
      original_set_id TEXT,
      role TEXT NOT NULL,
      base_price ${numType} NOT NULL,
      nationality TEXT NOT NULL,
      is_overseas INTEGER NOT NULL DEFAULT 0,
      photo_url TEXT,
      stats_json TEXT,
      status TEXT NOT NULL DEFAULT 'available',
      sold_price ${numType},
      sold_to_team_id TEXT REFERENCES teams(id)
    );

    CREATE TABLE IF NOT EXISTS auction_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      status TEXT NOT NULL DEFAULT 'setup',
      current_set_id TEXT,
      current_player_id TEXT,
      current_bid ${numType},
      highest_bidder_team_id TEXT,
      pending_bid_team_id TEXT,
      pending_bid_amount ${numType},
      bid_increment ${numType} NOT NULL DEFAULT 25,
      timer_seconds INTEGER NOT NULL DEFAULT 60,
      bid_deadline TEXT,
      admin_pin TEXT NOT NULL DEFAULT '8689',
      spectator_pin TEXT NOT NULL DEFAULT '5555',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bids_transactions (
      id TEXT PRIMARY KEY,
      season_id TEXT,
      player_id TEXT NOT NULL,
      team_id TEXT,
      action TEXT NOT NULL,
      amount ${numType} NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      season_id TEXT,
      sender_label TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_color TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_watchlists (
      id TEXT PRIMARY KEY,
      season_id TEXT NOT NULL,
      team_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      auto_start_bid INTEGER NOT NULL DEFAULT 0,
      max_auto_bid ${numType},
      updated_at TEXT NOT NULL,
      UNIQUE(team_id, player_id)
    );
  `);

  if (USE_PG) {
    await db.exec("ALTER TABLE auction_state ADD COLUMN IF NOT EXISTS spectator_pin TEXT NOT NULL DEFAULT '5555'");
    await db.exec("ALTER TABLE auction_state ADD COLUMN IF NOT EXISTS timer_seconds INTEGER NOT NULL DEFAULT 60");
    await db.exec("ALTER TABLE auction_state ADD COLUMN IF NOT EXISTS bid_deadline TEXT");
    await db.exec("ALTER TABLE seasons ADD COLUMN IF NOT EXISTS workspace_id TEXT NOT NULL DEFAULT 'default'");
    await db.exec("ALTER TABLE sets ADD COLUMN IF NOT EXISTS season_id TEXT");
    await db.exec("ALTER TABLE teams ADD COLUMN IF NOT EXISTS season_id TEXT");
    await db.exec("ALTER TABLE players ADD COLUMN IF NOT EXISTS season_id TEXT");
    await db.exec("ALTER TABLE bids_transactions ADD COLUMN IF NOT EXISTS season_id TEXT");
    await db.exec("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS season_id TEXT");
  } else {
    // Safe migrations for existing local SQLite files
    const stateCols = (await db.all('PRAGMA table_info(auction_state)')).map((c) => c.name);
    if (!stateCols.includes('spectator_pin')) {
      await db.exec("ALTER TABLE auction_state ADD COLUMN spectator_pin TEXT NOT NULL DEFAULT '5555'");
    }
    if (!stateCols.includes('timer_seconds')) {
      await db.exec('ALTER TABLE auction_state ADD COLUMN timer_seconds INTEGER NOT NULL DEFAULT 60');
    }
    if (!stateCols.includes('bid_deadline')) {
      await db.exec('ALTER TABLE auction_state ADD COLUMN bid_deadline TEXT');
    }
    const teamCols = (await db.all('PRAGMA table_info(teams)')).map((c) => c.name);
    if (!teamCols.includes('initial_remaining_purse')) {
      await db.exec('ALTER TABLE teams ADD COLUMN initial_remaining_purse REAL');
      await db.exec('ALTER TABLE teams ADD COLUMN initial_remaining_slots INTEGER');
      await db.exec('ALTER TABLE teams ADD COLUMN initial_remaining_foreign_slots INTEGER');
      await db.exec(`
        UPDATE teams
        SET initial_remaining_purse = remaining_purse,
            initial_remaining_slots = remaining_slots,
            initial_remaining_foreign_slots = remaining_foreign_slots
      `);
    }
    if (!teamCols.includes('season_id')) {
      await db.exec('ALTER TABLE teams ADD COLUMN season_id TEXT');
    }
    const playerCols = (await db.all('PRAGMA table_info(players)')).map((c) => c.name);
    if (!playerCols.includes('original_set_id')) {
      await db.exec('ALTER TABLE players ADD COLUMN original_set_id TEXT');
      await db.exec('UPDATE players SET original_set_id = set_id');
    }
    if (!playerCols.includes('season_id')) {
      await db.exec('ALTER TABLE players ADD COLUMN season_id TEXT');
    }
    for (const tbl of ['sets', 'bids_transactions', 'chat_messages']) {
      const cols = (await db.all(`PRAGMA table_info(${tbl})`)).map((c) => c.name);
      if (!cols.includes('season_id')) {
        await db.exec(`ALTER TABLE ${tbl} ADD COLUMN season_id TEXT`);
      }
    }
    const seasonCols = (await db.all('PRAGMA table_info(seasons)')).map((c) => c.name);
    if (!seasonCols.includes('workspace_id')) {
      await db.exec("ALTER TABLE seasons ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'");
    }
  }

  const existingState = await db.get('SELECT id FROM auction_state WHERE id = 1');
  if (!existingState) {
    await db.run(
      `INSERT INTO auction_state (id, status, bid_increment, admin_pin, spectator_pin, updated_at)
       VALUES (1, 'setup', 25, ?, '5555', ?)`,
      [DEFAULT_ADMIN_PIN, new Date().toISOString()]
    );
  } else {
    await db.run("UPDATE auction_state SET admin_pin = ? WHERE id = 1 AND admin_pin = '1234'", [DEFAULT_ADMIN_PIN]);
    await db.run("UPDATE auction_state SET timer_seconds = 60 WHERE id = 1 AND timer_seconds = 45");
  }

  const defaultWs = await db.get("SELECT id FROM workspaces WHERE id = 'default'");
  if (!defaultWs) {
    await db.run(
      "INSERT INTO workspaces (id, name, admin_pin, spectator_pin, created_at) VALUES ('default', 'Room 1 (Main)', ?, '5555', ?)",
      [DEFAULT_ADMIN_PIN, new Date().toISOString()]
    );
  }
  await db.run("UPDATE seasons SET workspace_id = 'default' WHERE workspace_id IS NULL OR workspace_id = ''");

  // Ensure default season exists and backfill existing rows
  let activeSeason = await db.get("SELECT * FROM seasons WHERE workspace_id = 'default' AND is_active = 1");
  if (!activeSeason) {
    const firstSeason = await db.get('SELECT * FROM seasons ORDER BY created_at ASC LIMIT 1');
    if (firstSeason) {
      await db.run('UPDATE seasons SET is_active = 1 WHERE id = ?', [firstSeason.id]);
      activeSeason = firstSeason;
    } else {
      const defaultId = 'season-ipl-2027';
      await db.run(
        'INSERT INTO seasons (id, name, year, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
        [defaultId, 'IPL 2027', 2027, new Date().toISOString()]
      );
      const legacy = await db.get('SELECT * FROM auction_state WHERE id = 1');
      await db.run(
        `INSERT INTO season_states (
          season_id, status, current_set_id, current_player_id, current_bid,
          highest_bidder_team_id, pending_bid_team_id, pending_bid_amount,
          bid_increment, timer_seconds, bid_deadline, admin_pin, spectator_pin, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          defaultId,
          legacy?.status || 'setup',
          legacy?.current_set_id || null,
          legacy?.current_player_id || null,
          legacy?.current_bid ?? null,
          legacy?.highest_bidder_team_id || null,
          legacy?.pending_bid_team_id || null,
          legacy?.pending_bid_amount ?? null,
          legacy?.bid_increment ?? 25,
          legacy?.timer_seconds ?? 60,
          legacy?.bid_deadline || null,
          legacy?.admin_pin || DEFAULT_ADMIN_PIN,
          legacy?.spectator_pin || '5555',
          legacy?.updated_at || new Date().toISOString(),
        ]
      );
      activeSeason = { id: defaultId };
    }
  }

  // Backfill any rows missing season_id
  for (const tbl of ['sets', 'teams', 'players', 'bids_transactions', 'chat_messages']) {
    await db.run(`UPDATE ${tbl} SET season_id = ? WHERE season_id IS NULL`, [activeSeason.id]);
  }
}

module.exports = { db, withTx, initDb, USE_PG };
