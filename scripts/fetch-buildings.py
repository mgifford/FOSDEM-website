"""Fetch the campus building outlines from OpenStreetMap into data/buildings.json.

Usage: fetch-buildings [-o <file>]

Run by hand and commit the result, Overpass is too flaky for the build.
Looked up by OSM id, the building letter is not tagged consistently.
"""

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS = "https://overpass-api.de/api/interpreter"
TIMEOUT = 120
USER_AGENT = "fosdem-website fetch-buildings"

BUILDINGS = {
    "AW": ("relation", 1316770),
    "AY": ("relation", 1316769),
    "AZ": ("way", 238740024),
    "B": ("way", 47219701),
    "F": ("way", 238745616),
    "H": ("way", 203933711),
    "J": ("way", 22651276),
    "K": ("way", 51774809),
    "U": ("way", 386557800),
}


def query():
    """Overpass QL for every building, with full geometry."""
    ways = ",".join(str(i) for kind, i in BUILDINGS.values() if kind == "way")
    relations = ",".join(str(i) for kind, i in BUILDINGS.values() if kind == "relation")
    return f"[out:json][timeout:90];(way(id:{ways});relation(id:{relations}););out geom;"


def fetch():
    data = urllib.parse.urlencode({"data": query()}).encode()
    request = urllib.request.Request(OVERPASS, data=data, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
        return json.loads(response.read())["elements"]


def points(geometry):
    return [[node["lat"], node["lon"]] for node in geometry]


def stitch(segments):
    """Join open ways that share end points into closed rings."""
    segments = [list(s) for s in segments]
    rings = []
    while segments:
        ring = segments.pop(0)
        while ring[0] != ring[-1]:
            for i, segment in enumerate(segments):
                if segment[0] == ring[-1]:
                    ring += segment[1:]
                elif segment[-1] == ring[-1]:
                    ring += segment[-2::-1]
                else:
                    continue
                segments.pop(i)
                break
            else:
                raise ValueError("ring does not close")
        rings.append(ring)
    return rings


def rings(element):
    if element["type"] == "way":
        return [points(element["geometry"])]
    members = [m for m in element["members"] if m["type"] == "way"]
    outer = stitch(points(m["geometry"]) for m in members if m["role"] == "outer")
    inner = stitch(points(m["geometry"]) for m in members if m["role"] == "inner")
    if len(outer) != 1:
        raise ValueError(f"expected one outline, found {len(outer)}")
    return outer + inner


def main(argv):
    parser = argparse.ArgumentParser(
        prog="fetch-buildings", description=__doc__.splitlines()[0]
    )
    parser.add_argument(
        "-o", "--output", type=Path, default=Path("data/buildings.json"),
        help="where to write the outlines (default: data/buildings.json)",
    )
    options = parser.parse_args(argv)

    try:
        elements = fetch()
    except (urllib.error.URLError, json.JSONDecodeError, KeyError) as error:
        print(f"fetch-buildings: {error}", file=sys.stderr)
        return 1

    found = {(e["type"], e["id"]): e for e in elements}
    outlines = {}
    for name, key in BUILDINGS.items():
        element = found.get(key)
        if element is None:
            print(f"fetch-buildings: {name}: {key[0]} {key[1]} is gone from OSM", file=sys.stderr)
            return 1
        try:
            outlines[name] = rings(element)
        except ValueError as error:
            print(f"fetch-buildings: {name}: {error}", file=sys.stderr)
            return 1

    options.output.write_text(json.dumps(outlines, indent=2) + "\n", encoding="utf-8")
    for name, shape in outlines.items():
        holes = f", {len(shape) - 1} courtyard(s)" if len(shape) > 1 else ""
        print(f"{name:3} {len(shape[0])} points{holes}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
