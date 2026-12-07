const { db, initDb } = require('../server/db');
const engine = require('../server/auctionEngine');

// Franchise catalog with official colors and default rep PINs
const FRANCHISES = {
    CSK: { name: 'Chennai Super Kings', primaryColor: '#FDB913', secondaryColor: '#0081E9', accessPin: '1001' },
    MI: { name: 'Mumbai Indians', primaryColor: '#004BA0', secondaryColor: '#D1AB3E', accessPin: '1002' },
    RCB: { name: 'Royal Challengers Bengaluru', primaryColor: '#EC1C24', secondaryColor: '#2B2A29', accessPin: '1003' },
    KKR: { name: 'Kolkata Knight Riders', primaryColor: '#3A225D', secondaryColor: '#B3A123', accessPin: '1004' },
    SRH: { name: 'Sunrisers Hyderabad', primaryColor: '#F7A721', secondaryColor: '#000000', accessPin: '1005' },
    RR: { name: 'Rajasthan Royals', primaryColor: '#EA1A85', secondaryColor: '#004B8D', accessPin: '1006' },
    DC: { name: 'Delhi Capitals', primaryColor: '#004C93', secondaryColor: '#EF1B23', accessPin: '1007' },
    DD: { name: 'Delhi Daredevils', primaryColor: '#004C93', secondaryColor: '#EF1B23', accessPin: '1007' },
    PBKS: { name: 'Punjab Kings', primaryColor: '#DD1F2D', secondaryColor: '#D7D8DA', accessPin: '1008' },
    KXIP: { name: 'Kings XI Punjab', primaryColor: '#DD1F2D', secondaryColor: '#D7D8DA', accessPin: '1008' },
    GT: { name: 'Gujarat Titans', primaryColor: '#1B2133', secondaryColor: '#B6925C', accessPin: '1009' },
    LSG: { name: 'Lucknow Super Giants', primaryColor: '#A72056', secondaryColor: '#FFCC00', accessPin: '1010' },
    DCH: { name: 'Deccan Chargers', primaryColor: '#36588D', secondaryColor: '#D4AF37', accessPin: '1011' },
    KTK: { name: 'Kochi Tuskers Kerala', primaryColor: '#F26522', secondaryColor: '#4B286D', accessPin: '1012' },
    PWI: { name: 'Pune Warriors India', primaryColor: '#0095DA', secondaryColor: '#2B2A29', accessPin: '1013' },
    GL: { name: 'Gujarat Lions', primaryColor: '#E04F16', secondaryColor: '#132B4C', accessPin: '1014' },
    RPS: { name: 'Rising Pune Supergiant', primaryColor: '#D11D70', secondaryColor: '#2C236D', accessPin: '1015' },
};

function buildTeams(shortCodes, totalPurseLakhs, totalSlots = 25, foreignSlots = 8) {
    return shortCodes.map((code) => {
        const meta = FRANCHISES[code];
        return {
            name: meta.name,
            shortCode: code,
            totalPurse: totalPurseLakhs,
            remainingPurse: totalPurseLakhs,
            totalSlots,
            remainingSlots: totalSlots,
            foreignSlots,
            remainingForeignSlots: foreignSlots,
            primaryColor: meta.primaryColor,
            secondaryColor: meta.secondaryColor,
            accessPin: meta.accessPin,
        };
    });
}

function p(name, set, role, basePrice, nationality = 'Indian', stats = '') {
    return { name, set, role, basePrice, nationality, stats };
}

function r(teamShortCode, name, price, isOverseas = false, role = 'Batsman') {
    return { teamShortCode, name, price, isOverseas, role };
}

