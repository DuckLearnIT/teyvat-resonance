#!/usr/bin/env python3
"""
Expand catalog.json & albums.json with official Honkai Impact 3rd (HOYO-MiX) soundtracks,
preserving all existing Genshin Impact, Honkai: Star Rail, and Minecraft tracks intact.
"""

from __future__ import annotations

import concurrent.futures
import json
import math
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "public" / "data"
REPORT_PATH = ROOT_DIR / "scripts" / "catalog_report.json"

ITUNES_LOOKUP_API = "https://itunes.apple.com/lookup"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

FEATURE_KEYS = [
    "energy",
    "valence",
    "calmness",
    "epicness",
    "acousticness",
    "melancholy",
    "tempo",
    "vocalPresence",
]

MOOD_CENTROIDS: dict[str, dict[str, float]] = {
    "chill": {"energy": 0.25, "valence": 0.58, "calmness": 0.88, "epicness": 0.14, "acousticness": 0.86, "melancholy": 0.22, "tempo": 0.28, "vocalPresence": 0.15},
    "focus": {"energy": 0.34, "valence": 0.48, "calmness": 0.76, "epicness": 0.22, "acousticness": 0.82, "melancholy": 0.26, "tempo": 0.40, "vocalPresence": 0.08},
    "melancholy": {"energy": 0.24, "valence": 0.18, "calmness": 0.72, "epicness": 0.30, "acousticness": 0.80, "melancholy": 0.88, "tempo": 0.25, "vocalPresence": 0.35},
    "epic": {"energy": 0.90, "valence": 0.45, "calmness": 0.10, "epicness": 0.94, "acousticness": 0.32, "melancholy": 0.22, "tempo": 0.88, "vocalPresence": 0.40},
    "joyful": {"energy": 0.68, "valence": 0.88, "calmness": 0.42, "epicness": 0.32, "acousticness": 0.72, "melancholy": 0.08, "tempo": 0.68, "vocalPresence": 0.22},
    "night": {"energy": 0.14, "valence": 0.38, "calmness": 0.95, "epicness": 0.10, "acousticness": 0.90, "melancholy": 0.45, "tempo": 0.16, "vocalPresence": 0.12},
    "dramatic": {"energy": 0.74, "valence": 0.24, "calmness": 0.22, "epicness": 0.86, "acousticness": 0.48, "melancholy": 0.68, "tempo": 0.65, "vocalPresence": 0.60},
    "dreamy": {"energy": 0.36, "valence": 0.65, "calmness": 0.78, "epicness": 0.34, "acousticness": 0.78, "melancholy": 0.38, "tempo": 0.38, "vocalPresence": 0.42},
}

# Verified Official HOYO-MiX / Honkai Impact 3rd Apple iTunes Collection IDs (NO ZZZ / NO fan covers!)
HI3_COLLECTION_IDS = [
    1447414097,  # Onwards (Original Soundtrack) - includes Nightglow
    1472345190,  # Cyberangel (feat. Hanser) - Single
    1483309815,  # Dual-Ego (feat. HOYO-MiX) - Sa Ding Ding
    1500780609,  # Starfall: Impressions (feat. HOYO-MiX) - TIA RAY
    1508458501,  # A Post-Honkai Odyssey (Original Soundtrack)
    1521981578,  # Review (Original Soundtrack) - includes Honkai World Diva
    1523980682,  # Cooking with Valkyries II - EP
    1666688993,  # Rubia - Zhou Shen & HOYO-MiX
    1552943822,  # Yesterday (Original Soundtrack)
    1552962061,  # Alive (Original Soundtrack)
    1666509544,  # Moon Halo ("Everlasting Flames" Theme) - Single
    1575867902,  # ELF Academy (Original Soundtrack)
    1588198470,  # Oracle (APHO 2 Theme) - HOYO-MiX & Huang Xiaoyun
    1606131410,  # Regression ("Thus Spoke Apocalypse" Theme) - HOYO-MiX & Ayanga
    1607464992,  # Paradox (Original Soundtrack)
    1610183505,  # A Post-Honkai Odyssey 2 (Original Soundtrack)
    1637886046,  # ELYSIUM (Original Soundtrack)
    1639849225,  # TruE ("Because of You" Theme) - HOYO-MiX & Isabelle Huang
    1665581947,  # Golden Courtyard: New Year Wishes in Winter
    1674023621,  # The Day of Transcending Finality (Original Soundtrack)
    1675220939,  # Da Capo ("Graduation Trip" Theme) - Single
    1697040803,  # At the Fingertip of the Sea (Original Soundtrack)
    1727671791,  # Beyond the Stars (Original Game Soundtrack)
    1730014432,  # No Ceiling (Original Game Soundtrack) - Single
    1730444705,  # Before Setting Out (Original Game Soundtrack) - Single
    1749985672,  # Tides of Time Gone By (Original Soundtrack)
    1791709721,  # Dreams and Laments of the Forgotten Stars (Original Soundtrack)
    1852408485,  # Stars Inscribed Upon Open Skies (Original Soundtrack)
    6834280292,  # Looking Back from Beyond the Future (Original Soundtrack)
    6834276309,  # Songs Rippling Through Memories (Original Soundtrack)
]

