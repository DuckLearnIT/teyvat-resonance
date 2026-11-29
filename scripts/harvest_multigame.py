#!/usr/bin/env python3
"""
Expand catalog.json & albums.json with complete official soundtracks from:
1. Genshin Impact (existing 1,989 tracks preserved with game='genshin')
2. Honkai: Star Rail (HOYO-MiX / Robin / Chevy — Fandom Wiki + Apple iTunes + YouTube IDs)
3. Minecraft (C418, Lena Raine, Aaron Cherof, Kumi Tanioka, Amos Roddy — Apple iTunes + YouTube IDs)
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

HSR_WIKI_API = "https://honkai-star-rail.fandom.com/api.php"
ITUNES_SEARCH_API = "https://itunes.apple.com/search"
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

# Curated HSR Lyrical & Choral Anchors
HSR_LYRICAL_ANCHORS = {
    "wildfire",
    "take the journey",
    "interstellar journey",
    "samudrartha",
    "white night",
    "if i can stop one heart from breaking",
    "sway to my beat in cosmos",
    "hope is the thing with feathers",
    "had i not seen the sun",
    "no dazzle, no break",
    "nameless faces",
    "ripples of past reverie",
    "side quest king",
    "only by chasing the wind",
    "a dramatic irony",
    "embers in a shell",
    "proi proi",
}

HSR_CHORAL_ANCHORS = {
    "pedujara: even immortality ends",
    "pedujara: fleeting life",
    "pedujara: demiseless existence",
    "salutations of ashen dreams",
    "dawn of disaster",
    "doomsday beast",
    "aberrant receptacle",
    "the past, present, and eternal show",
    "a gentleman's fantasy",
    "divine seed",
}

# Gold 8D feature vectors for iconic HSR & Minecraft masterpieces
MULTI_GOLD_ANCHORS: dict[str, dict[str, float]] = {
    # Honkai: Star Rail
    "wildfire": {"energy": 0.96, "valence": 0.48, "calmness": 0.06, "epicness": 0.98, "acousticness": 0.16, "melancholy": 0.24, "tempo": 0.92, "vocalPresence": 0.97},
    "white night": {"energy": 0.86, "valence": 0.78, "calmness": 0.18, "epicness": 0.74, "acousticness": 0.24, "melancholy": 0.18, "tempo": 0.85, "vocalPresence": 0.96},
    "if i can stop one heart from breaking": {"energy": 0.42, "valence": 0.28, "calmness": 0.64, "epicness": 0.68, "acousticness": 0.78, "melancholy": 0.88, "tempo": 0.38, "vocalPresence": 0.97},
    "hope is the thing with feathers": {"energy": 0.88, "valence": 0.82, "calmness": 0.18, "epicness": 0.88, "acousticness": 0.30, "melancholy": 0.18, "tempo": 0.84, "vocalPresence": 0.97},
    "sway to my beat in cosmos": {"energy": 0.82, "valence": 0.90, "calmness": 0.24, "epicness": 0.66, "acousticness": 0.34, "melancholy": 0.10, "tempo": 0.82, "vocalPresence": 0.96},
    "had i not seen the sun": {"energy": 0.48, "valence": 0.34, "calmness": 0.56, "epicness": 0.66, "acousticness": 0.72, "melancholy": 0.78, "tempo": 0.44, "vocalPresence": 0.96},
    "samudrartha": {"energy": 0.76, "valence": 0.42, "calmness": 0.24, "epicness": 0.95, "acousticness": 0.48, "melancholy": 0.46, "tempo": 0.70, "vocalPresence": 0.95},
    "interstellar journey": {"energy": 0.78, "valence": 0.84, "calmness": 0.28, "epicness": 0.80, "acousticness": 0.36, "melancholy": 0.16, "tempo": 0.78, "vocalPresence": 0.95},
    "take the journey": {"energy": 0.46, "valence": 0.56, "calmness": 0.62, "epicness": 0.68, "acousticness": 0.72, "melancholy": 0.48, "tempo": 0.44, "vocalPresence": 0.95},
    "nameless faces": {"energy": 0.88, "valence": 0.46, "calmness": 0.14, "epicness": 0.92, "acousticness": 0.24, "melancholy": 0.38, "tempo": 0.86, "vocalPresence": 0.96},
    "no dazzle, no break": {"energy": 0.90, "valence": 0.74, "calmness": 0.14, "epicness": 0.82, "acousticness": 0.20, "melancholy": 0.16, "tempo": 0.90, "vocalPresence": 0.95},
    "space walk": {"energy": 0.42, "valence": 0.66, "calmness": 0.74, "epicness": 0.28, "acousticness": 0.48, "melancholy": 0.22, "tempo": 0.52, "vocalPresence": 0.04},
    # Minecraft Classics
    "sweden": {"energy": 0.16, "valence": 0.52, "calmness": 0.95, "epicness": 0.18, "acousticness": 0.94, "melancholy": 0.48, "tempo": 0.20, "vocalPresence": 0.02},
    "wet hands": {"energy": 0.20, "valence": 0.62, "calmness": 0.92, "epicness": 0.12, "acousticness": 0.96, "melancholy": 0.34, "tempo": 0.26, "vocalPresence": 0.02},
    "dry hands": {"energy": 0.18, "valence": 0.48, "calmness": 0.92, "epicness": 0.12, "acousticness": 0.96, "melancholy": 0.44, "tempo": 0.22, "vocalPresence": 0.02},
    "mice on venus": {"energy": 0.22, "valence": 0.44, "calmness": 0.90, "epicness": 0.24, "acousticness": 0.92, "melancholy": 0.68, "tempo": 0.24, "vocalPresence": 0.02},
    "subwoofer lullaby": {"energy": 0.14, "valence": 0.56, "calmness": 0.96, "epicness": 0.10, "acousticness": 0.90, "melancholy": 0.36, "tempo": 0.18, "vocalPresence": 0.02},
    "living mice": {"energy": 0.20, "valence": 0.54, "calmness": 0.91, "epicness": 0.14, "acousticness": 0.90, "melancholy": 0.38, "tempo": 0.25, "vocalPresence": 0.02},
    "haggstrom": {"energy": 0.26, "valence": 0.66, "calmness": 0.88, "epicness": 0.16, "acousticness": 0.92, "melancholy": 0.26, "tempo": 0.32, "vocalPresence": 0.02},
    "minecraft": {"energy": 0.15, "valence": 0.50, "calmness": 0.95, "epicness": 0.14, "acousticness": 0.92, "melancholy": 0.42, "tempo": 0.18, "vocalPresence": 0.02},
    "clark": {"energy": 0.18, "valence": 0.42, "calmness": 0.92, "epicness": 0.18, "acousticness": 0.90, "melancholy": 0.54, "tempo": 0.20, "vocalPresence": 0.02},
    "danny": {"energy": 0.22, "valence": 0.56, "calmness": 0.90, "epicness": 0.18, "acousticness": 0.93, "melancholy": 0.40, "tempo": 0.24, "vocalPresence": 0.02},
    "aria math": {"energy": 0.48, "valence": 0.68, "calmness": 0.72, "epicness": 0.48, "acousticness": 0.76, "melancholy": 0.28, "tempo": 0.54, "vocalPresence": 0.02},
    "taswell": {"energy": 0.38, "valence": 0.54, "calmness": 0.78, "epicness": 0.46, "acousticness": 0.74, "melancholy": 0.46, "tempo": 0.40, "vocalPresence": 0.02},
    "dreiton": {"energy": 0.32, "valence": 0.52, "calmness": 0.82, "epicness": 0.38, "acousticness": 0.78, "melancholy": 0.44, "tempo": 0.36, "vocalPresence": 0.02},
    "moog city 2": {"energy": 0.44, "valence": 0.64, "calmness": 0.68, "epicness": 0.42, "acousticness": 0.68, "melancholy": 0.30, "tempo": 0.48, "vocalPresence": 0.02},
    "pigstep (stereo mix)": {"energy": 0.86, "valence": 0.76, "calmness": 0.18, "epicness": 0.68, "acousticness": 0.22, "melancholy": 0.16, "tempo": 0.88, "vocalPresence": 0.04},
    "pigstep (mono mix)": {"energy": 0.84, "valence": 0.74, "calmness": 0.20, "epicness": 0.65, "acousticness": 0.24, "melancholy": 0.16, "tempo": 0.88, "vocalPresence": 0.04},
    "otherside": {"energy": 0.68, "valence": 0.88, "calmness": 0.44, "epicness": 0.52, "acousticness": 0.58, "melancholy": 0.14, "tempo": 0.72, "vocalPresence": 0.04},
    "infinite amethyst": {"energy": 0.34, "valence": 0.56, "calmness": 0.82, "epicness": 0.36, "acousticness": 0.84, "melancholy": 0.42, "tempo": 0.36, "vocalPresence": 0.03},
    "left to bloom": {"energy": 0.30, "valence": 0.64, "calmness": 0.84, "epicness": 0.32, "acousticness": 0.86, "melancholy": 0.32, "tempo": 0.32, "vocalPresence": 0.03},
    "comforting memories": {"energy": 0.24, "valence": 0.58, "calmness": 0.88, "epicness": 0.26, "acousticness": 0.90, "melancholy": 0.44, "tempo": 0.26, "vocalPresence": 0.03},
    "creator": {"energy": 0.82, "valence": 0.36, "calmness": 0.20, "epicness": 0.86, "acousticness": 0.38, "melancholy": 0.52, "tempo": 0.80, "vocalPresence": 0.04},
    "creator (music box version)": {"energy": 0.24, "valence": 0.38, "calmness": 0.86, "epicness": 0.22, "acousticness": 0.92, "melancholy": 0.62, "tempo": 0.28, "vocalPresence": 0.02},
    "precipice": {"energy": 0.78, "valence": 0.72, "calmness": 0.24, "epicness": 0.70, "acousticness": 0.32, "melancholy": 0.18, "tempo": 0.82, "vocalPresence": 0.04},
    "relic": {"energy": 0.56, "valence": 0.66, "calmness": 0.52, "epicness": 0.46, "acousticness": 0.54, "melancholy": 0.28, "tempo": 0.60, "vocalPresence": 0.04},
}

# Official Mojang / Microsoft / C418 Mainline Minecraft iTunes Collection IDs
MINECRAFT_COLLECTION_IDS = [
    1867885113,  # Minecraft - Volume Alpha (C418, 24 tracks)
    1867890087,  # Minecraft - Volume Beta (C418, 30 tracks)
    1717501713,  # Dragon Fish - Single (C418)
    1717502045,  # Shuniji - Single (C418)
    1717502183,  # Axolotl - Single (C418)
    1517734578,  # Minecraft: Nether Update (Lena Raine, 5 tracks)
    1590458296,  # Minecraft: Caves & Cliffs (Lena Raine & Kumi Tanioka, 10 tracks)
    1619201163,  # Minecraft: The Wild Update (Lena Raine & Samuel Åberg, 4 tracks)
    1683424173,  # Minecraft: Trails & Tales (Aaron Cherof, 5 tracks)
    1741037337,  # Minecraft: 1.21 Tricky Trials Soundtrack (12 tracks)
    1813039480,  # Minecraft: Game Drop 2 - 2025 / Chase the Skies (Amos Roddy, 6 tracks)
    1821863304,  # Minecraft: Lava Chicken (Hyper Potions, 1 track)
    6766853548,  # Minecraft: Chaos Cubed (fingerspit, 6 tracks)
    6825812418,  # Minecraft: Flurry (Hyper Potions, 1 track)
    1690646329,  # Soothing Scenes: Relaxing Cherry Grove
    1722323475,  # Soothing Scenes: Glowing Cave
    1722303260,  # Soothing Scenes: Serene Snow
    1722324110,  # Soothing Scenes: Dreamy Desert
]


def fetch_json(url: str, retries: int = 3, delay: float = 0.8) -> dict[str, Any]:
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
            time.sleep(0.5 * (attempt + 1))
    return ""


def slugify(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s.lower()).strip("-")
    return s or "item"


def normalize_key(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).lower()
    s = re.sub(r"\((original game soundtrack|album|ep|single|part \d+|vol\.? \d+)\)", " ", s)
    s = re.sub(r"honkai:\s*star rail\s*-\s*", " ", s)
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


def strip_wikitext(raw: str) -> str:
    if not raw:
        return ""
    s = re.sub(r"<!--.*?-->", "", raw, flags=re.S)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<ref[^/>]*/>", "", s)
    s = re.sub(r"<br\s*/?>", ", ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", s)
    s = re.sub(r"\{\{(?:w|zh|ja|ko|en)\|([^|}]+)(?:\|[^}]*)?\}\}", r"\1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = s.replace("'''", "").replace("''", "")
    return re.sub(r"\s+", " ", s).strip()


def extract_template_block(wikitext: str, name: str) -> str:
    m = re.search(r"\{\{\s*" + re.escape(name) + r"\b", wikitext, re.I)
    if not m:
        return ""
    start = m.start()
    depth = 0
    i = start
    while i < len(wikitext) - 1:
        two = wikitext[i : i + 2]
        if two == "{{":
            depth += 1
            i += 2
            continue
        if two == "}}":
            depth -= 1
            i += 2
            if depth == 0:
                return wikitext[start:i]
            continue
        i += 1
    return ""


def parse_template_fields(block: str) -> dict[str, str]:
    if not block:
        return {}
    inner = block[2:-2]
    depth = 0
    parts: list[str] = []
    cur: list[str] = []
    i = 0
    while i < len(inner):
        if inner[i : i + 2] in ("{{", "[["):
            depth += 1
            cur.append(inner[i : i + 2])
            i += 2
            continue
        if inner[i : i + 2] in ("}}", "]]"):
            depth = max(0, depth - 1)
            cur.append(inner[i : i + 2])
            i += 2
            continue
        if inner[i] == "|" and depth == 0:
            parts.append("".join(cur))
            cur = []
            i += 1
            continue
        cur.append(inner[i])
        i += 1
    parts.append("".join(cur))
    out: dict[str, str] = {}
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


# ── 1. HONKAI: STAR RAIL HARVESTER ───────────────────────────────────────────

def list_hsr_wiki_category(category: str) -> list[str]:
    titles: list[str] = []
    cmcontinue: str | None = None
    while True:
        params: dict[str, str] = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": category,
            "cmlimit": "500",
            "format": "json",
        }
        if cmcontinue:
            params["cmcontinue"] = cmcontinue
        data = fetch_json(f"{HSR_WIKI_API}?{urllib.parse.urlencode(params)}")
        for m in data.get("query", {}).get("categorymembers", []):
            if m.get("ns") == 0:
                titles.append(m["title"])
        cmcontinue = data.get("continue", {}).get("cmcontinue")
        if not cmcontinue:
            break
    return titles


def fetch_hsr_wiki_pages(titles: list[str]) -> list[dict[str, Any]]:
    pages: list[dict[str, Any]] = []
    for i in range(0, len(titles), 50):
        batch = titles[i : i + 50]
        params = {
            "action": "query",
            "prop": "revisions|categories",
            "titles": "|".join(batch),
            "rvprop": "content",
            "rvslots": "main",
            "cllimit": "max",
            "format": "json",
        }
        data = fetch_json(f"{HSR_WIKI_API}?{urllib.parse.urlencode(params)}")
        for p in data.get("query", {}).get("pages", {}).values():
            if "missing" not in p:
                pages.append(p)
    return pages


def detect_hsr_region(title: str, album: str, text_blob: str) -> str:
    b = f"{title} {album} {text_blob}".lower()
    if any(k in b for k in ("flapper sinthome", "penacony", "inside", "white night", "robin", "dreamscape", "golden hour")):
        return "Penacony"
    if any(k in b for k in ("allegory of the cave", "amphoreus", "ripples of past reverie", "okhema", "aglaea", "cyrene")):
        return "Amphoreus"
    if any(k in b for k in ("let there be laughter", "planarcadia", "graphia")):
        return "Planarcadia"
    if any(k in b for k in ("svah sanishyu", "xianzhou", "luofu", "samudrartha", "scalegorge", "divination", "artisanship", "aurum")):
        return "Xianzhou Luofu"
    if any(k in b for k in ("of snow and ember", "belobog", "jarilo", "boulder town", "wildfire", "cocolia", "overworld", "underworld")):
        return "Jarilo-VI"
    if any(k in b for k in ("out of control", "herta", "space walk", "storage zone", "supply zone", "master control")):
        return "Herta Space Station"
    if any(k in b for k in ("interstellar journey", "take the journey", "astral express", "parlor car")):
        return "Astral Express"
    return "Star Rail Special"


def compute_hsr_features(
    title: str,
    album: str,
    region: str,
    vocal_type: str,
    context: str,
    text_blob: str,
) -> dict[str, float]:
    t_low = title.lower().strip()
    t_clean = re.sub(r"\s*\([^)]*\)$", "", t_low).strip()
    for candidate in (t_low, t_clean):
        if candidate in MULTI_GOLD_ANCHORS:
            return dict(MULTI_GOLD_ANCHORS[candidate])

    priors = {
        "boss": {"energy": 0.90, "valence": 0.28, "calmness": 0.10, "epicness": 0.94, "acousticness": 0.30, "melancholy": 0.42, "tempo": 0.86, "vocalPresence": 0.12},
        "combat": {"energy": 0.84, "valence": 0.48, "calmness": 0.14, "epicness": 0.78, "acousticness": 0.34, "melancholy": 0.22, "tempo": 0.85, "vocalPresence": 0.06},
        "town": {"energy": 0.56, "valence": 0.78, "calmness": 0.52, "epicness": 0.30, "acousticness": 0.64, "melancholy": 0.16, "tempo": 0.60, "vocalPresence": 0.06},
        "character": {"energy": 0.76, "valence": 0.64, "calmness": 0.24, "epicness": 0.70, "acousticness": 0.34, "melancholy": 0.24, "tempo": 0.76, "vocalPresence": 0.14},
        "story": {"energy": 0.44, "valence": 0.36, "calmness": 0.60, "epicness": 0.58, "acousticness": 0.72, "melancholy": 0.64, "tempo": 0.42, "vocalPresence": 0.14},
        "overworld": {"energy": 0.34, "valence": 0.54, "calmness": 0.78, "epicness": 0.28, "acousticness": 0.70, "melancholy": 0.32, "tempo": 0.38, "vocalPresence": 0.05},
    }
    f = dict(priors.get(context, priors["overworld"]))

    if region == "Penacony":
        f["valence"] += 0.12
        f["tempo"] += 0.08
    elif region == "Herta Space Station":
        f["acousticness"] -= 0.18
    elif region == "Jarilo-VI":
        f["melancholy"] += 0.12
    elif region == "Xianzhou Luofu":
        f["acousticness"] += 0.12
    elif region == "Amphoreus":
        f["epicness"] += 0.14
        f["melancholy"] += 0.10

    lex = f"{t_low} {album.lower()} {text_blob.lower()}"
    if any(k in lex for k in ("jazz", "swing", "funk", "groove", "party", "carnival", "laughter", "joy")):
        f["valence"] += 0.22
        f["energy"] += 0.12
    if any(k in lex for k in ("dream", "sleep", "moon", "quiet", "peace", "gentle", "memory", "reverie", "snow")):
        f["calmness"] += 0.16
        f["energy"] -= 0.14
    if any(k in lex for k in ("ash", "elegy", "sorrow", "tears", "farewell", "lonely", "fading", "broken", "tragedy")):
        f["melancholy"] += 0.22
        f["valence"] -= 0.18
    if any(k in lex for k in ("battle", "blaze", "blade", "storm", "fury", "clash", "boss", "crisis", "hunt", "doom")):
        f["energy"] += 0.18
        f["epicness"] += 0.18
        f["calmness"] -= 0.18

    if vocal_type == "lyrical":
        f["vocalPresence"] = 0.95
        f["epicness"] = max(f["epicness"], 0.62)
    elif vocal_type == "choral":
        f["vocalPresence"] = 0.80
        f["epicness"] = max(f["epicness"], 0.78)
    else:
        f["vocalPresence"] = 0.04

    return {k: clamp(f[k]) for k in FEATURE_KEYS}


def harvest_hsr() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    print("\n=== HARVESTING HONKAI: STAR RAIL ===")
    wiki_titles = list_hsr_wiki_category("Category:Soundtracks")
    print(f"  HSR Wiki soundtrack pages: {len(wiki_titles)}")
    wiki_pages = fetch_hsr_wiki_pages(wiki_titles)

    wiki_by_norm_title: dict[str, dict[str, Any]] = {}
    for p in wiki_pages:
        rev = p.get("revisions", [{}])[0]
        wt = rev.get("slots", {}).get("main", {}).get("*", "")
        ib = extract_template_block(wt, "Soundtrack Infobox")
        fields = parse_template_fields(ib)
        raw_t = strip_wikitext(fields.get("title", "")) or re.sub(r"\s*\(Soundtrack\)$", "", p["title"])
        yt_m = re.search(r"([A-Za-z0-9_-]{11})", fields.get("youtube_id", ""))
        sp_m = re.search(r"([A-Za-z0-9]{15,30})", fields.get("spotify_id", ""))
        has_lyrics = bool(re.search(r"==+\s*Lyrics\s*==+", wt, re.I))
        cats = " ".join(c["title"] for c in p.get("categories", []))
        wiki_by_norm_title[normalize_key(raw_t)] = {
            "title": raw_t,
            "album": re.sub(r"\s*\(Album\)$", "", strip_wikitext(fields.get("album", ""))).strip(),
            "youtubeId": yt_m.group(1) if yt_m else "",
            "spotifyId": sp_m.group(1) if sp_m else "",
            "hasLyrics": has_lyrics,
            "wikitext": wt[:1500],
            "cats": cats,
        }

    # Fetch all official HOYO-MiX HSR albums on Apple iTunes
    hsr_itunes_cids: dict[int, dict[str, Any]] = {}
    for term in [
        "HOYO-MiX Honkai Star Rail",
        "Honkai: Star Rail Original Game Soundtrack",
        "HOYO-MiX INSIDE Robin",
        "HOYO-MiX Allegory of the Cave",
        "HOYO-MiX Let There Be Laughter",
    ]:
        data = fetch_json(f"{ITUNES_SEARCH_API}?{urllib.parse.urlencode({'term': term, 'entity': 'album', 'limit': 200})}")
        for x in data.get("results", []):
            cid = x.get("collectionId")
            cname = x.get("collectionName", "")
            artist = x.get("artistName", "")
            # STRICT official check: artist MUST contain HOYO-MiX!
            if not cid or "hoyo-mix" not in artist.lower():
                continue
            low_c = cname.lower()
            if any(other in low_c for other in ("genshin", "zenless", "honkai impact 3", "崩壊3rd", "tears of themis")):
                continue
            hsr_itunes_cids[cid] = x

    print(f"  Official HOYO-MiX HSR iTunes albums found: {len(hsr_itunes_cids)}")

    raw_tracks: list[dict[str, Any]] = []
    albums_out: list[dict[str, Any]] = []
    seen_track_keys: set[str] = set()

    for cid, alb in sorted(hsr_itunes_cids.items(), key=lambda kv: (kv[1].get("releaseDate") or "")):
        raw_cname = alb.get("collectionName", "")
        clean_alb = re.sub(r"\s*\[Original Game Soundtrack\]|\s*\(Original Game Soundtrack\)|\s*-\s*(EP|Single)$", "", raw_cname, flags=re.I).strip()
        art_600 = (alb.get("artworkUrl100") or "").replace("100x100bb", "600x600bb")
        rel_date = (alb.get("releaseDate") or "")[:10]
        alb_id = f"hsr-alb-{slugify(clean_alb)[:56]}"

        res = fetch_json(f"{ITUNES_LOOKUP_API}?id={cid}&entity=song&limit=200")
        alb_tracks = [r for r in res.get("results", []) if r.get("wrapperType") == "track"]
        if not alb_tracks:
            continue

        alb_regions: dict[str, int] = {}
        vocal_cnt = 0
        added_for_alb = 0

        for row in alb_tracks:
            tname = (row.get("trackName") or "").strip()
            if not tname:
                continue
            dedup_key = f"{normalize_key(clean_alb)}|{normalize_key(tname)}"
            if dedup_key in seen_track_keys:
                continue
            seen_track_keys.add(dedup_key)

            w_info = wiki_by_norm_title.get(normalize_key(tname), {})
            wt_low = (w_info.get("wikitext") or "").lower()
            cats_low = (w_info.get("cats") or "").lower()
            artist_str = row.get("artistName") or "HOYO-MiX"

            # Context
            t_low = tname.lower()
            if any(k in cats_low or k in t_low for k in ("boss", "pedujara", "wildfire", "salutations of ashen")):
                context = "boss"
            elif "combat" in cats_low or "battle" in cats_low:
                context = "combat"
            elif "experience the paths" in clean_alb.lower() or "trailer" in clean_alb.lower():
                context = "character"
            elif "astral theater" in clean_alb.lower():
                context = "story"
            else:
                context = "overworld"

            # Vocal classification (strict - Instrumental override!)
            t_base = re.sub(r"\s*\([^)]*\)$", "", t_low).strip()
            if re.search(r"(\binstrumental\b|off[- ]?vocal|karaoke|accompaniment)", t_low):
                vocal_type = "instrumental"
                vocal_lang = None
            elif (
                t_low in HSR_LYRICAL_ANCHORS
                or t_base in HSR_LYRICAL_ANCHORS
                or any(v in artist_str.lower() for v in ("chevy", "robin", "jake miller", "anthony lynch", "caleb yen", "lea sirk"))
                or (w_info.get("hasLyrics") and context not in ("boss", "combat"))
            ):
                vocal_type = "lyrical"
                vocal_lang = "English / Vocal"
            elif (
                t_low in HSR_CHORAL_ANCHORS
                or t_base in HSR_CHORAL_ANCHORS
                or w_info.get("hasLyrics")
                or any(k in wt_low for k in ("choir", "soprano", "tenor", "latin"))
            ):
                vocal_type = "choral"
                vocal_lang = "Choir / Opera"
            else:
                vocal_type = "instrumental"
                vocal_lang = None

            region = detect_hsr_region(tname, clean_alb, f"{wt_low} {cats_low}")
            alb_regions[region] = alb_regions.get(region, 0) + 1
            if vocal_type != "instrumental":
                vocal_cnt += 1

            dur_sec = max(15, round((row.get("trackTimeMillis") or 135000) / 1000))
            t_cover = (row.get("artworkUrl100") or "").replace("100x100bb", "600x600bb") or art_600

            vocalists = []
            for part in re.split(r"[,&]", artist_str):
                p_clean = part.strip()
                if p_clean and "hoyo-mix" not in p_clean.lower():
                    vocalists.append(p_clean)

            features = compute_hsr_features(tname, clean_alb, region, vocal_type, context, wt_low)
            primary_mood, moods = assign_moods(features)

            raw_tracks.append({
                "id": f"hsr-{slugify(clean_alb)[:28]}-{slugify(tname)[:36]}-{row.get('trackNumber') or 0}",
                "game": "hsr",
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
                "youtubeId": w_info.get("youtubeId") or "",
                "spotifyId": w_info.get("spotifyId") or None,
                "previewUrl": row.get("previewUrl") or None,
                "coverUrl": t_cover,
                "features": features,
                "moods": moods,
                "primaryMood": primary_mood,
            })
            added_for_alb += 1

        if added_for_alb > 0:
            prim_reg = max(alb_regions.items(), key=lambda kv: kv[1])[0]
            albums_out.append({
                "id": alb_id,
                "game": "hsr",
                "title": clean_alb,
                "releaseDate": rel_date or None,
                "group": "Honkai: Star Rail",
                "type": "Original Game Soundtracks",
                "coverUrl": art_600,
                "trackCount": added_for_alb,
                "vocalCount": vocal_cnt,
                "playableCount": added_for_alb,
                "primaryRegion": prim_reg,
            })

    # Fill missing youtubeIds concurrently via YouTube search!
    missing_yt = [t for t in raw_tracks if not t["youtubeId"]]
    print(f"  Total HSR tracks: {len(raw_tracks)} ({len(raw_tracks) - len(missing_yt)} already have Wiki YouTube IDs; resolving {len(missing_yt)} via YouTube...)")

    def _resolve_hsr_yt(trk: dict[str, Any]) -> None:
        q = f'"{trk["title"]}" HOYO-MiX "Honkai: Star Rail"'
        vid = search_youtube_video_id(q)
        if not vid:
            vid = search_youtube_video_id(f'{trk["title"]} HOYO-MiX Star Rail OST')
        trk["youtubeId"] = vid or None

    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        list(ex.map(_resolve_hsr_yt, missing_yt))

    # Update playableCount on HSR albums
    playable_by_alb: dict[str, int] = {}
    for t in raw_tracks:
        if t.get("youtubeId"):
            playable_by_alb[t["albumId"]] = playable_by_alb.get(t["albumId"], 0) + 1
    for a in albums_out:
        a["playableCount"] = playable_by_alb.get(a["id"], 0)

    resolved_cnt = sum(1 for t in raw_tracks if t.get("youtubeId"))
    print(f"  HSR playable YouTube coverage: {resolved_cnt}/{len(raw_tracks)}")
    return raw_tracks, albums_out


# ── 2. MINECRAFT HARVESTER ────────────────────────────────────────────────────

def detect_mc_region_and_context(title: str, album: str) -> tuple[str, str]:
    t = title.lower()
    a = album.lower()
    if any(k in a or k in t for k in ("nether", "pigstep", "rubedo", "chrysopoeia", "so below", "dead voxel", "concrete halls", "warmth", "ballad of the cats", "the end", "boss")):
        return "Minecraft Nether & End", ("boss" if t in ("boss", "pigstep (stereo mix)") else "domain")
    if any(k in a or k in t for k in ("caves", "wild", "tricky", "1.21", "creator", "precipice", "deeper", "eld unknown", "watcher", "labyrinthine", "warden", "infinite amethyst")):
        return "Minecraft Caves & Trial", ("combat" if t in ("creator", "precipice") else "domain")
    if any(k in a or k in t for k in ("dragon fish", "shuniji", "axolotl", "lava chicken", "chaos cubed", "flurry")):
        return "Minecraft Aquatic & Special", "special"
    return "Minecraft Overworld", "overworld"


def compute_mc_features(title: str, album: str, artist: str, region: str, context: str) -> dict[str, float]:
    t_low = title.lower().strip()
    if t_low in MULTI_GOLD_ANCHORS:
        return dict(MULTI_GOLD_ANCHORS[t_low])

    # Default Minecraft ambient calm piano/synth DNA
    f = {
        "energy": 0.24,
        "valence": 0.54,
        "calmness": 0.88,
        "epicness": 0.20,
        "acousticness": 0.88,
        "melancholy": 0.40,
        "tempo": 0.28,
        "vocalPresence": 0.02,
    }
    if region == "Minecraft Nether & End":
        f.update({"energy": 0.44, "valence": 0.22, "calmness": 0.54, "epicness": 0.56, "acousticness": 0.48, "melancholy": 0.66, "tempo": 0.44})
    elif region == "Minecraft Caves & Trial":
        f.update({"energy": 0.38, "valence": 0.46, "calmness": 0.72, "epicness": 0.42, "acousticness": 0.76, "melancholy": 0.44, "tempo": 0.40})

    if "hyper potions" in artist.lower() or "lava chicken" in t_low or "flurry" in t_low:
        f.update({"energy": 0.82, "valence": 0.88, "calmness": 0.20, "epicness": 0.48, "acousticness": 0.22, "melancholy": 0.08, "tempo": 0.86})
    if any(k in t_low for k in ("cat", "chirp", "blocks", "mellohi", "strad", "far", "mall", "wait")):
        f["valence"] += 0.16
        f["tempo"] += 0.14
        f["energy"] += 0.12
    if any(k in t_low for k in ("thirteen", "11", "five", "ward", "stal")):
        f["valence"] -= 0.20
        f["melancholy"] += 0.18
    if "soothing scenes" in album.lower() or any(k in t_low for k in ("serene", "relaxing", "dreamy", "lullaby")):
        f["calmness"] = 0.96
        f["energy"] = 0.14
        f["tempo"] = 0.16

    return {k: clamp(f[k]) for k in FEATURE_KEYS}


def harvest_minecraft() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    print("\n=== HARVESTING MINECRAFT ===")
    raw_tracks: list[dict[str, Any]] = []
    albums_out: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for cid in MINECRAFT_COLLECTION_IDS:
        res = fetch_json(f"{ITUNES_LOOKUP_API}?id={cid}&entity=song&limit=200")
        results = res.get("results", [])
        if not results:
            continue
        col = next((r for r in results if r.get("wrapperType") == "collection"), results[0])
        song_rows = [r for r in results if r.get("wrapperType") == "track"]
        if not song_rows:
            continue

        raw_cname = col.get("collectionName", "Minecraft Soundtrack")
        clean_alb = re.sub(r"\s*\(Original Game Soundtrack\)|\s*-\s*(EP|Single)$", "", raw_cname, flags=re.I).strip()
        if clean_alb in ("Dragon Fish", "Shuniji", "Axolotl"):
            clean_alb = f"Minecraft: Update Aquatic ({clean_alb})"
        elif clean_alb == "Minecraft: 1.21 Soundtrack":
            clean_alb = "Minecraft: Tricky Trials (1.21)"

        art_600 = (col.get("artworkUrl100") or "").replace("100x100bb", "600x600bb")
        rel_date = (col.get("releaseDate") or "")[:10]
        alb_id = f"mc-alb-{slugify(clean_alb)[:56]}"
        alb_regions: dict[str, int] = {}
        added = 0

        for row in song_rows:
            tname = (row.get("trackName") or "").strip()
            if not tname:
                continue
            dkey = f"{slugify(clean_alb)}|{slugify(tname)}"
            if dkey in seen_keys:
                continue
            seen_keys.add(dkey)

            artist = row.get("artistName") or col.get("artistName") or "C418"
            composers = [
                p.strip()
                for p in re.split(r"[,&]", artist)
                if p.strip() and p.strip().lower() != "minecraft"
            ] or ["Minecraft"]

            region, context = detect_mc_region_and_context(tname, clean_alb)
            alb_regions[region] = alb_regions.get(region, 0) + 1

            dur_sec = max(15, round((row.get("trackTimeMillis") or 150000) / 1000))
            t_cover = (row.get("artworkUrl100") or "").replace("100x100bb", "600x600bb") or art_600
            features = compute_mc_features(tname, clean_alb, artist, region, context)
            primary_mood, moods = assign_moods(features)

            raw_tracks.append({
                "id": f"mc-{slugify(clean_alb)[:26]}-{slugify(tname)[:36]}-{row.get('trackNumber') or 0}",
                "game": "minecraft",
                "title": tname,
                "albumId": alb_id,
                "album": clean_alb,
                "disc": row.get("discNumber") or 1,
                "trackNumber": row.get("trackNumber") or 1,
                "releaseDate": (row.get("releaseDate") or rel_date)[:10] or None,
                "durationSec": dur_sec,
                "region": region,
                "context": context,
                "vocalType": "instrumental",
                "hasVocals": False,
                "vocalists": [],
                "composers": composers[:3],
                "instruments": ["Piano", "Synth"] if "C418" in composers else ["Ambient", "Orchestral"],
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
                "game": "minecraft",
                "title": clean_alb,
                "releaseDate": rel_date or None,
                "group": "Minecraft",
                "type": "Original Game Soundtracks",
                "coverUrl": art_600,
                "trackCount": added,
                "vocalCount": 0,
                "playableCount": added,
                "primaryRegion": prim_reg,
            })

    print(f"  Resolving YouTube videoIds for {len(raw_tracks)} official Minecraft tracks...")

    def _resolve_mc_yt(trk: dict[str, Any]) -> None:
        comp = trk["composers"][0] if trk["composers"] else "Minecraft"
        q = f'"{trk["title"]}" "{comp}" Minecraft Official Audio'
        vid = search_youtube_video_id(q)
        if not vid:
            vid = search_youtube_video_id(f'{trk["title"]} {comp} Minecraft OST')
        trk["youtubeId"] = vid or None

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        list(ex.map(_resolve_mc_yt, raw_tracks))

    playable_by_alb: dict[str, int] = {}
    for t in raw_tracks:
        if t.get("youtubeId"):
            playable_by_alb[t["albumId"]] = playable_by_alb.get(t["albumId"], 0) + 1
    for a in albums_out:
        a["playableCount"] = playable_by_alb.get(a["id"], 0)

    resolved_cnt = sum(1 for t in raw_tracks if t.get("youtubeId"))
    print(f"  Minecraft playable YouTube coverage: {resolved_cnt}/{len(raw_tracks)}")
    return raw_tracks, albums_out


def main() -> None:
    t0 = time.time()
    cat_path = DATA_DIR / "catalog.json"
    alb_path = DATA_DIR / "albums.json"

    existing_tracks = json.loads(cat_path.read_text(encoding="utf-8"))
    existing_albums = json.loads(alb_path.read_text(encoding="utf-8"))

    # Keep existing Genshin Impact entries intact and tag game='genshin'
    genshin_tracks = [
        {**t, "game": "genshin"}
        for t in existing_tracks
        if t.get("game", "genshin") == "genshin" and not str(t["id"]).startswith(("hsr-", "mc-"))
    ]
    genshin_albums = [
        {**a, "game": "genshin"}
        for a in existing_albums
        if a.get("game", "genshin") == "genshin" and not str(a["id"]).startswith(("hsr-alb-", "mc-alb-"))
    ]
    print(f"Loaded existing Genshin catalog: {len(genshin_tracks)} tracks, {len(genshin_albums)} albums.")

    hsr_tracks, hsr_albums = harvest_hsr()
    mc_tracks, mc_albums = harvest_minecraft()

    all_tracks = genshin_tracks + hsr_tracks + mc_tracks
    all_albums = genshin_albums + hsr_albums + mc_albums

    # Compact & write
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
        g = t["game"]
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
    print("\n=== MULTI-GAME CATALOG REPORT ===")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
