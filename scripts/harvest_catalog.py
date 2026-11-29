#!/usr/bin/env python3
"""
Harvest the complete Genshin Impact (HOYO-MiX) soundtrack catalog from:
1. Genshin Impact Fandom Wiki API (tracks, credits, lyrics, usage, YouTube/Spotify IDs)
2. Apple iTunes Search & Lookup API (exact durations, 600x600 cover art, previews)

Generates:
- public/data/catalog.json
- public/data/albums.json
- scripts/catalog_report.json
"""

from __future__ import annotations

import concurrent.futures
import json
import math
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DATA_DIR = ROOT_DIR / "public" / "data"
OUT_REPORT_PATH = ROOT_DIR / "scripts" / "catalog_report.json"

WIKI_API = "https://genshin-impact.fandom.com/api.php"
ITUNES_SEARCH_API = "https://itunes.apple.com/search"
ITUNES_LOOKUP_API = "https://itunes.apple.com/lookup"

HEADERS = {
    "User-Agent": "TeyvatResonanceCatalogBuilder/1.0 (https://localhost)",
    "Accept": "application/json",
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
    "chill": {
        "energy": 0.25,
        "valence": 0.58,
        "calmness": 0.88,
        "epicness": 0.14,
        "acousticness": 0.86,
        "melancholy": 0.22,
        "tempo": 0.28,
        "vocalPresence": 0.15,
    },
    "focus": {
        "energy": 0.34,
        "valence": 0.48,
        "calmness": 0.76,
        "epicness": 0.22,
        "acousticness": 0.82,
        "melancholy": 0.26,
        "tempo": 0.40,
        "vocalPresence": 0.08,
    },
    "melancholy": {
        "energy": 0.24,
        "valence": 0.18,
        "calmness": 0.72,
        "epicness": 0.30,
        "acousticness": 0.80,
        "melancholy": 0.88,
        "tempo": 0.25,
        "vocalPresence": 0.35,
    },
    "epic": {
        "energy": 0.90,
        "valence": 0.45,
        "calmness": 0.10,
        "epicness": 0.94,
        "acousticness": 0.32,
        "melancholy": 0.22,
        "tempo": 0.88,
        "vocalPresence": 0.40,
    },
    "joyful": {
        "energy": 0.68,
        "valence": 0.88,
        "calmness": 0.42,
        "epicness": 0.32,
        "acousticness": 0.72,
        "melancholy": 0.08,
        "tempo": 0.68,
        "vocalPresence": 0.22,
    },
    "night": {
        "energy": 0.14,
        "valence": 0.38,
        "calmness": 0.95,
        "epicness": 0.10,
        "acousticness": 0.90,
        "melancholy": 0.45,
        "tempo": 0.16,
        "vocalPresence": 0.12,
    },
    "dramatic": {
        "energy": 0.74,
        "valence": 0.24,
        "calmness": 0.22,
        "epicness": 0.86,
        "acousticness": 0.48,
        "melancholy": 0.68,
        "tempo": 0.65,
        "vocalPresence": 0.60,
    },
    "dreamy": {
        "energy": 0.36,
        "valence": 0.65,
        "calmness": 0.78,
        "epicness": 0.34,
        "acousticness": 0.78,
        "melancholy": 0.38,
        "tempo": 0.38,
        "vocalPresence": 0.42,
    },
}

# Curated full-vocal / lyrical songs (singles, EPs, character songs, vocal cutscenes)
LYRICAL_TITLE_ANCHORS = {
    "la vaguelette",
    "emberfire",
    "blazing heart",
    "passing memories",
    "the road not taken",
    "devastation and redemption",
    "moonlike smile",
    "star odyssey",
    "no turning back",
    "rhapsody of rime",
    "when lanterns echo the moon",
    "azure lantern, jade inkstone",
    "a lyght of the mone for thee",
    "a letter from the wind",
    "eternal sun, eternal want",
    "maidens of sanctity",
    "dream aria",
    "where the heart finds rest",
    "song of the welkin moon",
    "follow the wind",
    "the wind and the star traveler",
    "echoes of the wind",
    "lullaby of the new moon",
}

LYRICAL_ALBUM_HINTS = {
    "la vaguelette (album)",
    "emberfire (album)",
    "blazing heart (album)",
    "passing memories",
    "the road not taken (album)",
    "when lanterns echo the moon",
    "azure lantern, jade inkstone",
    "a lyght of the mone for thee",
    "a letter from the wind",
    "eternal sun, eternal want",
    "fleeting colors in flight (album)",
}

# Curated choral / operatic boss or cinematic anthems
CHORAL_TITLE_ANCHORS = {
    "polumnia omnia",
    "rage beneath the mountains",
    "saltatio favillae",
    "chrysalis suspirii",
    "god-devouring mania",
    "absolutio absoluta absolutissime",
    "bane of ambitions",
    "ode of resurrection",
    "caelestinum finale termini",
    "sovereign of blazing sun",
    "rhapsodia roscida",
    "die mittsommernacht-fantasie",
    "lamentation et triomphe",
    "wrath of monoceros caeli",
    "never-ending performance",
    "the almighty violet thunder",
    "termination of desires",
    "silhouette of catastrophe",
    "a storm, a spire, and a sanctum",
    "anthem of the savannah",
    "rex incognito",
    "the song burning in the embers",
    "requiem resonating in the abyss",
    "novatio novena",
    "symphony of boreal wind",
    "symphony of the blazing sun",
    "ballad of the fjords",
}

