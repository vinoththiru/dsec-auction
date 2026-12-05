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

const crypto = require('node:crypto');
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const voicePeers = new Map(); // peerId -> { ws, info }

function broadcast(event, payload, snapshot) {
  const message = JSON.stringify({ event, payload, snapshot });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
}

function broadcastVoicePeers() {
  const peers = Array.from(voicePeers.values()).map((p) => p.info);
  const message = JSON.stringify({ event: 'VOICE_PEERS', payload: { peers } });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
}

wss.on('connection', async (ws) => {
  const peerId = crypto.randomUUID();
  ws.peerId = peerId;

  try {
    const snapshot = await engine.getFullSnapshot();
    const peers = Array.from(voicePeers.values()).map((p) => p.info);
    ws.send(JSON.stringify({ event: 'SNAPSHOT', payload: { peerId, peers }, snapshot }));
  } catch (err) {
    console.error('WS snapshot error:', err);
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'VOICE_JOIN') {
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
    } catch {
      // ignore malformed ws frames
    }
  });

  ws.on('close', () => {
    if (voicePeers.delete(peerId)) {
      broadcastVoicePeers();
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

app.get('/api/state', async (_req, res) => {
  try {
    res.json(await engine.getFullSnapshot());
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to read state' });
  }
});

app.post('/api/auth/verify', async (req, res) => {
  try {
    const { role, teamId, pin } = req.body || {};
    const snapshot = await engine.getFullSnapshot();
    if (role === 'auctioneer') {
      if (String(pin) === String(snapshot.state.admin_pin)) {
        return res.json({ ok: true, role: 'auctioneer' });
      }
      return res.status(401).json({ error: 'Invalid Auctioneer PIN (default: 1234)' });
    }
    if (role === 'team') {
      const team = snapshot.teams.find((t) => t.id === teamId);
      if (!team) return res.status(404).json({ error: 'Team not found' });
      if (String(pin) === String(team.access_pin)) {
        return res.json({ ok: true, role: 'team', teamId: team.id });
      }
      return res.status(401).json({ error: 'Invalid Team PIN' });
    }
    if (role === 'spectator') {
      return res.json({ ok: true, role: 'spectator' });
    }
    return res.status(400).json({ error: 'Invalid role' });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Auth error' });
  }
});

app.post('/api/setup/import', async (req, res) => {
  try {
    const snapshot = await engine.importSetup(req.body);
    broadcast('SETUP_IMPORTED', {}, snapshot);
    res.json({ event: 'SETUP_IMPORTED', snapshot });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to import setup' });
  }
});

app.post('/api/auction/start', (_req, res) => {
  handleAction(res, () => engine.startAuction());
});

app.post('/api/auction/draw', (_req, res) => {
  handleAction(res, () => engine.drawNextPlayer());
});

app.post('/api/auction/advance-set', (req, res) => {
  const skip = Boolean(req.body && req.body.skip);
  handleAction(res, () => engine.advanceSet({ skip }));
});

app.post('/api/auction/switch-set', (req, res) => {
  const { setId } = req.body || {};
  handleAction(res, () => engine.switchToSet(setId));
});

app.post('/api/auction/bid/submit', (req, res) => {
  const { teamId } = req.body || {};
  handleAction(res, () => engine.submitTeamBid(teamId));
});

app.post('/api/auction/bid/confirm', (req, res) => {
  const { teamId, amount } = req.body || {};
  handleAction(res, () => engine.confirmBid({ teamId, amount }));
});

app.post('/api/auction/bid/clear-pending', (_req, res) => {
  handleAction(res, () => engine.clearPendingBid());
});

app.post('/api/auction/finalize', (_req, res) => {
  handleAction(res, () => engine.finalizePlayerSale());
});

app.post('/api/auction/reset', (_req, res) => {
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
initDb()
  .then(() => {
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
