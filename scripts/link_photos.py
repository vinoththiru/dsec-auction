"""
DSEC Auction — Part 2: Manual Authorized Photo Linker

Scans `public/photos/` for manually-provided player images, matches them to
players in the DSEC Auction database (SQLite `data/auction.db` or PostgreSQL
via `DATABASE_URL`), and updates `players.photo_url` to `/photos/<filename>`.

Manually-provided photos in `public/photos/` always take priority over
generated placeholder avatars in `player_photos/`.
"""

import os
import re
import sqlite3
from difflib import SequenceMatcher
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PUBLIC_PHOTOS_DIR = ROOT_DIR / "public" / "photos"
SQLITE_DB_PATH = Path(os.environ.get("DSEC_DB_PATH") or (ROOT_DIR / "data" / "auction.db"))
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def normalize_key(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text).lower())


def match_file_to_player(stem: str, players: list[dict]) -> dict | None:
    norm_stem = normalize_key(stem)

    # 1. Exact match on `<SetCode><PlayerName>` or `<PlayerName>`
    for p in players:
        set_and_name = normalize_key(f"{p['set_name']}_{p['name']}")
        only_name = normalize_key(p["name"])
        if norm_stem == set_and_name or norm_stem == only_name:
            return p

    # 2. Fuzzy match fallback (>= 0.80 similarity)
    best_player = None
    best_score = 0.0
    for p in players:
        candidates = [
            normalize_key(f"{p['set_name']}_{p['name']}"),
            normalize_key(p["name"]),
        ]
        for cand in candidates:
            score = SequenceMatcher(None, norm_stem, cand).ratio()
            if score > best_score:
                best_score = score
                best_player = p

    return best_player if best_score >= 0.80 else None


def get_players_sqlite(conn):
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        """
        SELECT p.id, p.name, p.photo_url, s.name AS set_name
        FROM players p
        JOIN sets s ON p.set_id = s.id
        WHERE s.name != 'Retained'
        """
    ).fetchall()
    return [dict(r) for r in rows]


def main():
    PUBLIC_PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    files = [
        f for f in PUBLIC_PHOTOS_DIR.iterdir()
        if f.is_file() and f.suffix.lower() in IMAGE_EXTS
    ]

    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        import psycopg2  # optional, only needed for cloud Postgres
        conn = psycopg2.connect(database_url)
        cur = conn.cursor()
        cur.execute(
            """
            SELECT p.id, p.name, p.photo_url, s.name AS set_name
            FROM players p
            JOIN sets s ON p.set_id = s.id
            WHERE s.name != 'Retained'
            """
        )
        cols = [d[0] for d in cur.description]
        players = [dict(zip(cols, r)) for r in cur.fetchall()]
    else:
        if not SQLITE_DB_PATH.exists():
            raise FileNotFoundError(f"SQLite database not found at {SQLITE_DB_PATH}")
        conn = sqlite3.connect(SQLITE_DB_PATH)
        players = get_players_sqlite(conn)

    updated = []
    unmatched_files = []

    for f in files:
        matched = match_file_to_player(f.stem, players)
        if not matched:
            unmatched_files.append(f.name)
            continue

        photo_url = f"/photos/{f.name}"
        if database_url:
            cur.execute("UPDATE players SET photo_url = %s WHERE id = %s", (photo_url, matched["id"]))
        else:
            conn.execute("UPDATE players SET photo_url = ? WHERE id = ?", (photo_url, matched["id"]))

        matched["photo_url"] = photo_url
        updated.append((matched["set_name"], matched["name"], photo_url))

    conn.commit()
    conn.close()

    using_placeholders = sum(1 for p in players if not p.get("photo_url"))

    print("=== Manual Photo Linking Summary ===")
    print(f"Total auction players: {len(players)}")
    print(f"Updated with real photos from public/photos/: {len(updated)}")
    print(f"Still using placeholders: {using_placeholders}")
    if updated:
        print("\nLinked players:")
        for set_name, name, url in updated:
            print(f"  - [{set_name}] {name} -> {url}")
    if unmatched_files:
        print("\nUnmatched files in public/photos/ (check naming):")
        for fname in unmatched_files:
            print(f"  - {fname}")


if __name__ == "__main__":
    main()