# Gold anchor feature overrides for signature Genshin Impact tracks
GOLD_ANCHORS: dict[str, dict[str, float]] = {
    "la vaguelette": {
        "energy": 0.48, "valence": 0.24, "calmness": 0.56, "epicness": 0.78,
        "acousticness": 0.82, "melancholy": 0.84, "tempo": 0.42, "vocalPresence": 0.96,
    },
    "la vaguelette - instrumental": {
        "energy": 0.44, "valence": 0.26, "calmness": 0.62, "epicness": 0.72,
        "acousticness": 0.88, "melancholy": 0.82, "tempo": 0.42, "vocalPresence": 0.04,
    },
    "emberfire": {
        "energy": 0.68, "valence": 0.28, "calmness": 0.34, "epicness": 0.85,
        "acousticness": 0.54, "melancholy": 0.74, "tempo": 0.58, "vocalPresence": 0.95,
    },
    "blazing heart": {
        "energy": 0.92, "valence": 0.68, "calmness": 0.12, "epicness": 0.88,
        "acousticness": 0.22, "melancholy": 0.16, "tempo": 0.86, "vocalPresence": 0.96,
    },
    "passing memories": {
        "energy": 0.54, "valence": 0.62, "calmness": 0.56, "epicness": 0.64,
        "acousticness": 0.68, "melancholy": 0.48, "tempo": 0.52, "vocalPresence": 0.95,
    },
    "devastation and redemption": {
        "energy": 0.56, "valence": 0.30, "calmness": 0.45, "epicness": 0.82,
        "acousticness": 0.74, "melancholy": 0.72, "tempo": 0.46, "vocalPresence": 0.95,
    },
    "the road not taken": {
        "energy": 0.52, "valence": 0.36, "calmness": 0.54, "epicness": 0.70,
        "acousticness": 0.72, "melancholy": 0.68, "tempo": 0.48, "vocalPresence": 0.94,
    },
    "polumnia omnia": {
        "energy": 0.88, "valence": 0.18, "calmness": 0.14, "epicness": 0.97,
        "acousticness": 0.44, "melancholy": 0.66, "tempo": 0.76, "vocalPresence": 0.88,
    },
    "rage beneath the mountains": {
        "energy": 0.94, "valence": 0.34, "calmness": 0.08, "epicness": 0.98,
        "acousticness": 0.34, "melancholy": 0.36, "tempo": 0.88, "vocalPresence": 0.82,
    },
    "saltatio favillae": {
        "energy": 0.92, "valence": 0.22, "calmness": 0.10, "epicness": 0.96,
        "acousticness": 0.42, "melancholy": 0.58, "tempo": 0.84, "vocalPresence": 0.85,
    },
    "god-devouring mania": {
        "energy": 0.94, "valence": 0.24, "calmness": 0.08, "epicness": 0.96,
        "acousticness": 0.28, "melancholy": 0.44, "tempo": 0.90, "vocalPresence": 0.76,
    },
    "absolutio absoluta absolutissime": {
        "energy": 0.90, "valence": 0.26, "calmness": 0.12, "epicness": 0.95,
        "acousticness": 0.48, "melancholy": 0.54, "tempo": 0.82, "vocalPresence": 0.84,
    },
    "dawn winery theme": {
        "energy": 0.34, "valence": 0.74, "calmness": 0.84, "epicness": 0.18,
        "acousticness": 0.92, "melancholy": 0.18, "tempo": 0.42, "vocalPresence": 0.05,
    },
    "liyue": {
        "energy": 0.42, "valence": 0.68, "calmness": 0.74, "epicness": 0.48,
        "acousticness": 0.88, "melancholy": 0.24, "tempo": 0.44, "vocalPresence": 0.04,
    },
    "rapid as wildfires": {
        "energy": 0.88, "valence": 0.52, "calmness": 0.12, "epicness": 0.84,
        "acousticness": 0.52, "melancholy": 0.12, "tempo": 0.92, "vocalPresence": 0.04,
    },
    "hustle and bustle of ormos": {
        "energy": 0.76, "valence": 0.92, "calmness": 0.34, "epicness": 0.38,
        "acousticness": 0.84, "melancholy": 0.06, "tempo": 0.78, "vocalPresence": 0.04,
    },
    "fontaine": {
        "energy": 0.46, "valence": 0.66, "calmness": 0.72, "epicness": 0.52,
        "acousticness": 0.88, "melancholy": 0.28, "tempo": 0.46, "vocalPresence": 0.04,
    },
    "natlan": {
        "energy": 0.72, "valence": 0.74, "calmness": 0.36, "epicness": 0.78,
        "acousticness": 0.70, "melancholy": 0.14, "tempo": 0.72, "vocalPresence": 0.48,
    },
    "a sweet smile": {
        "energy": 0.32, "valence": 0.82, "calmness": 0.82, "epicness": 0.12,
        "acousticness": 0.92, "melancholy": 0.08, "tempo": 0.42, "vocalPresence": 0.04,
    },
    "moon in one's cup": {
        "energy": 0.22, "valence": 0.54, "calmness": 0.90, "epicness": 0.14,
        "acousticness": 0.94, "melancholy": 0.32, "tempo": 0.24, "vocalPresence": 0.04,
    },
    "lovers' oath": {
        "energy": 0.20, "valence": 0.40, "calmness": 0.92, "epicness": 0.16,
        "acousticness": 0.95, "melancholy": 0.64, "tempo": 0.22, "vocalPresence": 0.04,
    },
    "fragile fantasy": {
        "energy": 0.16, "valence": 0.36, "calmness": 0.94, "epicness": 0.14,
        "acousticness": 0.94, "melancholy": 0.58, "tempo": 0.18, "vocalPresence": 0.04,
    },
    "tender strength": {
        "energy": 0.28, "valence": 0.62, "calmness": 0.88, "epicness": 0.20,
        "acousticness": 0.92, "melancholy": 0.26, "tempo": 0.28, "vocalPresence": 0.04,
    },
    "dream aria": {
        "energy": 0.26, "valence": 0.58, "calmness": 0.88, "epicness": 0.34,
        "acousticness": 0.84, "melancholy": 0.36, "tempo": 0.26, "vocalPresence": 0.72,
    },
    "for riddles, for wonders": {
        "energy": 0.32, "valence": 0.34, "calmness": 0.78, "epicness": 0.46,
        "acousticness": 0.86, "melancholy": 0.78, "tempo": 0.32, "vocalPresence": 0.04,
    },
    "maidens of sanctity": {
        "energy": 0.30, "valence": 0.56, "calmness": 0.84, "epicness": 0.38,
        "acousticness": 0.82, "melancholy": 0.36, "tempo": 0.30, "vocalPresence": 0.76,
    },
    "qingce night": {
        "energy": 0.14, "valence": 0.42, "calmness": 0.96, "epicness": 0.10,
        "acousticness": 0.95, "melancholy": 0.38, "tempo": 0.16, "vocalPresence": 0.04,
    },
    "ballad of many waters": {
        "energy": 0.28, "valence": 0.56, "calmness": 0.86, "epicness": 0.28,
        "acousticness": 0.88, "melancholy": 0.36, "tempo": 0.32, "vocalPresence": 0.04,
    },
    "rex incognito": {
        "energy": 0.78, "valence": 0.46, "calmness": 0.24, "epicness": 0.88,
        "acousticness": 0.52, "melancholy": 0.18, "tempo": 0.76, "vocalPresence": 0.04,
    },
    "swirls of shamshir": {
        "energy": 0.86, "valence": 0.48, "calmness": 0.12, "epicness": 0.82,
        "acousticness": 0.54, "melancholy": 0.16, "tempo": 0.88, "vocalPresence": 0.04,
    },
}


