/**
 * Idempotent seed script for the inaugural IPL 2008 season.
 * Run locally (SQLite):   node scripts/seed_2008.js
 * Run against Postgres:   DATABASE_URL=... node scripts/seed_2008.js
 */
const { db, initDb } = require('../server/db');
const engine = require('../server/auctionEngine');

const teams = [
  { name: 'Chennai Super Kings', shortCode: 'CSK', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 25, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#eab308', secondaryColor: '#1d4ed8', accessPin: '1001' },
  { name: 'Mumbai Indians', shortCode: 'MI', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 24, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#1e40af', secondaryColor: '#f59e0b', accessPin: '1002' },
  { name: 'Kolkata Knight Riders', shortCode: 'KKR', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 24, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#6b21a8', secondaryColor: '#facc15', accessPin: '1003' },
  { name: 'Royal Challengers Bangalore', shortCode: 'RCB', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 24, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#b91c1c', secondaryColor: '#facc15', accessPin: '1004' },
  { name: 'Kings XI Punjab', shortCode: 'KXIP', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 24, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#dc2626', secondaryColor: '#cbd5e1', accessPin: '1005' },
  { name: 'Delhi Daredevils', shortCode: 'DD', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 24, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#1d4ed8', secondaryColor: '#ef4444', accessPin: '1006' },
  { name: 'Rajasthan Royals', shortCode: 'RR', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 25, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#db2777', secondaryColor: '#1d4ed8', accessPin: '1007' },
  { name: 'Deccan Chargers', shortCode: 'DCH', totalPurse: 2000, remainingPurse: 2000, totalSlots: 25, remainingSlots: 25, foreignSlots: 8, remainingForeignSlots: 8, primaryColor: '#0f172a', secondaryColor: '#38bdf8', accessPin: '1008' },
];

const retainedPlayers = [
  { teamShortCode: 'MI', name: 'Sachin Tendulkar (Icon)', price: 0, isOverseas: false, role: 'Icon' },
  { teamShortCode: 'KKR', name: 'Sourav Ganguly (Icon)', price: 0, isOverseas: false, role: 'Icon' },
  { teamShortCode: 'RCB', name: 'Rahul Dravid (Icon)', price: 0, isOverseas: false, role: 'Icon' },
  { teamShortCode: 'KXIP', name: 'Yuvraj Singh (Icon)', price: 0, isOverseas: false, role: 'Icon' },
  { teamShortCode: 'DD', name: 'Virender Sehwag (Icon)', price: 0, isOverseas: false, role: 'Icon' },
];

// Base prices in Lakhs (~$1M = ₹4 Cr = 400L)
const players = [
  // WK1 - Wicketkeepers
  { name: 'MS Dhoni', set: 'WK1', role: 'WK', basePrice: 160, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$400k' } },
  { name: 'Adam Gilchrist', set: 'WK1', role: 'WK', basePrice: 120, nationality: 'Overseas', stats: { Country: 'Australia', '2008 Base': '$300k' } },
  { name: 'Kumar Sangakkara', set: 'WK1', role: 'WK', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Sri Lanka', '2008 Base': '$250k' } },
  { name: 'Brendon McCullum', set: 'WK1', role: 'WK', basePrice: 70, nationality: 'Overseas', stats: { Country: 'New Zealand', '2008 Base': '$175k' } },
  { name: 'Parthiv Patel', set: 'WK1', role: 'WK', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Dinesh Karthik', set: 'WK1', role: 'WK', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },

  // BA1 - Marquee & Capped Batsmen
  { name: 'Ricky Ponting', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Australia' } },
  { name: 'Matthew Hayden', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Australia' } },
  { name: 'Stephen Fleming', set: 'BA1', role: 'Batsman', basePrice: 140, nationality: 'Overseas', stats: { Country: 'New Zealand', '2008 Base': '$350k' } },
  { name: 'Graeme Smith', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Overseas', stats: { Country: 'South Africa' } },
  { name: 'Herschelle Gibbs', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Overseas', stats: { Country: 'South Africa', '2008 Base': '$250k' } },
  { name: 'Michael Hussey', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Australia', '2008 Base': '$250k' } },
  { name: 'Mohammad Yousuf', set: 'BA1', role: 'Batsman', basePrice: 130, nationality: 'Overseas', stats: { Country: 'Pakistan', '2008 Base': '$330k' } },
  { name: 'VVS Laxman', set: 'BA1', role: 'Batsman', basePrice: 100, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Gautam Gambhir', set: 'BA1', role: 'Batsman', basePrice: 80, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Suresh Raina', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Rohit Sharma', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Robin Uthappa', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'David Hussey', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Overseas', stats: { Country: 'Australia' } },
  { name: 'Mohammad Kaif', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Manoj Tiwary', set: 'BA1', role: 'Batsman', basePrice: 50, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Ashwell Prince', set: 'BA1', role: 'Batsman', basePrice: 60, nationality: 'Overseas', stats: { Country: 'South Africa' } },

  // AL1 - All-rounders
  { name: 'Andrew Symonds', set: 'AL1', role: 'All-rounder', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Australia', '2008 Base': '$250k' } },
  { name: 'Sanath Jayasuriya', set: 'AL1', role: 'All-rounder', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Sri Lanka', '2008 Base': '$250k' } },
  { name: 'Chris Gayle', set: 'AL1', role: 'All-rounder', basePrice: 100, nationality: 'Overseas', stats: { Country: 'West Indies', '2008 Base': '$250k' } },
  { name: 'Jacques Kallis', set: 'AL1', role: 'All-rounder', basePrice: 90, nationality: 'Overseas', stats: { Country: 'South Africa', '2008 Base': '$225k' } },
  { name: 'Irfan Pathan', set: 'AL1', role: 'All-rounder', basePrice: 80, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$200k' } },
  { name: 'Shahid Afridi', set: 'AL1', role: 'All-rounder', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Pakistan' } },
  { name: 'Shoaib Malik', set: 'AL1', role: 'All-rounder', basePrice: 120, nationality: 'Overseas', stats: { Country: 'Pakistan', '2008 Base': '$300k' } },
  { name: 'Jacob Oram', set: 'AL1', role: 'All-rounder', basePrice: 80, nationality: 'Overseas', stats: { Country: 'New Zealand', '2008 Base': '$200k' } },
  { name: 'Albie Morkel', set: 'AL1', role: 'All-rounder', basePrice: 80, nationality: 'Overseas', stats: { Country: 'South Africa' } },
  { name: 'Shaun Pollock', set: 'AL1', role: 'All-rounder', basePrice: 80, nationality: 'Overseas', stats: { Country: 'South Africa' } },
  { name: 'Cameron White', set: 'AL1', role: 'All-rounder', basePrice: 60, nationality: 'Overseas', stats: { Country: 'Australia' } },
  { name: 'Yusuf Pathan', set: 'AL1', role: 'All-rounder', basePrice: 50, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Ajit Agarkar', set: 'AL1', role: 'All-rounder', basePrice: 80, nationality: 'Indian', stats: { Country: 'India' } },

  // FA1 - Fast Bowlers
  { name: 'Brett Lee', set: 'FA1', role: 'Bowler', basePrice: 120, nationality: 'Overseas', stats: { Country: 'Australia', '2008 Base': '$300k' } },
  { name: 'Glenn McGrath', set: 'FA1', role: 'Bowler', basePrice: 140, nationality: 'Overseas', stats: { Country: 'Australia', '2008 Base': '$350k' } },
  { name: 'Shoaib Akhtar', set: 'FA1', role: 'Bowler', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Pakistan' } },
  { name: 'Lasith Malinga', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Overseas', stats: { Country: 'Sri Lanka' } },
  { name: 'Makhaya Ntini', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Overseas', stats: { Country: 'South Africa', '2008 Base': '$200k' } },
  { name: 'Chaminda Vaas', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Overseas', stats: { Country: 'Sri Lanka', '2008 Base': '$200k' } },
  { name: 'Sohail Tanvir', set: 'FA1', role: 'Bowler', basePrice: 40, nationality: 'Overseas', stats: { Country: 'Pakistan', '2008 Base': '$100k' } },
  { name: 'Ishant Sharma', set: 'FA1', role: 'Bowler', basePrice: 60, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$150k' } },
  { name: 'Zaheer Khan', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'RP Singh', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'S Sreesanth', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Munaf Patel', set: 'FA1', role: 'Bowler', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Ashish Nehra', set: 'FA1', role: 'Bowler', basePrice: 60, nationality: 'Indian', stats: { Country: 'India' } },
  { name: 'Mohammad Asif', set: 'FA1', role: 'Bowler', basePrice: 80, nationality: 'Overseas', stats: { Country: 'Pakistan' } },

  // SP1 - Spinners
  { name: 'Shane Warne', set: 'SP1', role: 'Bowler', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Australia' } },
  { name: 'Muttiah Muralitharan', set: 'SP1', role: 'Bowler', basePrice: 100, nationality: 'Overseas', stats: { Country: 'Sri Lanka', '2008 Base': '$250k' } },
  { name: 'Harbhajan Singh', set: 'SP1', role: 'Bowler', basePrice: 100, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$250k' } },
  { name: 'Anil Kumble', set: 'SP1', role: 'Bowler', basePrice: 100, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$250k' } },
  { name: 'Daniel Vettori', set: 'SP1', role: 'Bowler', basePrice: 100, nationality: 'Overseas', stats: { Country: 'New Zealand', '2008 Base': '$250k' } },
  { name: 'Murali Kartik', set: 'SP1', role: 'Bowler', basePrice: 80, nationality: 'Indian', stats: { Country: 'India', '2008 Base': '$200k' } },
  { name: 'Piyush Chawla', set: 'SP1', role: 'Bowler', basePrice: 50, nationality: 'Indian', stats: { Country: 'India' } },

  // U19 - U-19 World Cup Draft Stars
  { name: 'Virat Kohli', set: 'U19', role: 'Batsman', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
  { name: 'Ravindra Jadeja', set: 'U19', role: 'All-rounder', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
  { name: 'Manish Pandey', set: 'U19', role: 'Batsman', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
  { name: 'Saurabh Tiwary', set: 'U19', role: 'Batsman', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
  { name: 'Pradeep Sangwan', set: 'U19', role: 'Bowler', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
  { name: 'Shreevats Goswami', set: 'U19', role: 'WK', basePrice: 20, nationality: 'Indian', stats: { Country: 'India', Category: 'U-19 Draft' } },
];

(async () => {
  await initDb();
  const existing = await db.get("SELECT id FROM seasons WHERE name = 'IPL 2008'");
  if (existing) {
    await engine.switchSeason(existing.id);
    const snap = await engine.importSetup({
      teams,
      retainedPlayers,
      players,
      bidIncrement: 20,
    });
    console.log('Updated IPL 2008:', snap.players.length, 'players,', snap.teams.length, 'teams');
  } else {
    const res = await engine.createSeason({
      name: 'IPL 2008',
      year: 2008,
      teams,
      retainedPlayers,
      players,
      bidIncrement: 20,
    });
    console.log('Created IPL 2008:', res.snapshot.players.length, 'players,', res.snapshot.teams.length, 'teams');
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
