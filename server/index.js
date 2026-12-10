const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');
const { WebSocketServer } = require('ws');
const { initDb, USE_PG } = require('./db');
const engine = require('./auctionEngine');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

function resolveWorkspace(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const auth = verifyToken(token);
  if (auth?.workspaceId) return auth.workspaceId;
  return String(req.headers['x-workspace-id'] || req.query?.workspace || req.body?.workspaceId || 'default');
}

app.use((req, _res, next) => {
  engine.runWithWorkspace(resolveWorkspace(req), next);
});

const crypto = require('node:crypto');
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const voicePeers = new Map(); // peerId -> { ws, info }
const teamSessions = new Map(); // teamId -> Map<clientId, { slot, ws, disconnectedAt }>

const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  crypto
    .createHash('sha256')
    .update(process.env.DATABASE_URL || 'dsec-auction-local-secret-v1')
    .digest('hex');

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 24 * 3600 * 1000 })).toString(
    'base64url'
  );
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const auth = verifyToken(token);
    if (!auth) {
      return res.status(401).json({ error: 'Authentication required. Please log in again.' });
    }
    if (!allowedRoles.includes(auth.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions.' });
    }
    req.auth = auth;
    next();
  };
}

function pruneTeamSessions(teamId) {
  const map = teamSessions.get(teamId);
  if (!map) return new Map();
  const now = Date.now();
  for (const [cid, entry] of map.entries()) {
    if (entry.disconnectedAt && now - entry.disconnectedAt > 12000) {
      map.delete(cid);
    }
  }
  return map;
}

function broadcast(event, payload, snapshot, explicitWs = null) {
  const wsId = explicitWs || engine.getWorkspaceId();
  const message = JSON.stringify({ event, payload, snapshot });
  for (const client of wss.clients) {
    if (client.readyState === 1 && (client.workspaceId || 'default') === wsId) {
      client.send(message);
    }
  }
}

function broadcastVoicePeers(explicitWs = null) {
  const wsId = explicitWs || engine.getWorkspaceId();
  const peers = Array.from(voicePeers.values())
    .filter((p) => (p.ws.workspaceId || 'default') === wsId)
    .map((p) => p.info);
  const message = JSON.stringify({ event: 'VOICE_PEERS', payload: { peers } });
  for (const client of wss.clients) {
    if (client.readyState === 1 && (client.workspaceId || 'default') === wsId) {
      client.send(message);
    }
  }
}