def fetch_json(url: str, retries: int = 4, delay: float = 0.8) -> Any:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
            if attempt == retries - 1:
                raise exc
            time.sleep(delay * (attempt + 1))
    return {}


def wiki_query(params: dict[str, Any]) -> dict[str, Any]:
    q = urllib.parse.urlencode({**params, "format": "json"})
    return fetch_json(f"{WIKI_API}?{q}")


def list_category_members(cmtitle: str) -> list[str]:
    titles: list[str] = []
    cont: dict[str, str] = {}
    while True:
        res = wiki_query({
            "action": "query",
            "list": "categorymembers",
            "cmtitle": cmtitle,
            "cmnamespace": 0,
            "cmlimit": 500,
            **cont,
        })
        for item in res.get("query", {}).get("categorymembers", []):
            titles.append(item["title"])
        if "continue" in res:
            cont = res["continue"]
        else:
            break
    return titles


def fetch_pages_batch(titles: list[str]) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    chunks = [titles[i : i + 40] for i in range(0, len(titles), 40)]

    def _fetch_chunk(chunk: list[str]) -> list[dict[str, Any]]:
        joined = "|".join(chunk)
        res = wiki_query({
            "action": "query",
            "titles": joined,
            "prop": "revisions|categories",
            "rvprop": "content",
            "rvslots": "main",
            "cllimit": "max",
        })
        pages = list(res.get("query", {}).get("pages", {}).values())
        return [p for p in pages if "missing" not in p]

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for chunk_pages in pool.map(_fetch_chunk, chunks):
            results.extend(chunk_pages)
    return results


