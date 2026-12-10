const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { db, withTx } = require('./db');

const workspaceContext = new AsyncLocalStorage();

function getWorkspaceId(explicitWs = null) {
  return explicitWs || workspaceContext.getStore() || 'default';
}

function runWithWorkspace(workspaceId, fn) {
  return workspaceContext.run(workspaceId || 'default', fn);
}

const MIN_RESERVE_PER_SLOT = 30; // ₹ 0.30 Cr minimum reserve per remaining empty slot

function uid() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

function getIncrement(_currentBid, defaultIncrement = 25) {
  return defaultIncrement;
}

function canTeamBid(team, player, state) {
  if (!state || state.status !== 'live' || !player || state.current_player_id !== player.id) {
    return { allowed: false, reason: 'No active player on the block' };
  }
  if (!team) {
    return { allowed: false, reason: 'Invalid team' };
  }
  if (state.highest_bidder_team_id === team.id) {
    return { allowed: false, reason: 'You already hold the highest bid' };
  }
  if (team.remaining_slots <= 0) {
    return { allowed: false, reason: '0 player slots remaining' };
  }
  if (player.is_overseas && team.remaining_foreign_slots <= 0) {
    return { allowed: false, reason: '0 foreign slots remaining' };
  }

  const nextBid =
    state.current_bid == null
      ? Number(player.base_price)
      : Number(state.current_bid) + getIncrement(Number(state.current_bid), Number(state.bid_increment));

  const minReserve = Math.max(0, (Number(team.remaining_slots) - 1) * MIN_RESERVE_PER_SLOT);
  const maxAllowedBid = Number(team.remaining_purse) - minReserve;

  if (Number(team.remaining_purse) < nextBid) {
    return { allowed: false, reason: `Insufficient purse (need ₹${(nextBid / 100).toFixed(2)} Cr)` };
  }
  if (nextBid > maxAllowedBid) {
    return {
      allowed: false,
      reason: `Must reserve ₹${(minReserve / 100).toFixed(2)} Cr for remaining slot(s)`,
    };
  }

  return { allowed: true, nextBid };
}

async function getActiveSeason(client = db, explicitWs = null) {
  const wsId = getWorkspaceId(explicitWs);
  let season = await client.get('SELECT * FROM seasons WHERE workspace_id = ? AND is_active = 1 LIMIT 1', [wsId]);
  if (!season) {
    season = await client.get('SELECT * FROM seasons WHERE workspace_id = ? ORDER BY created_at ASC LIMIT 1', [wsId]);
    if (season) {
      await client.run('UPDATE seasons SET is_active = 1 WHERE id = ?', [season.id]);
    }
  }
  if (!season) {
    throw new Error('No auction season configured for this room.');
  }
  return season;
}

async function getFullSnapshot(client = db, requestedSeasonId = null, explicitWs = null) {
  const wsId = getWorkspaceId(explicitWs);
  const workspaces = await client.all('SELECT id, name, created_at FROM workspaces ORDER BY created_at ASC');
  const activeWorkspace = workspaces.find((w) => w.id === wsId) || { id: wsId, name: 'Room 1 (Main)' };
  const seasons = await client.all('SELECT * FROM seasons WHERE workspace_id = ? ORDER BY year DESC, created_at ASC', [
    wsId,
  ]);
  let activeSeason = null;
  if (requestedSeasonId) {
    activeSeason = await client.get('SELECT * FROM seasons WHERE id = ? AND workspace_id = ?', [
      requestedSeasonId,
      wsId,
    ]);
  }
  if (!activeSeason) {
    activeSeason = await getActiveSeason(client, wsId);
  }
  const seasonId = activeSeason.id;

  const state = await client.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
  const sets = await client.all('SELECT * FROM sets WHERE season_id = ? ORDER BY sort_order ASC', [
    seasonId,
  ]);
  const teams = await client.all('SELECT * FROM teams WHERE season_id = ? ORDER BY name ASC', [
    seasonId,
  ]);
  const rawPlayers = await client.all('SELECT * FROM players WHERE season_id = ?', [seasonId]);
  const players = rawPlayers.map((p) => ({
    ...p,
    is_overseas: Boolean(p.is_overseas),
    stats: p.stats_json ? JSON.parse(p.stats_json) : null,
  }));
  const recentTransactions = await client.all(
    `SELECT bt.*, p.name AS player_name, t.name AS team_name, t.short_code AS team_short_code
     FROM bids_transactions bt
     LEFT JOIN players p ON bt.player_id = p.id
     LEFT JOIN teams t ON bt.team_id = t.id
     WHERE bt.season_id = ?
     ORDER BY bt.created_at DESC
     LIMIT 30`,
    [seasonId]
  );

  return { workspaces, activeWorkspace, state, activeSeason, seasons, sets, teams, players, recentTransactions };
}

async function listWorkspaces() {
  return db.all('SELECT id, name, created_at FROM workspaces ORDER BY created_at ASC');
}

async function listSeasons(explicitWs = null) {
  const wsId = getWorkspaceId(explicitWs);
  return db.all('SELECT * FROM seasons WHERE workspace_id = ? ORDER BY year DESC, created_at ASC', [wsId]);
}

async function switchSeason(seasonId, explicitWs = null) {
  const wsId = getWorkspaceId(explicitWs);
  return withTx(async (tx) => {
    const target = await tx.get('SELECT * FROM seasons WHERE id = ? AND workspace_id = ?', [seasonId, wsId]);
    if (!target) {
      throw new Error('Season not found in this room.');
    }
    await tx.run('UPDATE seasons SET is_active = 0 WHERE workspace_id = ?', [wsId]);
    await tx.run('UPDATE seasons SET is_active = 1 WHERE id = ?', [seasonId]);
    return {
      event: 'SEASON_SWITCHED',
      payload: { seasonId },
      snapshot: await getFullSnapshot(tx, null, wsId),
    };
  });
}