// Verified historical data per IPL season (2009-2026)
// Prices stored in Lakhs (1 Crore = 100 Lakhs). For 2009-2013 USD auctions, 1 USD ~= Rs 50 (e.g., $100k = 50L, $1M = 500L).
const SEASONS = [
    {
        year: 2009,
        name: 'IPL 2009',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'DCH'], 3500, 25, 10),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 750, false, 'WK'),
            r('MI', 'Sachin Tendulkar', 560, false, 'Batsman'),
            r('RCB', 'Rahul Dravid', 518, false, 'Batsman'),
            r('KKR', 'Sourav Ganguly', 545, false, 'Batsman'),
            r('DD', 'Virender Sehwag', 417, false, 'Batsman'),
            r('KXIP', 'Yuvraj Singh', 532, false, 'All-rounder'),
            r('RR', 'Shane Warne', 225, true, 'Bowler'),
            r('DCH', 'Adam Gilchrist', 350, true, 'WK'),
        ],
        players: [
            p('Andrew Flintoff', 'Marquee', 'All-rounder', 475, 'Overseas', '2009 Auction: $1.55M (CSK)'),
            p('Kevin Pietersen', 'Marquee', 'Batsman', 675, 'Overseas', '2009 Auction: $1.55M (RCB)'),
        ],
    },
    {
        year: 2010,
        name: 'IPL 2010',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'DCH'], 3500, 25, 10),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 750, false, 'WK'),
            r('MI', 'Sachin Tendulkar', 560, false, 'Batsman'),
            r('RCB', 'Rahul Dravid', 518, false, 'Batsman'),
            r('KKR', 'Sourav Ganguly', 545, false, 'Batsman'),
            r('DD', 'Virender Sehwag', 417, false, 'Batsman'),
            r('KXIP', 'Yuvraj Singh', 532, false, 'All-rounder'),
            r('RR', 'Shane Warne', 225, true, 'Bowler'),
            r('DCH', 'Adam Gilchrist', 350, true, 'WK'),
        ],
        players: [
            p('Kieron Pollard', 'Marquee', 'All-rounder', 100, 'Overseas', '2010 Auction: Joint top buy (MI)'),
            p('Shane Bond', 'Marquee', 'Bowler', 100, 'Overseas', '2010 Auction: Joint top buy (KKR)'),
        ],
    },
    {
        year: 2011,
        name: 'IPL 2011',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'DCH', 'KTK', 'PWI'], 4500, 25, 10),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 900, false, 'WK'),
            r('CSK', 'Suresh Raina', 650, false, 'Batsman'),
            r('CSK', 'Murali Vijay', 450, false, 'Batsman'),
            r('CSK', 'Albie Morkel', 250, true, 'All-rounder'),
            r('MI', 'Sachin Tendulkar', 900, false, 'Batsman'),
            r('MI', 'Harbhajan Singh', 650, false, 'Bowler'),
            r('MI', 'Kieron Pollard', 450, true, 'All-rounder'),
            r('MI', 'Lasith Malinga', 250, true, 'Bowler'),
            r('RCB', 'Virat Kohli', 900, false, 'Batsman'),
            r('DD', 'Virender Sehwag', 900, false, 'Batsman'),
            r('RR', 'Shane Warne', 900, true, 'Bowler'),
            r('RR', 'Shane Watson', 650, true, 'All-rounder'),
        ],
        players: [
            p('Gautam Gambhir', 'Marquee', 'Batsman', 100, 'Indian', '2011 Mega Auction: $2.4M (KKR)'),
            p('Robin Uthappa', 'Marquee', 'WK', 100, 'Indian', '2011 Mega Auction: $2.1M (PWI)'),
            p('Yusuf Pathan', 'Marquee', 'All-rounder', 150, 'Indian', '2011 Mega Auction: $2.1M (KKR)'),
            p('Rohit Sharma', 'Marquee', 'Batsman', 100, 'Indian', '2011 Mega Auction: $2.0M (MI)'),
            p('Irfan Pathan', 'Marquee', 'All-rounder', 100, 'Indian', '2011 Mega Auction: $1.9M (DD)'),
            p('Yuvraj Singh', 'Marquee', 'All-rounder', 200, 'Indian', '2011 Mega Auction: $1.8M (PWI)'),
            p('Saurabh Tiwary', 'Batters 1', 'Batsman', 50, 'Indian', '2011 Mega Auction: $1.6M (RCB)'),
            p('Mahela Jayawardene', 'Marquee', 'Batsman', 200, 'Overseas', '2011 Mega Auction: $1.5M (KTK)'),
            p('David Hussey', 'Batters 1', 'All-rounder', 100, 'Overseas', '2011 Mega Auction: $1.4M (KXIP)'),
            p('Dale Steyn', 'Bowlers 1', 'Bowler', 100, 'Overseas', '2011 Mega Auction: $1.2M (DCH)'),
        ],
    },
    {
        year: 2012,
        name: 'IPL 2012',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'DCH', 'PWI'], 4500, 25, 10),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 900, false, 'WK'),
            r('MI', 'Sachin Tendulkar', 900, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 900, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1200, false, 'Batsman'),
            r('DD', 'Virender Sehwag', 900, false, 'Batsman'),
            r('DCH', 'Dale Steyn', 600, true, 'Bowler'),
            r('PWI', 'Yuvraj Singh', 900, false, 'All-rounder'),
            r('RR', 'Shane Watson', 650, true, 'All-rounder'),
        ],
        players: [
            p('Ravindra Jadeja', 'Marquee', 'All-rounder', 50, 'Indian', '2012 Auction: $2.0M (CSK)'),
            p('Brendon McCullum', 'Marquee', 'WK', 200, 'Overseas', '2012 Auction: KKR'),
        ],
    },
    {
        year: 2013,
        name: 'IPL 2013',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'PWI', 'SRH'], 5000, 25, 10),
        retainedPlayers: [
            r('SRH', 'Dale Steyn', 600, true, 'Bowler'),
            r('SRH', 'Shikhar Dhawan', 150, false, 'Batsman'),
            r('SRH', 'Cameron White', 100, true, 'Batsman'),
            r('SRH', 'Parthiv Patel', 100, false, 'WK'),
            r('SRH', 'Amit Mishra', 150, false, 'Bowler'),
            r('CSK', 'MS Dhoni', 900, false, 'WK'),
            r('MI', 'Rohit Sharma', 1000, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 900, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1200, false, 'Batsman'),
        ],
        players: [
            p('Thisara Perera', 'All-rounders 1', 'All-rounder', 25, 'Overseas', '2013 Auction: $675k (SRH, Base $50k)'),
            p('Darren Sammy', 'All-rounders 1', 'All-rounder', 50, 'Overseas', '2013 Auction: $425k (SRH, Base $100k)'),
            p('Quinton de Kock', 'Wicketkeepers 1', 'WK', 10, 'Overseas', '2013 Auction: $20k (SRH)'),
        ],
    },
    {
        year: 2014,
        name: 'IPL 2014',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'SRH'], 6000, 27, 9),
        retainedPlayers: [
            r('SRH', 'Shikhar Dhawan', 1250, false, 'Batsman'),
            r('SRH', 'Dale Steyn', 950, true, 'Bowler'),
            r('CSK', 'MS Dhoni', 1250, false, 'WK'),
            r('CSK', 'Suresh Raina', 950, false, 'Batsman'),
            r('MI', 'Rohit Sharma', 1250, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1250, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1250, false, 'Batsman'),
        ],
        players: [
            p('David Warner', 'Marquee', 'Batsman', 150, 'Overseas', '2014 Mega Auction: Rs 5.5 Cr (SRH)'),
            p('Amit Mishra', 'Bowlers 1', 'Bowler', 200, 'Indian', '2014 Mega Auction: Rs 4.75 Cr (SRH)'),
            p('Bhuvneshwar Kumar', 'Bowlers 1', 'Bowler', 150, 'Indian', '2014 Mega Auction: Rs 4.25 Cr (SRH)'),
            p('Aaron Finch', 'Batters 1', 'Batsman', 100, 'Overseas', '2014 Mega Auction: Rs 4 Cr (SRH)'),
            p('Darren Sammy', 'All-rounders 1', 'All-rounder', 100, 'Overseas', '2014 Mega Auction: Rs 3.5 Cr (SRH)'),
        ],
    },
    {
        year: 2015,
        name: 'IPL 2015',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'SRH'], 6300, 27, 9),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1250, false, 'WK'),
            r('MI', 'Rohit Sharma', 1250, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1250, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1250, false, 'Batsman'),
            r('SRH', 'Shikhar Dhawan', 1250, false, 'Batsman'),
            r('SRH', 'David Warner', 550, true, 'Batsman'),
        ],
        players: [
            p('Yuvraj Singh', 'Marquee', 'All-rounder', 200, 'Indian', '2015 Auction: Rs 16 Cr (DD)'),
            p('Dinesh Karthik', 'Wicketkeepers 1', 'WK', 200, 'Indian', '2015 Auction: Rs 10.5 Cr (RCB)'),
        ],
    },
    {
        year: 2016,
        name: 'IPL 2016',
        bidIncrement: 25,
        teams: buildTeams(['MI', 'RCB', 'KKR', 'DD', 'KXIP', 'SRH', 'GL', 'RPS'], 6600, 27, 9),
        retainedPlayers: [
            r('RPS', 'MS Dhoni', 1250, false, 'WK'),
            r('RPS', 'Ajinkya Rahane', 800, false, 'Batsman'),
            r('RPS', 'R Ashwin', 750, false, 'Bowler'),
            r('RPS', 'Faf du Plessis', 475, true, 'Batsman'),
            r('RPS', 'Steve Smith', 400, true, 'Batsman'),
            r('GL', 'Suresh Raina', 950, false, 'Batsman'),
            r('GL', 'Ravindra Jadeja', 550, false, 'All-rounder'),
            r('GL', 'James Faulkner', 510, true, 'All-rounder'),
            r('GL', 'Dwayne Bravo', 400, true, 'All-rounder'),
            r('GL', 'Brendon McCullum', 325, true, 'Batsman'),
            r('MI', 'Rohit Sharma', 1250, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1250, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1250, false, 'Batsman'),
            r('SRH', 'David Warner', 550, true, 'Batsman'),
        ],
        players: [
            p('Mitchell Marsh', 'All-rounders 1', 'All-rounder', 200, 'Overseas', '2016 Auction: Rs 4.8 Cr (RPS)'),
            p('Murugan Ashwin', 'Uncapped Bowlers', 'Bowler', 10, 'Indian', '2016 Auction: Rs 4.5 Cr (RPS)'),
            p('Ishant Sharma', 'Bowlers 1', 'Bowler', 200, 'Indian', '2016 Auction: Rs 3.8 Cr (RPS)'),
            p('Kevin Pietersen', 'Marquee', 'Batsman', 200, 'Overseas', '2016 Auction: Rs 3.5 Cr (RPS)'),
            p('Praveen Kumar', 'Bowlers 1', 'Bowler', 50, 'Indian', '2016 Auction: Rs 3.5 Cr (GL)'),
            p('Dwayne Smith', 'All-rounders 1', 'All-rounder', 50, 'Overseas', '2016 Auction: Rs 2.3 Cr (GL)'),
            p('Dale Steyn', 'Marquee', 'Bowler', 150, 'Overseas', '2016 Auction: Rs 2.3 Cr (GL)'),
            p('Dinesh Karthik', 'Wicketkeepers 1', 'WK', 200, 'Indian', '2016 Auction: Rs 2.3 Cr (GL)'),
            p('Dhawal Kulkarni', 'Bowlers 1', 'Bowler', 50, 'Indian', '2016 Auction: Rs 2 Cr (GL)'),
            p('Irfan Pathan', 'All-rounders 1', 'All-rounder', 100, 'Indian', '2016 Auction: Rs 1 Cr (RPS)'),
            p('Thisara Perera', 'All-rounders 1', 'All-rounder', 100, 'Overseas', '2016 Auction: Rs 1 Cr (RPS)'),
            p('Aaron Finch', 'Batters 1', 'Batsman', 100, 'Overseas', '2016 Auction: Rs 1 Cr (GL)'),
            p('Eklavya Dwivedi', 'Uncapped WKs', 'WK', 20, 'Indian', '2016 Auction: Rs 1 Cr (GL)'),
            p('Rajat Bhatia', 'Uncapped All-rounders', 'All-rounder', 30, 'Indian', '2016 Auction: Rs 60L (RPS)'),
            p('Scott Boland', 'Bowlers 2', 'Bowler', 50, 'Overseas', '2016 Auction: Rs 50L (RPS)'),
            p('Ashok Dinda', 'Bowlers 2', 'Bowler', 50, 'Indian', '2016 Auction: Rs 50L (RPS)'),
            p('Andrew Tye', 'Bowlers 2', 'Bowler', 30, 'Overseas', '2016 Auction: Rs 50L (GL)'),
            p('Ishan Kishan', 'Uncapped WKs', 'WK', 10, 'Indian', '2016 Auction: Rs 35L (GL)'),
            p('Pravin Tambe', 'Uncapped Bowlers', 'Bowler', 10, 'Indian', '2016 Auction: Rs 20L (GL)'),
        ],
    },
    {
        year: 2017,
        name: 'IPL 2017',
        bidIncrement: 25,
        teams: buildTeams(['MI', 'RCB', 'KKR', 'DD', 'KXIP', 'SRH', 'GL', 'RPS'], 6600, 27, 9),
        retainedPlayers: [
            r('RPS', 'MS Dhoni', 1250, false, 'WK'),
            r('RPS', 'Steve Smith', 400, true, 'Batsman'),
            r('GL', 'Suresh Raina', 950, false, 'Batsman'),
            r('GL', 'Ravindra Jadeja', 550, false, 'All-rounder'),
            r('MI', 'Rohit Sharma', 1250, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1250, false, 'Batsman'),
            r('KKR', 'Gautam Gambhir', 1250, false, 'Batsman'),
            r('SRH', 'David Warner', 550, true, 'Batsman'),
        ],
        players: [
            p('Ben Stokes', 'Marquee', 'All-rounder', 200, 'Overseas', '2017 Auction: Rs 14.5 Cr (RPS)'),
            p('Tymal Mills', 'Bowlers 1', 'Bowler', 50, 'Overseas', '2017 Auction: Rs 12 Cr (RCB)'),
        ],
    },
    {
        year: 2018,
        name: 'IPL 2018',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DD', 'KXIP', 'RR', 'SRH'], 8000, 25, 8),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1500, false, 'WK'),
            r('CSK', 'Suresh Raina', 1100, false, 'Batsman'),
            r('CSK', 'Ravindra Jadeja', 700, false, 'All-rounder'),
            r('MI', 'Rohit Sharma', 1500, false, 'Batsman'),
            r('MI', 'Hardik Pandya', 1100, false, 'All-rounder'),
            r('MI', 'Jasprit Bumrah', 700, false, 'Bowler'),
            r('RCB', 'Virat Kohli', 1700, false, 'Batsman'),
            r('RCB', 'AB de Villiers', 1100, true, 'Batsman'),
            r('RCB', 'Sarfaraz Khan', 300, false, 'Batsman'),
            r('KKR', 'Sunil Narine', 1250, true, 'All-rounder'),
            r('KKR', 'Andre Russell', 850, true, 'All-rounder'),
            r('SRH', 'David Warner', 1250, true, 'Batsman'),
            r('SRH', 'Bhuvneshwar Kumar', 850, false, 'Bowler'),
            r('DD', 'Rishabh Pant', 1500, false, 'WK'),
            r('DD', 'Chris Morris', 1100, true, 'All-rounder'),
            r('DD', 'Shreyas Iyer', 700, false, 'Batsman'),
            r('KXIP', 'Axar Patel', 1250, false, 'All-rounder'),
            r('RR', 'Steve Smith', 1250, true, 'Batsman'),
        ],
        players: [
            p('Ben Stokes', 'Marquee', 'All-rounder', 200, 'Overseas', '2018 Mega Auction: Rs 12.5 Cr (RR)'),
            p('Jaydev Unadkat', 'Bowlers 1', 'Bowler', 150, 'Indian', '2018 Mega Auction: Rs 11.5 Cr (RR)'),
            p('Manish Pandey', 'Batters 1', 'Batsman', 100, 'Indian', '2018 Mega Auction: Rs 11 Cr (SRH)'),
            p('KL Rahul', 'Batters 1', 'WK', 200, 'Indian', '2018 Mega Auction: Rs 11 Cr (KXIP)'),
            p('Chris Lynn', 'Batters 1', 'Batsman', 200, 'Overseas', '2018 Mega Auction: Rs 9.6 Cr (KKR)'),
        ],
    },
    {
        year: 2019,
        name: 'IPL 2019',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'KXIP', 'RR', 'SRH'], 8200, 25, 8),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1500, false, 'WK'),
            r('MI', 'Rohit Sharma', 1500, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1700, false, 'Batsman'),
            r('KKR', 'Sunil Narine', 1250, true, 'All-rounder'),
            r('SRH', 'David Warner', 1250, true, 'Batsman'),
            r('DC', 'Rishabh Pant', 1500, false, 'WK'),
            r('KXIP', 'KL Rahul', 1100, false, 'WK'),
            r('RR', 'Steve Smith', 1250, true, 'Batsman'),
        ],
        players: [
            p('Varun Chakaravarthy', 'Uncapped Bowlers', 'Bowler', 20, 'Indian', '2019 Auction: Rs 8.4 Cr (KXIP)'),
            p('Jaydev Unadkat', 'Bowlers 1', 'Bowler', 150, 'Indian', '2019 Auction: Rs 8.4 Cr (RR)'),
            p('Sam Curran', 'All-rounders 1', 'All-rounder', 200, 'Overseas', '2019 Auction: Rs 7.2 Cr (KXIP)'),
            p('Colin Ingram', 'Batters 1', 'Batsman', 200, 'Overseas', '2019 Auction: Rs 6.4 Cr (DC)'),
            p('Shivam Dube', 'Uncapped All-rounders', 'All-rounder', 20, 'Indian', '2019 Auction: Rs 5 Cr (RCB)'),
            p('Mohammed Shami', 'Bowlers 1', 'Bowler', 100, 'Indian', '2019 Auction: Rs 4.8 Cr (KXIP)'),
        ],
    },
    {
        year: 2020,
        name: 'IPL 2020',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'KXIP', 'RR', 'SRH'], 8500, 25, 8),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1500, false, 'WK'),
            r('MI', 'Rohit Sharma', 1500, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1700, false, 'Batsman'),
            r('KKR', 'Andre Russell', 850, true, 'All-rounder'),
            r('SRH', 'David Warner', 1250, true, 'Batsman'),
            r('DC', 'Shreyas Iyer', 700, false, 'Batsman'),
            r('KXIP', 'KL Rahul', 1100, false, 'WK'),
            r('RR', 'Steve Smith', 1250, true, 'Batsman'),
        ],
        players: [
            p('Pat Cummins', 'Marquee', 'Bowler', 200, 'Overseas', '2020 Auction: Rs 15.5 Cr (KKR)'),
            p('Glenn Maxwell', 'Marquee', 'All-rounder', 200, 'Overseas', '2020 Auction: Rs 10.75 Cr (KXIP)'),
            p('Chris Morris', 'All-rounders 1', 'All-rounder', 150, 'Overseas', '2020 Auction: Rs 10 Cr (RCB)'),
            p('Sheldon Cottrell', 'Bowlers 1', 'Bowler', 50, 'Overseas', '2020 Auction: Rs 8.5 Cr (KXIP)'),
            p('Nathan Coulter-Nile', 'Bowlers 1', 'Bowler', 100, 'Overseas', '2020 Auction: Rs 8 Cr (MI)'),
        ],
    },
    {
        year: 2021,
        name: 'IPL 2021',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH'], 8500, 25, 8),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1500, false, 'WK'),
            r('MI', 'Rohit Sharma', 1500, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1700, false, 'Batsman'),
            r('KKR', 'Andre Russell', 850, true, 'All-rounder'),
            r('SRH', 'David Warner', 1250, true, 'Batsman'),
            r('DC', 'Rishabh Pant', 1500, false, 'WK'),
            r('PBKS', 'KL Rahul', 1100, false, 'WK'),
            r('RR', 'Sanju Samson', 800, false, 'WK'),
        ],
        players: [
            p('Chris Morris', 'Marquee', 'All-rounder', 75, 'Overseas', '2021 Auction: Rs 16.25 Cr (RR)'),
            p('Kyle Jamieson', 'All-rounders 1', 'All-rounder', 75, 'Overseas', '2021 Auction: Rs 15 Cr (RCB)'),
            p('Glenn Maxwell', 'Marquee', 'All-rounder', 200, 'Overseas', '2021 Auction: Rs 14.25 Cr (RCB)'),
        ],
    },
    {
        year: 2022,
        name: 'IPL 2022',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'], 9000, 25, 8),
        retainedPlayers: [
            r('GT', 'Hardik Pandya', 1500, false, 'All-rounder'),
            r('GT', 'Rashid Khan', 1500, true, 'Bowler'),
            r('GT', 'Shubman Gill', 800, false, 'Batsman'),
            r('LSG', 'KL Rahul', 1700, false, 'WK'),
            r('LSG', 'Marcus Stoinis', 920, true, 'All-rounder'),
            r('LSG', 'Ravi Bishnoi', 400, false, 'Bowler'),
            r('CSK', 'Ravindra Jadeja', 1600, false, 'All-rounder'),
            r('CSK', 'MS Dhoni', 1200, false, 'WK'),
            r('MI', 'Rohit Sharma', 1600, false, 'Batsman'),
            r('MI', 'Jasprit Bumrah', 1200, false, 'Bowler'),
            r('RCB', 'Virat Kohli', 1500, false, 'Batsman'),
            r('DC', 'Rishabh Pant', 1600, false, 'WK'),
            r('RR', 'Sanju Samson', 1400, false, 'WK'),
        ],
        players: [
            p('Lockie Ferguson', 'Bowlers 1', 'Bowler', 200, 'Overseas', '2022 Mega Auction: Rs 10 Cr (GT)'),
            p('Avesh Khan', 'Uncapped Bowlers', 'Bowler', 20, 'Indian', '2022 Mega Auction: Rs 10 Cr (LSG)'),
            p('Rahul Tewatia', 'Uncapped All-rounders', 'All-rounder', 40, 'Indian', '2022 Mega Auction: Rs 9 Cr (GT)'),
            p('Jason Holder', 'All-rounders 1', 'All-rounder', 150, 'Overseas', '2022 Mega Auction: Rs 8.75 Cr (LSG)'),
            p('Krunal Pandya', 'All-rounders 1', 'All-rounder', 200, 'Indian', '2022 Mega Auction: Rs 8.25 Cr (LSG)'),
            p('Mark Wood', 'Bowlers 1', 'Bowler', 200, 'Overseas', '2022 Mega Auction: Rs 7.5 Cr (LSG)'),
            p('Quinton de Kock', 'Marquee', 'WK', 200, 'Overseas', '2022 Mega Auction: Rs 6.75 Cr (LSG)'),
            p('Mohammed Shami', 'Marquee', 'Bowler', 200, 'Indian', '2022 Mega Auction: Rs 6.25 Cr (GT)'),
            p('Deepak Hooda', 'All-rounders 1', 'All-rounder', 75, 'Indian', '2022 Mega Auction: Rs 5.75 Cr (LSG)'),
            p('Manish Pandey', 'Batters 1', 'Batsman', 100, 'Indian', '2022 Mega Auction: Rs 4.6 Cr (LSG)'),
            p('R Sai Kishore', 'Uncapped Bowlers', 'Bowler', 20, 'Indian', '2022 Mega Auction: Rs 3 Cr (GT)'),
            p('David Miller', 'Batters 1', 'Batsman', 100, 'Overseas', '2022 Mega Auction: Rs 3 Cr (GT)'),
            p('Abhinav Sadarangani', 'Uncapped Batters', 'Batsman', 20, 'Indian', '2022 Mega Auction: Rs 2.6 Cr (GT)'),
        ],
    },
    {
        year: 2023,
        name: 'IPL 2023',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'], 9500, 25, 8),
        retainedPlayers: [
            r('GT', 'Hardik Pandya', 1500, false, 'All-rounder'),
            r('LSG', 'KL Rahul', 1700, false, 'WK'),
            r('CSK', 'MS Dhoni', 1200, false, 'WK'),
            r('MI', 'Rohit Sharma', 1600, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1500, false, 'Batsman'),
            r('RR', 'Sanju Samson', 1400, false, 'WK'),
        ],
        players: [
            p('Sam Curran', 'Marquee', 'All-rounder', 200, 'Overseas', '2023 Auction: Rs 18.5 Cr (PBKS)'),
            p('Cameron Green', 'All-rounders 1', 'All-rounder', 200, 'Overseas', '2023 Auction: Rs 17.5 Cr (MI)'),
            p('Ben Stokes', 'Marquee', 'All-rounder', 200, 'Overseas', '2023 Auction: Rs 16.25 Cr (CSK)'),
        ],
    },
    {
        year: 2024,
        name: 'IPL 2024',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'], 10000, 25, 8),
        retainedPlayers: [
            r('CSK', 'MS Dhoni', 1200, false, 'WK'),
            r('MI', 'Hardik Pandya', 1500, false, 'All-rounder'),
            r('MI', 'Rohit Sharma', 1600, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 1500, false, 'Batsman'),
            r('GT', 'Shubman Gill', 800, false, 'Batsman'),
            r('LSG', 'KL Rahul', 1700, false, 'WK'),
            r('RR', 'Sanju Samson', 1400, false, 'WK'),
        ],
        players: [
            p('Mitchell Starc', 'Marquee', 'Bowler', 200, 'Overseas', '2024 Auction: Rs 24.75 Cr (KKR)'),
            p('Pat Cummins', 'Marquee', 'Bowler', 200, 'Overseas', '2024 Auction: Rs 20.5 Cr (SRH)'),
        ],
    },
    {
        year: 2025,
        name: 'IPL 2025',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'], 12000, 25, 8),
        retainedPlayers: [
            r('CSK', 'Ruturaj Gaikwad', 1800, false, 'Batsman'),
            r('CSK', 'Matheesha Pathirana', 1300, true, 'Bowler'),
            r('CSK', 'Shivam Dube', 1200, false, 'All-rounder'),
            r('CSK', 'Ravindra Jadeja', 1800, false, 'All-rounder'),
            r('CSK', 'MS Dhoni', 400, false, 'WK'),
            r('MI', 'Jasprit Bumrah', 1800, false, 'Bowler'),
            r('MI', 'Suryakumar Yadav', 1635, false, 'Batsman'),
            r('MI', 'Hardik Pandya', 1635, false, 'All-rounder'),
            r('MI', 'Rohit Sharma', 1630, false, 'Batsman'),
            r('MI', 'Tilak Varma', 800, false, 'Batsman'),
            r('RCB', 'Virat Kohli', 2100, false, 'Batsman'),
            r('RCB', 'Rajat Patidar', 1100, false, 'Batsman'),
            r('RCB', 'Yash Dayal', 500, false, 'Bowler'),
            r('SRH', 'Heinrich Klaasen', 2300, true, 'WK'),
            r('SRH', 'Pat Cummins', 1800, true, 'Bowler'),
            r('SRH', 'Abhishek Sharma', 1400, false, 'All-rounder'),
            r('SRH', 'Travis Head', 1400, true, 'Batsman'),
            r('SRH', 'Nitish Kumar Reddy', 600, false, 'All-rounder'),
        ],
        players: [
            p('Rishabh Pant', 'Marquee', 'WK', 200, 'Indian', '2025 Mega Auction: Rs 27 Cr (LSG)'),
            p('Shreyas Iyer', 'Marquee', 'Batsman', 200, 'Indian', '2025 Mega Auction: Rs 26.75 Cr (PBKS)'),
            p('Venkatesh Iyer', 'All-rounders 1', 'All-rounder', 200, 'Indian', '2025 Mega Auction: Rs 23.75 Cr (KKR)'),
            p('Jos Buttler', 'Marquee', 'WK', 200, 'Overseas', '2025 Mega Auction: Rs 15.75 Cr (GT)'),
        ],
    },
    {
        year: 2026,
        name: 'IPL 2026',
        bidIncrement: 25,
        teams: buildTeams(['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'], 12500, 25, 8),
        retainedPlayers: [
            r('CSK', 'Ruturaj Gaikwad', 1800, false, 'Batsman'),
            r('CSK', 'MS Dhoni', 400, false, 'WK'),
            r('MI', 'Hardik Pandya', 1635, false, 'All-rounder'),
            r('MI', 'Jasprit Bumrah', 1800, false, 'Bowler'),
            r('RCB', 'Virat Kohli', 2100, false, 'Batsman'),
            r('SRH', 'Pat Cummins', 1800, true, 'Bowler'),
            r('LSG', 'Rishabh Pant', 2700, false, 'WK'),
            r('PBKS', 'Shreyas Iyer', 2675, false, 'Batsman'),
        ],
        players: [
            p('Cameron Green', 'Marquee', 'All-rounder', 200, 'Overseas', '2026 Auction: Rs 25.2 Cr (KKR)'),
            p('Prashant Veer', 'Uncapped All-rounders', 'All-rounder', 30, 'Indian', '2026 Auction: Rs 14.2 Cr (CSK)'),
            p('Kartik Sharma', 'Uncapped WKs', 'WK', 30, 'Indian', '2026 Auction: Rs 14.2 Cr (CSK)'),
        ],
    },
];