wss.on('connection', async (ws, req) => {
  const peerId = crypto.randomUUID();
  ws.peerId = peerId;
  try {
    const u = new URL(req.url || '/ws', 'http://localhost');
    ws.workspaceId = u.searchParams.get('workspace') || 'default';
  } catch {
    ws.workspaceId = 'default';
  }

  try {
    await engine.runWithWorkspace(ws.workspaceId, async () => {
      const snapshot = await engine.getFullSnapshot();
      const chatMessages = await engine.getRecentChatMessages();
      const peers = Array.from(voicePeers.values())
        .filter((p) => (p.ws.workspaceId || 'default') === ws.workspaceId)
        .map((p) => p.info);
      ws.send(
        JSON.stringify({
          event: 'SNAPSHOT',
          payload: { peerId, peers, chatMessages },
          snapshot,
        })
      );
    });
  } catch (err) {
    console.error('WS snapshot error:', err);
  }

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'SET_WORKSPACE' && msg.workspaceId) {
        ws.workspaceId = String(msg.workspaceId);
        await engine.runWithWorkspace(ws.workspaceId, async () => {
          const snapshot = await engine.getFullSnapshot();
          const chatMessages = await engine.getRecentChatMessages();
          const peers = Array.from(voicePeers.values())
            .filter((p) => (p.ws.workspaceId || 'default') === ws.workspaceId)
            .map((p) => p.info);
          ws.send(
            JSON.stringify({
              event: 'SNAPSHOT',
              payload: { peerId, peers, chatMessages },
              snapshot,
            })
          );
        });
        return;
      }
      await engine.runWithWorkspace(ws.workspaceId, async () => {
        if (msg.type === 'SESSION_REGISTER' && msg.clientId && msg.teamId) {
        ws.clientId = msg.clientId;
        ws.teamId = msg.teamId;
        const map = pruneTeamSessions(msg.teamId);
        const existing = map.get(msg.clientId);
        if (existing) {
          existing.ws = ws;
          existing.disconnectedAt = null;
        } else {
          const usedSlots = new Set(Array.from(map.values()).map((v) => v.slot));
          const freeSlot = !usedSlots.has(1) ? 1 : !usedSlots.has(2) ? 2 : null;
          if (freeSlot) {
            map.set(msg.clientId, { slot: freeSlot, ws, disconnectedAt: null });
            teamSessions.set(msg.teamId, map);
          }
        }
      } else if (msg.type === 'CHAT_SEND') {
        const text = String(msg.text || '').trim().slice(0, 300);
        if (!text) return;
        const chatMsg = await engine.saveChatMessage({
          senderLabel: msg.senderLabel,
          senderRole: msg.senderRole,
          senderColor: msg.senderColor,
          text,
        });
        broadcast('CHAT_MESSAGE', chatMsg);
      } else if (msg.type === 'VOICE_JOIN') {
        const canSpeak = msg.role === 'auctioneer' || msg.role === 'team';
        voicePeers.set(peerId, {
          ws,
          info: {
            peerId,
            role: msg.role,
            teamId: msg.teamId || null,
            label: msg.label || 'Participant',
            shortCode: msg.shortCode || null,
            color: msg.color || '#334155',
            canSpeak,
            muted: canSpeak ? Boolean(msg.muted) : true,
          },
        });
        broadcastVoicePeers();
      } else if (msg.type === 'VOICE_MUTE') {
        const entry = voicePeers.get(peerId);
        if (entry && entry.info.canSpeak) {
          entry.info.muted = Boolean(msg.muted);
          broadcastVoicePeers();
        }
      } else if (msg.type === 'VOICE_LEAVE') {
        if (voicePeers.delete(peerId)) {
          broadcastVoicePeers();
        }
      } else if (msg.type === 'VOICE_SIGNAL' && msg.to) {
        const target = voicePeers.get(msg.to);
        if (target && target.ws.readyState === 1) {
          target.ws.send(
            JSON.stringify({
              event: 'VOICE_SIGNAL',
              payload: { from: peerId, data: msg.data },
            })
          );
        }
      }
      });
    } catch {
      // ignore malformed ws frames
    }
  });

  ws.on('close', () => {
    if (voicePeers.delete(peerId)) {
      broadcastVoicePeers(ws.workspaceId);
    }
    if (ws.teamId && ws.clientId) {
      const map = teamSessions.get(ws.teamId);
      const entry = map?.get(ws.clientId);
      if (entry && entry.ws === ws) {
        entry.ws = null;
        entry.disconnectedAt = Date.now();
      }
    }
  });
});

async function handleAction(res, fn) {
  try {
    const result = await fn();
    broadcast(result.event, result.payload, result.snapshot);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Operation failed' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: USE_PG ? 'postgresql' : 'sqlite' });
});

app.get('/api/state', async (req, res) => {
  try {
    const seasonId = req.query.seasonId || null;
    res.json(await engine.getFullSnapshot(undefined, seasonId));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to read state' });
  }
});