HI3_LYRICAL_ANCHORS = {
    "moon halo",
    "nightglow",
    "rubia",
    "regression",
    "true",
    "dual-ego",
    "starfall",
    "cyberangel",
    "da capo",
    "befall",
    "honkai world diva",
    "houkai sekai no utahime",
    "oracle",
    "oaths",
    "no ceiling",
    "before setting out",
    "reburn",
    "girl inside",
    "lyin",
    "see you in the next world",
    "irreplaceble",
    "irreplaceable",
    "a fair night, a fair lady",
    "when sakura falls, my heart follows",
    "summer rhapsody",
    "as blossoms are, feathers gently turn life and death",
    "all within my grasp",
    "an invitation of silver snow and dreams",
    "ablaze in red, the clock ticks",
}

HI3_CHORAL_ANCHORS = {
    "for kevin",
    "the end of the end",
    "the flawless human",
    "from finality to origin",
    "finality",
    "demon kevin",
    "bipolar nightmare",
    "hail the queen",
    "battle of schicksal",
    "twisted chants",
    "false paradise",
}

HI3_GOLD_ANCHORS: dict[str, dict[str, float]] = {
    "moon halo": {"energy": 0.84, "valence": 0.44, "calmness": 0.22, "epicness": 0.96, "acousticness": 0.44, "melancholy": 0.72, "tempo": 0.76, "vocalPresence": 0.98},
    "nightglow": {"energy": 0.64, "valence": 0.16, "calmness": 0.36, "epicness": 0.92, "acousticness": 0.52, "melancholy": 0.95, "tempo": 0.56, "vocalPresence": 0.98},
    "rubia": {"energy": 0.46, "valence": 0.26, "calmness": 0.58, "epicness": 0.84, "acousticness": 0.76, "melancholy": 0.90, "tempo": 0.42, "vocalPresence": 0.98},
    "regression": {"energy": 0.54, "valence": 0.20, "calmness": 0.46, "epicness": 0.90, "acousticness": 0.68, "melancholy": 0.94, "tempo": 0.46, "vocalPresence": 0.98},
    "true": {"energy": 0.68, "valence": 0.38, "calmness": 0.38, "epicness": 0.92, "acousticness": 0.60, "melancholy": 0.82, "tempo": 0.58, "vocalPresence": 0.98},
    "dual-ego": {"energy": 0.86, "valence": 0.28, "calmness": 0.14, "epicness": 0.94, "acousticness": 0.24, "melancholy": 0.68, "tempo": 0.82, "vocalPresence": 0.97},
    "starfall": {"energy": 0.88, "valence": 0.42, "calmness": 0.16, "epicness": 0.95, "acousticness": 0.34, "melancholy": 0.56, "tempo": 0.84, "vocalPresence": 0.98},
    "cyberangel": {"energy": 0.94, "valence": 0.68, "calmness": 0.10, "epicness": 0.88, "acousticness": 0.14, "melancholy": 0.18, "tempo": 0.94, "vocalPresence": 0.96},
    "da capo": {"energy": 0.42, "valence": 0.46, "calmness": 0.68, "epicness": 0.76, "acousticness": 0.86, "melancholy": 0.84, "tempo": 0.38, "vocalPresence": 0.98},
    "befall": {"energy": 0.92, "valence": 0.22, "calmness": 0.10, "epicness": 0.97, "acousticness": 0.28, "melancholy": 0.62, "tempo": 0.86, "vocalPresence": 0.97},
    "honkai world diva": {"energy": 0.78, "valence": 0.26, "calmness": 0.22, "epicness": 0.94, "acousticness": 0.46, "melancholy": 0.78, "tempo": 0.74, "vocalPresence": 0.97},
    "oracle": {"energy": 0.82, "valence": 0.40, "calmness": 0.20, "epicness": 0.92, "acousticness": 0.36, "melancholy": 0.58, "tempo": 0.80, "vocalPresence": 0.97},
    "no ceiling": {"energy": 0.84, "valence": 0.76, "calmness": 0.22, "epicness": 0.80, "acousticness": 0.26, "melancholy": 0.22, "tempo": 0.84, "vocalPresence": 0.96},
    "before setting out": {"energy": 0.72, "valence": 0.86, "calmness": 0.36, "epicness": 0.68, "acousticness": 0.48, "melancholy": 0.16, "tempo": 0.76, "vocalPresence": 0.96},
    "for kevin": {"energy": 0.94, "valence": 0.20, "calmness": 0.08, "epicness": 0.98, "acousticness": 0.36, "melancholy": 0.72, "tempo": 0.88, "vocalPresence": 0.82},
    "elysia": {"energy": 0.36, "valence": 0.66, "calmness": 0.76, "epicness": 0.48, "acousticness": 0.84, "melancholy": 0.48, "tempo": 0.38, "vocalPresence": 0.08},
    "elysian realm": {"energy": 0.40, "valence": 0.52, "calmness": 0.72, "epicness": 0.56, "acousticness": 0.78, "melancholy": 0.54, "tempo": 0.42, "vocalPresence": 0.12},
    "the flawless human": {"energy": 0.62, "valence": 0.48, "calmness": 0.42, "epicness": 0.86, "acousticness": 0.66, "melancholy": 0.62, "tempo": 0.58, "vocalPresence": 0.78},
    "reburn": {"energy": 0.90, "valence": 0.62, "calmness": 0.12, "epicness": 0.86, "acousticness": 0.18, "melancholy": 0.20, "tempo": 0.90, "vocalPresence": 0.88},
}


