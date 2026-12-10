const path = require('path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { db, withTx, initDb } = require('../server/db');

const SOURCE_SQLITE_PATH = path.join(__dirname, '..', 'data', 'auction.db');
const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

async function run() {
  const src = new DatabaseSync(SOURCE_SQLITE_PATH, { readOnly: true });
  const srcSeasons = src.prepare("SELECT * FROM seasons WHERE workspace_id = 'default' ORDER BY year ASC, created_at ASC").all();
  const srcSets = src.prepare('SELECT * FROM sets ORDER BY sort_order ASC').all();
  const srcTeams = src.prepare('SELECT * FROM teams ORDER BY short_code ASC').all();
  const srcPlayers = src.prepare('SELECT * FROM players').all();
  const srcStates = src.prepare('SELECT * FROM season_states').all();
  src.close();

  await initDb();

  await withTx(async (tx) => {
    // Remove existing room-2 data cleanly
    const existingSeasons = await tx.all("SELECT id FROM seasons WHERE workspace_id = 'room-2'");
    for (const es of existingSeasons) {
      await tx.run('DELETE FROM chat_messages WHERE season_id = ?', [es.id]);
      await tx.run('DELETE FROM bids_transactions WHERE season_id = ?', [es.id]);
      await tx.run('DELETE FROM players WHERE season_id = ?', [es.id]);
      await tx.run('DELETE FROM sets WHERE season_id = ?', [es.id]);
      await tx.run('DELETE FROM teams WHERE season_id = ?', [es.id]);
      await tx.run('DELETE FROM season_states WHERE season_id = ?', [es.id]);
    }
    await tx.run("DELETE FROM seasons WHERE workspace_id = 'room-2'");
    await tx.run("DELETE FROM workspaces WHERE id = 'room-2'");

    await tx.run(
      "INSERT INTO workspaces (id, name, admin_pin, spectator_pin, created_at) VALUES ('room-2', 'Room 2 (Fresh)', '8986', '6666', ?)",
      [nowIso()]
    );

    for (const s of srcSeasons) {
      const newSeasonId = uid();
      const is2027 = s.year === 2027 || s.name === 'IPL 2027' ? 1 : 0;
      await tx.run(
        "INSERT INTO seasons (id, workspace_id, name, year, is_active, created_at) VALUES (?, 'room-2', ?, ?, ?, ?)",
        [newSeasonId, s.name, s.year, is2027, nowIso()]
      );

      const st = srcStates.find((x) => x.season_id === s.id);
      await tx.run(
        `INSERT INTO season_states (
          season_id, status, current_set_id, current_player_id, current_bid,
          highest_bidder_team_id, pending_bid_team_id, pending_bid_amount,
          bid_increment, timer_seconds, bid_deadline, admin_pin, spectator_pin, updated_at
        ) VALUES (?, 'setup', NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, NULL, '8986', '6666', ?)`,
        [newSeasonId, st?.bid_increment ?? 25, st?.timer_seconds ?? 60, nowIso()]
      );

      const setIdMap = new Map();
      const sSets = srcSets.filter((x) => x.season_id === s.id && !x.name.startsWith('Released '));
      for (const setRow of sSets) {
        const newSetId = uid();
        setIdMap.set(setRow.id, newSetId);
        await tx.run(
          'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
          [newSetId, newSeasonId, setRow.name, setRow.sort_order, setRow.name === 'Retained' ? 'completed' : 'pending']
        );
      }

      const teamIdMap = new Map();
      const sTeams = srcTeams.filter((x) => x.season_id === s.id).sort((a, b) => a.short_code.localeCompare(b.short_code));
      for (let idx = 0; idx < sTeams.length; idx++) {
        const t = sTeams[idx];
        const newTeamId = uid();
        teamIdMap.set(t.id, newTeamId);
        const pin = String(2001 + idx);
        await tx.run(
          `INSERT INTO teams (
            id, season_id, name, short_code, primary_color, secondary_color, logo_url,
            total_purse, remaining_purse, initial_remaining_purse,
            total_slots, remaining_slots, initial_remaining_slots,
            foreign_slot_limit, remaining_foreign_slots, initial_remaining_foreign_slots,
            access_pin
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newTeamId,
            newSeasonId,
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
            pin,
          ]
        );
      }

      const retainedSet = sSets.find((x) => x.name === 'Retained');
      const sPlayers = srcPlayers.filter((x) => x.season_id === s.id);
      for (const p of sPlayers) {
        const mappedSetId = setIdMap.get(p.set_id) || Array.from(setIdMap.values())[0];
        const mappedOrigSetId = setIdMap.get(p.original_set_id) || mappedSetId;
        const isRetained = retainedSet && p.set_id === retainedSet.id;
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
            // keep
          }
        }
        await tx.run(
          `INSERT INTO players (
            id, season_id, name, set_id, original_set_id, role, base_price, nationality, is_overseas,
            photo_url, stats_json, status, sold_price, sold_to_team_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uid(),
            newSeasonId,
            p.name,
            mappedSetId,
            mappedOrigSetId,
            p.role,
            p.base_price,
            p.nationality,
            p.is_overseas,
            p.photo_url,
            cleanStats,
            isRetained ? 'sold' : 'available',
            isRetained ? p.sold_price : null,
            isRetained ? teamIdMap.get(p.sold_to_team_id) || null : null,
          ]
        );
      }
    }
  });

  const r2Teams = await db.all(
    "SELECT t.short_code, t.remaining_purse, t.remaining_slots, t.access_pin FROM teams t JOIN seasons s ON s.id = t.season_id WHERE s.workspace_id = 'room-2' AND s.name = 'IPL 2027' ORDER BY t.short_code"
  );
  console.log('Room 2 (Fresh) IPL 2027 teams:', r2Teams);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