async function deleteSeason(seasonId, explicitWs = null) {
  const wsId = getWorkspaceId(explicitWs);
  return withTx(async (tx) => {
    const target = await tx.get('SELECT * FROM seasons WHERE id = ? AND workspace_id = ?', [seasonId, wsId]);
    if (!target) throw new Error('Season not found.');
    if (target.is_active) throw new Error('Cannot delete the currently active season.');
    const all = await tx.all('SELECT id FROM seasons WHERE workspace_id = ?', [wsId]);
    if (all.length <= 1) throw new Error('Cannot delete the only remaining season.');

    await tx.run('DELETE FROM chat_messages WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM bids_transactions WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM players WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM sets WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM teams WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM season_states WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM seasons WHERE id = ?', [seasonId]);

    return {
      event: 'SEASON_DELETED',
      payload: { seasonId },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function populateSeasonData(tx, seasonId, { players, teams, retainedPlayers = [], bidIncrement = 25 }) {
  const setMap = new Map();
  let order = 1;
  for (const p of players) {
    const setName = String(p.set || 'Set 1').trim();
    if (!setMap.has(setName)) {
      const setId = uid();
      setMap.set(setName, setId);
      await tx.run(
        'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
        [setId, seasonId, setName, order++, 'pending']
      );
    }
  }

  let retainedSetId = null;
  if (Array.isArray(retainedPlayers) && retainedPlayers.length > 0) {
    retainedSetId = uid();
    await tx.run(
      'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
      [retainedSetId, seasonId, 'Retained', 0, 'completed']
    );
  }

  const defaultColors = [
    ['#1d4ed8', '#fbbf24'],
    ['#b91c1c', '#fde047'],
    ['#7e22ce', '#facc15'],
    ['#0f766e', '#f97316'],
    ['#be185d', '#38bdf8'],
    ['#15803d', '#facc15'],
    ['#c2410c', '#fef08a'],
    ['#334155', '#38bdf8'],
  ];

  const teamIdByCode = new Map();
  for (let idx = 0; idx < teams.length; idx++) {
    const t = teams[idx];
    const name = String(t.name).trim();
    const shortCode =
      String(t.shortCode || '')
        .trim()
        .toUpperCase() ||
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 3)
        .toUpperCase();
    const [defPrim, defSec] = defaultColors[idx % defaultColors.length];
    const totalPurse = Number(t.totalPurse);
    const remainingPurse = t.remainingPurse != null ? Number(t.remainingPurse) : totalPurse;
    const totalSlots = Number(t.totalSlots);
    const remainingSlots = t.remainingSlots != null ? Number(t.remainingSlots) : totalSlots;
    const foreignLimit = Number(t.foreignSlots);
    const remainingForeign =
      t.remainingForeignSlots != null ? Number(t.remainingForeignSlots) : foreignLimit;

    const teamId = uid();
    teamIdByCode.set(shortCode, teamId);

    await tx.run(
      `INSERT INTO teams (
        id, season_id, name, short_code, primary_color, secondary_color, logo_url,
        total_purse, remaining_purse, initial_remaining_purse,
        total_slots, remaining_slots, initial_remaining_slots,
        foreign_slot_limit, remaining_foreign_slots, initial_remaining_foreign_slots,
        access_pin
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        teamId,
        seasonId,
        name,
        shortCode,
        t.primaryColor || defPrim,
        t.secondaryColor || defSec,
        t.logoUrl ? String(t.logoUrl).trim() : null,
        totalPurse,
        remainingPurse,
        remainingPurse,
        totalSlots,
        remainingSlots,
        remainingSlots,
        foreignLimit,
        remainingForeign,
        remainingForeign,
        String(t.accessPin || String(1001 + idx)),
      ]
    );
  }

  const insertPlayerSql = `
    INSERT INTO players (
      id, season_id, name, set_id, original_set_id, role, base_price, nationality, is_overseas,
      photo_url, stats_json, status, sold_price, sold_to_team_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  for (const p of players) {
    const setName = String(p.set || 'Set 1').trim();
    const setId = setMap.get(setName);
    const nat = String(p.nationality || 'Indian').trim();
    const isOverseas = nat.toLowerCase() !== 'indian' ? 1 : 0;
    const statsJson = p.stats ? JSON.stringify(p.stats) : null;

    await tx.run(insertPlayerSql, [
      uid(),
      seasonId,
      String(p.name).trim(),
      setId,
      setId,
      String(p.role || 'Batsman').trim(),
      Number(p.basePrice),
      nat,
      isOverseas,
      p.photoUrl ? String(p.photoUrl).trim() : null,
      statsJson,
      'available',
      null,
      null,
    ]);
  }

  if (retainedSetId) {
    for (const rp of retainedPlayers) {
      const teamId = teamIdByCode.get(String(rp.teamShortCode).toUpperCase());
      if (!teamId) continue;
      const isOverseas = rp.isOverseas ? 1 : 0;
      await tx.run(insertPlayerSql, [
        uid(),
        seasonId,
        String(rp.name).trim(),
        retainedSetId,
        retainedSetId,
        String(rp.role || 'Retained').trim(),
        Number(rp.price),
        isOverseas ? 'Overseas' : 'Indian',
        isOverseas,
        null,
        null,
        'sold',
        Number(rp.price),
        teamId,
      ]);
    }
  }

  await tx.run(
    `UPDATE season_states
     SET status = 'setup',
         current_set_id = NULL,
         current_player_id = NULL,
         current_bid = NULL,
         highest_bidder_team_id = NULL,
         pending_bid_team_id = NULL,
         pending_bid_amount = NULL,
         bid_increment = ?,
         bid_deadline = NULL,
         updated_at = ?
     WHERE season_id = ?`,
    [Number(bidIncrement) || 25, nowIso(), seasonId]
  );
}

async function createSeason({ name, year, players, teams, retainedPlayers = [], bidIncrement = 25 }) {
  if (!name || !String(name).trim()) {
    throw new Error('Season name is required (e.g. "IPL 2016").');
  }
  if (!Array.isArray(players) || players.length === 0) {
    throw new Error('At least one player is required.');
  }
  if (!Array.isArray(teams) || teams.length < 2) {
    throw new Error('At least two teams are required.');
  }

  return withTx(async (tx) => {
    const wsId = getWorkspaceId();
    const wsRow = await tx.get('SELECT admin_pin, spectator_pin FROM workspaces WHERE id = ?', [wsId]);
    const seasonId = uid();
    await tx.run('UPDATE seasons SET is_active = 0 WHERE workspace_id = ?', [wsId]);
    await tx.run(
      'INSERT INTO seasons (id, workspace_id, name, year, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [seasonId, wsId, String(name).trim(), year ? Number(year) : null, nowIso()]
    );
    await tx.run(
      `INSERT INTO season_states (
        season_id, status, bid_increment, timer_seconds, admin_pin, spectator_pin, updated_at
      ) VALUES (?, 'setup', ?, 60, ?, ?, ?)`,
      [
        seasonId,
        Number(bidIncrement) || 25,
        wsRow?.admin_pin || process.env.ADMIN_PIN || '8689',
        wsRow?.spectator_pin || '5555',
        nowIso(),
      ]
    );

    await populateSeasonData(tx, seasonId, { players, teams, retainedPlayers, bidIncrement });

    return {
      event: 'SEASON_CREATED',
      payload: { seasonId },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function importSetup({ players, teams, retainedPlayers = [], bidIncrement = 25 }) {
  if (!Array.isArray(players) || players.length === 0) {
    throw new Error('At least one player is required.');
  }
  if (!Array.isArray(teams) || teams.length < 2) {
    throw new Error('At least two teams are required.');
  }

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;

    await tx.run('DELETE FROM bids_transactions WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM players WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM sets WHERE season_id = ?', [seasonId]);
    await tx.run('DELETE FROM teams WHERE season_id = ?', [seasonId]);

    await populateSeasonData(tx, seasonId, { players, teams, retainedPlayers, bidIncrement });
    return getFullSnapshot(tx);
  });
}

async function drawNextPlayerInternal(tx, seasonId) {
  const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
  if (!state.current_set_id) {
    throw new Error('No active set selected.');
  }
  if (state.current_player_id) {
    throw new Error('Finalize the current player before drawing the next player.');
  }

  const available = await tx.all(
    "SELECT * FROM players WHERE season_id = ? AND set_id = ? AND status = 'available'",
    [seasonId, state.current_set_id]
  );

  if (available.length === 0) {
    throw new Error('No remaining players in the current set. Advance to the next set.');
  }

  const chosen = available[Math.floor(Math.random() * available.length)];
  const rawTimer = state.timer_seconds != null ? Number(state.timer_seconds) : 60;
  const deadline =
    rawTimer === 0
      ? null
      : new Date(Date.now() + Math.min(60, Math.max(45, rawTimer)) * 1000).toISOString();
  await tx.run("UPDATE players SET status = 'on_block' WHERE id = ?", [chosen.id]);
  await tx.run(
    `UPDATE season_states
     SET current_player_id = ?,
         current_bid = NULL,
         highest_bidder_team_id = NULL,
         pending_bid_team_id = NULL,
         pending_bid_amount = NULL,
         bid_deadline = ?,
         updated_at = ?
     WHERE season_id = ?`,
    [chosen.id, deadline, nowIso(), seasonId]
  );

  await tryAutoBid(tx, seasonId);

  return chosen;
}

async function startAuction() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status === 'live') {
      return { event: 'AUCTION_RESUMED', snapshot: await getFullSnapshot(tx) };
    }

    const firstSet = await tx.get(
      "SELECT * FROM sets WHERE season_id = ? AND status = 'pending' ORDER BY sort_order ASC LIMIT 1",
      [seasonId]
    );
    if (!firstSet) {
      throw new Error('Cannot start auction: no pending player sets found.');
    }

    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [firstSet.id]);
    await tx.run(
      `UPDATE season_states
       SET status = 'live',
           current_set_id = ?,
           current_player_id = NULL,
           current_bid = NULL,
           highest_bidder_team_id = NULL,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           bid_deadline = NULL,
           updated_at = ?
       WHERE season_id = ?`,
      [firstSet.id, nowIso(), seasonId]
    );

    return {
      event: 'AUCTION_STARTED',
      payload: { setId: firstSet.id },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function drawNextPlayer() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live') {
      throw new Error('Auction is not live.');
    }
    const player = await drawNextPlayerInternal(tx, seasonId);
    return {
      event: 'PLAYER_DRAWN',
      payload: { playerId: player.id },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function drawSpecificPlayer(playerId) {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live') {
      throw new Error('Auction is not live.');
    }
    if (state.current_player_id) {
      throw new Error('Finalize the current player (SOLD or UNSOLD) before selecting another player.');
    }

    const player = await tx.getForUpdate(
      'SELECT * FROM players WHERE id = ? AND season_id = ?',
      [playerId, seasonId]
    );
    if (!player) {
      throw new Error('Player not found.');
    }
    if (player.status !== 'available') {
      throw new Error(`${player.name} is not available (status: ${player.status}).`);
    }

    const targetSet = await tx.get('SELECT * FROM sets WHERE id = ?', [player.set_id]);
    if (!targetSet || targetSet.name === 'Retained') {
      throw new Error('Cannot auction a retained player.');
    }

    if (state.current_set_id && state.current_set_id !== targetSet.id) {
      const curRemRow = await tx.get(
        "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
        [state.current_set_id]
      );
      const curStatus = Number(curRemRow.cnt) === 0 ? 'completed' : 'pending';
      await tx.run('UPDATE sets SET status = ? WHERE id = ?', [curStatus, state.current_set_id]);
    }

    const rawTimer = state.timer_seconds != null ? Number(state.timer_seconds) : 60;
    const deadline =
      rawTimer === 0
        ? null
        : new Date(Date.now() + Math.min(60, Math.max(45, rawTimer)) * 1000).toISOString();

    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [targetSet.id]);
    await tx.run("UPDATE players SET status = 'on_block' WHERE id = ?", [player.id]);
    await tx.run(
      `UPDATE season_states
       SET current_set_id = ?,
           current_player_id = ?,
           current_bid = NULL,
           highest_bidder_team_id = NULL,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           bid_deadline = ?,
           updated_at = ?
       WHERE season_id = ?`,
      [targetSet.id, player.id, deadline, nowIso(), seasonId]
    );

    await tryAutoBid(tx, seasonId);

    return {
      event: 'PLAYER_DRAWN',
      payload: { playerId: player.id },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function getOrCreateUnsoldSet(tx, seasonId) {
  let unsoldSet = await tx.get(
    "SELECT * FROM sets WHERE season_id = ? AND name = 'Unsold Players'",
    [seasonId]
  );
  if (!unsoldSet) {
    const id = uid();
    await tx.run(
      'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
      [id, seasonId, 'Unsold Players', 999, 'pending']
    );
    unsoldSet = await tx.get('SELECT * FROM sets WHERE id = ?', [id]);
  }
  return unsoldSet;
}

async function advanceSet({ skip = false } = {}) {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live') {
      throw new Error('Auction is not live.');
    }
    if (state.current_player_id) {
      throw new Error('Finalize the current player (SOLD or UNSOLD) before changing sets.');
    }

    const currentSet = await tx.get('SELECT * FROM sets WHERE id = ?', [state.current_set_id]);
    if (currentSet) {
      const row = await tx.get(
        "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
        [currentSet.id]
      );
      const remaining = Number(row.cnt);

      if (remaining > 0 && !skip) {
        throw new Error(
          `Current set "${currentSet.name}" still has ${remaining} available player(s). Exhaust or skip it to proceed.`
        );
      }

      if (remaining > 0 && skip) {
        await tx.run("UPDATE sets SET status = 'skipped' WHERE id = ?", [currentSet.id]);
      } else {
        await tx.run("UPDATE sets SET status = 'completed' WHERE id = ?", [currentSet.id]);
      }
    }

    const nextSet = await tx.get(
      "SELECT * FROM sets WHERE season_id = ? AND status IN ('pending', 'skipped') AND name != 'Retained' ORDER BY sort_order ASC LIMIT 1",
      [seasonId]
    );

    if (!nextSet) {
      await tx.run(
        `UPDATE season_states
         SET status = 'completed',
             current_set_id = NULL,
             current_player_id = NULL,
             current_bid = NULL,
             highest_bidder_team_id = NULL,
             pending_bid_team_id = NULL,
             pending_bid_amount = NULL,
             bid_deadline = NULL,
             updated_at = ?
         WHERE season_id = ?`,
        [nowIso(), seasonId]
      );

      return {
        event: 'AUCTION_COMPLETED',
        payload: {},
        snapshot: await getFullSnapshot(tx),
      };
    }

    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [nextSet.id]);
    await tx.run('UPDATE season_states SET current_set_id = ?, updated_at = ? WHERE season_id = ?', [
      nextSet.id,
      nowIso(),
      seasonId,
    ]);

    return {
      event: 'SET_ADVANCED',
      payload: { setId: nextSet.id },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function switchToSet(targetSetId) {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live') {
      throw new Error('Auction is not live.');
    }
    if (state.current_player_id) {
      throw new Error('Finalize the current player (SOLD or UNSOLD) before switching sets.');
    }

    const targetSet = await tx.get('SELECT * FROM sets WHERE id = ? AND season_id = ?', [
      targetSetId,
      seasonId,
    ]);
    if (!targetSet || targetSet.name === 'Retained') {
      throw new Error('Invalid target set.');
    }

    const targetRemRow = await tx.get(
      "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
      [targetSet.id]
    );
    if (Number(targetRemRow.cnt) === 0) {
      throw new Error(`Set "${targetSet.name}" is already completed.`);
    }

    if (state.current_set_id && state.current_set_id !== targetSet.id) {
      const curRemRow = await tx.get(
        "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
        [state.current_set_id]
      );
      const curStatus = Number(curRemRow.cnt) === 0 ? 'completed' : 'pending';
      await tx.run('UPDATE sets SET status = ? WHERE id = ?', [curStatus, state.current_set_id]);
    }

    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [targetSet.id]);
    await tx.run('UPDATE season_states SET current_set_id = ?, updated_at = ? WHERE season_id = ?', [
      targetSet.id,
      nowIso(),
      seasonId,
    ]);

    return {
      event: 'SET_ADVANCED',
      payload: { setId: targetSet.id },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function submitTeamBid(teamId, expectedAmount) {
  return confirmBid({ teamId, expectedAmount });
}

async function confirmBid({ teamId, amount, expectedAmount } = {}) {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    const targetTeamId = teamId || state.pending_bid_team_id;
    if (!targetTeamId) {
      throw new Error('No pending or selected team bid to confirm.');
    }

    const player = state.current_player_id
      ? await tx.getForUpdate('SELECT * FROM players WHERE id = ?', [state.current_player_id])
      : null;
    const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [
      targetTeamId,
      seasonId,
    ]);

    const check = canTeamBid(team, player, state);
    if (!check.allowed) {
      throw new Error(check.reason);
    }

    if (expectedAmount != null && Number(expectedAmount) !== Number(check.nextBid)) {
      throw new Error(
        `Bid already updated to ₹ ${(check.nextBid / 100).toFixed(2)} Cr — click again to bid`
      );
    }

    const finalAmount = amount != null ? Number(amount) : state.pending_bid_amount || check.nextBid;
    if (finalAmount < check.nextBid) {
      throw new Error(`Confirmed bid must be at least ${check.nextBid}.`);
    }
    const minReserve = Math.max(0, (Number(team.remaining_slots) - 1) * MIN_RESERVE_PER_SLOT);
    if (Number(team.remaining_purse) - minReserve < finalAmount) {
      throw new Error(`Insufficient purse for ${team.name} after slot reserve.`);
    }

    const rawTimer = state.timer_seconds != null ? Number(state.timer_seconds) : 60;
    const deadline =
      rawTimer === 0
        ? null
        : new Date(Date.now() + Math.min(60, Math.max(45, rawTimer)) * 1000).toISOString();

    await tx.run(
      `UPDATE season_states
       SET current_bid = ?,
           highest_bidder_team_id = ?,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           bid_deadline = ?,
           updated_at = ?
       WHERE season_id = ?`,
      [finalAmount, team.id, deadline, nowIso(), seasonId]
    );

    await tx.run(
      'INSERT INTO bids_transactions (id, season_id, player_id, team_id, action, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uid(), seasonId, player.id, team.id, 'BID', finalAmount, nowIso()]
    );

    await tryAutoBid(tx, seasonId);

    const updatedState = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    return {
      event: 'BID_CONFIRMED',
      payload: {
        playerId: player.id,
        teamId: team.id,
        teamShortCode: team.short_code,
        amount: finalAmount,
        state: updatedState,
      },
      snapshot: null,
    };
  });
}

async function clearPendingBid() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    await tx.run(
      'UPDATE season_states SET pending_bid_team_id = NULL, pending_bid_amount = NULL, updated_at = ? WHERE season_id = ?',
      [nowIso(), seasonId]
    );
    const updatedState = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    return {
      event: 'PENDING_BID_CLEARED',
      payload: { state: updatedState },
      snapshot: null,
    };
  });
}

async function advanceAfterSetCompleted(tx, seasonId, completedSetId) {
  await tx.run("UPDATE sets SET status = 'completed' WHERE id = ?", [completedSetId]);
  const nextSet = await tx.get(
    "SELECT * FROM sets WHERE season_id = ? AND status IN ('pending', 'skipped') AND name != 'Retained' ORDER BY sort_order ASC LIMIT 1",
    [seasonId]
  );
  if (nextSet) {
    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [nextSet.id]);
    await tx.run('UPDATE season_states SET current_set_id = ?, updated_at = ? WHERE season_id = ?', [
      nextSet.id,
      nowIso(),
      seasonId,
    ]);
    return { nextSetId: nextSet.id, auctionCompleted: false };
  }
  await tx.run(
    "UPDATE season_states SET status = 'completed', current_set_id = NULL, updated_at = ? WHERE season_id = ?",
    [nowIso(), seasonId]
  );
  return { nextSetId: null, auctionCompleted: true };
}