def strip_wikitext(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<ref[^>]*>.*?</ref>", "", raw, flags=re.S | re.I)
    text = re.sub(r"<ref[^/>]*/?>", "", text, flags=re.I)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"\{\{zh\|([^}|]+)(?:\|[^}]*)?\}\}", r"\1", text, flags=re.I)
    text = re.sub(r"\{\{[wW]\|([^}|]+)(?:\|([^}]*))?\}\}", lambda m: m.group(2) or m.group(1), text)
    text = re.sub(r"\{\{[^}]+\}\}", "", text)
    text = re.sub(r"\[\[([^|\]]+\|)?([^\]]+)\]\]", r"\2", text)
    text = re.sub(r"'{2,3}", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def extract_template_block(wikitext: str, template_name: str) -> str:
    pattern = re.compile(r"\{\{\s*" + re.escape(template_name) + r"\b", re.I)
    m = pattern.search(wikitext)
    if not m:
        return ""
    start = m.start()
    depth = 0
    i = start
    n = len(wikitext)
    while i < n - 1:
        two = wikitext[i : i + 2]
        if two == "{{":
            depth += 1
            i += 2
            continue
        elif two == "}}":
            depth -= 1
            i += 2
            if depth <= 0:
                return wikitext[start:i]
            continue
        i += 1
    return wikitext[start:]


def parse_template_fields(block: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    if not block:
        return fields
    inner = block[2:-2] if block.startswith("{{") and block.endswith("}}") else block
    # Split top-level | inside template (ignore nested {{...}} and [[...]])
    parts: list[str] = []
    cur: list[str] = []
    b_depth = 0
    l_depth = 0
    i = 0
    while i < len(inner):
        ch2 = inner[i : i + 2]
        if ch2 == "{{":
            b_depth += 1
            cur.append(ch2)
            i += 2
            continue
        if ch2 == "}}" and b_depth > 0:
            b_depth -= 1
            cur.append(ch2)
            i += 2
            continue
        if ch2 == "[[":
            l_depth += 1
            cur.append(ch2)
            i += 2
            continue
        if ch2 == "]]" and l_depth > 0:
            l_depth -= 1
            cur.append(ch2)
            i += 2
            continue
        if inner[i] == "|" and b_depth == 0 and l_depth == 0:
            parts.append("".join(cur))
            cur = []
            i += 1
            continue
        cur.append(inner[i])
        i += 1
    if cur:
        parts.append("".join(cur))

    for part in parts[1:]:
        if "=" in part:
            k, v = part.split("=", 1)
            fields[k.strip().lower()] = v.strip()
    return fields


def parse_credits(wikitext: str) -> dict[str, list[str]]:
    credits: dict[str, list[str]] = {
        "composers": [],
        "arrangers": [],
        "vocalists": [],
        "choir": [],
        "lyricists": [],
        "instruments": [],
    }
    sec_match = re.search(
        r"==\s*Production Credits\s*==(.*?)(?:\n==[^=]|\Z)", wikitext, flags=re.S | re.I
    )
    if not sec_match:
        return credits
    section = sec_match.group(1)
    # Remove HTML comments
    section = re.sub(r"<!--.*?-->", "", section, flags=re.S)
    rows = re.split(r"\n\|-", section)
    for row in rows:
        lines = [ln.strip() for ln in row.splitlines() if ln.strip()]
        role = ""
        staff = ""
        for ln in lines:
            if ln.startswith("!"):
                role = strip_wikitext(ln.lstrip("!").strip())
            elif ln.startswith("|") and not ln.startswith("|}") and not ln.startswith("| class"):
                staff = strip_wikitext(ln.lstrip("|").strip())
        if not role or not staff or role.lower() in ("position", "staff"):
            continue
        r_low = role.lower()
        # Clean parenthetical Chinese/Japanese translations gently while keeping main names
        names = [
            re.sub(r"\s*\([^)]*\)", "", x).strip()
            for x in re.split(r",|/|、|;", staff)
            if x.strip()
        ]
        names = [n for n in names if n and n.lower() not in ("n/a", "none", "unknown")]
        if any(k in r_low for k in ("composer", "music by")):
            credits["composers"].extend(names)
        elif "arranger" in r_low or "orchestrator" in r_low or "adaptation" in r_low:
            credits["arrangers"].extend(names)
        elif any(k in r_low for k in ("choir", "chorus")):
            credits["choir"].extend(names)
        elif any(
            k in r_low
            for k in (
                "vocal",
                "voice",
                "singer",
                "soprano",
                "mezzo-soprano",
                "alto",
                "tenor",
                "baritone",
                "bass vocal",
                "opera",
                "chant",
            )
        ):
            credits["vocalists"].extend(names)
        elif "lyric" in r_low:
            credits["lyricists"].extend(names)
        elif any(
            k in r_low
            for k in (
                "piano", "guitar", "violin", "cello", "viola", "flute", "harp",
                "erhu", "guzheng", "pipa", "dizi", "xiao", "shakuhachi", "koto",
                "shamisen", "biwa", "sitar", "bansuri", "oud", "accordion",
                "harpsichord", "saxophone", "trumpet", "horn", "percussion",
                "drum", "taiko", "strings", "woodwind", "brass", "band", "synth",
                "mandolin", "lute", "bagpipe", "whistle", "fiddle", "banjo",
                "dulcimer", "suona", "yangqin", "hulusi", "duduk", "ney",
            )
        ):
            credits["instruments"].append(role)

    for k in credits:
        # Deduplicate preserving order
        seen: set[str] = set()
        deduped: list[str] = []
        for item in credits[k]:
            if item not in seen:
                seen.add(item)
                deduped.append(item)
        credits[k] = deduped
    return credits


def normalize_match_key(text: str) -> str:
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    t = t.lower()
    t = re.sub(r"\(original game soundtrack\)", "", t)
    t = re.sub(r"\(soundtrack\)|\(album\)|\(cd\)|\(cd set\)", "", t)
    t = re.sub(r"genshin impact\s*[-:]?\s*", "", t)
    t = re.sub(r"[^a-z0-9]+", " ", t).strip()
    return t


def slugify(text: str) -> str:
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t or "track"


def detect_region(title: str, album: str, cats: list[str], usage: dict[str, str], body_text: str) -> str:
    joined_cats = " | ".join(cats).lower()
    usage_str = " ".join(usage.values()).lower()
    alb_low = album.lower()
    t_low = title.lower()
    sample_text = f"{joined_cats} {usage_str} {alb_low} {body_text[:400].lower()}"

    region_rules = [
        ("Nod-Krai", ["nod-krai", "nod krai", "snezhnaya", "where mercy endures", "outside it is growing dark", "frostmoon"]),
        ("Natlan", ["natlan", "tleyaoyotl", "radiance aflame", "blazing heart", "emberfire", "sacred mountain", "ochkanatlan", "tollan", "collective of plenty", "scions of the canopy", "people of the springs", "children of echoes", "flower-feather", "masters of the night-wind"]),
        ("Fontaine", ["fontaine", "belleau", "la vaguelette", "cantus aeternus", "remuria", "sea of bygone eras", "petrichor", "erinnyes", "meropide", "pelagic", "court of fontaine"]),
        ("Chenyu Vale", ["chenyu vale", "qiaoying", "yilong wharf", "jadeite"]),
        ("The Chasm", ["the chasm", "chasm", "millelith's watch", "underground mines"]),
        ("Enkanomiya", ["enkanomiya", "byakuyakoku", "islands of the lost and forgotten"]),
        ("Sumeru", ["sumeru", "jnana and vidya", "sand dunes", "port ormos", "vanarana", "aranara", "desert of hadramaveth", "gavireh lajavard", "pardis dhyai", "apam woods"]),
        ("Inazuma", ["inazuma", "realm of tranquil eternity", "islands of the lost", "narukami", "watatsumi", "tsurumi", "seirai", "ritou", "chinju forest"]),
        ("Dragonspine", ["dragonspine", "vortex of legends", "entombed city"]),
        ("Liyue", ["liyue", "jade moon upon a sea of clouds", "wangshu inn", "qingce", "jueyun karst", "guyun", "jade chamber", "fleeting colors in flight", "devastation and redemption"]),
        ("Mondstadt", ["mondstadt", "city of winds and idylls", "wind and the star traveler", "dawn winery", "stormterror", "wolvendom", "springvale", "starsnatch"]),
    ]

    for region, keywords in region_rules:
        if any(kw in joined_cats for kw in keywords):
            return region
    for region, keywords in region_rules:
        if any(kw in usage_str or kw in alb_low for kw in keywords):
            return region
    for region, keywords in region_rules:
        if any(kw in sample_text or kw in t_low for kw in keywords):
            return region

    if any(k in alb_low for k in ("stellar moments", "footprints of the traveler", "shimmering voyage")):
        if "simulanka" in sample_text or "golden apple" in sample_text or "veluriyam" in sample_text:
            return "Event & Simulanka"
        if "stellar moments" in alb_low:
            return "Character & Special"
        return "Event & Special"
    return "Teyvat & Special"


def detect_context(cats: list[str], usage: dict[str, str], album: str, title: str) -> tuple[str, str | None]:
    c_str = " ".join(cats).lower()
    u_str = " ".join(usage.values()).lower()
    alb_low = album.lower()
    t_low = title.lower()

    day_night = None
    if "//night" in u_str or "night" in t_low or "midnight" in t_low or "lullaby" in t_low:
        day_night = "night"
    elif "//dusk" in u_str or "dusk" in t_low or "twilight" in t_low:
        day_night = "dusk"
    elif "//dawn" in u_str or "dawn" in t_low:
        day_night = "dawn"
    elif "//day" in u_str:
        day_night = "day"

    if "weekly boss" in c_str or "normal boss" in c_str or "phase 1" in u_str or "phase 2" in u_str or "boss" in t_low:
        return "boss", day_night
    if "combat soundtracks" in c_str or any(k in t_low for k in ("battle", "combat", "duel", "swirls of", "rapid as", "wrath of", "termination")):
        return "combat", day_night
    if "domain soundtracks" in c_str and usage.get("domain"):
        return "domain", day_night
    if "character trailer" in c_str or "stellar moments" in alb_low or "character demo" in u_str:
        return "character", day_night
    if "archon quest" in c_str or "story quest" in c_str or "cutscene" in u_str or "animated short" in u_str or "quest soundtracks" in c_str and not usage.get("location"):
        return "story", day_night
    if usage.get("location") or "overworld" in c_str or "location soundtracks" in c_str:
        if any(k in u_str or k in t_low for k in ("city", "harbor", "town", "inn", "ormos", "winery", "village")):
            return "town", day_night
        return "overworld", day_night
    if "footprints of the traveler" in alb_low or "special" in c_str:
        return "special", day_night
    return "overworld", day_night


def classify_vocal_type(
    title: str,
    album: str,
    context: str,
    credits: dict[str, list[str]],
    has_lyrics_section: bool,
    cats: list[str],
    wikitext: str,
) -> tuple[str, str | None]:
    t_low = title.lower().strip()
    alb_low = album.lower().strip()

    # 1. CRITICAL: Instrumental override ALWAYS wins
    if re.search(r"(\binstrumental\b|off vocal|karaoke|without harmony|piano ver)", t_low):
        return "instrumental", None

    # Check disambiguated Dawn Winery Theme (original vs vocal re-release)
    if t_low == "dawn winery theme" and "wind and the star traveler" in alb_low:
        return "lyrical", "English"

    # 2. Check curated Lyrical Vocal Songs
    t_norm = re.sub(r"\s*\([^)]*\)$", "", t_low).strip()
    if t_low in LYRICAL_TITLE_ANCHORS or t_norm in LYRICAL_TITLE_ANCHORS:
        if "vaguelette" in t_low:
            return "lyrical", "French"
        return "lyrical", "Multilingual / Vocal"
    if any(t_norm.startswith(anchor + " feat.") for anchor in LYRICAL_TITLE_ANCHORS):
        return "lyrical", "Chinese / Vocal"
    if alb_low in LYRICAL_ALBUM_HINTS and not credits["choir"] and context not in ("boss", "combat"):
        if has_lyrics_section or credits["vocalists"] or credits["lyricists"]:
            return "lyrical", "Vocal"

    # 3. Distinguish solo/featured lyrical song vs operatic/choral boss or environmental choir
    has_choir = len(credits["choir"]) > 0
    has_vocalists = len(credits["vocalists"]) > 0
    has_lyricists = len(credits["lyricists"]) > 0
    is_battle = context in ("boss", "combat", "domain") or any(
        "combat" in c.lower() or "boss" in c.lower() for c in cats
    )

    if t_norm in CHORAL_TITLE_ANCHORS or t_low in CHORAL_TITLE_ANCHORS:
        return "choral", "Latin / Fictional"

    # If it has ==Lyrics== and is a Single/EP or Story Cutscene without pure battle context
    if has_lyrics_section and not is_battle and not has_choir:
        return "lyrical", "Vocal"

    if has_lyrics_section and has_vocalists and not is_battle and len(credits["vocalists"]) <= 2:
        # e.g., solo singer on a story/anniversary/character song
        if not any(k in wikitext.lower() for k in ("soprano", "tenor", "baritone", "latin")):
            return "lyrical", "Vocal"

    if has_choir or has_vocalists or has_lyrics_section or has_lyricists:
        # Check if lyrics explicitly mention Latin/Choir/Opera or combat
        if is_battle or has_choir or any(k in wikitext.lower() for k in ("soprano", "mezzo-soprano", "tenor", "baritone", "alto", "latin", "choir", "chorus")):
            return "choral", "Latin / Choir"
        if has_vocalists and context in ("story", "character", "special"):
            return "lyrical", "Vocal"
        return "choral", "Choir / Vocal"

    return "instrumental", None


def clamp(val: float, lo: float = 0.02, hi: float = 0.98) -> float:
    return round(max(lo, min(hi, val)), 3)


def compute_features(
    title: str,
    region: str,
    context: str,
    day_night: str | None,
    vocal_type: str,
    credits: dict[str, list[str]],
    description: str,
) -> dict[str, float]:
    t_low = title.lower()
    t_clean = re.sub(r"\s*\([^)]*\)$", "", t_low).strip()
    if t_low in GOLD_ANCHORS:
        return dict(GOLD_ANCHORS[t_low])
    if t_clean in GOLD_ANCHORS:
        return dict(GOLD_ANCHORS[t_clean])
    if vocal_type == "lyrical":
        if t_low.startswith("blazing heart"):
            return dict(GOLD_ANCHORS["blazing heart"])
        if t_low.startswith("passing memories") or "4th anniversary" in t_low:
            return dict(GOLD_ANCHORS["passing memories"])

    # Base priors by context
    context_priors: dict[str, dict[str, float]] = {
        "boss": {"energy": 0.88, "valence": 0.25, "calmness": 0.12, "epicness": 0.92, "acousticness": 0.42, "melancholy": 0.46, "tempo": 0.82, "vocalPresence": 0.10},
        "combat": {"energy": 0.84, "valence": 0.46, "calmness": 0.14, "epicness": 0.80, "acousticness": 0.50, "melancholy": 0.20, "tempo": 0.84, "vocalPresence": 0.06},
        "domain": {"energy": 0.60, "valence": 0.34, "calmness": 0.40, "epicness": 0.62, "acousticness": 0.60, "melancholy": 0.50, "tempo": 0.58, "vocalPresence": 0.08},
        "town": {"energy": 0.52, "valence": 0.78, "calmness": 0.56, "epicness": 0.26, "acousticness": 0.82, "melancholy": 0.14, "tempo": 0.56, "vocalPresence": 0.05},
        "overworld": {"energy": 0.27, "valence": 0.56, "calmness": 0.84, "epicness": 0.24, "acousticness": 0.86, "melancholy": 0.30, "tempo": 0.31, "vocalPresence": 0.05},
        "story": {"energy": 0.44, "valence": 0.36, "calmness": 0.58, "epicness": 0.58, "acousticness": 0.78, "melancholy": 0.64, "tempo": 0.42, "vocalPresence": 0.15},
        "character": {"energy": 0.72, "valence": 0.60, "calmness": 0.26, "epicness": 0.68, "acousticness": 0.46, "melancholy": 0.24, "tempo": 0.72, "vocalPresence": 0.12},
        "special": {"energy": 0.52, "valence": 0.64, "calmness": 0.54, "epicness": 0.50, "acousticness": 0.72, "melancholy": 0.30, "tempo": 0.50, "vocalPresence": 0.15},
    }
    f = dict(context_priors.get(context, context_priors["overworld"]))

    # Day / Night modulation
    if day_night == "night":
        f["energy"] -= 0.16
        f["calmness"] += 0.18
        f["tempo"] -= 0.16
        f["melancholy"] += 0.12
        f["acousticness"] += 0.08
    elif day_night == "dusk":
        f["energy"] -= 0.08
        f["calmness"] += 0.10
        f["melancholy"] += 0.14
    elif day_night == "day":
        f["valence"] += 0.08

    # Region sonic DNA
    region_mod: dict[str, dict[str, float]] = {
        "Dragonspine": {"melancholy": 0.18, "calmness": 0.10, "valence": -0.14, "acousticness": 0.08},
        "Enkanomiya": {"melancholy": 0.22, "epicness": 0.12, "valence": -0.18, "calmness": 0.06},
        "The Chasm": {"melancholy": 0.20, "valence": -0.16, "epicness": 0.10, "energy": -0.04},
        "Fontaine": {"acousticness": 0.06, "valence": 0.04, "melancholy": 0.08},
        "Natlan": {"energy": 0.12, "tempo": 0.10, "valence": 0.10, "epicness": 0.08},
        "Inazuma": {"melancholy": 0.10, "epicness": 0.06},
        "Sumeru": {"acousticness": 0.06, "valence": 0.06},
        "Nod-Krai": {"melancholy": 0.14, "epicness": 0.10, "calmness": 0.06},
    }
    for k, delta in region_mod.get(region, {}).items():
        f[k] += delta

    # Instrument modulation
    inst_str = " ".join(credits["instruments"]).lower()
    if any(k in inst_str for k in ("piano", "harp", "flute", "xiao", "dizi", "guzheng", "erhu", "koto")):
        f["acousticness"] += 0.10
        f["calmness"] += 0.06
    if any(k in inst_str for k in ("electric guitar", "synth", "drum", "taiko", "brass")):
        f["energy"] += 0.10
        f["acousticness"] -= 0.18
        f["tempo"] += 0.08
    if "accordion" in inst_str or "waltz" in t_low:
        f["valence"] += 0.10
        f["acousticness"] += 0.08

    # Lexical cues from title + description
    lex = f"{t_low} {description.lower()}"
    if any(k in lex for k in ("lullaby", "sleep", "slumber", "moonlight", "serenity", "stillness", "quiet", "breeze", "whisper", "dream", "gentle")):
        f["calmness"] += 0.16
        f["energy"] -= 0.14
        f["tempo"] -= 0.14
    if any(k in lex for k in ("elegy", "lament", "tears", "sorrow", "farewell", "lone", "forsaken", "solitude", "remembrance", "ruin", "remorse", "grief", "fragile", "ashes")):
        f["melancholy"] += 0.24
        f["valence"] -= 0.20
    if any(k in lex for k in ("festival", "dance", "waltz", "joy", "cheer", "sunshine", "spring", "merry", "hustle", "smile", "playful", "carnival", "bazaar")):
        f["valence"] += 0.22
        f["energy"] += 0.12
        f["melancholy"] -= 0.14
    if any(k in lex for k in ("wrath", "rage", "thunder", "storm", "fury", "clash", "duel", "blaze", "inferno", "conquest", "war", "triumph", "crimson", "blade")):
        f["energy"] += 0.16
        f["epicness"] += 0.16
        f["tempo"] += 0.14
        f["calmness"] -= 0.16

    # Vocal type modulation
    if vocal_type == "lyrical":
        f["vocalPresence"] = 0.94
        f["epicness"] = max(f["epicness"], 0.56)
    elif vocal_type == "choral":
        f["vocalPresence"] = 0.78
        f["epicness"] = max(f["epicness"], 0.74)
    else:
        f["vocalPresence"] = 0.04

    return {k: clamp(f[k]) for k in FEATURE_KEYS}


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


def harvest_itunes() -> tuple[dict[str, dict[str, Any]], dict[tuple[str, str], dict[str, Any]], dict[str, dict[str, Any]]]:
    """Fetch Genshin Impact / HOYO-MiX albums and track metadata from Apple iTunes API."""
    print("Querying iTunes API for HOYO-MiX Genshin Impact albums...")
    albums_by_id: dict[int, dict[str, Any]] = {}
    for term in [
        "HOYO-MiX Genshin Impact",
        "Genshin Impact Original Game Soundtrack",
        "Genshin Impact HOYO-MiX",
    ]:
        try:
            url = f"{ITUNES_SEARCH_API}?{urllib.parse.urlencode({'term': term, 'entity': 'album', 'limit': 200})}"
            data = fetch_json(url)
            for item in data.get("results", []):
                cid = item.get("collectionId")
                cname = item.get("collectionName", "")
                artist = item.get("artistName", "")
                if cid and ("genshin" in cname.lower() or "hoyo-mix" in artist.lower()):
                    albums_by_id[cid] = item
        except Exception as exc:
            print(f"  [warn] iTunes search failed for '{term}': {exc}")

    print(f"  Found {len(albums_by_id)} iTunes album records. Fetching tracklists...")
    album_meta_by_norm: dict[str, dict[str, Any]] = {}
    track_meta_by_album_song: dict[tuple[str, str], dict[str, Any]] = {}
    track_meta_by_song_only: dict[str, dict[str, Any]] = {}

    for idx, (cid, alb) in enumerate(albums_by_id.items(), start=1):
        art_100 = alb.get("artworkUrl100", "")
        art_600 = art_100.replace("100x100bb", "600x600bb") if art_100 else ""
        norm_alb = normalize_match_key(alb.get("collectionName", ""))
        if norm_alb:
            album_meta_by_norm[norm_alb] = {
                "collectionId": cid,
                "collectionName": alb.get("collectionName", ""),
                "releaseDate": (alb.get("releaseDate") or "")[:10],
                "coverUrl": art_600,
                "trackCount": alb.get("trackCount", 0),
            }
        try:
            url = f"{ITUNES_LOOKUP_API}?id={cid}&entity=song&limit=200"
            res = fetch_json(url, retries=3, delay=1.2)
            for row in res.get("results", []):
                if row.get("wrapperType") != "track":
                    continue
                tname = row.get("trackName", "")
                norm_song = normalize_match_key(tname)
                t_art = (row.get("artworkUrl100") or art_100).replace("100x100bb", "600x600bb")
                dur_ms = row.get("trackTimeMillis") or 0
                meta = {
                    "durationSec": max(15, round(dur_ms / 1000)) if dur_ms else 0,
                    "coverUrl": t_art,
                    "previewUrl": row.get("previewUrl") or "",
                    "disc": row.get("discNumber") or 1,
                    "trackNumber": row.get("trackNumber") or 0,
                    "releaseDate": (row.get("releaseDate") or alb.get("releaseDate") or "")[:10],
                }
                if norm_alb and norm_song:
                    track_meta_by_album_song[(norm_alb, norm_song)] = meta
                if norm_song and norm_song not in track_meta_by_song_only:
                    track_meta_by_song_only[norm_song] = meta
        except Exception as exc:
            print(f"  [warn] iTunes lookup failed for album {cid}: {exc}")
        if idx % 10 == 0:
            time.sleep(0.6)

    print(
        f"  Matched {len(album_meta_by_norm)} normalized iTunes albums and "
        f"{len(track_meta_by_album_song)} album-song pairs."
    )
    return album_meta_by_norm, track_meta_by_album_song, track_meta_by_song_only


def main() -> None:
    t0 = time.time()
    OUT_DATA_DIR.mkdir(parents=True, exist_ok=True)

    print("1. Listing Wiki albums & soundtracks...")
    album_titles = list_category_members("Category:Soundtrack Albums")
    track_titles = list_category_members("Category:Soundtracks")
    print(f"   Wiki listed {len(album_titles)} album pages and {len(track_titles)} soundtrack pages.")

    print("2. Fetching album pages...")
    album_pages = fetch_pages_batch(album_titles)
    wiki_albums: dict[str, dict[str, Any]] = {}
    for p in album_pages:
        rev = p.get("revisions", [{}])[0]
        wikitext = rev.get("slots", {}).get("main", {}).get("*", "")
        block = extract_template_block(wikitext, "Album Infobox")
        if not block:
            continue
        fields = parse_template_fields(block)
        raw_title = fields.get("title") or p["title"]
        clean_title = strip_wikitext(raw_title)
        wiki_albums[p["title"]] = {
            "id": slugify(p["title"]),
            "wikiTitle": p["title"],
            "title": clean_title,
            "type": strip_wikitext(fields.get("type", "Original Game Soundtracks")),
            "group": strip_wikitext(fields.get("group", "Albums")),
            "releaseDate": strip_wikitext(fields.get("releasedate", ""))[:10],
            "spotifyId": strip_wikitext(fields.get("spotify", "")),
            "youtubePlaylistId": strip_wikitext(fields.get("youtube", "")),
        }

    print("3. Fetching track pages...")
    track_pages = fetch_pages_batch(track_titles)
    print(f"   Retrieved {len(track_pages)} non-missing track pages.")

    itunes_albums, itunes_album_tracks, itunes_songs = harvest_itunes()

    print("4. Parsing tracks, classifying vocals, and computing 8D features...")
    tracks: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    album_stats: dict[str, dict[str, Any]] = {}

    for p in track_pages:
        rev = p.get("revisions", [{}])[0]
        wikitext = rev.get("slots", {}).get("main", {}).get("*", "")
        if not wikitext:
            continue

        infobox_block = extract_template_block(wikitext, "Soundtrack Infobox")
        if not infobox_block:
            continue

        fields = parse_template_fields(infobox_block)
        cats = [c["title"] for c in p.get("categories", [])]

        raw_title = fields.get("title") or re.sub(r"\s*\(Soundtrack\)$", "", p["title"])
        title = strip_wikitext(raw_title) or p["title"]
        album_wiki = strip_wikitext(fields.get("album", "")) or "Genshin Impact Singles"
        album_clean = re.sub(r"\s*\((Album|CD|CD Set)\)$", "", album_wiki).strip()

        # Other Languages -> Chinese title
        ol_block = extract_template_block(wikitext, "Other Languages")
        ol_fields = parse_template_fields(ol_block)
        alt_title = strip_wikitext(ol_fields.get("zhs", "") or ol_fields.get("ja", ""))

        # Description
        desc_block = extract_template_block(wikitext, "Description")
        desc_text = ""
        if desc_block:
            inner_desc = desc_block[2:-2]
            parts_d = inner_desc.split("|", 2)
            if len(parts_d) >= 2:
                desc_text = strip_wikitext(parts_d[1])

        # Usage
        usage_block = extract_template_block(wikitext, "Soundtrack Usage")
        usage_fields = parse_template_fields(usage_block)
        usage_parts = [
            strip_wikitext(usage_fields.get(k, "")).replace("//", " • ").replace(";;", ", ")
            for k in ("location", "domain", "quest", "special", "media")
            if usage_fields.get(k)
        ]
        usage_summary = " | ".join([u for u in usage_parts if u])[:180]

        credits = parse_credits(wikitext)
        has_lyrics_sec = bool(re.search(r"==+\s*Lyrics\s*==+", wikitext, re.I))

        region = detect_region(title, album_wiki, cats, usage_fields, wikitext)
        context, day_night = detect_context(cats, usage_fields, album_wiki, title)
        vocal_type, vocal_lang = classify_vocal_type(
            title, album_wiki, context, credits, has_lyrics_sec, cats, wikitext
        )

        yt_raw = fields.get("youtube_id") or fields.get("youtube_id2") or ""
        yt_match = re.search(r"([A-Za-z0-9_-]{11})", yt_raw)
        youtube_id = yt_match.group(1) if yt_match else ""

        sp_raw = fields.get("spotify_id") or ""
        sp_match = re.search(r"([A-Za-z0-9]{15,30})", sp_raw)
        spotify_id = sp_match.group(1) if sp_match else ""

        disc_str = re.sub(r"[^0-9]", "", fields.get("disc", ""))
        num_str = re.sub(r"[^0-9]", "", fields.get("number", ""))
        disc = int(disc_str) if disc_str else 1
        track_num = int(num_str) if num_str else 0

        release_date = strip_wikitext(fields.get("releasedate", ""))[:10]
        if not release_date and album_wiki in wiki_albums:
            release_date = wiki_albums[album_wiki].get("releaseDate", "")

        # Match iTunes metadata
        norm_alb = normalize_match_key(album_clean)
        norm_song = normalize_match_key(title)
        it_meta = itunes_album_tracks.get((norm_alb, norm_song))
        if not it_meta and norm_alb:
            # Fuzzy substring album match
            for (ia, isong), meta in itunes_album_tracks.items():
                if isong == norm_song and (ia in norm_alb or norm_alb in ia):
                    it_meta = meta
                    break
        if not it_meta:
            it_meta = itunes_songs.get(norm_song)

        it_alb = itunes_albums.get(norm_alb)
        if not it_alb:
            for ia, ameta in itunes_albums.items():
                if ia and (ia in norm_alb or norm_alb in ia):
                    it_alb = ameta
                    break

        duration_sec = (it_meta or {}).get("durationSec") or (165 if context in ("boss", "combat") else 135)
        preview_url = (it_meta or {}).get("previewUrl") or ""
        if not release_date:
            release_date = (it_meta or {}).get("releaseDate") or (it_alb or {}).get("releaseDate") or ""

        cover_url = (
            (it_meta or {}).get("coverUrl")
            or (it_alb or {}).get("coverUrl")
            or (f"https://i.ytimg.com/vi/{youtube_id}/hqdefault.jpg" if youtube_id else "")
        )

        features = compute_features(
            title, region, context, day_night, vocal_type, credits, desc_text
        )
        primary_mood, moods = assign_moods(features)

        base_id = slugify(f"{album_clean}-{title}")[:72]
        track_id = base_id
        suffix = 2
        while track_id in seen_ids:
            track_id = f"{base_id}-{suffix}"
            suffix += 1
        seen_ids.add(track_id)

        album_id = slugify(album_clean)
        vocalists = credits["vocalists"] + credits["choir"]

        track_obj = {
            "id": track_id,
            "title": title,
            "altTitle": alt_title or None,
            "albumId": album_id,
            "album": album_clean,
            "disc": disc,
            "trackNumber": track_num,
            "releaseDate": release_date or None,
            "durationSec": duration_sec,
            "region": region,
            "context": context,
            "dayNight": day_night,
            "vocalType": vocal_type,
            "hasVocals": vocal_type != "instrumental",
            "vocalLanguage": vocal_lang,
            "vocalists": vocalists[:6],
            "composers": (credits["composers"] or ["HOYO-MiX"])[:4],
            "instruments": credits["instruments"][:6],
            "usageSummary": usage_summary or desc_text[:180] or None,
            "youtubeId": youtube_id or None,
            "spotifyId": spotify_id or None,
            "previewUrl": preview_url or None,
            "coverUrl": cover_url,
            "features": features,
            "moods": moods,
            "primaryMood": primary_mood,
        }
        tracks.append(track_obj)

        # Accumulate album summary
        if album_id not in album_stats:
            wa = wiki_albums.get(album_wiki, {})
            album_stats[album_id] = {
                "id": album_id,
                "title": album_clean,
                "releaseDate": release_date or wa.get("releaseDate") or "",
                "group": wa.get("group") or "Albums",
                "type": wa.get("type") or "Original Game Soundtracks",
                "coverUrl": cover_url,
                "trackCount": 0,
                "vocalCount": 0,
                "playableCount": 0,
                "regions": {},
                "spotifyId": wa.get("spotifyId") or None,
                "youtubePlaylistId": wa.get("youtubePlaylistId") or None,
            }
        ast = album_stats[album_id]
        ast["trackCount"] += 1
        if track_obj["hasVocals"]:
            ast["vocalCount"] += 1
        if track_obj["youtubeId"]:
            ast["playableCount"] += 1
        if not ast["coverUrl"] and cover_url:
            ast["coverUrl"] = cover_url
        if not ast["releaseDate"] and release_date:
            ast["releaseDate"] = release_date
        ast["regions"][region] = ast["regions"].get(region, 0) + 1

    # Finalize albums list
    albums: list[dict[str, Any]] = []
    for ast in album_stats.values():
        primary_reg = max(ast["regions"].items(), key=lambda x: x[1])[0] if ast["regions"] else "Teyvat & Special"
        albums.append({
            "id": ast["id"],
            "title": ast["title"],
            "releaseDate": ast["releaseDate"] or None,
            "group": ast["group"],
            "type": ast["type"],
            "coverUrl": ast["coverUrl"],
            "trackCount": ast["trackCount"],
            "vocalCount": ast["vocalCount"],
            "playableCount": ast["playableCount"],
            "primaryRegion": primary_reg,
            "spotifyId": ast["spotifyId"],
            "youtubePlaylistId": ast["youtubePlaylistId"],
        })

    # Sort tracks cleanly by releaseDate desc, album asc, disc asc, trackNumber asc
    def _track_sort_key(x: dict[str, Any]) -> tuple[int, str, int, int]:
        d_raw = (x.get("releaseDate") or "").replace("-", "")
        d_int = int(d_raw) if len(d_raw) == 8 and d_raw.isdigit() else 0
        return (-d_int, x["album"].lower(), x["disc"], x["trackNumber"])

    tracks.sort(key=_track_sort_key)
    albums.sort(key=lambda a: (a["releaseDate"] or "0000-00-00", a["trackCount"]), reverse=True)

    # Remove None fields from tracks to keep catalog.json compact
    compact_tracks = [{k: v for k, v in t.items() if v is not None} for t in tracks]
    compact_albums = [{k: v for k, v in a.items() if v is not None} for a in albums]

    catalog_path = OUT_DATA_DIR / "catalog.json"
    albums_path = OUT_DATA_DIR / "albums.json"
    catalog_path.write_text(json.dumps(compact_tracks, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    albums_path.write_text(json.dumps(compact_albums, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Build verification report
    vocal_counts = {"lyrical": 0, "choral": 0, "instrumental": 0}
    region_counts: dict[str, int] = {}
    mood_counts: dict[str, int] = {}
    yt_count = 0
    invalid_features = 0
    for t in compact_tracks:
        vocal_counts[t["vocalType"]] += 1
        region_counts[t["region"]] = region_counts.get(t["region"], 0) + 1
        mood_counts[t["primaryMood"]] = mood_counts.get(t["primaryMood"], 0) + 1
        if t.get("youtubeId"):
            yt_count += 1
        for val in t["features"].values():
            if math.isnan(val) or val < 0 or val > 1:
                invalid_features += 1

    anchor_checks = {}
    title_lookup = {t["title"].lower(): t["vocalType"] for t in compact_tracks}
    for check_name in [
        "La vaguelette",
        "La vaguelette - Instrumental",
        "Emberfire",
        "Emberfire - Instrumental",
        "Blazing Heart - English Version",
        "Blazing Heart - Instrumental",
        "Passing Memories - Genshin Impact's 4th Anniversary English Theme Song",
        "Devastation and Redemption",
        "Polumnia Omnia",
        "Rage Beneath the Mountains",
        "Saltatio Favillae",
        "Liyue",
        "Dawn Winery Theme",
    ]:
        anchor_checks[check_name] = title_lookup.get(check_name.lower(), "MISSING")

    report = {
        "elapsedSec": round(time.time() - t0, 2),
        "totalTracks": len(compact_tracks),
        "totalAlbums": len(compact_albums),
        "playableYoutubeTracks": yt_count,
        "youtubeCoveragePct": round(yt_count * 100 / max(1, len(compact_tracks)), 2),
        "vocalCounts": vocal_counts,
        "regionCounts": region_counts,
        "moodCounts": mood_counts,
        "invalidFeatures": invalid_features,
        "anchorVocalChecks": anchor_checks,
        "catalogBytes": catalog_path.stat().st_size,
        "albumsBytes": albums_path.stat().st_size,
    }
    OUT_REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Done! Report summary:")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
