#!/usr/bin/env python3
"""Writes packages/unicode/table.blood from Python's Unicode data. With --check, only says whether it is up to date."""
import pathlib, sys, unicodedata

out = pathlib.Path(__file__).resolve().parents[2] / "packages/unicode/table.blood"
rows = []
for c in range(0x110000):
    if 0xAC00 <= c < 0xD7A4:  # Worked out in unicode.blood.
        continue
    parts = unicodedata.decomposition(chr(c)).split()
    if parts and not parts[0].startswith("<"):
        rows.append([c, *(int(p, 16) for p in parts), 0][:3])
marks = []
for c in range(0x110000):
    if unicodedata.combining(chr(c)):
        if marks and marks[-1] == c - 1:
            marks[-1] = c
        else:
            marks += [c, c]
text = f"/// Unicode {unicodedata.unidata_version}. Written by tests/compare/unicode.py.\nnamespace unicode\n\n"
for name, values, note in (
    ("FROM", [r[0] for r in rows], "Characters that have parts, in order."),
    ("FIRST", [r[1] for r in rows], "The first part of each."),
    ("SECOND", [r[2] for r in rows], "The second part, or 0."),
    ("MARKS", marks, "The first and last of each run of marks."),
):
    text += f"/// {note}\nconst {name}: [u32; {len(values)}] = [\n"
    for at in range(0, len(values), 16):
        text += "    " + ", ".join(map(str, values[at:at + 16])) + ",\n"
    text += "]\n\n"
text = text.rstrip() + "\n"
if "--check" in sys.argv:
    sys.exit(0 if out.read_text() == text else "packages/unicode/table.blood differs")
out.write_text(text)