app.post('/api/auth/verify', async (req, res) => {
  try {
    const { role, teamId, pin, clientId, seasonId, workspaceId: bodyWs } = req.body || {};
    const wsId = bodyWs || engine.getWorkspaceId();
    const snapshot = await engine.getFullSnapshot(undefined, seasonId || null, wsId);
    const currentActive = snapshot.seasons.find((s) => s.is_active) || snapshot.activeSeason;

    if (role === 'auctioneer') {
      if (String(pin) === String(snapshot.state.admin_pin)) {
        if (seasonId && currentActive && seasonId !== currentActive.id) {
          const switched = await engine.switchSeason(seasonId, wsId);
          const chatMessages = await engine.getRecentChatMessages();
          broadcast(switched.event, { ...switched.payload, chatMessages }, switched.snapshot, wsId);
        }
        const token = signToken({ role: 'auctioneer', workspaceId: wsId });
        return res.json({ ok: true, role: 'auctioneer', workspaceId: wsId, token });
      }
      return res.status(401).json({ error: 'Invalid Auctioneer PIN' });
    }

    if (seasonId && currentActive && seasonId !== currentActive.id) {
      return res.status(400).json({
        error: `${snapshot.activeSeason?.name || 'Selected season'} is not active right now. Ask the Auctioneer to switch to it.`,
      });
    }
    if (role === 'team') {
      const team = snapshot.teams.find((t) => t.id === teamId);
      if (!team) return res.status(404).json({ error: 'Team not found' });
      if (String(pin) !== String(team.access_pin)) {
        return res.status(401).json({ error: 'Invalid Team PIN' });
      }
      const cid = String(clientId || crypto.randomUUID());
      const map = pruneTeamSessions(team.id);
      let slot = map.get(cid)?.slot;
      if (!slot) {
        const used = new Set(Array.from(map.values()).map((v) => v.slot));
        if (!used.has(1)) slot = 1;
        else if (!used.has(2)) slot = 2;
        else {
          return res.status(403).json({
            error: `Maximum 2 members already joined for ${team.name}.`,
          });
        }
        map.set(cid, { slot, ws: null, disconnectedAt: null });
        teamSessions.set(team.id, map);
      }
      const token = signToken({ role: 'team', teamId: team.id, memberSlot: slot, clientId: cid, workspaceId: wsId });
      return res.json({ ok: true, role: 'team', teamId: team.id, memberSlot: slot, workspaceId: wsId, token });
    }
    if (role === 'spectator') {
      if (String(pin) === String(snapshot.state.spectator_pin || '5555')) {
        const token = signToken({ role: 'spectator', workspaceId: wsId });
        return res.json({ ok: true, role: 'spectator', workspaceId: wsId, token });
      }
      return res.status(401).json({ error: 'Invalid Spectator PIN' });
    }
    return res.status(400).json({ error: 'Invalid role' });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Auth error' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const { teamId, clientId } = req.body || {};
  if (teamId && clientId) {
    teamSessions.get(teamId)?.delete(clientId);
  }
  res.json({ ok: true });
});

app.get('/api/workspaces', async (_req, res) => {
  try {
    res.json({ workspaces: await engine.listWorkspaces() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to list rooms' });
  }
});

app.post('/api/workspaces/create', requireRole('auctioneer'), async (req, res) => {
  try {
    const created = await engine.createWorkspace(req.body || {});
    res.json({ ok: true, workspace: created });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to create room' });
  }
});

app.get('/api/seasons', async (_req, res) => {
  try {
    res.json({ seasons: await engine.listSeasons() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to list seasons' });
  }
});

app.post('/api/seasons/create', requireRole('auctioneer'), async (req, res) => {
  try {
    const result = await engine.createSeason(req.body);
    const chatMessages = await engine.getRecentChatMessages();
    broadcast(result.event, { ...result.payload, chatMessages }, result.snapshot);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to create season' });
  }
});

app.post('/api/seasons/switch', requireRole('auctioneer'), async (req, res) => {
  try {
    const { seasonId } = req.body || {};
    const result = await engine.switchSeason(seasonId);
    const chatMessages = await engine.getRecentChatMessages();
    broadcast(result.event, { ...result.payload, chatMessages }, result.snapshot);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to switch season' });
  }
});

app.post('/api/seasons/delete', requireRole('auctioneer'), (req, res) => {
  const { seasonId } = req.body || {};
  handleAction(res, () => engine.deleteSeason(seasonId));
});

app.post('/api/seasons/rollover', requireRole('auctioneer'), async (req, res) => {
  try {
    const result = await engine.rolloverSeason(req.body || {});
    const chatMessages = await engine.getRecentChatMessages();
    broadcast(result.event, { ...result.payload, chatMessages }, result.snapshot);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to roll over season' });
  }
});

app.post('/api/auction/trade', requireRole('auctioneer'), (req, res) => {
  handleAction(res, () => engine.tradePlayer(req.body || {}));
});

app.post('/api/auction/trade/revoke', requireRole('auctioneer'), (req, res) => {
  handleAction(res, () => engine.revokeTrade(req.body || {}));
});

app.post('/api/auction/retention', requireRole('auctioneer'), (req, res) => {
  handleAction(res, () => engine.toggleRetention(req.body || {}));
});

app.post('/api/auction/release/revoke', requireRole('auctioneer'), (req, res) => {
  handleAction(res, () => engine.revokeRelease(req.body || {}));
});

app.post('/api/setup/import', requireRole('auctioneer'), async (req, res) => {
  try {
    const snapshot = await engine.importSetup(req.body);
    broadcast('SETUP_IMPORTED', {}, snapshot);
    res.json({ event: 'SETUP_IMPORTED', snapshot });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to import setup' });
  }
});

app.post('/api/auction/start', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.startAuction());
});

app.post('/api/auction/draw', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.drawNextPlayer());
});

app.post('/api/auction/draw-player', requireRole('auctioneer'), (req, res) => {
  const { playerId } = req.body || {};
  handleAction(res, () => engine.drawSpecificPlayer(playerId));
});

app.post('/api/auction/advance-set', requireRole('auctioneer'), (req, res) => {
  const skip = Boolean(req.body && req.body.skip);
  handleAction(res, () => engine.advanceSet({ skip }));
});

app.post('/api/auction/switch-set', requireRole('auctioneer'), (req, res) => {
  const { setId } = req.body || {};
  handleAction(res, () => engine.switchToSet(setId));
});

app.get('/api/watchlist', requireRole('team'), async (req, res) => {
  try {
    const items = await engine.getTeamWatchlist(req.auth.teamId);
    res.json({ items });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to load watchlist' });
  }
});

app.post('/api/watchlist/save', requireRole('team'), async (req, res) => {
  try {
    const { playerId, autoStartBid, maxAutoBid } = req.body || {};
    const items = await engine.upsertWatchlistItem({
      teamId: req.auth.teamId,
      playerId,
      autoStartBid: Boolean(autoStartBid),
      maxAutoBid,
    });
    res.json({ ok: true, items });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to save watchlist item' });
  }
});

app.post('/api/watchlist/remove', requireRole('team'), async (req, res) => {
  try {
    const { playerId } = req.body || {};
    const items = await engine.removeWatchlistItem({
      teamId: req.auth.teamId,
      playerId,
    });
    res.json({ ok: true, items });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to remove watchlist item' });
  }
});

app.post('/api/auction/bid/submit', requireRole('team'), (req, res) => {
  const { teamId, expectedAmount } = req.body || {};
  if (req.auth.teamId !== teamId) {
    return res.status(403).json({ error: 'Cannot bid on behalf of another team.' });
  }
  handleAction(res, () => engine.submitTeamBid(teamId, expectedAmount));
});

app.post('/api/auction/bid/confirm', requireRole('auctioneer'), (req, res) => {
  const { teamId, amount, expectedAmount } = req.body || {};
  handleAction(res, () => engine.confirmBid({ teamId, amount, expectedAmount }));
});

app.post('/api/auction/bid/clear-pending', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.clearPendingBid());
});

