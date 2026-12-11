function cloneSnapshot(snap) {
  return JSON.parse(JSON.stringify(snap));
}

export function getDemoBidIncrement(currentBid) {
  const val = Number(currentBid || 0);
  if (val < 100) return 5;
  if (val < 200) return 10;
  if (val < 500) return 20;
  return 25;
}

function findFirstAuctionSetId(sets = [], players = []) {
  const nonRetained = sets.filter(
    (s) =>
      String(s.name || '').trim().toLowerCase() !== 'retained' &&
      s.status !== 'completed' &&
      s.status !== 'skipped'
  );
  const withAvailable = nonRetained.find((s) =>
    players.some((p) => p.set_id === s.id && p.status === 'available')
  );
  return (withAvailable || nonRetained[0] || sets[0])?.id || null;
}

export function createDemoSnapshot(baseSnapshot) {
  const snap = cloneSnapshot(baseSnapshot);
  snap.isDemo = true;
  snap.demoHistory = [];
  const sets = snap.sets || [];
  const players = snap.players || [];
  const firstSetId = findFirstAuctionSetId(sets, players);
  if (!snap.state) {
    snap.state = { status: 'setup', current_set_id: firstSetId, timer_seconds: 60 };
  } else {
    const curSet = sets.find((s) => s.id === snap.state.current_set_id);
    if (!curSet || String(curSet.name || '').trim().toLowerCase() === 'retained') {
      snap.state.current_set_id = firstSetId;
    }
    if (!snap.state.timer_seconds) {
      snap.state.timer_seconds = 60;
    }
  }
  return snap;
}

