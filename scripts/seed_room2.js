const { db, initDb } = require('../server/db');
const engine = require('../server/auctionEngine');

async function run() {
  await initDb();
  const existing = await db.get("SELECT id, name, admin_pin FROM workspaces WHERE id = 'room-2'");
  if (existing) {
    console.log('Room 2 already exists:', existing);
  } else {
    const created = await engine.createWorkspace({
      id: 'room-2',
      name: 'Room 2 (Fresh)',
      adminPin: '8986',
      spectatorPin: '6666',
      teamPinStart: 2001,
      sourceWorkspaceId: 'default',
    });
    console.log('Created Room 2:', created);
  }

  const rooms = await engine.listWorkspaces();
  console.log('Available rooms:', rooms.map((r) => `${r.id}: ${r.name}`).join(' | '));
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed Room 2 failed:', err);
  process.exit(1);
});