async function run() {
    await initDb();

    for (const s of SEASONS) {
        const existing = await db.get('SELECT id FROM seasons WHERE name = ?', [s.name]);
        if (existing) {
            await engine.switchSeason(existing.id);
            await engine.importSetup({
                players: s.players,
                teams: s.teams,
                retainedPlayers: s.retainedPlayers,
                bidIncrement: s.bidIncrement,
            });
            console.log(`Updated ${s.name} (${existing.id}) — ${s.teams.length} teams, ${s.retainedPlayers.length} retained, ${s.players.length} auction`);
        } else {
            const created = await engine.createSeason({
                name: s.name,
                year: s.year,
                players: s.players,
                teams: s.teams,
                retainedPlayers: s.retainedPlayers,
                bidIncrement: s.bidIncrement,
            });
            console.log(`Created ${s.name} (${created.id}) — ${s.teams.length} teams, ${s.retainedPlayers.length} retained, ${s.players.length} auction`);
        }
    }

    // Ensure IPL 2027 remains the active default season
    await engine.switchSeason('season-ipl-2027');
    const active = await db.get('SELECT id, name, year, is_active FROM seasons WHERE is_active = 1');
    const totalSeasons = await db.get('SELECT COUNT(*) as cnt FROM seasons');
    console.log(`Active default season: ${active.name} (${active.id}). Total seasons in DB: ${totalSeasons.cnt}`);
    process.exit(0);
}

run().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
