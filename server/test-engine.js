const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const testDbPath = path.join(__dirname, '..', 'data', 'test-auction.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.DSEC_DB_PATH = testDbPath;
delete process.env.DATABASE_URL;

const { initDb } = require('./db');
const engine = require('./auctionEngine');

(async () => {
  await initDb();

  // 1. Import setup
  const setup = await engine.importSetup({
    bidIncrement: 25,
    teams: [
      { name: 'Chennai Chargers', shortCode: 'CC', totalPurse: 500, totalSlots: 2, foreignSlots: 1, accessPin: '1111' },
      { name: 'Mumbai Mavericks', shortCode: 'MM', totalPurse: 400, totalSlots: 2, foreignSlots: 0, accessPin: '2222' },
    ],
    players: [
      { name: 'Player A', set: 'Elite Set', role: 'Batsman', basePrice: 100, nationality: 'Overseas' },
      { name: 'Player B', set: 'Set 2', role: 'Bowler', basePrice: 50, nationality: 'Indian' },
    ],
  });

  assert.equal(setup.sets.length, 2);
  assert.equal(setup.teams.length, 2);
  assert.equal(setup.players.length, 2);

  // 2. Start auction -> activates Elite Set, then draw random player -> Player A (overseas)
  const started = await engine.startAuction();
  assert.equal(started.snapshot.state.status, 'live');
  assert.equal(started.snapshot.state.current_player_id, null);

  const drawn = await engine.drawNextPlayer();
  const activePlayer = drawn.snapshot.players.find((p) => p.id === drawn.snapshot.state.current_player_id);
  assert.equal(activePlayer.name, 'Player A');

  const cc = drawn.snapshot.teams.find((t) => t.short_code === 'CC');
  const mm = drawn.snapshot.teams.find((t) => t.short_code === 'MM');

  // 3. Mumbai Mavericks has 0 foreign slots -> must be blocked from bidding on Player A
  await assert.rejects(() => engine.submitTeamBid(mm.id), /0 foreign slots remaining/);

  // 4. Simultaneous bid protection: stale expectedAmount must be rejected
  await assert.rejects(
    () => engine.submitTeamBid(cc.id, 999),
    /Bid already updated/
  );

  // Chennai Chargers submits bid at expectedAmount=100 -> updates live rate
  const bidRes = await engine.submitTeamBid(cc.id, 100);
  assert.equal(bidRes.event, 'BID_CONFIRMED');
  assert.equal(bidRes.payload.state.highest_bidder_team_id, cc.id);
  assert.equal(bidRes.payload.state.current_bid, 100);

  // Undo that bid -> restores current_bid to null, then re-bid 100
  const undoneBid = await engine.undoLastAction();
  assert.equal(undoneBid.snapshot.state.current_bid, null);
  assert.equal(undoneBid.snapshot.state.highest_bidder_team_id, null);

  await engine.submitTeamBid(cc.id, 100);

  const sold = await engine.finalizePlayerSale();
  assert.equal(sold.event, 'PLAYER_SOLD');
  const ccAfter = sold.snapshot.teams.find((t) => t.id === cc.id);
  assert.equal(ccAfter.remaining_purse, 400);
  assert.equal(ccAfter.remaining_slots, 1);
  assert.equal(ccAfter.remaining_foreign_slots, 0);

  // Undo that SOLD -> refunds CC purse/slots/foreign_slots and puts Player A back on block
  const undoneSale = await engine.undoLastAction();
  const ccRefunded = undoneSale.snapshot.teams.find((t) => t.id === cc.id);
  assert.equal(ccRefunded.remaining_purse, 500);
  assert.equal(ccRefunded.remaining_slots, 2);
  assert.equal(ccRefunded.remaining_foreign_slots, 1);
  assert.equal(undoneSale.snapshot.state.current_player_id, activePlayer.id);

  // Re-finalize SOLD -> Elite Set completes and automatically advances to Set 2!
  const sold2 = await engine.finalizePlayerSale();
  assert.equal(sold2.event, 'PLAYER_SOLD');
  const eliteSet = sold2.snapshot.sets.find((s) => s.name === 'Elite Set');
  assert.equal(eliteSet.status, 'completed');
  const set2 = sold2.snapshot.sets.find((s) => s.name === 'Set 2');
  assert.equal(sold2.snapshot.state.current_set_id, set2.id);
  assert.equal(sold2.snapshot.state.current_player_id, null);

  // 5. Draw Player B in Set 2
  const drawnB = await engine.drawNextPlayer();
  const playerB = drawnB.snapshot.players.find((p) => p.id === drawnB.snapshot.state.current_player_id);
  assert.equal(playerB.name, 'Player B');

  // 6. Finalize Player B with no bids -> moves to 'Unsold Players' and automatically advances to 'Unsold Players'
  const unsold = await engine.finalizePlayerSale();
  assert.equal(unsold.event, 'PLAYER_UNSOLD');
  assert.equal(unsold.payload.movedToUnsoldSet, true);
  const unsoldSet = unsold.snapshot.sets.find((s) => s.name === 'Unsold Players');
  assert.ok(unsoldSet);
  assert.equal(unsold.snapshot.state.current_set_id, unsoldSet.id);

  // 7. Draw Player B again in 'Unsold Players'
  const drawnAgain = await engine.drawNextPlayer();
  assert.equal(
    drawnAgain.snapshot.players.find((p) => p.id === drawnAgain.snapshot.state.current_player_id).name,
    'Player B'
  );

  // 8. Finalize Player B with no bids in 'Unsold Players' -> permanently unsold and auction auto-completes!
  const finalUnsold = await engine.finalizePlayerSale();
  assert.equal(finalUnsold.event, 'PLAYER_UNSOLD');
  assert.equal(finalUnsold.payload.movedToUnsoldSet, false);
  assert.equal(finalUnsold.payload.auctionCompleted, true);
  assert.equal(finalUnsold.snapshot.players.find((p) => p.name === 'Player B').status, 'unsold');
  assert.equal(finalUnsold.snapshot.state.status, 'completed');

  // 9. Multi-season isolation: create a new season with custom teams, switch back, and verify
  const newSeason = await engine.createSeason({
    name: 'IPL 2016',
    year: 2016,
    teams: [
      { name: 'Gujarat Lions', shortCode: 'GL', totalPurse: 1000, totalSlots: 5, foreignSlots: 2 },
      { name: 'Rising Pune Supergiant', shortCode: 'RPS', totalPurse: 1000, totalSlots: 5, foreignSlots: 2 },
    ],
    players: [{ name: 'Test Legend', set: 'Marquee', role: 'Batsman', basePrice: 100, nationality: 'Indian' }],
  });
  assert.equal(newSeason.snapshot.activeSeason.name, 'IPL 2016');
  assert.equal(newSeason.snapshot.teams.length, 2);
  assert.ok(newSeason.snapshot.teams.some((t) => t.short_code === 'GL'));

  const switchedBack = await engine.switchSeason('season-ipl-2027');
  assert.equal(switchedBack.snapshot.activeSeason.name, 'IPL 2027');
  assert.equal(switchedBack.snapshot.state.status, 'completed');

  console.log('ALL AUCTION ENGINE TESTS PASSED');
})();
