/**
 * Complete IPL 2008 Season Seed Script (8 Franchises, 5 Icon Players, Full 2008 Squads Pool).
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

function p(name, set, role, basePrice, country, extra = {}) {
  return {
    name,
    set,
    role,
    basePrice,
    nationality: country === 'India' ? 'Indian' : 'Overseas',
    stats: { Country: country, ...extra },
  };
}

const players = [
  // WK1 - Marquee & International Wicketkeepers
  p('MS Dhoni', 'WK1', 'WK', 160, 'India', { '2008 Base': '$400k' }),
  p('Adam Gilchrist', 'WK1', 'WK', 120, 'Australia', { '2008 Base': '$300k' }),
  p('Kumar Sangakkara', 'WK1', 'WK', 100, 'Sri Lanka', { '2008 Base': '$250k' }),
  p('AB de Villiers', 'WK1', 'WK', 100, 'South Africa'),
  p('Brendon McCullum', 'WK1', 'WK', 70, 'New Zealand', { '2008 Base': '$175k' }),
  p('Mark Boucher', 'WK1', 'WK', 80, 'South Africa'),
  p('Kamran Akmal', 'WK1', 'WK', 60, 'Pakistan'),
  p('Tatenda Taibu', 'WK1', 'WK', 50, 'Zimbabwe'),
  p('Luke Ronchi', 'WK1', 'WK', 40, 'Australia'),
  p('Parthiv Patel', 'WK1', 'WK', 60, 'India'),
  p('Dinesh Karthik', 'WK1', 'WK', 60, 'India'),
  p('Wriddhiman Saha', 'WK1', 'WK', 40, 'India'),

  // BA1 - Marquee & Capped Batsmen
  p('Ricky Ponting', 'BA1', 'Batsman', 100, 'Australia'),
  p('Matthew Hayden', 'BA1', 'Batsman', 100, 'Australia'),
  p('Stephen Fleming', 'BA1', 'Batsman', 140, 'New Zealand', { '2008 Base': '$350k' }),
  p('Graeme Smith', 'BA1', 'Batsman', 100, 'South Africa'),
  p('Herschelle Gibbs', 'BA1', 'Batsman', 100, 'South Africa', { '2008 Base': '$250k' }),
  p('Michael Hussey', 'BA1', 'Batsman', 100, 'Australia', { '2008 Base': '$250k' }),
  p('Mohammad Yousuf', 'BA1', 'Batsman', 130, 'Pakistan', { '2008 Base': '$330k' }),
  p('VVS Laxman', 'BA1', 'Batsman', 100, 'India'),
  p('Gautam Gambhir', 'BA1', 'Batsman', 80, 'India'),
  p('Suresh Raina', 'BA1', 'Batsman', 60, 'India'),
  p('Rohit Sharma', 'BA1', 'Batsman', 60, 'India'),
  p('Robin Uthappa', 'BA1', 'Batsman', 60, 'India'),
  p('Ross Taylor', 'BA1', 'Batsman', 80, 'New Zealand'),
  p('Shivnarine Chanderpaul', 'BA1', 'Batsman', 80, 'West Indies'),
  p('Misbah-ul-Haq', 'BA1', 'Batsman', 60, 'Pakistan'),
  p('Younis Khan', 'BA1', 'Batsman', 60, 'Pakistan'),
  p('Salman Butt', 'BA1', 'Batsman', 50, 'Pakistan'),
  p('Mahela Jayawardene', 'BA1', 'Batsman', 100, 'Sri Lanka'),
  p('Tillakaratne Dilshan', 'BA1', 'Batsman', 80, 'Sri Lanka'),
  p('Shaun Marsh', 'BA1', 'Batsman', 60, 'Australia'),
  p('Brad Hodge', 'BA1', 'Batsman', 60, 'Australia'),
  p('David Hussey', 'BA1', 'Batsman', 60, 'Australia'),
  p('Simon Katich', 'BA1', 'Batsman', 60, 'Australia'),
  p('Justin Langer', 'BA1', 'Batsman', 60, 'Australia'),
  p('Darren Lehmann', 'BA1', 'Batsman', 50, 'Australia'),
  p('Ramnaresh Sarwan', 'BA1', 'Batsman', 60, 'West Indies'),
  p('Ashwell Prince', 'BA1', 'Batsman', 60, 'South Africa'),
  p('Loots Bosman', 'BA1', 'Batsman', 40, 'South Africa'),
  p('Chamara Kapugedera', 'BA1', 'Batsman', 40, 'Sri Lanka'),
  p('Chamara Silva', 'BA1', 'Batsman', 40, 'Sri Lanka'),
  p('Mohammad Kaif', 'BA1', 'Batsman', 60, 'India'),
  p('Wasim Jaffer', 'BA1', 'Batsman', 50, 'India'),
  p('Subramaniam Badrinath', 'BA1', 'Batsman', 50, 'India'),
  p('Shikhar Dhawan', 'BA1', 'Batsman', 50, 'India'),
  p('Manoj Tiwary', 'BA1', 'Batsman', 50, 'India'),
  p('Venugopal Rao', 'BA1', 'Batsman', 40, 'India'),
  p('Aakash Chopra', 'BA1', 'Batsman', 40, 'India'),

  // AL1 - Capped & Marquee All-rounders
  p('Andrew Symonds', 'AL1', 'All-rounder', 100, 'Australia', { '2008 Base': '$250k' }),
  p('Sanath Jayasuriya', 'AL1', 'All-rounder', 100, 'Sri Lanka', { '2008 Base': '$250k' }),
  p('Chris Gayle', 'AL1', 'All-rounder', 100, 'West Indies', { '2008 Base': '$250k' }),
  p('Jacques Kallis', 'AL1', 'All-rounder', 90, 'South Africa', { '2008 Base': '$225k' }),
  p('Shane Watson', 'AL1', 'All-rounder', 80, 'Australia'),
  p('Dwayne Bravo', 'AL1', 'All-rounder', 80, 'West Indies'),
  p('Dwayne Smith', 'AL1', 'All-rounder', 60, 'West Indies'),
  p('Irfan Pathan', 'AL1', 'All-rounder', 80, 'India', { '2008 Base': '$200k' }),
  p('Shahid Afridi', 'AL1', 'All-rounder', 100, 'Pakistan'),
  p('Shoaib Malik', 'AL1', 'All-rounder', 120, 'Pakistan', { '2008 Base': '$300k' }),
  p('Mohammad Hafeez', 'AL1', 'All-rounder', 60, 'Pakistan'),
  p('Jacob Oram', 'AL1', 'All-rounder', 80, 'New Zealand', { '2008 Base': '$200k' }),
  p('Scott Styris', 'AL1', 'All-rounder', 70, 'New Zealand'),
  p('Albie Morkel', 'AL1', 'All-rounder', 80, 'South Africa'),
  p('Shaun Pollock', 'AL1', 'All-rounder', 80, 'South Africa'),
  p('Ryan McLaren', 'AL1', 'All-rounder', 40, 'South Africa'),
  p('Farveez Maharoof', 'AL1', 'All-rounder', 60, 'Sri Lanka'),
  p('Cameron White', 'AL1', 'All-rounder', 60, 'Australia'),
  p('James Hopes', 'AL1', 'All-rounder', 60, 'Australia'),
  p('Dominic Thornely', 'AL1', 'All-rounder', 40, 'Australia'),
  p('Dimitri Mascarenhas', 'AL1', 'All-rounder', 50, 'England'),
  p('Yusuf Pathan', 'AL1', 'All-rounder', 50, 'India'),
  p('Ajit Agarkar', 'AL1', 'All-rounder', 80, 'India'),
  p('Joginder Sharma', 'AL1', 'All-rounder', 50, 'India'),
  p('Sanjay Bangar', 'AL1', 'All-rounder', 40, 'India'),
  p('Laxmi Ratan Shukla', 'AL1', 'All-rounder', 40, 'India'),

  // FA1 - Fast Bowlers
  p('Brett Lee', 'FA1', 'Bowler', 120, 'Australia', { '2008 Base': '$300k' }),
  p('Glenn McGrath', 'FA1', 'Bowler', 140, 'Australia', { '2008 Base': '$350k' }),
  p('Dale Steyn', 'FA1', 'Bowler', 100, 'South Africa'),
  p('Morne Morkel', 'FA1', 'Bowler', 60, 'South Africa'),
  p('Makhaya Ntini', 'FA1', 'Bowler', 80, 'South Africa', { '2008 Base': '$200k' }),
  p('Shoaib Akhtar', 'FA1', 'Bowler', 100, 'Pakistan'),
  p('Umar Gul', 'FA1', 'Bowler', 60, 'Pakistan'),
  p('Sohail Tanvir', 'FA1', 'Bowler', 40, 'Pakistan', { '2008 Base': '$100k' }),
  p('Mohammad Asif', 'FA1', 'Bowler', 80, 'Pakistan'),
  p('Lasith Malinga', 'FA1', 'Bowler', 80, 'Sri Lanka'),
  p('Chaminda Vaas', 'FA1', 'Bowler', 80, 'Sri Lanka', { '2008 Base': '$200k' }),
  p('Dilhara Fernando', 'FA1', 'Bowler', 60, 'Sri Lanka'),
  p('Nuwan Zoysa', 'FA1', 'Bowler', 50, 'Sri Lanka'),
  p('Nathan Bracken', 'FA1', 'Bowler', 80, 'Australia'),
  p('Kyle Mills', 'FA1', 'Bowler', 60, 'New Zealand'),
  p('Ishant Sharma', 'FA1', 'Bowler', 60, 'India', { '2008 Base': '$150k' }),
  p('Zaheer Khan', 'FA1', 'Bowler', 80, 'India'),
  p('RP Singh', 'FA1', 'Bowler', 80, 'India'),
  p('S Sreesanth', 'FA1', 'Bowler', 80, 'India'),
  p('Munaf Patel', 'FA1', 'Bowler', 60, 'India'),
  p('Ashish Nehra', 'FA1', 'Bowler', 60, 'India'),
  p('Lakshmipathy Balaji', 'FA1', 'Bowler', 50, 'India'),
  p('Praveen Kumar', 'FA1', 'Bowler', 50, 'India'),

  // SP1 - Spinners
  p('Shane Warne', 'SP1', 'Bowler', 100, 'Australia'),
  p('Muttiah Muralitharan', 'SP1', 'Bowler', 100, 'Sri Lanka', { '2008 Base': '$250k' }),
  p('Harbhajan Singh', 'SP1', 'Bowler', 100, 'India', { '2008 Base': '$250k' }),
  p('Anil Kumble', 'SP1', 'Bowler', 100, 'India', { '2008 Base': '$250k' }),
  p('Daniel Vettori', 'SP1', 'Bowler', 100, 'New Zealand', { '2008 Base': '$250k' }),
  p('Murali Kartik', 'SP1', 'Bowler', 80, 'India', { '2008 Base': '$200k' }),
  p('Piyush Chawla', 'SP1', 'Bowler', 50, 'India'),
  p('Ramesh Powar', 'SP1', 'Bowler', 50, 'India'),
  p('Amit Mishra', 'SP1', 'Bowler', 40, 'India'),
  p('Pragyan Ojha', 'SP1', 'Bowler', 40, 'India'),
  p('Sunil Joshi', 'SP1', 'Bowler', 40, 'India'),
  p('Abdur Razzak', 'SP1', 'Bowler', 40, 'Bangladesh'),

  // UBA1 - Domestic & Uncapped Batsmen
  p('Ajinkya Rahane', 'UBA1', 'Batsman', 20, 'India'),
  p('Cheteshwar Pujara', 'UBA1', 'Batsman', 20, 'India'),
  p('Abhinav Mukund', 'UBA1', 'Batsman', 20, 'India'),
  p('Anirudha Srikkanth', 'UBA1', 'Batsman', 20, 'India'),
  p('Vidyut Sivaramakrishnan', 'UBA1', 'Batsman', 20, 'India'),
  p('Napoleon Einstein', 'UBA1', 'Batsman', 20, 'India'),
  p('Siddharth Chitnis', 'UBA1', 'Batsman', 20, 'India'),
  p('Yashpal Singh', 'UBA1', 'Batsman', 20, 'India'),
  p('Rohan Banerjee', 'UBA1', 'Batsman', 20, 'India'),
  p('J Arunkumar', 'UBA1', 'Batsman', 20, 'India'),
  p('Bharat Chipli', 'UBA1', 'Batsman', 20, 'India'),
  p('Luke Pomersbach', 'UBA1', 'Batsman', 30, 'Australia'),
  p('Karan Goel', 'UBA1', 'Batsman', 20, 'India'),
  p('Sunny Sohal', 'UBA1', 'Batsman', 20, 'India'),
  p('Sahil Kukreja', 'UBA1', 'Batsman', 20, 'India'),
  p('Mithun Manhas', 'UBA1', 'Batsman', 30, 'India'),
  p('Mayank Tehlan', 'UBA1', 'Batsman', 20, 'India'),
  p('Tejashwi Yadav', 'UBA1', 'Batsman', 20, 'India'),
  p('Swapnil Asnodkar', 'UBA1', 'Batsman', 20, 'India'),
  p('Niraj Patel', 'UBA1', 'Batsman', 20, 'India'),
  p('Anup Revandkar', 'UBA1', 'Batsman', 20, 'India'),
  p('Aditya Angle', 'UBA1', 'Batsman', 20, 'India'),
  p('Jaydev Shah', 'UBA1', 'Batsman', 20, 'India'),
  p('Dwaraka Ravi Teja', 'UBA1', 'Batsman', 20, 'India'),
  p('Arjun Yadav', 'UBA1', 'Batsman', 20, 'India'),
  p('Doddapaneni Kalyankrishna', 'UBA1', 'Batsman', 20, 'India'),

  // UWK1 - Domestic Wicketkeepers
  p('Suresh Kumar', 'UWK1', 'WK', 20, 'India'),
  p('Yogi Takawale', 'UWK1', 'WK', 20, 'India'),
  p('Debabrata Das', 'UWK1', 'WK', 20, 'India'),
  p('Devraj Patil', 'UWK1', 'WK', 20, 'India'),
  p('Uday Kaul', 'UWK1', 'WK', 20, 'India'),
  p('Nitin Saini', 'UWK1', 'WK', 20, 'India'),
  p('Pankaj Dharmani', 'UWK1', 'WK', 20, 'India'),
  p('Mahesh Rawat', 'UWK1', 'WK', 20, 'India'),
  p('Halhadar Das', 'UWK1', 'WK', 20, 'India'),

  // UAL1 - Domestic & Uncapped All-rounders
  p('Abhishek Nayar', 'UAL1', 'All-rounder', 30, 'India'),
  p('Shadab Jakati', 'UAL1', 'All-rounder', 20, 'India'),
  p('Arun Karthik', 'UAL1', 'All-rounder', 20, 'India'),
  p('Palani Amarnath', 'UAL1', 'All-rounder', 20, 'India'),
  p('Gaurav Dhiman', 'UAL1', 'All-rounder', 20, 'India'),
  p('Musavir Khote', 'UAL1', 'All-rounder', 20, 'India'),
  p('Iqbal Abdulla', 'UAL1', 'All-rounder', 20, 'India'),
  p('Balachandra Akhil', 'UAL1', 'All-rounder', 20, 'India'),
  p('Ashley Noffke', 'UAL1', 'All-rounder', 30, 'Australia'),
  p('Wilkin Mota', 'UAL1', 'All-rounder', 20, 'India'),
  p('Rishi Dhawan', 'UAL1', 'All-rounder', 20, 'India'),
  p('Rajat Bhatia', 'UAL1', 'All-rounder', 30, 'India'),
  p('Yogesh Nagar', 'UAL1', 'All-rounder', 20, 'India'),
  p('Sumit Khatri', 'UAL1', 'All-rounder', 20, 'India'),
  p('Parag More', 'UAL1', 'All-rounder', 20, 'India'),
  p('Paidikalva Vijaykumar', 'UAL1', 'All-rounder', 20, 'India'),

  // UFA1 - Domestic & Uncapped Bowlers
  p('Ravichandran Ashwin', 'UFA1', 'Bowler', 20, 'India'),
  p('Manpreet Gony', 'UFA1', 'Bowler', 20, 'India'),
  p('Sudeep Tyagi', 'UFA1', 'Bowler', 20, 'India'),
  p('Vikrant Yeligar', 'UFA1', 'Bowler', 20, 'India'),
  p('Ashok Dinda', 'UFA1', 'Bowler', 20, 'India'),
  p('Ranadeb Bose', 'UFA1', 'Bowler', 20, 'India'),
  p('R Vinay Kumar', 'UFA1', 'Bowler', 30, 'India'),
  p('Vikram Singh', 'UFA1', 'Bowler', 20, 'India'),
  p('Yo Mahesh', 'UFA1', 'Bowler', 20, 'India'),
  p('Brett Geeves', 'UFA1', 'Bowler', 30, 'Australia'),
  p('Pankaj Singh', 'UFA1', 'Bowler', 20, 'India'),
  p('Siddharth Trivedi', 'UFA1', 'Bowler', 20, 'India'),
  p('Dinesh Salunkhe', 'UFA1', 'Bowler', 20, 'India'),
  p('PM Sarvesh Kumar', 'UFA1', 'Bowler', 20, 'India'),

  // U19 - 2008 U-19 World Cup Draft Stars
  p('Virat Kohli', 'U19', 'Batsman', 20, 'India', { Category: 'U-19 Draft' }),
  p('Ravindra Jadeja', 'U19', 'All-rounder', 20, 'India', { Category: 'U-19 Draft' }),
  p('Manish Pandey', 'U19', 'Batsman', 20, 'India', { Category: 'U-19 Draft' }),
  p('Saurabh Tiwary', 'U19', 'Batsman', 20, 'India', { Category: 'U-19 Draft' }),
  p('Pradeep Sangwan', 'U19', 'Bowler', 20, 'India', { Category: 'U-19 Draft' }),
  p('Shreevats Goswami', 'U19', 'WK', 20, 'India', { Category: 'U-19 Draft' }),
  p('Tanmay Srivastava', 'U19', 'Batsman', 20, 'India', { Category: 'U-19 Draft' }),
  p('Taruwar Kohli', 'U19', 'Batsman', 20, 'India', { Category: 'U-19 Draft' }),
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
    console.log('Updated IPL 2008:', snap.players.length, 'players,', snap.sets.length, 'sets,', snap.teams.length, 'teams');
  } else {
    const res = await engine.createSeason({
      name: 'IPL 2008',
      year: 2008,
      teams,
      retainedPlayers,
      players,
      bidIncrement: 20,
    });
    console.log('Created IPL 2008:', res.snapshot.players.length, 'players,', res.snapshot.sets.length, 'sets,', res.snapshot.teams.length, 'teams');
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
