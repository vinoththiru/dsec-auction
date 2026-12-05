# DSEC Auction — Player Photo Workflow

Strictly local, non-commercial workflow for generating placeholder player avatars and linking manually-provided, authorized photos.

## Folder Structure
```
Auction/
├── ipl-2027-players.xlsx     # Input player list (282 players)
├── player_photos/            # Generated 300x300px initials avatars (.jpg)
├── missing_photos.csv        # Checklist of all players & expected filenames
├── public/
│   └── photos/               # Drop your own real/authorized photos here
├── data/
│   └── auction.db            # Local SQLite database
└── scripts/
    ├── generate_avatars.py   # Part 1: Initials avatar generator
    └── link_photos.py        # Part 2: Links public/photos/ into DB
```

## Prerequisites
```powershell
pip install pillow pandas openpyxl
# Optional (only if linking directly to cloud PostgreSQL via DATABASE_URL):
pip install psycopg2-binary
```

## Part 1: Generate Initials Avatars
```powershell
python scripts/generate_avatars.py
```
- Creates 300×300px JPEG avatars (< 100 KB) color-coded by role (`Batter` = blue, `Bowler` = red, `All-rounder` = green, `WK` = orange).
- Skips files that already exist (resumable).
- Writes `missing_photos.csv` listing every player's expected filename (`{Set_Code}_{Full_Name}.jpg`).

## Part 2: Link Manually-Provided Real Photos
1. Place any authorized `.jpg`, `.jpeg`, `.png`, or `.webp` player photos into `public/photos/` (named like `BA1_Daryl_Mitchell.jpg` or `Daryl_Mitchell.jpg`).
2. Run:
```powershell
python scripts/link_photos.py
```
- Matches each file in `public/photos/` (exact or fuzzy match) to its player in `data/auction.db` (or `DATABASE_URL` if set) and updates `players.photo_url` to `/photos/<filename>`.
- Real photos in `public/photos/` automatically take priority over generated avatars in the DSEC Auction UI.
