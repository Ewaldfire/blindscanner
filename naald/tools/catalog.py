"""Run from the project root to refresh the included card index."""
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen

source = "https://hitster.jumboplay.com/hitster-assets/gameset_database.json"
with (open(sys.argv[1], "rb") if len(sys.argv) > 1 else urlopen(source, timeout=45)) as stream:
    data = json.load(stream)

sets = {}
for entry in data["gamesets"]:
    deck = entry["gameset_data"]
    cards = {str(int(c["CardNumber"])): c["Spotify"] for c in deck["cards"]}
    if not cards or not all(re.fullmatch(r"[A-Za-z0-9]{22}", v) for v in cards.values()):
        raise ValueError(f"Invalid entries in {entry['sku']}")
    sets[entry["sku"]] = {"name": deck["gameset_language"].strip() + " · " + deck["gameset_name"].strip(), "cards": cards}
Path("catalog.json").write_text(json.dumps(sets, separators=(",", ":")), encoding="utf-8")