export async function runDemoAction(prevSnap, url, body = {}) {
  if (!prevSnap) {
    throw new Error('Demo state is still loading.');
  }

  if (url === '/api/seasons/switch' && body.seasonId) {
    const wsId = prevSnap.activeWorkspace?.id || 'default';
    const res = await fetch(`/api/state?workspace=${encodeURIComponent(wsId)}&seasonId=${encodeURIComponent(body.seasonId)}`);
    if (!res.ok) throw new Error('Failed to load season for demo');
    const seasonSnap = await res.json();
    const next = createDemoSnapshot(seasonSnap);
    return { ok: true, event: 'SEASON_SWITCHED', snapshot: next };
  }

  const snap = cloneSnapshot(prevSnap);
  snap.isDemo = true;
  if (!Array.isArray(snap.demoHistory)) snap.demoHistory = [];
  const state = snap.state;
  const sets = snap.sets || [];
  const players = snap.players || [];
  const teams = snap.teams || [];

  if (url === '/api/auction/start') {
    state.status = 'live';
    const curSet = sets.find((s) => s.id === state.current_set_id);
    if (!curSet || String(curSet.name || '').trim().toLowerCase() === 'retained') {
      state.current_set_id = findFirstAuctionSetId(sets, players);
    }
    return { ok: true, event: 'AUCTION_STARTED', snapshot: snap };
  }

  if (url === '/api/auction/draw') {
    const available = players.filter(
      (p) => p.set_id === state.current_set_id && p.status === 'available'
    );
    if (available.length === 0) {
      throw new Error('No remaining players in this set.');
    }
    const picked = available[Math.floor(Math.random() * available.length)];
    const timerSec = Number(state.timer_seconds || 60);
    state.current_player_id = picked.id;
    state.current_bid = Number(picked.base_price || 30);
    state.highest_bidder_team_id = null;
    state.pending_bids = [];
    state.bid_deadline = new Date(Date.now() + timerSec * 1000).toISOString();
    return { ok: true, event: 'PLAYER_DRAWN', payload: { player: picked }, snapshot: snap };
  }

  if (url === '/api/auction/draw-player') {
    const picked = players.find((p) => p.id === body.playerId);
    if (!picked) throw new Error('Player not found.');
    if (picked.set_id) state.current_set_id = picked.set_id;
    const timerSec = Number(state.timer_seconds || 60);
    state.current_player_id = picked.id;
    state.current_bid = Number(picked.base_price || 30);
    state.highest_bidder_team_id = null;
    state.pending_bids = [];
    state.bid_deadline = new Date(Date.now() + timerSec * 1000).toISOString();
    return { ok: true, event: 'PLAYER_DRAWN', payload: { player: picked }, snapshot: snap };
  }

  if (url === '/api/auction/bid/confirm' || url === '/api/auction/bid/submit') {
    const player = players.find((p) => p.id === state.current_player_id);
    if (!player) throw new Error('No active player on the block.');

    const targetTeamId =
      body.teamId ||
      (Array.isArray(state.pending_bids) && state.pending_bids[0]?.teamId) ||
      null;
    const team = teams.find((t) => t.id === targetTeamId);
    if (!team) throw new Error('Select a valid team to place a bid.');

    if (state.highest_bidder_team_id === team.id) {
      throw new Error(`${team.short_code} already holds the highest bid.`);
    }
    if (Number(team.remaining_slots || 0) <= 0) {
      throw new Error(`${team.short_code} has no open squad slots left.`);
    }
    const isForeign =
      player.is_foreign ||
      (player.stats?.Country && !String(player.stats.Country).toLowerCase().includes('india'));
    if (isForeign && Number(team.remaining_foreign_slots || 0) <= 0) {
      throw new Error(`${team.short_code} has no overseas slots left.`);
    }

    const baseBid = Number(player.base_price || 30);
    const nextBid = state.highest_bidder_team_id
      ? Number(state.current_bid || baseBid) + getDemoBidIncrement(state.current_bid || baseBid)
      : baseBid;
    const finalBid = body.amount ? Math.max(nextBid, Number(body.amount)) : nextBid;

    if (Number(team.remaining_purse || 0) < finalBid) {
      throw new Error(`${team.short_code} does not have enough purse for this bid.`);
    }

    const timerSec = Number(state.timer_seconds || 60);
    state.current_bid = finalBid;
    state.highest_bidder_team_id = team.id;
    state.pending_bids = [];
    state.bid_deadline = new Date(Date.now() + timerSec * 1000).toISOString();
    return {
      ok: true,
      event: 'BID_CONFIRMED',
      payload: { teamShortCode: team.short_code, amount: finalBid },
      snapshot: snap,
    };
  }

  if (url === '/api/auction/bid/clear-pending') {
    state.pending_bids = [];
    return { ok: true, snapshot: snap };
  }

  if (url === '/api/auction/finalize') {
    const player = players.find((p) => p.id === state.current_player_id);
    if (!player) throw new Error('No active player to finalize.');

    const wasUnsold = player.status === 'unsold';
    const winner = teams.find((t) => t.id === state.highest_bidder_team_id);
    const prevStatus = player.status;

    if (winner) {
      const price = Number(state.current_bid || player.base_price || 30);
      const isForeign =
        player.is_foreign ||
        (player.stats?.Country && !String(player.stats.Country).toLowerCase().includes('india'));

      snap.demoHistory.push({
        playerId: player.id,
        prevStatus,
        teamId: winner.id,
        price,
        isForeign: Boolean(isForeign),
      });

      player.status = 'sold';
      player.sold_to_team_id = winner.id;
      player.sold_price = price;
      winner.remaining_purse = Math.max(0, Number(winner.remaining_purse || 0) - price);
      winner.remaining_slots = Math.max(0, Number(winner.remaining_slots || 0) - 1);
      if (isForeign) {
        winner.remaining_foreign_slots = Math.max(0, Number(winner.remaining_foreign_slots || 0) - 1);
      }

      state.current_player_id = null;
      state.current_bid = 0;
      state.highest_bidder_team_id = null;
      state.pending_bids = [];
      state.bid_deadline = null;

      return {
        ok: true,
        event: 'PLAYER_SOLD',
        payload: {
          teamId: winner.id,
          teamName: winner.name,
          playerName: player.name,
          finalPrice: price,
          remainingPurse: winner.remaining_purse,
          remainingSlots: winner.remaining_slots,
          remainingForeignSlots: winner.remaining_foreign_slots,
          totalSlots: winner.total_slots,
          fromUnsoldList: wasUnsold,
        },
        snapshot: snap,
      };
    }

    snap.demoHistory.push({
      playerId: player.id,
      prevStatus,
      teamId: null,
      price: 0,
      isForeign: false,
    });

    player.status = 'unsold';
    state.current_player_id = null;
    state.current_bid = 0;
    state.highest_bidder_team_id = null;
    state.pending_bids = [];
    state.bid_deadline = null;

    return {
      ok: true,
      event: 'PLAYER_UNSOLD',
      payload: {
        playerName: player.name,
        movedToUnsoldSet: false,
      },
      snapshot: snap,
    };
  }

  if (url === '/api/auction/undo') {
    const last = snap.demoHistory.pop();
    if (!last) throw new Error('Nothing to undo in this demo session.');

    const player = players.find((p) => p.id === last.playerId);
    if (player) {
      player.status = last.prevStatus || 'available';
      player.sold_to_team_id = null;
      player.sold_price = null;
    }
    if (last.teamId) {
      const team = teams.find((t) => t.id === last.teamId);
      if (team) {
        team.remaining_purse = Number(team.remaining_purse || 0) + Number(last.price || 0);
        team.remaining_slots = Number(team.remaining_slots || 0) + 1;
        if (last.isForeign) {
          team.remaining_foreign_slots = Number(team.remaining_foreign_slots || 0) + 1;
        }
      }
    }
    return { ok: true, snapshot: snap };
  }

  if (url === '/api/auction/advance-set') {
    const currentSet = sets.find((s) => s.id === state.current_set_id);
    if (currentSet) {
      currentSet.status = body.skip ? 'skipped' : 'completed';
    }
    const nextSet = sets.find(
      (s) =>
        s.id !== state.current_set_id &&
        String(s.name || '').trim().toLowerCase() !== 'retained' &&
        s.status !== 'completed' &&
        s.status !== 'skipped'
    );
    state.current_player_id = null;
    state.current_bid = 0;
    state.highest_bidder_team_id = null;
    state.pending_bids = [];
    state.bid_deadline = null;
    if (nextSet) {
      state.current_set_id = nextSet.id;
    } else {
      state.status = 'completed';
    }
    return { ok: true, event: 'SET_ADVANCED', snapshot: snap };
  }

  if (url === '/api/auction/switch-set') {
    state.current_set_id = body.setId;
    state.current_player_id = null;
    state.current_bid = 0;
    state.highest_bidder_team_id = null;
    state.pending_bids = [];
    state.bid_deadline = null;
    return { ok: true, snapshot: snap };
  }

  if (url === '/api/auction/timer') {
    const sec = Math.max(5, Number(body.seconds || 60));
    state.timer_seconds = sec;
    state.bid_deadline = state.current_player_id
      ? new Date(Date.now() + sec * 1000).toISOString()
      : null;
    return { ok: true, snapshot: snap };
  }

  if (url === '/api/auction/retention') {
    const player = players.find((p) => p.id === body.playerId);
    if (!player) throw new Error('Player not found.');
    if (body.action === 'release' && player.sold_to_team_id) {
      const team = teams.find((t) => t.id === player.sold_to_team_id);
      const refund = Number(player.sold_price || player.base_price || 0);
      const isForeign =
        player.is_foreign ||
        (player.stats?.Country && !String(player.stats.Country).toLowerCase().includes('india'));
      if (team) {
        team.remaining_purse = Number(team.remaining_purse || 0) + refund;
        team.remaining_slots = Number(team.remaining_slots || 0) + 1;
        if (isForeign) {
          team.remaining_foreign_slots = Number(team.remaining_foreign_slots || 0) + 1;
        }
      }
      player.status = 'available';
      player.sold_to_team_id = null;
      player.sold_price = null;
      if (body.newBasePrice) {
        player.base_price = Number(body.newBasePrice);
      }
      return { ok: true, snapshot: snap };
    }
    return { ok: true, snapshot: snap };
  }

  throw new Error('This admin action is disabled in LinkedIn Demo Mode.');
}