async function finalizePlayerSale() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live' || !state.current_player_id) {
      throw new Error('No active player on the block.');
    }

    const player = await tx.getForUpdate('SELECT * FROM players WHERE id = ?', [state.current_player_id]);
    if (!player) {
      throw new Error('Active player record not found.');
    }

    if (!state.highest_bidder_team_id) {
      const currentSet = await tx.get('SELECT * FROM sets WHERE id = ?', [state.current_set_id]);
      const isAlreadyUnsoldRound = currentSet && currentSet.name === 'Unsold Players';

      if (isAlreadyUnsoldRound) {
        await tx.run("UPDATE players SET status = 'unsold' WHERE id = ?", [player.id]);
      } else {
        const unsoldSet = await getOrCreateUnsoldSet(tx, seasonId);
        await tx.run("UPDATE players SET set_id = ?, status = 'available' WHERE id = ?", [
          unsoldSet.id,
          player.id,
        ]);
      }

      await tx.run(
        'INSERT INTO bids_transactions (id, season_id, player_id, team_id, action, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid(), seasonId, player.id, null, 'UNSOLD', 0, nowIso()]
      );

      await tx.run(
        `UPDATE season_states
         SET current_player_id = NULL,
             current_bid = NULL,
             highest_bidder_team_id = NULL,
             pending_bid_team_id = NULL,
             pending_bid_amount = NULL,
             bid_deadline = NULL,
             updated_at = ?
         WHERE season_id = ?`,
        [nowIso(), seasonId]
      );

      const remRow = await tx.get(
        "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
        [state.current_set_id]
      );
      const remainingInSet = Number(remRow.cnt);

      let nextSetId = null;
      let auctionCompleted = false;
      if (remainingInSet === 0) {
        const adv = await advanceAfterSetCompleted(tx, seasonId, state.current_set_id);
        nextSetId = adv.nextSetId;
        auctionCompleted = adv.auctionCompleted;
      }

      return {
        event: 'PLAYER_UNSOLD',
        payload: {
          playerId: player.id,
          playerName: player.name,
          movedToUnsoldSet: !isAlreadyUnsoldRound,
          setCompleted: remainingInSet === 0,
          nextSetId,
          auctionCompleted,
        },
        snapshot: await getFullSnapshot(tx),
      };
    }

    const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ?', [state.highest_bidder_team_id]);
    const finalPrice = Number(state.current_bid);

    if (!team) throw new Error('Highest bidder team not found.');
    if (Number(team.remaining_purse) < finalPrice) throw new Error('Team purse insufficient.');
    if (team.remaining_slots < 1) throw new Error('Team has no remaining slots.');
    if (player.is_overseas && team.remaining_foreign_slots < 1) {
      throw new Error('Team has no remaining foreign slots.');
    }

    const newPurse = Number(team.remaining_purse) - finalPrice;
    const newSlots = team.remaining_slots - 1;
    const newForeignSlots = player.is_overseas
      ? team.remaining_foreign_slots - 1
      : team.remaining_foreign_slots;

    await tx.run(
      `UPDATE teams
       SET remaining_purse = ?,
           remaining_slots = ?,
           remaining_foreign_slots = ?
       WHERE id = ?`,
      [newPurse, newSlots, newForeignSlots, team.id]
    );

    await tx.run(
      `UPDATE players
       SET status = 'sold',
           sold_price = ?,
           sold_to_team_id = ?
       WHERE id = ?`,
      [finalPrice, team.id, player.id]
    );

    await tx.run(
      'INSERT INTO bids_transactions (id, season_id, player_id, team_id, action, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uid(), seasonId, player.id, team.id, 'SOLD', finalPrice, nowIso()]
    );

    await tx.run(
      `UPDATE season_states
       SET current_player_id = NULL,
           current_bid = NULL,
           highest_bidder_team_id = NULL,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           bid_deadline = NULL,
           updated_at = ?
       WHERE season_id = ?`,
      [nowIso(), seasonId]
    );

    const remRow = await tx.get(
      "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
      [state.current_set_id]
    );
    const remainingInSet = Number(remRow.cnt);

    let nextSetId = null;
    let auctionCompleted = false;
    if (remainingInSet === 0) {
      const adv = await advanceAfterSetCompleted(tx, seasonId, state.current_set_id);
      nextSetId = adv.nextSetId;
      auctionCompleted = adv.auctionCompleted;
    }

    const soldSetRow = await tx.get('SELECT name FROM sets WHERE id = ?', [player.set_id]);
    const fromUnsoldList = Boolean(soldSetRow && soldSetRow.name === 'Unsold Players');

    return {
      event: 'PLAYER_SOLD',
      payload: {
        playerId: player.id,
        playerName: player.name,
        teamId: team.id,
        teamName: team.name,
        teamShortCode: team.short_code,
        primaryColor: team.primary_color,
        finalPrice,
        fromUnsoldList,
        remainingPurse: newPurse,
        remainingSlots: newSlots,
        remainingForeignSlots: newForeignSlots,
        totalSlots: team.total_slots,
        foreignSlotLimit: team.foreign_slot_limit,
        setCompleted: remainingInSet === 0,
        nextSetId,
        auctionCompleted,
      },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function undoLastAction() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    if (state.status !== 'live' && state.status !== 'completed') {
      throw new Error('Nothing to undo.');
    }

    if (state.current_player_id) {
      const latestBid = await tx.get(
        "SELECT * FROM bids_transactions WHERE season_id = ? AND player_id = ? AND action = 'BID' ORDER BY created_at DESC LIMIT 1",
        [seasonId, state.current_player_id]
      );
      if (!latestBid) {
        throw new Error('No bids to undo for the current player.');
      }

      await tx.run('DELETE FROM bids_transactions WHERE id = ?', [latestBid.id]);

      const prevBid = await tx.get(
        "SELECT * FROM bids_transactions WHERE season_id = ? AND player_id = ? AND action = 'BID' ORDER BY created_at DESC LIMIT 1",
        [seasonId, state.current_player_id]
      );

      await tx.run(
        `UPDATE season_states
         SET current_bid = ?,
             highest_bidder_team_id = ?,
             pending_bid_team_id = NULL,
             pending_bid_amount = NULL,
             updated_at = ?
         WHERE season_id = ?`,
        [prevBid ? Number(prevBid.amount) : null, prevBid ? prevBid.team_id : null, nowIso(), seasonId]
      );

      return {
        event: 'ACTION_UNDONE',
        payload: { undone: 'BID' },
        snapshot: await getFullSnapshot(tx),
      };
    }

    const latestFinalize = await tx.get(
      "SELECT * FROM bids_transactions WHERE season_id = ? AND action IN ('SOLD', 'UNSOLD') ORDER BY created_at DESC LIMIT 1",
      [seasonId]
    );
    if (!latestFinalize) {
      throw new Error('No recent sale or unsold action to undo.');
    }

    const player = await tx.getForUpdate('SELECT * FROM players WHERE id = ?', [latestFinalize.player_id]);
    if (!player) {
      throw new Error('Player record not found for undo.');
    }

    if (latestFinalize.action === 'SOLD') {
      const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ?', [latestFinalize.team_id]);
      if (team) {
        await tx.run(
          `UPDATE teams
           SET remaining_purse = remaining_purse + ?,
               remaining_slots = remaining_slots + 1,
               remaining_foreign_slots = remaining_foreign_slots + ?
           WHERE id = ?`,
          [Number(latestFinalize.amount), player.is_overseas ? 1 : 0, team.id]
        );
      }
    }

    const restoreSetId = player.original_set_id || player.set_id;
    if (state.current_set_id && state.current_set_id !== restoreSetId) {
      const curRem = await tx.get(
        "SELECT COUNT(*) AS cnt FROM players WHERE set_id = ? AND status = 'available'",
        [state.current_set_id]
      );
      await tx.run('UPDATE sets SET status = ? WHERE id = ?', [
        Number(curRem.cnt) > 0 ? 'pending' : 'completed',
        state.current_set_id,
      ]);
    }
    await tx.run(
      "UPDATE players SET set_id = ?, status = 'on_block', sold_price = NULL, sold_to_team_id = NULL WHERE id = ?",
      [restoreSetId, player.id]
    );
    await tx.run("UPDATE sets SET status = 'active' WHERE id = ?", [restoreSetId]);
    await tx.run('DELETE FROM bids_transactions WHERE id = ?', [latestFinalize.id]);

    const prevBid = await tx.get(
      "SELECT * FROM bids_transactions WHERE season_id = ? AND player_id = ? AND action = 'BID' ORDER BY created_at DESC LIMIT 1",
      [seasonId, player.id]
    );

    await tx.run(
      `UPDATE season_states
       SET status = 'live',
           current_set_id = ?,
           current_player_id = ?,
           current_bid = ?,
           highest_bidder_team_id = ?,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           updated_at = ?
       WHERE season_id = ?`,
      [
        restoreSetId,
        player.id,
        prevBid ? Number(prevBid.amount) : null,
        prevBid ? prevBid.team_id : null,
        nowIso(),
        seasonId,
      ]
    );

    return {
      event: 'ACTION_UNDONE',
      payload: { undone: latestFinalize.action, playerName: player.name },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function setTimerSeconds(seconds) {
  const num = Number(seconds);
  const clamped = num === 0 ? 0 : Math.min(60, Math.max(45, Math.round(num || 60)));
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.getForUpdate('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    const nextDeadline =
      clamped === 0
        ? null
        : state.status === 'live' && state.current_player_id
        ? new Date(Date.now() + clamped * 1000).toISOString()
        : state.bid_deadline;
    await tx.run(
      'UPDATE season_states SET timer_seconds = ?, bid_deadline = ?, updated_at = ? WHERE season_id = ?',
      [clamped, nextDeadline, nowIso(), seasonId]
    );
    const updatedState = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
    return {
      event: 'TIMER_UPDATED',
      payload: { timerSeconds: clamped, state: updatedState },
      snapshot: null,
    };
  });
}

async function checkAutoUnsold() {
  const activeSeason = await db.get('SELECT id FROM seasons WHERE is_active = 1 LIMIT 1');
  if (!activeSeason) return null;
  const state = await db.get('SELECT * FROM season_states WHERE season_id = ?', [activeSeason.id]);
  if (
    !state ||
    state.status !== 'live' ||
    !state.current_player_id ||
    Number(state.timer_seconds) === 0 ||
    !state.bid_deadline
  ) {
    return null;
  }
  if (Date.now() < new Date(state.bid_deadline).getTime()) {
    return null;
  }
  return finalizePlayerSale();
}

async function saveChatMessage({ senderLabel, senderRole, senderColor, text }) {
  const activeSeason = await getActiveSeason(db);
  const msg = {
    id: uid(),
    senderLabel: String(senderLabel || 'Participant').slice(0, 40),
    senderRole: String(senderRole || 'spectator'),
    senderColor: String(senderColor || '#64748b'),
    text: String(text || '').trim().slice(0, 300),
    createdAt: nowIso(),
  };
  await db.run(
    'INSERT INTO chat_messages (id, season_id, sender_label, sender_role, sender_color, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [msg.id, activeSeason.id, msg.senderLabel, msg.senderRole, msg.senderColor, msg.text, msg.createdAt]
  );
  return msg;
}

async function getRecentChatMessages() {
  const activeSeason = await getActiveSeason(db);
  const rows = await db.all(
    'SELECT * FROM chat_messages WHERE season_id = ? ORDER BY created_at DESC LIMIT 100',
    [activeSeason.id]
  );
  return rows.reverse().map((r) => ({
    id: r.id,
    senderLabel: r.sender_label,
    senderRole: r.sender_role,
    senderColor: r.sender_color,
    text: r.text,
    createdAt: r.created_at,
  }));
}

async function resetAuction() {
  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;

    await tx.run('DELETE FROM bids_transactions WHERE season_id = ?', [seasonId]);
    const retainedSet = await tx.get(
      "SELECT id FROM sets WHERE season_id = ? AND name = 'Retained'",
      [seasonId]
    );
    if (retainedSet) {
      await tx.run(
        "UPDATE players SET set_id = COALESCE(original_set_id, set_id), status = 'available', sold_price = NULL, sold_to_team_id = NULL WHERE season_id = ? AND set_id != ?",
        [seasonId, retainedSet.id]
      );
      await tx.run("DELETE FROM sets WHERE season_id = ? AND name = 'Unsold Players'", [seasonId]);
      await tx.run("UPDATE sets SET status = 'pending' WHERE season_id = ? AND id != ?", [
        seasonId,
        retainedSet.id,
      ]);
      await tx.run("UPDATE sets SET status = 'completed' WHERE id = ?", [retainedSet.id]);
    } else {
      await tx.run(
        "UPDATE players SET set_id = COALESCE(original_set_id, set_id), status = 'available', sold_price = NULL, sold_to_team_id = NULL WHERE season_id = ?",
        [seasonId]
      );
      await tx.run("DELETE FROM sets WHERE season_id = ? AND name = 'Unsold Players'", [seasonId]);
      await tx.run("UPDATE sets SET status = 'pending' WHERE season_id = ?", [seasonId]);
    }

    await tx.run(
      `UPDATE teams
       SET remaining_purse = COALESCE(initial_remaining_purse, total_purse),
           remaining_slots = COALESCE(initial_remaining_slots, total_slots),
           remaining_foreign_slots = COALESCE(initial_remaining_foreign_slots, foreign_slot_limit)
       WHERE season_id = ?`,
      [seasonId]
    );

    await tx.run(
      `UPDATE season_states
       SET status = 'setup',
           current_set_id = NULL,
           current_player_id = NULL,
           current_bid = NULL,
           highest_bidder_team_id = NULL,
           pending_bid_team_id = NULL,
           pending_bid_amount = NULL,
           bid_deadline = NULL,
           updated_at = ?
       WHERE season_id = ?`,
      [nowIso(), seasonId]
    );

    return {
      event: 'AUCTION_RESET',
      payload: {},
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function tradePlayer({ playerId, playerIds, toTeamId, tradePrice, swapTradePrice, swapPlayerId, swapPlayerIds }) {
  const fromIds = Array.from(
    new Set([
      ...(Array.isArray(playerIds) ? playerIds : []),
      ...(playerId ? [playerId] : []),
    ].filter(Boolean))
  );
  const swapIds = Array.from(
    new Set([
      ...(Array.isArray(swapPlayerIds) ? swapPlayerIds : []),
      ...(swapPlayerId ? [swapPlayerId] : []),
    ].filter(Boolean))
  );

  if (fromIds.length === 0 || !toTeamId) {
    throw new Error('At least one source player and a target team are required.');
  }

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.get('SELECT status FROM season_states WHERE season_id = ?', [seasonId]);
    const isSetup = state?.status === 'setup';

    const fromPlayers = [];
    for (const pid of fromIds) {
      const p = await tx.getForUpdate('SELECT * FROM players WHERE id = ? AND season_id = ?', [pid, seasonId]);
      if (!p) throw new Error('Source player not found in active season.');
      if (p.status !== 'sold' && p.status !== 'retained') {
        throw new Error(`${p.name} is not currently in a team squad.`);
      }
      if (!p.sold_to_team_id) throw new Error(`${p.name} does not belong to a team.`);
      if (p.sold_to_team_id === toTeamId) {
        throw new Error(`${p.name} is already on the target team.`);
      }
      fromPlayers.push(p);
    }

    const fromTeamId = fromPlayers[0].sold_to_team_id;
    if (fromPlayers.some((p) => p.sold_to_team_id !== fromTeamId)) {
      throw new Error('All outgoing players must belong to the same source team.');
    }

    const fromTeam = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [
      fromTeamId,
      seasonId,
    ]);
    const toTeam = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [toTeamId, seasonId]);
    if (!fromTeam || !toTeam) throw new Error('Source or target team not found.');

    const swapPlayers = [];
    for (const sid of swapIds) {
      const sp = await tx.getForUpdate('SELECT * FROM players WHERE id = ? AND season_id = ?', [sid, seasonId]);
      if (!sp) throw new Error('Swap player not found.');
      if (sp.sold_to_team_id !== toTeam.id || (sp.status !== 'sold' && sp.status !== 'retained')) {
        throw new Error(`${sp.name} must currently belong to ${toTeam.short_code}.`);
      }
      swapPlayers.push(sp);
    }

    const fromOutPurse = fromPlayers.reduce((s, p) => s + Number(p.sold_price || p.base_price || 0), 0);
    const hasOverride = tradePrice != null && tradePrice !== '';
    const overrideVal = hasOverride ? Number(tradePrice) : null;
    if (hasOverride && (!Number.isFinite(overrideVal) || overrideVal < 0)) {
      throw new Error('Invalid trade price.');
    }
    // If single outgoing player & override provided, target team pays overrideVal; otherwise sum of player prices
    const incomingToTeamPurse = fromPlayers.length === 1 && hasOverride ? overrideVal : fromOutPurse;

    const swapOutPurse = swapPlayers.reduce((s, p) => s + Number(p.sold_price || p.base_price || 0), 0);
    const hasSwapOverride = swapTradePrice != null && swapTradePrice !== '';
    const swapOverrideVal = hasSwapOverride ? Number(swapTradePrice) : null;
    if (hasSwapOverride && (!Number.isFinite(swapOverrideVal) || swapOverrideVal < 0)) {
      throw new Error('Invalid swap trade price.');
    }
    const incomingFromSwapPurse = swapPlayers.length === 1 && hasSwapOverride ? swapOverrideVal : swapOutPurse;

    const fromOutSlots = fromPlayers.length;
    const swapOutSlots = swapPlayers.length;
    const fromOutForeign = fromPlayers.filter((p) => Number(p.is_overseas) === 1).length;
    const swapOutForeign = swapPlayers.filter((p) => Number(p.is_overseas) === 1).length;

    const fromNextPurse = Number(fromTeam.remaining_purse) + fromOutPurse - incomingFromSwapPurse;
    const fromNextSlots = Number(fromTeam.remaining_slots) + fromOutSlots - swapOutSlots;
    const fromNextForeign = Number(fromTeam.remaining_foreign_slots) + fromOutForeign - swapOutForeign;

    const toNextPurse = Number(toTeam.remaining_purse) - incomingToTeamPurse + swapOutPurse;
    const toNextSlots = Number(toTeam.remaining_slots) - fromOutSlots + swapOutSlots;
    const toNextForeign = Number(toTeam.remaining_foreign_slots) - fromOutForeign + swapOutForeign;

    if (fromNextSlots < 0) throw new Error(`${fromTeam.short_code} does not have enough squad slots for incoming players.`);
    if (fromNextForeign < 0) throw new Error(`${fromTeam.short_code} does not have enough overseas slots for incoming players.`);
    if (fromNextPurse < 0) throw new Error(`${fromTeam.short_code} does not have enough remaining purse for this swap.`);

    if (toNextSlots < 0) throw new Error(`${toTeam.short_code} does not have enough squad slots for incoming players.`);
    if (toNextForeign < 0) throw new Error(`${toTeam.short_code} does not have enough overseas slots for incoming players.`);
    if (toNextPurse < 0) throw new Error(`${toTeam.short_code} does not have enough remaining purse.`);

    const updateTeamSql = isSetup
      ? `UPDATE teams
         SET remaining_purse = ?, initial_remaining_purse = ?,
             remaining_slots = ?, initial_remaining_slots = ?,
             remaining_foreign_slots = ?, initial_remaining_foreign_slots = ?
         WHERE id = ?`
      : `UPDATE teams
         SET remaining_purse = ?, remaining_slots = ?, remaining_foreign_slots = ?
         WHERE id = ?`;

    if (isSetup) {
      await tx.run(updateTeamSql, [
        fromNextPurse, fromNextPurse,
        fromNextSlots, fromNextSlots,
        fromNextForeign, fromNextForeign,
        fromTeam.id,
      ]);
      await tx.run(updateTeamSql, [
        toNextPurse, toNextPurse,
        toNextSlots, toNextSlots,
        toNextForeign, toNextForeign,
        toTeam.id,
      ]);
    } else {
      await tx.run(updateTeamSql, [fromNextPurse, fromNextSlots, fromNextForeign, fromTeam.id]);
      await tx.run(updateTeamSql, [toNextPurse, toNextSlots, toNextForeign, toTeam.id]);
    }

    const tradeId = uid();
    const tradeSummary = swapPlayers.length > 0
      ? `${fromPlayers.map((p) => p.name).join(' + ')} (${fromTeam.short_code} → ${toTeam.short_code}) ↔ ${swapPlayers.map((sp) => sp.name).join(' + ')} (${toTeam.short_code} → ${fromTeam.short_code})`
      : `${fromPlayers.map((p) => p.name).join(' + ')} (${fromTeam.short_code} → ${toTeam.short_code})`;

    const updateBackupStats = (rawJson, backup) => {
      let existing = {};
      try {
        if (rawJson) existing = JSON.parse(rawJson) || {};
      } catch {
        existing = {};
      }
      return JSON.stringify({ ...existing, _tradeBackup: backup });
    };

    for (const p of fromPlayers) {
      const prevPrice = Number(p.sold_price || p.base_price || 0);
      const pPrice = fromPlayers.length === 1 && hasOverride ? overrideVal : prevPrice;
      const nextStats = updateBackupStats(p.stats_json, {
        tradeId,
        summary: tradeSummary,
        prevTeamId: fromTeam.id,
        nextTeamId: toTeam.id,
        prevPrice,
        nextPrice: pPrice,
        createdAt: nowIso(),
      });
      await tx.run('UPDATE players SET sold_to_team_id = ?, sold_price = ?, stats_json = ? WHERE id = ?', [
        toTeam.id,
        pPrice,
        nextStats,
        p.id,
      ]);
      await tx.run(
        'INSERT INTO bids_transactions (id, season_id, player_id, team_id, action, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid(), seasonId, p.id, toTeam.id, 'TRADE', pPrice, nowIso()]
      );
    }

    for (const sp of swapPlayers) {
      const prevSpPrice = Number(sp.sold_price || sp.base_price || 0);
      const nextSpPrice = swapPlayers.length === 1 && hasSwapOverride ? swapOverrideVal : prevSpPrice;
      const nextStats = updateBackupStats(sp.stats_json, {
        tradeId,
        summary: tradeSummary,
        prevTeamId: toTeam.id,
        nextTeamId: fromTeam.id,
        prevPrice: prevSpPrice,
        nextPrice: nextSpPrice,
        createdAt: nowIso(),
      });
      await tx.run('UPDATE players SET sold_to_team_id = ?, sold_price = ?, stats_json = ? WHERE id = ?', [
        fromTeam.id,
        nextSpPrice,
        nextStats,
        sp.id,
      ]);
      await tx.run(
        'INSERT INTO bids_transactions (id, season_id, player_id, team_id, action, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid(), seasonId, sp.id, fromTeam.id, 'TRADE', nextSpPrice, nowIso()]
      );
    }

    return {
      event: 'PLAYER_TRADED',
      payload: {
        tradeId,
        summary: tradeSummary,
        playerIds: fromIds,
        fromTeamId: fromTeam.id,
        toTeamId: toTeam.id,
        swapPlayerIds: swapIds,
        fromPurseDelta: fromNextPurse - Number(fromTeam.remaining_purse),
        toPurseDelta: toNextPurse - Number(toTeam.remaining_purse),
        fromMoves: fromPlayers.map((p) => ({
          name: p.name,
          role: p.role,
          prevPrice: Number(p.sold_price || p.base_price || 0),
          nextPrice: fromPlayers.length === 1 && hasOverride ? overrideVal : Number(p.sold_price || p.base_price || 0),
        })),
        swapMoves: swapPlayers.map((sp) => ({
          name: sp.name,
          role: sp.role,
          prevPrice: Number(sp.sold_price || sp.base_price || 0),
          nextPrice: swapPlayers.length === 1 && hasSwapOverride ? swapOverrideVal : Number(sp.sold_price || sp.base_price || 0),
        })),
      },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function revokeTrade({ tradeId }) {
  if (!tradeId) throw new Error('tradeId is required.');

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.get('SELECT status FROM season_states WHERE season_id = ?', [seasonId]);
    const isSetup = state?.status === 'setup';

    const allPlayers = await tx.all('SELECT * FROM players WHERE season_id = ?', [seasonId]);
    const affected = [];
    for (const p of allPlayers) {
      if (!p.stats_json) continue;
      try {
        const parsed = JSON.parse(p.stats_json);
        if (parsed?._tradeBackup?.tradeId === tradeId) {
          affected.push({ player: p, stats: parsed, backup: parsed._tradeBackup });
        }
      } catch {
        // ignore invalid json
      }
    }

    if (affected.length === 0) {
      throw new Error('No matching trade found to revoke.');
    }

    // Validate every player is still on the team they were traded to
    for (const item of affected) {
      if (item.player.sold_to_team_id !== item.backup.nextTeamId) {
        throw new Error(`${item.player.name} has since moved to another team; cannot revoke.`);
      }
      if (item.player.status !== 'sold' && item.player.status !== 'retained') {
        throw new Error(`${item.player.name} is no longer in a squad; cannot revoke.`);
      }
    }

    // Compute net delta per team to reverse the trade
    const teamDeltas = new Map();
    const addDelta = (teamId, purseDelta, slotsDelta, foreignDelta) => {
      const cur = teamDeltas.get(teamId) || { purse: 0, slots: 0, foreign: 0 };
      cur.purse += purseDelta;
      cur.slots += slotsDelta;
      cur.foreign += foreignDelta;
      teamDeltas.set(teamId, cur);
    };

    for (const { player, backup } of affected) {
      const isOs = Number(player.is_overseas) === 1 ? 1 : 0;
      // Refund nextTeamId, restore to prevTeamId
      addDelta(backup.nextTeamId, Number(backup.nextPrice || 0), 1, isOs);
      addDelta(backup.prevTeamId, -Number(backup.prevPrice || 0), -1, -isOs);
    }

    for (const [teamId, delta] of teamDeltas.entries()) {
      const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [teamId, seasonId]);
      if (!team) throw new Error('Involved team not found.');
      const nextPurse = Number(team.remaining_purse) + delta.purse;
      const nextSlots = Number(team.remaining_slots) + delta.slots;
      const nextForeign = Number(team.remaining_foreign_slots) + delta.foreign;
      if (nextPurse < 0) throw new Error(`${team.short_code} does not have enough purse to revoke this trade.`);
      if (nextSlots < 0) throw new Error(`${team.short_code} does not have enough slots to revoke this trade.`);
      if (nextForeign < 0) throw new Error(`${team.short_code} does not have enough OS slots to revoke this trade.`);

      await tx.run(
        isSetup
          ? `UPDATE teams
             SET remaining_purse = ?, initial_remaining_purse = ?,
                 remaining_slots = ?, initial_remaining_slots = ?,
                 remaining_foreign_slots = ?, initial_remaining_foreign_slots = ?
             WHERE id = ?`
          : `UPDATE teams
             SET remaining_purse = ?, remaining_slots = ?, remaining_foreign_slots = ?
             WHERE id = ?`,
        isSetup
          ? [nextPurse, nextPurse, nextSlots, nextSlots, nextForeign, nextForeign, team.id]
          : [nextPurse, nextSlots, nextForeign, team.id]
      );
    }

    for (const { player, stats, backup } of affected) {
      const { _tradeBackup, ...rest } = stats;
      const cleanJson = Object.keys(rest).length > 0 ? JSON.stringify(rest) : null;
      await tx.run('UPDATE players SET sold_to_team_id = ?, sold_price = ?, stats_json = ? WHERE id = ?', [
        backup.prevTeamId,
        Number(backup.prevPrice || 0),
        cleanJson,
        player.id,
      ]);
    }

    return {
      event: 'TRADE_REVOKED',
      payload: { tradeId, playerCount: affected.length },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function toggleRetention({ playerId, teamId, retentionPrice, newBasePrice, retain }) {
  if (!playerId) throw new Error('playerId is required.');

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.get('SELECT status FROM season_states WHERE season_id = ?', [seasonId]);
    const isSetup = state?.status === 'setup';

    const player = await tx.getForUpdate('SELECT * FROM players WHERE id = ? AND season_id = ?', [playerId, seasonId]);
    if (!player) throw new Error('Player not found in active season.');
    if (player.status === 'on_block') {
      throw new Error('Cannot modify retention while player is on the auction block.');
    }

    const isOverseas = Number(player.is_overseas) === 1 ? 1 : 0;

    if (retain) {
      if (!teamId) throw new Error('teamId is required to retain a player.');
      if (player.status === 'retained' || player.status === 'sold') {
        throw new Error('Player is already retained or sold to a team.');
      }
      const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [teamId, seasonId]);
      if (!team) throw new Error('Target team not found.');
      const price = retentionPrice != null && retentionPrice !== '' ? Number(retentionPrice) : Number(player.base_price);
      if (!Number.isFinite(price) || price < 0) throw new Error('Invalid retention price.');
      if (Number(team.remaining_slots) < 1) throw new Error(`${team.short_code} has no remaining squad slots.`);
      if (isOverseas && Number(team.remaining_foreign_slots) < 1) {
        throw new Error(`${team.short_code} has no remaining overseas slots.`);
      }
      if (Number(team.remaining_purse) < price) {
        throw new Error(`${team.short_code} does not have enough remaining purse.`);
      }

      let retainedSet = await tx.get(
        "SELECT id FROM sets WHERE season_id = ? AND name = 'Retained'",
        [seasonId]
      );
      if (!retainedSet) {
        const retainedSetId = uid();
        await tx.run(
          'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
          [retainedSetId, seasonId, 'Retained', 0, 'completed']
        );
        retainedSet = { id: retainedSetId };
      }

      await tx.run(
        isSetup
          ? `UPDATE teams
             SET remaining_purse = remaining_purse - ?,
                 initial_remaining_purse = initial_remaining_purse - ?,
                 remaining_slots = remaining_slots - 1,
                 initial_remaining_slots = initial_remaining_slots - 1,
                 remaining_foreign_slots = remaining_foreign_slots - ?,
                 initial_remaining_foreign_slots = initial_remaining_foreign_slots - ?
             WHERE id = ?`
          : `UPDATE teams
             SET remaining_purse = remaining_purse - ?,
                 remaining_slots = remaining_slots - 1,
                 remaining_foreign_slots = remaining_foreign_slots - ?
             WHERE id = ?`,
        isSetup ? [price, price, isOverseas, isOverseas, team.id] : [price, isOverseas, team.id]
      );
      await tx.run(
        "UPDATE players SET status = 'sold', set_id = ?, sold_to_team_id = ?, sold_price = ? WHERE id = ?",
        [retainedSet.id, team.id, price, player.id]
      );

      return {
        event: 'PLAYER_RETAINED',
        payload: { playerId: player.id, teamId: team.id, price },
        snapshot: await getFullSnapshot(tx),
      };
    }

    // Release player back to auction pool into role-based Released set with new base price
    if (player.status !== 'retained' && player.status !== 'sold') {
      throw new Error('Player is already in the auction pool.');
    }
    const parsedBase = Number(newBasePrice);
    if (!Number.isFinite(parsedBase) || parsedBase <= 0) {
      throw new Error('Please enter a valid New Base Price (in Lakhs) before releasing.');
    }

    const oldTeamId = player.sold_to_team_id;
    const refund = Number(player.sold_price || 0);
    if (oldTeamId) {
      await tx.run(
        isSetup
          ? `UPDATE teams
             SET remaining_purse = remaining_purse + ?,
                 initial_remaining_purse = initial_remaining_purse + ?,
                 remaining_slots = remaining_slots + 1,
                 initial_remaining_slots = initial_remaining_slots + 1,
                 remaining_foreign_slots = remaining_foreign_slots + ?,
                 initial_remaining_foreign_slots = initial_remaining_foreign_slots + ?
             WHERE id = ?`
          : `UPDATE teams
             SET remaining_purse = remaining_purse + ?,
                 remaining_slots = remaining_slots + 1,
                 remaining_foreign_slots = remaining_foreign_slots + ?
             WHERE id = ?`,
        isSetup ? [refund, refund, isOverseas, isOverseas, oldTeamId] : [refund, isOverseas, oldTeamId]
      );
    }

    const roleStr = String(player.role || '').toLowerCase();
    const releasedSetName = roleStr.includes('wk') || roleStr.includes('keeper')
      ? 'Released WKs'
      : roleStr.includes('all') || roleStr === 'ar'
      ? 'Released All-Rounders'
      : roleStr.includes('bowl')
      ? 'Released Bowlers'
      : 'Released Batters';

    let releasedSet = await tx.get(
      'SELECT id FROM sets WHERE season_id = ? AND name = ?',
      [seasonId, releasedSetName]
    );
    if (!releasedSet) {
      const maxRow = await tx.get(
        'SELECT COALESCE(MAX(sort_order), 0) as max_order FROM sets WHERE season_id = ?',
        [seasonId]
      );
      const newSetId = uid();
      await tx.run(
        'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
        [newSetId, seasonId, releasedSetName, Number(maxRow?.max_order || 0) + 1, 'pending']
      );
      releasedSet = { id: newSetId };
    }

    let existingStats = {};
    try {
      if (player.stats_json) existingStats = JSON.parse(player.stats_json) || {};
    } catch {
      existingStats = {};
    }
    const nextStats = {
      ...existingStats,
      _releaseBackup: {
        teamId: oldTeamId,
        soldPrice: refund,
        setId: player.set_id,
        originalSetId: player.original_set_id,
        basePrice: Number(player.base_price),
      },
    };

    await tx.run(
      "UPDATE players SET status = 'available', set_id = ?, original_set_id = ?, base_price = ?, sold_to_team_id = NULL, sold_price = NULL, stats_json = ? WHERE id = ?",
      [releasedSet.id, releasedSet.id, parsedBase, JSON.stringify(nextStats), player.id]
    );

    return {
      event: 'PLAYER_RELEASED',
      payload: { playerId: player.id, fromTeamId: oldTeamId, newBasePrice: parsedBase, releasedSetName },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function revokeRelease({ playerId }) {
  if (!playerId) throw new Error('playerId is required.');

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const state = await tx.get('SELECT status FROM season_states WHERE season_id = ?', [seasonId]);
    const isSetup = state?.status === 'setup';

    const player = await tx.getForUpdate('SELECT * FROM players WHERE id = ? AND season_id = ?', [playerId, seasonId]);
    if (!player) throw new Error('Player not found in active season.');
    if (player.status !== 'available') {
      throw new Error('Can only revoke release while player is still available in the pool.');
    }

    let stats = {};
    try {
      if (player.stats_json) stats = JSON.parse(player.stats_json) || {};
    } catch {
      stats = {};
    }
    const backup = stats._releaseBackup;
    if (!backup || !backup.teamId) {
      throw new Error('No release history found to revoke for this player.');
    }

    const team = await tx.getForUpdate('SELECT * FROM teams WHERE id = ? AND season_id = ?', [
      backup.teamId,
      seasonId,
    ]);
    if (!team) throw new Error('Original team not found.');

    const restorePrice = Number(backup.soldPrice || 0);
    const isOverseas = Number(player.is_overseas) === 1 ? 1 : 0;

    if (Number(team.remaining_slots) < 1) {
      throw new Error(`${team.short_code} has no remaining squad slots to restore this player.`);
    }
    if (isOverseas && Number(team.remaining_foreign_slots) < 1) {
      throw new Error(`${team.short_code} has no remaining overseas slots to restore this player.`);
    }
    if (Number(team.remaining_purse) < restorePrice) {
      throw new Error(`${team.short_code} does not have enough remaining purse (${restorePrice}L) to revoke.`);
    }

    await tx.run(
      isSetup
        ? `UPDATE teams
           SET remaining_purse = remaining_purse - ?,
               initial_remaining_purse = initial_remaining_purse - ?,
               remaining_slots = remaining_slots - 1,
               initial_remaining_slots = initial_remaining_slots - 1,
               remaining_foreign_slots = remaining_foreign_slots - ?,
               initial_remaining_foreign_slots = initial_remaining_foreign_slots - ?
           WHERE id = ?`
        : `UPDATE teams
           SET remaining_purse = remaining_purse - ?,
               remaining_slots = remaining_slots - 1,
               remaining_foreign_slots = remaining_foreign_slots - ?
           WHERE id = ?`,
      isSetup ? [restorePrice, restorePrice, isOverseas, isOverseas, team.id] : [restorePrice, isOverseas, team.id]
    );

    const { _releaseBackup, ...restStats } = stats;
    const cleanStatsJson = Object.keys(restStats).length > 0 ? JSON.stringify(restStats) : null;
    const currentSetId = player.set_id;

    await tx.run(
      "UPDATE players SET status = 'sold', set_id = ?, original_set_id = ?, base_price = ?, sold_to_team_id = ?, sold_price = ?, stats_json = ? WHERE id = ?",
      [
        backup.setId || player.set_id,
        backup.originalSetId || backup.setId || player.original_set_id,
        Number(backup.basePrice || player.base_price),
        team.id,
        restorePrice,
        cleanStatsJson,
        player.id,
      ]
    );

    // Clean up empty Released set if no other players remain in it
    if (currentSetId && currentSetId !== backup.setId) {
      const remaining = await tx.get('SELECT COUNT(*) as cnt FROM players WHERE set_id = ?', [currentSetId]);
      if (Number(remaining?.cnt || 0) === 0) {
        await tx.run("DELETE FROM sets WHERE id = ? AND name LIKE 'Released %'", [currentSetId]);
      }
    }

    return {
      event: 'RELEASE_REVOKED',
      payload: { playerId: player.id, teamId: team.id, price: restorePrice },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function rolloverSeason({
  sourceSeasonId,
  name,
  year,
  newTotalPurse,
  totalSlots = 25,
  foreignSlots = 8,
  retainedPlayerIds = [],
  bidIncrement = 25,
}) {
  if (!name || !String(name).trim()) {
    throw new Error('New season name is required.');
  }

  return withTx(async (tx) => {
    const srcSeason = sourceSeasonId
      ? await tx.get('SELECT * FROM seasons WHERE id = ?', [sourceSeasonId])
      : await getActiveSeason(tx);
    if (!srcSeason) throw new Error('Source season not found.');

    const srcTeams = await tx.all('SELECT * FROM teams WHERE season_id = ?', [srcSeason.id]);
    const srcPlayers = await tx.all(
      `SELECT p.*, s.name as set_name
       FROM players p
       LEFT JOIN sets s ON s.id = p.original_set_id
       WHERE p.season_id = ?`,
      [srcSeason.id]
    );

    if (srcTeams.length < 2) throw new Error('Source season must have at least 2 teams.');
    if (srcPlayers.length === 0) throw new Error('Source season has no players to roll over.');

    const retainMap = new Map();
    for (const item of retainedPlayerIds) {
      if (typeof item === 'string') {
        retainMap.set(item, null);
      } else if (item && item.playerId) {
        retainMap.set(item.playerId, item.price != null ? Number(item.price) : null);
      }
    }

    const teamCodeById = new Map(srcTeams.map((t) => [t.id, t.short_code]));
    const retainedPlayers = [];
    const auctionPlayers = [];

    for (const p of srcPlayers) {
      const wantsRetain = retainMap.has(p.id);
      const belongsToTeam = (p.status === 'sold' || p.status === 'retained') && p.sold_to_team_id;
      if (wantsRetain && belongsToTeam) {
        const overridePrice = retainMap.get(p.id);
        const price = overridePrice != null ? overridePrice : Number(p.sold_price || p.base_price || 0);
        retainedPlayers.push({
          teamShortCode: teamCodeById.get(p.sold_to_team_id),
          name: p.name,
          price,
          isOverseas: Number(p.is_overseas) === 1,
          role: p.role,
        });
      } else {
        const setName = p.set_name && p.set_name !== 'Retained' ? p.set_name : 'Marquee';
        auctionPlayers.push({
          name: p.name,
          set: setName,
          role: p.role,
          basePrice: Number(p.base_price),
          nationality: p.nationality || (Number(p.is_overseas) === 1 ? 'Overseas' : 'Indian'),
          photoUrl: p.photo_url,
          stats: p.stats_json ? JSON.parse(p.stats_json) : null,
        });
      }
    }

    // Ensure at least one auction player exists if all were retained
    if (auctionPlayers.length === 0 && retainedPlayers.length > 0) {
      throw new Error('Cannot roll over with 0 players in the auction pool.');
    }

    const teams = srcTeams.map((t) => {
      const purseCap = newTotalPurse != null ? Number(newTotalPurse) : Number(t.total_purse);
      const tSlots = Number(totalSlots || t.total_slots || 25);
      const fSlots = Number(foreignSlots || t.foreign_slot_limit || 8);
      const teamRetained = retainedPlayers.filter((rp) => rp.teamShortCode === t.short_code);
      const spent = teamRetained.reduce((sum, rp) => sum + Number(rp.price || 0), 0);
      const overseasUsed = teamRetained.filter((rp) => rp.isOverseas).length;

      return {
        name: t.name,
        shortCode: t.short_code,
        totalPurse: purseCap,
        remainingPurse: Math.max(0, purseCap - spent),
        totalSlots: tSlots,
        remainingSlots: Math.max(0, tSlots - teamRetained.length),
        foreignSlots: fSlots,
        remainingForeignSlots: Math.max(0, fSlots - overseasUsed),
        primaryColor: t.primary_color,
        secondaryColor: t.secondary_color,
        logoUrl: t.logo_url,
        accessPin: t.access_pin,
      };
    });

    const wsId = getWorkspaceId();
    const wsRow = await tx.get('SELECT admin_pin, spectator_pin FROM workspaces WHERE id = ?', [wsId]);
    const seasonId = uid();
    await tx.run('UPDATE seasons SET is_active = 0 WHERE workspace_id = ?', [wsId]);
    await tx.run(
      'INSERT INTO seasons (id, workspace_id, name, year, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [seasonId, wsId, String(name).trim(), year ? Number(year) : null, nowIso()]
    );
    await tx.run(
      `INSERT INTO season_states (
        season_id, status, bid_increment, timer_seconds, admin_pin, spectator_pin, updated_at
      ) VALUES (?, 'setup', ?, 60, ?, ?, ?)`,
      [
        seasonId,
        Number(bidIncrement) || 25,
        wsRow?.admin_pin || process.env.ADMIN_PIN || '8689',
        wsRow?.spectator_pin || '5555',
        nowIso(),
      ]
    );

    await populateSeasonData(tx, seasonId, {
      players: auctionPlayers,
      teams,
      retainedPlayers,
      bidIncrement,
    });

    return {
      event: 'SEASON_ROLLED_OVER',
      payload: { sourceSeasonId: srcSeason.id, seasonId },
      snapshot: await getFullSnapshot(tx),
    };
  });
}

async function createWorkspace({
  id,
  name,
  adminPin,
  spectatorPin = '6666',
  teamPinStart = 2001,
  sourceWorkspaceId = 'default',
}) {
  if (!name || !String(name).trim()) throw new Error('Room name is required.');
  if (!adminPin || !String(adminPin).trim()) throw new Error('Admin PIN is required.');

  return withTx(async (tx) => {
    const wsId = id || `room-${uid().slice(0, 8)}`;
    const existing = await tx.get('SELECT id FROM workspaces WHERE id = ?', [wsId]);
    if (existing) throw new Error(`Room "${wsId}" already exists.`);

    await tx.run(
      'INSERT INTO workspaces (id, name, admin_pin, spectator_pin, created_at) VALUES (?, ?, ?, ?, ?)',
      [wsId, String(name).trim(), String(adminPin).trim(), String(spectatorPin).trim(), nowIso()]
    );

    const srcSeasons = await tx.all(
      'SELECT * FROM seasons WHERE workspace_id = ? ORDER BY year ASC, created_at ASC',
      [sourceWorkspaceId]
    );
    const has2027 = srcSeasons.some((s) => s.year === 2027 || s.name === 'IPL 2027');

    for (let sIdx = 0; sIdx < srcSeasons.length; sIdx++) {
      const s = srcSeasons[sIdx];
      const newSeasonId = uid();
      const isDefaultActive = has2027 ? (s.year === 2027 || s.name === 'IPL 2027' ? 1 : 0) : (sIdx === 0 ? 1 : 0);

      await tx.run(
        'INSERT INTO seasons (id, workspace_id, name, year, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [newSeasonId, wsId, s.name, s.year, isDefaultActive, nowIso()]
      );

      const srcState = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [s.id]);
      await tx.run(
        `INSERT INTO season_states (
          season_id, status, current_set_id, current_player_id, current_bid,
          highest_bidder_team_id, pending_bid_team_id, pending_bid_amount,
          bid_increment, timer_seconds, bid_deadline, admin_pin, spectator_pin, updated_at
        ) VALUES (?, 'setup', NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, NULL, ?, ?, ?)`,
        [
          newSeasonId,
          srcState?.bid_increment ?? 25,
          srcState?.timer_seconds ?? 60,
          String(adminPin).trim(),
          String(spectatorPin).trim(),
          nowIso(),
        ]
      );

      const setIdMap = new Map();
      const srcSets = await tx.all('SELECT * FROM sets WHERE season_id = ? ORDER BY sort_order ASC', [s.id]);
      for (const st of srcSets) {
        if (st.name.startsWith('Released ')) continue;
        const newSetId = uid();
        setIdMap.set(st.id, newSetId);
        await tx.run(
          'INSERT INTO sets (id, season_id, name, sort_order, status) VALUES (?, ?, ?, ?, ?)',
          [newSetId, newSeasonId, st.name, st.sort_order, st.name === 'Retained' ? 'completed' : 'pending']
        );
      }

      const teamIdMap = new Map();
      const srcTeams = await tx.all('SELECT * FROM teams WHERE season_id = ? ORDER BY short_code ASC', [s.id]);
      for (let tIdx = 0; tIdx < srcTeams.length; tIdx++) {
        const t = srcTeams[tIdx];
        const newTeamId = uid();
        teamIdMap.set(t.id, newTeamId);
        const pin = String(Number(teamPinStart) + tIdx);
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

      const srcPlayers = await tx.all('SELECT * FROM players WHERE season_id = ?', [s.id]);
      for (const p of srcPlayers) {
        const mappedSetId = setIdMap.get(p.set_id) || Array.from(setIdMap.values())[0];
        const mappedOrigSetId = setIdMap.get(p.original_set_id) || mappedSetId;
        const retainedSetObj = srcSets.find((x) => x.name === 'Retained');
        const isRetained = retainedSetObj && p.set_id === retainedSetObj.id;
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

    return {
      workspaceId: wsId,
      name: String(name).trim(),
      adminPin: String(adminPin).trim(),
      spectatorPin: String(spectatorPin).trim(),
      teamPinStart: Number(teamPinStart),
    };
  });
}

async function tryAutoBid(tx, seasonId) {
  const state = await tx.get('SELECT * FROM season_states WHERE season_id = ?', [seasonId]);
  if (!state || state.status !== 'live' || !state.current_player_id || state.pending_bid_team_id) {
    return null;
  }
  const player = await tx.get('SELECT * FROM players WHERE id = ?', [state.current_player_id]);
  if (!player) return null;

  const entries = await tx.all(
    'SELECT * FROM team_watchlists WHERE season_id = ? AND player_id = ? ORDER BY updated_at ASC',
    [seasonId, player.id]
  );
  if (entries.length === 0) return null;

  const isOpeningDrop = state.current_bid == null;
  for (const w of entries) {
    if (isOpeningDrop && Number(w.auto_start_bid) !== 1) continue;
    if (!isOpeningDrop && (w.max_auto_bid == null || Number(w.max_auto_bid) <= 0)) continue;

    const team = await tx.get('SELECT * FROM teams WHERE id = ? AND season_id = ?', [w.team_id, seasonId]);
    if (!team) continue;

    const check = canTeamBid(team, player, state);
    if (!check.allowed) continue;

    if (w.max_auto_bid != null && Number(w.max_auto_bid) > 0 && check.nextBid > Number(w.max_auto_bid)) {
      continue;
    }

    await tx.run(
      'UPDATE season_states SET pending_bid_team_id = ?, pending_bid_amount = ?, updated_at = ? WHERE season_id = ?',
      [team.id, check.nextBid, nowIso(), seasonId]
    );
    return { teamId: team.id, teamShortCode: team.short_code, amount: check.nextBid };
  }
  return null;
}

async function getTeamWatchlist(teamId) {
  if (!teamId) return [];
  const activeSeason = await getActiveSeason(db);
  return db.all(
    'SELECT * FROM team_watchlists WHERE season_id = ? AND team_id = ? ORDER BY updated_at DESC',
    [activeSeason.id, teamId]
  );
}

async function upsertWatchlistItem({ teamId, playerId, autoStartBid = false, maxAutoBid = null }) {
  if (!teamId || !playerId) throw new Error('teamId and playerId are required.');

  return withTx(async (tx) => {
    const activeSeason = await getActiveSeason(tx);
    const seasonId = activeSeason.id;
    const player = await tx.get('SELECT * FROM players WHERE id = ? AND season_id = ?', [playerId, seasonId]);
    if (!player) throw new Error('Player not found in active season.');

    const maxVal = maxAutoBid != null && maxAutoBid !== '' ? Number(maxAutoBid) : null;
    if (maxVal != null && (!Number.isFinite(maxVal) || maxVal < 0)) {
      throw new Error('Invalid max auto-bid amount.');
    }
    if (maxVal != null && maxVal > 0 && maxVal < Number(player.base_price)) {
      throw new Error(`Max auto-bid must be at least base price (₹${(Number(player.base_price) / 100).toFixed(2)} Cr).`);
    }

    const existing = await tx.get(
      'SELECT id FROM team_watchlists WHERE team_id = ? AND player_id = ?',
      [teamId, playerId]
    );
    if (existing) {
      await tx.run(
        'UPDATE team_watchlists SET auto_start_bid = ?, max_auto_bid = ?, updated_at = ? WHERE id = ?',
        [autoStartBid ? 1 : 0, maxVal, nowIso(), existing.id]
      );
    } else {
      await tx.run(
        'INSERT INTO team_watchlists (id, season_id, team_id, player_id, auto_start_bid, max_auto_bid, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid(), seasonId, teamId, playerId, autoStartBid ? 1 : 0, maxVal, nowIso()]
      );
    }

    return db.all('SELECT * FROM team_watchlists WHERE season_id = ? AND team_id = ? ORDER BY updated_at DESC', [
      seasonId,
      teamId,
    ]);
  });
}

async function removeWatchlistItem({ teamId, playerId }) {
  if (!teamId || !playerId) throw new Error('teamId and playerId are required.');
  const activeSeason = await getActiveSeason(db);
  await db.run('DELETE FROM team_watchlists WHERE season_id = ? AND team_id = ? AND player_id = ?', [
    activeSeason.id,
    teamId,
    playerId,
  ]);
  return getTeamWatchlist(teamId);
}

module.exports = {
  runWithWorkspace,
  getWorkspaceId,
  listWorkspaces,
  createWorkspace,
  canTeamBid,
  getFullSnapshot,
  listSeasons,
  createSeason,
  switchSeason,
  deleteSeason,
  importSetup,
  startAuction,
  drawNextPlayer,
  drawSpecificPlayer,
  advanceSet,
  switchToSet,
  submitTeamBid,
  confirmBid,
  clearPendingBid,
  finalizePlayerSale,
  undoLastAction,
  setTimerSeconds,
  checkAutoUnsold,
  saveChatMessage,
  getRecentChatMessages,
  resetAuction,
  tradePlayer,
  revokeTrade,
  toggleRetention,
  revokeRelease,
  rolloverSeason,
  getTeamWatchlist,
  upsertWatchlistItem,
  removeWatchlistItem,
};