def fetch_json(url: str, retries: int = 3, delay: float = 0.7) -> dict[str, Any]:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            last_err = exc
            time.sleep(delay * (attempt + 1))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def fetch_text(url: str, retries: int = 2) -> str:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as resp:
                return resp.read().decode("utf-8", errors="ignore")
        except Exception:
            time.sleep(0.45 * (attempt + 1))
    return ""


def slugify(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s.lower()).strip("-")
    return s or "item"


def normalize_key(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).lower()
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", s)
    s = re.sub(r"[^a-z0-9]+", "", s)
    return s


def clamp(val: float, lo: float = 0.02, hi: float = 0.98) -> float:
    return round(max(lo, min(hi, val)), 3)


def assign_moods(features: dict[str, float]) -> tuple[str, list[str]]:
    scored: list[tuple[float, str]] = []
    for mood_id, centroid in MOOD_CENTROIDS.items():
        dist_sq = sum((features[k] - centroid[k]) ** 2 for k in FEATURE_KEYS)
        sim = math.exp(-dist_sq / 0.28)
        scored.append((sim, mood_id))
    scored.sort(reverse=True)
    primary = scored[0][1]
    moods = [primary]
    for sim, mid in scored[1:3]:
        if sim >= scored[0][0] * 0.72 or len(moods) < 2:
            moods.append(mid)
    return primary, moods


def search_youtube_video_id(query: str) -> str:
    url = "https://www.youtube.com/results?" + urllib.parse.urlencode({"search_query": query})
    html = fetch_text(url)
    if not html:
        return ""
    vids = list(dict.fromkeys(re.findall(r'"videoId":"([A-Za-z0-9_-]{11})"', html)))
    return vids[0] if vids else ""


