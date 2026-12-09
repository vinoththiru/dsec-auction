const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const SOURCE_SQLITE_PATH = process.env.SOURCE_DB_PATH || path.join(__dirname, '..', 'data', 'auction.db');
const ADMIN_PIN = process.env.ADMIN_PIN || '8986';
const TEAM_PIN_START = Number(process.env.TEAM_PIN_START || 2001);

// Default target is a separate SQLite file (data/auction_fresh.db) unless DATABASE_URL or DSEC_DB_PATH is provided
if (!process.env.DATABASE_URL && !process.env.DSEC_DB_PATH) {
  process.env.DSEC_DB_PATH = path.join(__dirname, '..', 'data', 'auction_fresh.db');
}

const { db, withTx, initDb } = require('../server/db');

function readSourceSqlite() {
  if (!fs.existsSync(SOURCE_SQLITE_PATH)) {
    throw new Error(`Source SQLite DB not found at ${SOURCE_SQLITE_PATH}`);
  }
  const src = new DatabaseSync(SOURCE_SQLITE_PATH, { readOnly: true });
  const seasons = src.prepare('SELECT * FROM seasons ORDER BY year ASC, created_at ASC').all();
  const sets = src.prepare('SELECT * FROM sets ORDER BY sort_order ASC').all();
  const teams = src.prepare('SELECT * FROM teams ORDER BY short_code ASC').all();
  const players = src.prepare('SELECT * FROM players').all();
  const states = src.prepare('SELECT * FROM season_states').all();
  src.close();
  return { seasons, sets, teams, players, states };
}

async function run() {
  const source = readSourceSqlite();
  await initDb();

  await withTx(async (tx) => {
    // Wipe target tables for a completely fresh database
    await tx.exec('DELETE FROM chat_messages');
    await tx.exec('DELETE FROM bids_transactions');
    await tx.exec('DELETE FROM season_states');
    await tx.exec('DELETE FROM players');
    await tx.exec('DELETE FROM sets');
    await tx.exec('DELETE FROM teams');
    await tx.exec('DELETE FROM seasons');

    for (const s of source.seasons) {
      await tx.run(
        'INSERT INTO seasons (id, name, year, is_active, created_at) VALUES (?, ?, ?, ?, ?)',
        [s.id, s.name, s.year, s.id === 'season-ipl-2027' ? 1 : 0, s.created_at]
      );

      const st = source.states.find((x) => x.season_id === s.id);
      await tx.run(
        `INSERT INTO season_states (
          season_id, status, current_set_id, current_player_id, current_bid,
          highest_bidder_team_id, pending_bid_team_id, pending_bid_amount,
          bid_increment, timer_seconds, bid_deadline, admin_pin, spectator_pin, updated_at
        ) VALUES (?, 'setup', NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, NULL, ?, '5555', ?)`,
        [
          s.id,
          st?.bid_increment ?? 25,
          st?.timer_seconds ?? 60,
          ADMIN_PIN,
          new Date().toISOString(),
        ]
      );
    }

    for (const st of source.sets) {
      await tx.run(
        'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
        [st.id, st.season_id, st.name, st.sort_order, st.name === 'Retained' ? 'completed' : 'pending']
      );
    }

    // Assign fresh team PINs starting at TEAM_PIN_START (2001, 2002, ...) per season
    const teamsBySeason = new Map();
    for (const t of source.teams) {
      if (!teamsBySeason.has(t.season_id)) teamsBySeason.set(t.season_id, []);
      teamsBySeason.get(t.season_id).push(t);
    }

    for (const [, seasonTeams] of teamsBySeason.entries()) {
      seasonTeams.sort((a, b) => a.short_code.localeCompare(b.short_code));
      for (let i = 0; i < seasonTeams.length; i++) {
        const t = seasonTeams[i];
        const newPin = String(TEAM_PIN_START + i);
        await tx.run(
          `INSERT INTO teams (
            id, season_id, name, short_code, primary_color, secondary_color, logo_url,
            total_purse, remaining_purse, initial_remaining_purse,
            total_slots, remaining_slots, initial_remaining_slots,
            foreign_slot_limit, remaining_foreign_slots, initial_remaining_foreign_slots,
            access_pin
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            t.id,
            t.season_id,
            t.name,
            t.short_code,
            t.primary_color,
            t.secondary_color,
            t.logo_url,
            t.total_purse,
            t.initial_remaining_purse ?? t.remaining_purse,
            t.initial_remaining_purse ?? t.remaining_purse,
            t.total_slots,
            t.initial_remaining_slots ?? t.remaining_slots,
            t.initial_remaining_slots ?? t.remaining_slots,
            t.foreign_slot_limit,
            t.initial_remaining_foreign_slots ?? t.remaining_foreign_slots,
            t.initial_remaining_foreign_slots ?? t.remaining_foreign_slots,
            newPin,
          ]
        );
      }
    }

    for (const p of source.players) {
      let cleanStats = p.stats_json;
      if (cleanStats) {
        try {
          const parsed = JSON.parse(cleanStats);
          if (parsed && (parsed._tradeBackup || parsed._releaseBackup)) {
            delete parsed._tradeBackup;
            delete parsed._releaseBackup;
            cleanStats = Object.keys(parsed).length > 0 ? JSON.stringify(parsed) : null;
          }
        } catch {
          // keep as-is
        }
      }
      await tx.run(
        `INSERT INTO players (
          id, season_id, name, set_id, original_set_id, role, base_price, nationality, is_overseas,
          photo_url, stats_json, status, sold_price, sold_to_team_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.season_id,
          p.name,
          p.set_id,
          p.original_set_id,
          p.role,
          p.base_price,
          p.nationality,
          p.is_overseas,
          p.photo_url,
          cleanStats,
          p.status,
          p.sold_price,
          p.sold_to_team_id,
        ]
      );
    }
  });

  const active = await db.get('SELECT id, name FROM seasons WHERE is_active = 1');
  const st = await db.get('SELECT admin_pin, spectator_pin FROM season_states WHERE season_id = ?', [active.id]);
  const sampleTeams = await db.all(
    'SELECT short_code, access_pin FROM teams WHERE season_id = ? ORDER BY access_pin ASC',
    [active.id]
  );
  console.log(`Fresh DB ready! Active season: ${active.name} (${active.id})`);
  console.log(`Admin PIN: ${st.admin_pin} | Spectator PIN: ${st.spectator_pin}`);
  console.log('Team PINs:', sampleTeams.map((t) => `${t.short_code}=${t.access_pin}`).join(', '));
  process.exit(0);
}

run().catch((err) => {
  console.error('Fresh DB clone failed:', err);
  process.exit(1);
});