app.post('/api/auction/finalize', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.finalizePlayerSale());
});

app.post('/api/auction/undo', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.undoLastAction());
});

app.post('/api/auction/timer', requireRole('auctioneer'), (req, res) => {
  const { seconds } = req.body || {};
  handleAction(res, () => engine.setTimerSeconds(seconds));
});

app.post('/api/auction/reset', requireRole('auctioneer'), (_req, res) => {
  handleAction(res, () => engine.resetAuction());
});

// Serve built frontend in production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
let autoUnsoldRunning = false;

initDb()
  .then(() => {
    setInterval(async () => {
      if (autoUnsoldRunning) return;
      autoUnsoldRunning = true;
      try {
        const allWs = await engine.listWorkspaces();
        for (const wsItem of allWs) {
          const result = await engine.runWithWorkspace(wsItem.id, () => engine.checkAutoUnsold());
          if (result) {
            broadcast(result.event, result.payload, result.snapshot, wsItem.id);
          }
        }
      } catch {
        // ignore transient timer check errors
      } finally {
        autoUnsoldRunning = false;
      }
    }, 1000);

    server.listen(PORT, () => {
      console.log(
        `DSEC Auction server listening on http://localhost:${PORT} (${USE_PG ? 'PostgreSQL' : 'SQLite'})`
      );
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