def clean_album_title(raw: str) -> str:
    s = re.sub(r"^崩坏3-", "Honkai Impact 3rd: ", raw)
    s = re.sub(
        r"\s*(\(|\[)(Honkai Impact 3rd\s*)?(Original\s*(Game\s*)?Soundtrack|OST|Honkai Impact 3rd Impressions)(\)|\])",
        "",
        s,
        flags=re.I,
    )
    s = re.sub(r"\s*-\s*(Single|EP)$", "", s, flags=re.I)
    s = re.sub(r"\s*\(feat\.[^)]+\)", "", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip(" -–")
    return s or raw


def detect_hi3_region(title: str, album: str) -> str:
    a = album.lower()
    t = title.lower()
    t_base = re.sub(r"\s*[\(\[].*?[\)\]]", "", t).strip()
    if any(
        k in a or t_base in HI3_LYRICAL_ANCHORS
        for k in (
            "moon halo",
            "regression",
            "rubia",
            "true",
            "dual-ego",
            "starfall",
            "cyberangel",
            "da capo",
            "no ceiling",
            "before setting out",
            "befall",
            "songs rippling",
        )
    ):
        if "post-honkai" not in a and "oracle" not in a:
            return "HI3 Animated Shorts"
    if any(k in a or k in t for k in ("elysium", "elysian", "elysia", "forely", "mobius", "flawless human")):
        return "Elysian Realm"
    if any(k in a or k in t for k in ("post-honkai", "oracle", "oaths")):
        return "APHO (St. Fountain)"
    if any(k in a or k in t for k in ("finality", "fingertip of the sea", "beyond the stars", "kevin", "lunar", "moon")):
        return "Moon & Finality"
    if any(k in a for k in ("tides of time", "dreams and laments", "stars inscribed", "looking back from beyond")):
        return "HI3 Part 2 (Mars)"
    return "Hyperion & Schicksal"


def compute_hi3_features(
    title: str, album: str, region: str, vocal_type: str, context: str
) -> dict[str, float]:
    t_low = title.lower().strip()
    t_base = re.sub(r"\s*[\(\[].*?[\)\]]", "", t_low).strip()
    for cand in (t_low, t_base):
        if cand in HI3_GOLD_ANCHORS and vocal_type != "instrumental":
            return dict(HI3_GOLD_ANCHORS[cand])

    priors = {
        "boss": {"energy": 0.90, "valence": 0.24, "calmness": 0.10, "epicness": 0.94, "acousticness": 0.24, "melancholy": 0.44, "tempo": 0.88, "vocalPresence": 0.10},
        "combat": {"energy": 0.86, "valence": 0.44, "calmness": 0.14, "epicness": 0.80, "acousticness": 0.22, "melancholy": 0.24, "tempo": 0.86, "vocalPresence": 0.06},
        "story": {"energy": 0.36, "valence": 0.30, "calmness": 0.68, "epicness": 0.56, "acousticness": 0.78, "melancholy": 0.72, "tempo": 0.36, "vocalPresence": 0.12},
        "character": {"energy": 0.68, "valence": 0.58, "calmness": 0.32, "epicness": 0.68, "acousticness": 0.42, "melancholy": 0.32, "tempo": 0.70, "vocalPresence": 0.14},
        "overworld": {"energy": 0.38, "valence": 0.50, "calmness": 0.72, "epicness": 0.34, "acousticness": 0.64, "melancholy": 0.36, "tempo": 0.42, "vocalPresence": 0.05},
    }
    f = dict(priors.get(context, priors["overworld"]))

    if region == "Elysian Realm":
        f["melancholy"] += 0.12
        f["acousticness"] += 0.10
    elif region == "Moon & Finality":
        f["epicness"] += 0.14
        f["melancholy"] += 0.10
    elif region == "APHO (St. Fountain)":
        f["energy"] += 0.08
        f["acousticness"] -= 0.12

    lex = f"{t_low} {album.lower()}"
    if any(k in lex for k in ("valkyrie", "cooking", "summer", "candy", "carnival", "fireworks", "happy", "spring", "elf", "golden courtyard")):
        f["valence"] += 0.24
        f["energy"] += 0.10
        f["melancholy"] -= 0.20
    if any(k in lex for k in ("dream", "sleep", "snow", "winter", "quiet", "peace", "memory", "memories", "lullaby", "starry", "moon", "soft", "gentle", "waltz", "sakura")):
        f["calmness"] += 0.16
        f["energy"] -= 0.14
    if any(k in lex for k in ("lament", "sorrow", "pain", "tears", "lonely", "loneliness", "forgotten", "fading", "elapse", "farewell", "fall", "ruin", "nightmare", "dark")):
        f["melancholy"] += 0.22
        f["valence"] -= 0.16
    if any(k in lex for k in ("battle", "war", "revolt", "raid", "blade", "flame", "blaze", "boss", "demon", "queen", "dragon", "erupt", "conflict", "burn", "storm", "hunt")):
        f["energy"] += 0.18
        f["epicness"] += 0.18
        f["calmness"] -= 0.18

    if vocal_type == "lyrical":
        f["vocalPresence"] = 0.95
        f["epicness"] = max(f["epicness"], 0.64)
    elif vocal_type == "choral":
        f["vocalPresence"] = 0.80
        f["epicness"] = max(f["epicness"], 0.80)
    else:
        f["vocalPresence"] = 0.04

    return {k: clamp(f[k]) for k in FEATURE_KEYS}


def harvest_hi3() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    print("\n=== HARVESTING HONKAI IMPACT 3RD ===")
    raw_tracks: list[dict[str, Any]] = []
    albums_out: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for cid in HI3_COLLECTION_IDS:
        res = fetch_json(f"{ITUNES_LOOKUP_API}?id={cid}&entity=song&limit=200")
        results = res.get("results", [])
        if not results:
            continue
        col = next((r for r in results if r.get("wrapperType") == "collection"), results[0])
        song_rows = [r for r in results if r.get("wrapperType") == "track"]
        if not song_rows:
            continue

        raw_cname = col.get("collectionName", "Honkai Impact 3rd OST")
        clean_alb = clean_album_title(raw_cname)
        art_600 = (col.get("artworkUrl100") or "").replace("100x100bb", "600x600bb")
        rel_date = (col.get("releaseDate") or "")[:10]
        alb_id = f"hi3-alb-{slugify(clean_alb)[:52]}-{str(cid)[-4:]}"

        alb_regions: dict[str, int] = {}
        vocal_cnt = 0
        added = 0

        for row in song_rows:
            tname = (row.get("trackName") or "").strip()
            if not tname:
                continue
            dkey = f"{normalize_key(clean_alb)}|{normalize_key(tname)}"
            # Avoid duplicate vocal track titles across single + compilation if identical clean title
            if dkey in seen_keys:
                continue
            seen_keys.add(dkey)

            t_low = tname.lower()
            t_base = re.sub(r"\s*[\(\[].*?[\)\]]", "", t_low).strip()
            artist_str = row.get("artistName") or col.get("artistName") or "HOYO-MiX"

            # Strict vocal detection (Instrumental always wins!)
            if re.search(r"(\binstrumental\b|off[- ]?vocal|karaoke|伴奏|\binst\.?\b|accompaniment)", t_low):
                vocal_type = "instrumental"
                vocal_lang = None
            elif (
                t_low in HI3_LYRICAL_ANCHORS
                or t_base in HI3_LYRICAL_ANCHORS
                or any(
                    v in artist_str.lower()
                    for v in (
                        "hanser",
                        "zhou shen",
                        "tanya chua",
                        "ayanga",
                        "isabelle huang",
                        "tia ray",
                        "sa ding",
                        "chalili",
                        "tetra",
                        "mika kobayashi",
                        "shang wenjie",
                        "黃霄雲",
                        "huang xiaoyun",
                        "marblue",
                        "陶典",
                    )
                )
                or "印象曲" in tname
                or "theme song" in raw_cname.lower()
                or "animated short" in raw_cname.lower()
                or "songs rippling through memories" in clean_alb.lower()
            ):
                vocal_type = "lyrical"
                vocal_lang = "English / JP / CN Vocal"
            elif t_low in HI3_CHORAL_ANCHORS or t_base in HI3_CHORAL_ANCHORS:
                vocal_type = "choral"
                vocal_lang = "Choir / Opera"
            else:
                vocal_type = "instrumental"
                vocal_lang = None

            if any(k in t_low for k in ("kevin", "boss", "queen", "finality", "end of the end", "nightmare", "benares", "heimdall", "dragon")):
                context = "boss"
            elif any(k in t_low for k in ("battle", "war", "raid", "revolt", "rave", "combat", "conflict", "erupt", "blaze", "burn", "cyberangel", "dual-ego")):
                context = "combat"
            elif vocal_type == "lyrical" or any(k in clean_alb.lower() for k in ("animated short", "cooking", "golden courtyard", "songs rippling")):
                context = "story"
            elif any(k in t_low for k in ("elysia", "kiana", "mobius", "sakura", "welt", "flawless human")):
                context = "character"
            else:
                context = "overworld"

            region = detect_hi3_region(tname, clean_alb)
            alb_regions[region] = alb_regions.get(region, 0) + 1
            if vocal_type != "instrumental":
                vocal_cnt += 1

            dur_sec = max(15, round((row.get("trackTimeMillis") or 140000) / 1000))
            t_cover = (row.get("artworkUrl100") or "").replace("100x100bb", "600x600bb") or art_600

            vocalists = []
            for part in re.split(r"[,&]", artist_str):
                p_clean = part.strip()
                if p_clean and "hoyo-mix" not in p_clean.lower():
                    vocalists.append(p_clean)

            features = compute_hi3_features(tname, clean_alb, region, vocal_type, context)
            primary_mood, moods = assign_moods(features)

            raw_tracks.append({
                "id": f"hi3-{slugify(clean_alb)[:24]}-{slugify(tname)[:32]}-{row.get('trackNumber') or 0}-{str(cid)[-3:]}",
                "game": "hi3",
                "title": tname,
                "albumId": alb_id,
                "album": clean_alb,
                "disc": row.get("discNumber") or 1,
                "trackNumber": row.get("trackNumber") or 1,
                "releaseDate": (row.get("releaseDate") or rel_date)[:10] or None,
                "durationSec": dur_sec,
                "region": region,
                "context": context,
                "vocalType": vocal_type,
                "hasVocals": vocal_type != "instrumental",
                "vocalLanguage": vocal_lang,
                "vocalists": vocalists[:4],
                "composers": ["HOYO-MiX"],
                "instruments": [],
                "youtubeId": "",
                "previewUrl": row.get("previewUrl") or None,
                "coverUrl": t_cover,
                "features": features,
                "moods": moods,
                "primaryMood": primary_mood,
            })
            added += 1

        if added > 0:
            prim_reg = max(alb_regions.items(), key=lambda kv: kv[1])[0]
            albums_out.append({
                "id": alb_id,
                "game": "hi3",
                "title": clean_alb,
                "releaseDate": rel_date or None,
                "group": "Honkai Impact 3rd",
                "type": "Original Game Soundtracks",
                "coverUrl": art_600,
                "trackCount": added,
                "vocalCount": vocal_cnt,
                "playableCount": added,
                "primaryRegion": prim_reg,
            })

    # Ensure iconic "Befall" (Will of the Herrscher theme by Shang Wenjie & HOYO-MiX) is always present!
    if not any("befall" in t["title"].lower() for t in raw_tracks):
        befall_feat = dict(HI3_GOLD_ANCHORS["befall"])
        p_mood, moods = assign_moods(befall_feat)
        befall_alb_id = "hi3-alb-will-of-the-herrscher"
        raw_tracks.insert(
            0,
            {
                "id": "hi3-will-of-the-herrscher-befall-1",
                "game": "hi3",
                "title": "Befall",
                "albumId": befall_alb_id,
                "album": "Befall (Will of the Herrscher Theme)",
                "disc": 1,
                "trackNumber": 1,
                "releaseDate": "2018-08-03",
                "durationSec": 212,
                "region": "HI3 Animated Shorts",
                "context": "boss",
                "vocalType": "lyrical",
                "hasVocals": True,
                "vocalLanguage": "English Vocal",
                "vocalists": ["Shang Wenjie"],
                "composers": ["HOYO-MiX", "Cai Jinhan"],
                "instruments": [],
                "youtubeId": "",
                "coverUrl": albums_out[0]["coverUrl"] if albums_out else "",
                "features": befall_feat,
                "moods": moods,
                "primaryMood": p_mood,
            },
        )
        albums_out.insert(
            0,
            {
                "id": befall_alb_id,
                "game": "hi3",
                "title": "Befall (Will of the Herrscher Theme)",
                "releaseDate": "2018-08-03",
                "group": "Honkai Impact 3rd",
                "type": "Animated Short Theme",
                "coverUrl": albums_out[0]["coverUrl"] if albums_out else "",
                "trackCount": 1,
                "vocalCount": 1,
                "playableCount": 1,
                "primaryRegion": "HI3 Animated Shorts",
            },
        )

    print(f"  Resolving YouTube videoIds for {len(raw_tracks)} official Honkai Impact 3rd tracks...")

    def _resolve_hi3_yt(trk: dict[str, Any]) -> None:
        title = trk["title"]
        if trk["vocalType"] == "lyrical":
            q = f'"{title}" "Honkai Impact 3rd" HOYO-MiX official'
        else:
            q = f'"{title}" HOYO-MiX "Honkai Impact 3rd" OST'
        vid = search_youtube_video_id(q)
        if not vid:
            vid = search_youtube_video_id(f'{title} HOYO-MiX Honkai Impact 3')
        trk["youtubeId"] = vid or None
        # Fallback cover from YouTube HQ thumbnail if iTunes cover was missing
        if not trk.get("coverUrl") and vid:
            trk["coverUrl"] = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"

    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        list(ex.map(_resolve_hi3_yt, raw_tracks))

    playable_by_alb: dict[str, int] = {}
    for t in raw_tracks:
        if t.get("youtubeId"):
            playable_by_alb[t["albumId"]] = playable_by_alb.get(t["albumId"], 0) + 1
    for a in albums_out:
        a["playableCount"] = playable_by_alb.get(a["id"], 0)

    resolved_cnt = sum(1 for t in raw_tracks if t.get("youtubeId"))
    vocal_total = sum(1 for t in raw_tracks if t.get("hasVocals"))
    print(f"  HI3 playable YouTube coverage: {resolved_cnt}/{len(raw_tracks)} ({vocal_total} vocal tracks!)")
    return raw_tracks, albums_out


def main() -> None:
    t0 = time.time()
    cat_path = DATA_DIR / "catalog.json"
    alb_path = DATA_DIR / "albums.json"

    existing_tracks = json.loads(cat_path.read_text(encoding="utf-8"))
    existing_albums = json.loads(alb_path.read_text(encoding="utf-8"))

    # Keep Genshin, HSR, Minecraft intact; replace any previous HI3 entries idempotently
    kept_tracks = [t for t in existing_tracks if t.get("game") != "hi3" and not str(t["id"]).startswith("hi3-")]
    kept_albums = [a for a in existing_albums if a.get("game") != "hi3" and not str(a["id"]).startswith("hi3-alb-")]

    hi3_tracks, hi3_albums = harvest_hi3()

    all_tracks = kept_tracks + hi3_tracks
    all_albums = kept_albums + hi3_albums

    compact_tracks = [{k: v for k, v in t.items() if v is not None} for t in all_tracks]
    compact_albums = [{k: v for k, v in a.items() if v is not None} for a in all_albums]

    cat_path.write_text(
        json.dumps(compact_tracks, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    alb_path.write_text(
        json.dumps(compact_albums, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    by_game: dict[str, dict[str, int]] = {}
    for t in compact_tracks:
        g = t.get("game", "genshin")
        st = by_game.setdefault(g, {"total": 0, "playable": 0, "vocal": 0, "instrumental": 0})
        st["total"] += 1
        if t.get("youtubeId"):
            st["playable"] += 1
        if t.get("hasVocals"):
            st["vocal"] += 1
        else:
            st["instrumental"] += 1

    report = {
        "elapsedSec": round(time.time() - t0, 2),
        "totalTracks": len(compact_tracks),
        "totalAlbums": len(compact_albums),
        "byGame": by_game,
        "catalogBytes": cat_path.stat().st_size,
        "albumsBytes": alb_path.stat().st_size,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== UPDATED 4-GAME CATALOG REPORT ===")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
