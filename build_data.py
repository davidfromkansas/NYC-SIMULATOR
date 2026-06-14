#!/usr/bin/env python3
"""Bundle NYC borough + neighborhood GeoJSON into a single data.js global.

Reads the raw downloaded GeoJSON files in data/ and writes data.js containing:

    window.NYC_DATA = {
      boroughs: <FeatureCollection of 5 boroughs>,
      neighborhoods: { "<Borough Name>": <FeatureCollection>, ... }
    };

Each borough feature carries a stable `id` (kebab-case) so the map and the
neighborhood lookup stay in sync.
"""
import json
import re

BOROUGH_FILES = {
    "Bronx": "data/nb_bronx.geojson",
    "Brooklyn": "data/nb_brooklyn.geojson",
    "Manhattan": "data/nb_manhattan.geojson",
    "Queens": "data/nb_queens.geojson",
    "Staten Island": "data/nb_staten-island.geojson",
}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def round_coords(obj, ndigits=5):
    """Recursively round coordinate floats to shrink file size (~5 decimals
    ≈ 1 meter precision, plenty for a borough/neighborhood map)."""
    if isinstance(obj, float):
        return round(obj, ndigits)
    if isinstance(obj, list):
        return [round_coords(x, ndigits) for x in obj]
    if isinstance(obj, dict):
        return {k: round_coords(v, ndigits) for k, v in obj.items()}
    return obj


def main():
    boroughs = json.load(open("data/boroughs_raw.geojson"))
    for f in boroughs["features"]:
        name = f["properties"]["name"]
        f["properties"] = {"name": name, "id": slug(name)}
    boroughs = round_coords(boroughs)

    neighborhoods = {}
    for borough, path in BOROUGH_FILES.items():
        fc = json.load(open(path))
        for f in fc["features"]:
            nm = f["properties"].get("name", "Unknown")
            f["properties"] = {"name": nm, "borough": borough}
        neighborhoods[borough] = round_coords(fc)
        print(f"{borough}: {len(fc['features'])} neighborhoods")

    payload = {"boroughs": boroughs, "neighborhoods": neighborhoods}
    with open("data.js", "w") as out:
        out.write("window.NYC_DATA = ")
        json.dump(payload, out, separators=(",", ":"))
        out.write(";\n")

    import os
    print(f"\nWrote data.js ({os.path.getsize('data.js'):,} bytes)")


if __name__ == "__main__":
    main()
