const { db, initDb } = require('../server/db');

const ROLE_MAP = {
  // CSK
  'Akeal Hosein': 'Bowler',
  'Anshul Kamboj': 'All-rounder',
  'Ayush Mhatre': 'Batsman',
  'Dewald Brevis': 'Batsman',
  'Gurjapneet Singh': 'Bowler',
  'Jack Edwards (T)': 'All-rounder',
  'Jamie Overton': 'All-rounder',
  'Kartik Sharma': 'WK',
  'Liam Livingstone (T)': 'All-rounder',
  'Mukesh Choudhary': 'Bowler',
  'Noor Ahmad': 'Bowler',
  'Rahul Chahar': 'Bowler',
  'Ramakrishna Ghosh': 'All-rounder',
  'Ruturaj Gaikwad': 'Batsman',
  'Sanju Samson': 'WK',
  'Sarfaraz Khan': 'Batsman',
  'Shivam Dube': 'All-rounder',
  'Shreyas Gopal': 'Bowler',
  'Urvil Patel': 'WK',

  // DC
  'Ashutosh Sharma': 'Batsman',
  'Auqib Dar': 'Bowler',
  'Axar Patel': 'All-rounder',
  'David Miller': 'Batsman',
  'KL Rahul': 'WK',
  'Kyle Jamieson': 'Bowler',
  'Lungisani Ngidi': 'Bowler',
  'Madhav Tiwari': 'All-rounder',
  'Mukesh Kumar': 'Bowler',
  'Prithvi Shaw': 'Batsman',
  'Rishabh Pant (T)': 'WK',
  'Sameer Rizvi': 'Batsman',
  'Tripurana Vijay': 'All-rounder',
  'Tristan Stubbs': 'WK',
  'Vipraj Nigam': 'All-rounder',
  'Zeeshan Ansari (T)': 'Bowler',

  // GT
  'Anuj Rawat': 'WK',
  'Ashok Sharma': 'Bowler',
  'Glenn Phillips': 'Batsman',
  'Gurnoor Singh Brar (T)': 'Bowler',
  'Harshal Patel (T)': 'Bowler',
  'Jason Holder': 'All-rounder',
  'Jayant Yadav': 'All-rounder',
  'Jos Buttler': 'WK',
  'Kagiso Rabada': 'Bowler',
  'Kumar Kushagra': 'WK',
  'Manav Suthar': 'Bowler',
  'Mohammad Siraj': 'Bowler',
  'Mohd. Arshad Khan': 'All-rounder',
  'Nishant Sindhu': 'All-rounder',
  'Prasidh Krishna': 'Bowler',
  'R. Sai Kishore': 'Bowler',
  'Rahul Tewatia': 'All-rounder',
  'Rashid Khan': 'Bowler',
  'Sai Sudharsan': 'Batsman',
  'Shubman Gill': 'Batsman',
  'Tom Banton': 'WK',
  'Washington Sundar': 'All-rounder',

  // KKR
  'Angkrish Raghuvanshi': 'Batsman',
  'Anukul Roy': 'All-rounder',
  'Cameron Green': 'All-rounder',
  'Finn Allen': 'WK',
  'Harshit Rana': 'Bowler',
  'Kartik Tyagi': 'Bowler',
  'Manish Pandey': 'Batsman',
  'Prashant Solanki': 'Bowler',
  'Ramandeep Singh': 'All-rounder',
  'Rinku Singh': 'Batsman',
  'Rovman Powell': 'Batsman',
  'Sarthak Ranjan': 'Batsman',
  'Saurabh Dubey': 'Bowler',
  'Sunil Narine': 'All-rounder',
  'Tim Seifert': 'WK',
  'Vaibhav Arora': 'Bowler',
  'Varun Chakaravarthy': 'Bowler',

  // LSG
  'Abdul Samad': 'Batsman',
  'Aiden Markram': 'Batsman',
  'Akash Singh': 'Bowler',
  'Akshat Raghuwanshi': 'Batsman',
  'Arjun Tendulkar': 'All-rounder',
  'Arshin Kulkarni': 'All-rounder',
  'Ayush Badoni': 'Batsman',
  'Digvesh Rathi': 'Bowler',
  'Josh Inglis': 'WK',
  'Kuldeep Yadav (T)': 'Bowler',
  'Mayank Yadav': 'Bowler',
  'Mitchell Marsh': 'All-rounder',
  'Mohsin Khan': 'Bowler',
  'Mukul Choudhary': 'WK',
  'Nicholas Pooran': 'WK',
  'Prince Yadav': 'Bowler',
  'Sam Curran (T)': 'All-rounder',
  'Shahbaz Ahmed': 'All-rounder',

  // MI
  'Arshdeep Singh (T)': 'Bowler',
  'Ashwani Kumar': 'Bowler',
  'Corbin Bosch': 'All-rounder',
  'Jasprit Bumrah': 'Bowler',
  'Mitchell Santner': 'All-rounder',
  'Naman Dhir': 'All-rounder',
  'Quinton de Kock': 'WK',
  'Raghu Sharma': 'Bowler',
  'Raj Angad Bawa': 'All-rounder',
  'Rohit Sharma': 'Batsman',
  'Ryan Rickelton': 'WK',
  'Shardul Thakur': 'Bowler',
  'Sherfane Rutherford': 'Batsman',
  'Suryakumar Yadav': 'Batsman',
  'Tilak Varma': 'Batsman',
  'Will Jacks': 'All-rounder',

  // PBKS
  'Azmatullah Omarzai': 'All-rounder',
  'Ben Dwarshuis': 'Bowler',
  'Cooper Connolly': 'All-rounder',
  'Hardik Pandya (T)': 'All-rounder',
  'Harnoor Pannu': 'Batsman',
  'Harpreet Brar': 'All-rounder',
  'Marco Jansen': 'All-rounder',
  'Marcus Stoinis': 'All-rounder',
  'Musheer Khan': 'All-rounder',
  'Prabhsimran Singh': 'WK',
  'Priyansh Arya': 'Batsman',
  'Shashank Singh': 'Batsman',
  'Shreyas Iyer': 'Batsman',
  'Suryansh Shedge (T)': 'All-rounder',
  'Vishnu Vinod': 'WK',
  'Vyshak Vijaykumar': 'Bowler',
  'Xavier Bartlett': 'Bowler',
  'Yash Thakur': 'Bowler',
  'Yuzvendra Chahal': 'Bowler',

  // RR
  'Aman Rao Perala': 'Batsman',
  'Brijesh Sharma': 'Bowler',
  'Dasun Shanaka': 'All-rounder',
  'Dhruv Jurel': 'WK',
  'Donovan Ferreira': 'WK',
  'Jofra Archer': 'Bowler',
  'Lhuan-dre Pretorius': 'WK',
  'Manimaran Siddharth (T)': 'Bowler',
  'Mohammed Shami (T)': 'Bowler',
  'Nandre Burger': 'Bowler',
  'Ravi Bishnoi': 'Bowler',
  'Ravindra Jadeja': 'All-rounder',
  'Riyan Parag': 'All-rounder',
  'Sandeep Sharma': 'Bowler',
  'Shubham Dubey': 'Batsman',
  'Sushant Mishra': 'Bowler',
  'Vaibhav Sooryavanshi': 'Batsman',
  'Yash Raj Punja': 'Bowler',
  'Yashasvi Jaiswal': 'Batsman',

  // RCB
  'Abhinandan Singh': 'Bowler',
  'Bhuvneshwar Kumar': 'Bowler',
  'Devdutt Padikkal': 'Batsman',
  'Jacob Duffy': 'Bowler',
  'Jitesh Sharma': 'WK',
  'Jordan Cox': 'WK',
  'Josh Hazlewood': 'Bowler',
  'Kanishk Chouhan': 'All-rounder',
  'Krunal Pandya': 'All-rounder',
  'Nuwan Thushara': 'Bowler',
  'Phil Salt': 'WK',
  'Rajat Patidar': 'Batsman',
  'Rasikh Dar': 'Bowler',
  'Romario Shepherd': 'All-rounder',
  'Suyash Sharma': 'Bowler',
  'Tim David': 'Batsman',
  'Venkatesh Iyer': 'All-rounder',
  'Vicky Ostwal': 'Bowler',
  'Virat Kohli': 'Batsman',
  'Yash Dayal': 'Bowler',

  // SRH
  'Abhishek Sharma': 'All-rounder',
  'Aniket Verma': 'Batsman',
  'Brydon Carse': 'All-rounder',
  'Eshan Malinga': 'Bowler',
  'Harsh Dubey': 'All-rounder',
  'Heinrich Klaasen': 'WK',
  'Ishan Kishan': 'WK',
  'Khaleel Ahmed (T)': 'Bowler',
  'Krains Fuletra': 'Bowler',
  'Nathan Ellis (T)': 'Bowler',
  'Nitish Kumar Reddy': 'All-rounder',
  'Pat Cummins': 'Bowler',
  'Praful Hinge': 'Bowler',
  'Sakib Hussain': 'Bowler',
  'Salil Arora': 'WK',
  'Shivang Kumar': 'All-rounder',
  'Smaran Ravichandran': 'Batsman',
  'T. Natarajan (T)': 'Bowler',
};

async function run() {
  await initDb();
  const rows = await db.all(
    "SELECT id, name, role FROM players WHERE season_id = 'season-ipl-2027' AND role = 'Retained'"
  );
  let updated = 0;
  for (const row of rows) {
    const newRole = ROLE_MAP[row.name];
    if (newRole) {
      await db.run('UPDATE players SET role = ? WHERE id = ?', [newRole, row.id]);
      updated++;
    } else {
      console.warn('Unmapped player:', row.name);
    }
  }
  console.log(`Updated ${updated} of ${rows.length} retained players in IPL 2027.`);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
