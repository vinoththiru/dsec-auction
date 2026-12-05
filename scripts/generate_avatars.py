"""
DSEC Auction — Part 1: Initials Avatar Generator

Generates 300x300px (< 100 KB) JPEG placeholder avatars for every player in
`ipl-2027-players.xlsx`, color-coded by Specialism/Role, and outputs
`missing_photos.csv` for manual replacement with authorized photos later.

Strictly local generation — no web scraping or external image downloading.
"""

import os
import re
from pathlib import Path
import pandas as pd
from PIL import Image, ImageDraw, ImageFont

ROOT_DIR = Path(__file__).resolve().parent.parent
INPUT_EXCEL = ROOT_DIR / "ipl-2027-players.xlsx"
OUTPUT_DIR = ROOT_DIR / "player_photos"
MISSING_CSV = ROOT_DIR / "missing_photos.csv"

# Background colors per Specialism / Role
ROLE_COLORS = {
    "batter": ("#1d4ed8", "#1e3a8a"),       # Blue
    "batsman": ("#1d4ed8", "#1e3a8a"),      # Blue
    "bowler": ("#dc2626", "#7f1d1d"),       # Red
    "all-rounder": ("#16a34a", "#14532d"),  # Green
    "allrounder": ("#16a34a", "#14532d"),   # Green
    "wicketkeeper": ("#ea580c", "#7c2d12"), # Orange
    "wk": ("#ea580c", "#7c2d12"),           # Orange
}
DEFAULT_COLORS = ("#334155", "#0f172a")


def sanitize_filename_part(value: str) -> str:
    cleaned = re.sub(r"\s+", "_", str(value).strip())
    return re.sub(r"[^A-Za-z0-9_\-]", "", cleaned)


def get_initials(full_name: str) -> str:
    parts = [p for p in str(full_name).strip().split() if p]
    if not parts:
        return "PL"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def load_font(size: int):
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def create_avatar(initials: str, set_code: str, role: str, dest_path: Path) -> None:
    role_key = str(role).strip().lower()
    bg_hex, accent_hex = ROLE_COLORS.get(role_key, DEFAULT_COLORS)

    size = 300
    img = Image.new("RGB", (size, size), bg_hex)
    draw = ImageDraw.Draw(img)

    # Subtle outer accent border & inner circle for broadcast card look
    draw.rectangle([0, 0, size - 1, size - 1], outline=accent_hex, width=10)
    draw.ellipse([36, 26, size - 36, size - 46], fill=accent_hex, outline="#ffffff", width=3)

    # Centered initials
    font_main = load_font(104)
    bbox = draw.textbbox((0, 0), initials, font=font_main)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    draw.text(
        ((size - text_w) / 2 - bbox[0], (size - text_h) / 2 - bbox[1] - 12),
        initials,
        fill="#ffffff",
        font=font_main,
    )

    # Bottom Set + Role label
    font_sub = load_font(20)
    sub_text = f"{set_code} • {role}".upper()
    sb = draw.textbbox((0, 0), sub_text, font=font_sub)
    sw = sb[2] - sb[0]
    draw.text(((size - sw) / 2, size - 42), sub_text, fill="#e2e8f0", font=font_sub)

    # Compress to JPEG under 100 KB
    quality = 88
    while quality >= 40:
        img.save(dest_path, format="JPEG", quality=quality, optimize=True)
        if dest_path.stat().st_size <= 100 * 1024:
            break
        quality -= 8


def main():
    if not INPUT_EXCEL.exists():
        raise FileNotFoundError(f"Could not find {INPUT_EXCEL}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_excel(INPUT_EXCEL)

    generated = 0
    skipped = 0
    missing_rows = []

    for _, row in df.iterrows():
        set_code = str(row.get("Set Code") or row.get("Set") or "SET1").strip()

        if "Player Name" in df.columns and pd.notna(row.get("Player Name")):
            full_name = str(row["Player Name"]).strip()
        else:
            first = str(row.get("First Name", "")).strip()
            surname = str(row.get("Surname", "")).strip()
            full_name = f"{first} {surname}".strip()

        role = str(row.get("Specialism") or row.get("Role") or "Batsman").strip()
        if not full_name:
            continue

        filename = f"{sanitize_filename_part(set_code)}_{sanitize_filename_part(full_name)}.jpg"
        dest_path = OUTPUT_DIR / filename

        if dest_path.exists():
            skipped += 1
        else:
            initials = get_initials(full_name)
            create_avatar(initials, set_code, role, dest_path)
            generated += 1

        missing_rows.append(
            {
                "Set Code": set_code,
                "Player Name": full_name,
                "Role": role,
                "Expected Filename": filename,
            }
        )

    pd.DataFrame(missing_rows).to_csv(MISSING_CSV, index=False)
    print(f"Processed {len(missing_rows)} players.")
    print(f"Generated: {generated} | Skipped (already existed): {skipped}")
    print(f"Checklist written to: {MISSING_CSV}")


if __name__ == "__main__":
    main()
