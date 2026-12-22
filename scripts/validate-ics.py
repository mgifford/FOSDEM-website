"""Validate the calendars Hugo generates against the parts of RFC 5545 that
calendar clients actually reject on. xCal (RFC 6321) gets the same event checks.

Usage: validate-ics <path>...   (files, or directories searched recursively)

Directories yield *.ics and *.xcs, plus the extensionless schedule exports ical
and xcal.
"""

import sys
import xml.etree.ElementTree as ET
from datetime import date, datetime
from pathlib import Path

from icalendar import Calendar

REQUIRED_CALENDAR = ("VERSION", "PRODID")
REQUIRED_EVENT = ("UID", "DTSTAMP", "DTSTART")
XCAL = "{urn:ietf:params:xml:ns:icalendar-2.0}"
CALENDAR_EXTENSIONS = {"X-WR-CALNAME", "X-WR-CALDESC", "X-WR-TIMEZONE", "X-PUBLISHED-TTL"}


def check_events(events):
    """Problems shared by both formats. events: list of {PROPERTY: value}."""
    if not events:
        return ["no VEVENT"]

    problems = []
    seen = set()
    for event in events:
        summary = event.get("SUMMARY", "<no summary>")
        for key in REQUIRED_EVENT:
            if key not in event:
                problems.append(f"{summary}: missing {key}")

        start, end = event.get("DTSTART"), event.get("DTEND")
        if start is not None and end is not None:
            try:
                if not start < end:
                    problems.append(f"{summary}: DTEND {end} is not after DTSTART {start}")
            except TypeError:
                problems.append(f"{summary}: DTSTART {start} and DTEND {end} are not comparable")

        for key in event:
            if key.startswith("X-"):
                problems.append(f"{summary}: non-standard property {key}")

        uid = str(event.get("UID", ""))
        if uid in seen:
            problems.append(f"{summary}: duplicate UID {uid}")
        seen.add(uid)
    return problems


def check_ics(path):
    """Return a list of problems found in one iCalendar file."""
    problems = []
    raw = path.read_bytes()

    # RFC 5545 3.1: lines end with CRLF and are at most 75 octets before folding.
    for number, line in enumerate(raw.split(b"\r\n"), start=1):
        if b"\n" in line:
            problems.append(f"line {number}: bare LF, expected CRLF")
        if len(line) > 75:
            problems.append(f"line {number}: {len(line)} octets, over the 75 limit")

    try:
        calendar = Calendar.from_ical(raw)
    except ValueError as error:
        return problems + [f"does not parse: {error}"]

    for key in REQUIRED_CALENDAR:
        if key not in calendar:
            problems.append(f"VCALENDAR is missing {key}")

    events = []
    for event in calendar.walk("VEVENT"):
        fields = {key.upper(): event[key] for key in event.keys()}
        for key in ("DTSTART", "DTEND"):
            if key in fields:
                fields[key] = fields[key].dt
        events.append(fields)
    problems += check_events(events)

    # Only registered properties, so nothing depends on a single vendor's reading.
    # VEVENTs are covered by check_events.
    for component in calendar.walk():
        if component.name == "VEVENT":
            continue
        allowed = CALENDAR_EXTENSIONS if component.name == "VCALENDAR" else set()
        for key in component.keys():
            if key.upper().startswith("X-") and key.upper() not in allowed:
                problems.append(f"{component.name}: non-standard property {key}")

    return problems


def xcal_value(prop):
    """The typed value of an xCal property: date, date-time, or text."""
    value = prop[0] if len(prop) else None
    if value is None:
        raise ValueError(f"{prop.tag} has no value")
    kind, text = value.tag.removeprefix(XCAL), (value.text or "")
    if kind == "date":
        return date.fromisoformat(text)
    if kind == "date-time":
        return datetime.fromisoformat(text)
    return text


def check_xcal(path):
    """Return a list of problems found in one xCal file."""
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as error:
        return [f"not well-formed: {error}"]

    if root.tag != f"{XCAL}icalendar":
        return [f"root is {root.tag}, expected {XCAL}icalendar"]

    calendar = root.find(f"{XCAL}vcalendar")
    if calendar is None:
        return ["no vcalendar"]

    problems = []
    properties = calendar.find(f"{XCAL}properties")
    names = {p.tag.removeprefix(XCAL).upper() for p in (properties if properties is not None else [])}
    for key in REQUIRED_CALENDAR:
        if key not in names:
            problems.append(f"vcalendar is missing {key}")
    for key in sorted(names):
        if key.startswith("X-"):
            problems.append(f"vcalendar: non-standard property {key}")

    events = []
    for vevent in calendar.iterfind(f"{XCAL}components/{XCAL}vevent"):
        fields = {}
        props = vevent.find(f"{XCAL}properties")
        for prop in props if props is not None else []:
            name = prop.tag.removeprefix(XCAL).upper()
            try:
                fields[name] = xcal_value(prop)
            except ValueError as error:
                problems.append(f"{name}: {error}")
        events.append(fields)
    return problems + check_events(events)


def calendars(path):
    if not path.is_dir():
        return [path]
    found = (
        list(path.rglob("*.ics"))
        + list(path.rglob("*.xcs"))
        + list(path.rglob("ical"))
        + list(path.rglob("xcal"))
    )
    return sorted(p for p in found if p.is_file())


def main(argv):
    paths = []
    for argument in argv:
        paths.extend(calendars(Path(argument)))

    if not paths:
        print("validate-ics: no calendars found", file=sys.stderr)
        return 1

    failed = 0
    for path in paths:
        is_xcal = path.name == "xcal" or path.suffix == ".xcs"
        problems = check_xcal(path) if is_xcal else check_ics(path)
        if problems:
            failed += 1
            print(f"FAIL {path}")
            for problem in problems:
                print(f"     {problem}")
        else:
            print(f"ok   {path}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
