import * as XLSX from 'xlsx';
import { toCrores } from './formatPrice';

function normalizeKey(key) {
  return String(key || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function mapRow(row) {
  const mapped = {};
  for (const [k, v] of Object.entries(row)) {
    mapped[normalizeKey(k)] = v;
  }
  return mapped;
}

export async function parsePlayersFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  const players = [];
  const errors = [];

  rawRows.forEach((raw, idx) => {
    const r = mapRow(raw);
    const rowNum = idx + 2;
    const name = String(r.playername || r.name || '').trim();
    const set = String(r.set || r.category || r.setcategory || 'Set 1').trim();
    const role = String(r.role || 'Batsman').trim();
    const basePrice = Number(r.baseprice || r.base || 0);
    const nationality = String(r.nationality || r.country || 'Indian').trim();
    const photoUrl = String(r.photo || r.photourl || r.image || '').trim();

    if (!name) {
      errors.push(`Row ${rowNum}: Missing Player Name`);
      return;
    }
    if (Number.isNaN(basePrice) || basePrice <= 0) {
      errors.push(`Row ${rowNum} (${name}): Invalid Base Price`);
      return;
    }

    const stats = {};
    if (r.matches) stats.Matches = r.matches;
    if (r.runs) stats.Runs = r.runs;
    if (r.wickets) stats.Wickets = r.wickets;
    if (r.strikerate) stats['Strike Rate'] = r.strikerate;

    players.push({
      name,
      set,
      role,
      basePrice,
      nationality,
      photoUrl: photoUrl || null,
      stats: Object.keys(stats).length > 0 ? stats : null,
    });
  });

  return { players, errors };
}

export async function parseTeamsFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  const teams = [];
  const errors = [];

  rawRows.forEach((raw, idx) => {
    const r = mapRow(raw);
    const rowNum = idx + 2;
    const name = String(r.teamname || r.name || '').trim();
    const totalPurse = Number(r.totalpurse || r.purse || r.budget || r.totalbudget || 0);
    const totalSlots = Number(r.totalslots || r.slots || r.totalplayerslots || 0);
    const foreignSlots = Number(
      r.foreignslots ?? r.foreignplayerslots ?? r.overseasslots ?? r.foreignlimit ?? 0
    );
    const logoUrl = String(r.teamlogo || r.logo || r.logourl || '').trim();
    const shortCode = String(r.shortcode || r.code || '').trim();
    const primaryColor = String(r.primarycolor || r.color || '').trim();
    const secondaryColor = String(r.secondarycolor || '').trim();
    const accessPin = String(r.pin || r.accesspin || '').trim();

    if (!name) {
      errors.push(`Row ${rowNum}: Missing Team Name`);
      return;
    }
    if (Number.isNaN(totalPurse) || totalPurse <= 0) {
      errors.push(`Row ${rowNum} (${name}): Invalid Total Purse`);
      return;
    }
    if (Number.isNaN(totalSlots) || totalSlots <= 0) {
      errors.push(`Row ${rowNum} (${name}): Invalid Total Slots`);
      return;
    }
    if (Number.isNaN(foreignSlots) || foreignSlots < 0) {
      errors.push(`Row ${rowNum} (${name}): Invalid Foreign Slots`);
      return;
    }

    teams.push({
      name,
      shortCode: shortCode || undefined,
      primaryColor: primaryColor || undefined,
      secondaryColor: secondaryColor || undefined,
      logoUrl: logoUrl || null,
      totalPurse,
      totalSlots,
      foreignSlots,
      accessPin: accessPin || undefined,
    });
  });

  return { teams, errors };
}

export function downloadSamplePlayersCsv() {
  const rows = [
    ['Player Name', 'Set', 'Role', 'Base Price', 'Nationality', 'Photo', 'Matches', 'Runs', 'Wickets'],
    ['Arjun Mehta', 'Elite Set', 'Batsman', 200, 'Indian', '', 84, 2890, 4],
    ['Liam Vance', 'Elite Set', 'All-rounder', 200, 'Overseas', '', 62, 1450, 58],
    ['Rohan Kulkarni', 'Elite Set', 'Bowler', 150, 'Indian', '', 71, 210, 96],
    ['Marcus Sterling', 'Set 2', 'WK', 100, 'Overseas', '', 49, 1320, 0],
    ['Vikram Nair', 'Set 2', 'All-rounder', 100, 'Indian', '', 53, 980, 41],
    ['Kabir Sharma', 'Set 3', 'Bowler', 50, 'Indian', '', 28, 85, 34],
    ['Ethan Brooks', 'Set 3', 'Batsman', 75, 'Overseas', '', 33, 910, 2],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Players');
  XLSX.writeFile(wb, 'dsec-sample-players.xlsx');
}

export function downloadSampleTeamsCsv() {
  const rows = [
    ['Team Name', 'Short Code', 'Total Purse', 'Total Slots', 'Foreign Slots', 'Primary Color', 'Secondary Color', 'Access PIN', 'Team Logo'],
    ['Deccan Falcons', 'DF', 2000, 8, 3, '#1d4ed8', '#fbbf24', '1001', ''],
    ['Royal Mavericks', 'RM', 2000, 8, 3, '#b91c1c', '#fde047', '1002', ''],
    ['Coastal Titans', 'CT', 2000, 8, 3, '#0f766e', '#f97316', '1003', ''],
    ['Northern Knights', 'NK', 2000, 8, 3, '#7e22ce', '#facc15', '1004', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Teams');
  XLSX.writeFile(wb, 'dsec-sample-teams.xlsx');
}

export function exportFinalAuctionWorkbook(snapshot) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Team Summary
  const summaryRows = snapshot.teams.map((t) => ({
    'Team Name': t.name,
    'Short Code': t.short_code,
    'Total Purse (Cr)': Number(toCrores(t.total_purse)),
    'Purse Utilized (Cr)': Number(toCrores(t.total_purse - t.remaining_purse)),
    'Purse Remaining (Cr)': Number(toCrores(t.remaining_purse)),
    'Total Slots': t.total_slots,
    'Slots Filled': t.total_slots - t.remaining_slots,
    'Slots Remaining': t.remaining_slots,
    'Foreign Slot Limit': t.foreign_slot_limit,
    'Foreign Slots Used': t.foreign_slot_limit - t.remaining_foreign_slots,
    'Foreign Slots Remaining': t.remaining_foreign_slots,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Team Summary');

  // Sheet 2: Sold Squads
  const teamMap = new Map(snapshot.teams.map((t) => [t.id, t]));
  const setMap = new Map(snapshot.sets.map((s) => [s.id, s.name]));
  const squadRows = snapshot.players
    .filter((p) => p.status === 'sold')
    .map((p) => ({
      'Team': teamMap.get(p.sold_to_team_id)?.name || '',
      'Player Name': p.name,
      'Set': setMap.get(p.set_id) || '',
      'Role': p.role,
      'Nationality': p.nationality,
      'Base Price (Cr)': Number(toCrores(p.base_price)),
      'Sold Price (Cr)': Number(toCrores(p.sold_price)),
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(squadRows), 'Sold Players');

  // Sheet 3: Unsold Players
  const unsoldRows = snapshot.players
    .filter((p) => p.status === 'unsold')
    .map((p) => ({
      'Player Name': p.name,
      'Set': setMap.get(p.set_id) || '',
      'Role': p.role,
      'Nationality': p.nationality,
      'Base Price (Cr)': Number(toCrores(p.base_price)),
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(unsoldRows), 'Unsold Players');

  XLSX.writeFile(wb, 'dsec-auction-results.xlsx');
}
