#!/usr/bin/env python3
"""Draws one example of each chart type into docs/images/gallery/, and lists them in the table of README.md.

  blood build cli.main --release -o ./flint && scripts/gallery.py

Each drawing also has to pass `--check`.
"""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "docs/images/gallery"
START, END = "<!-- gallery: scripts/gallery.py writes this -->", "<!-- end of gallery -->"
COLUMNS = 3
# One example for each type, in the order of the table.
SHOWN = ["plain", "revenue", "stacked", "line", "area", "scatter", "histogram", "waterfall", "lollipop", "pyramid", "gantt", "bullet",
         "range-area", "streamgraph", "bump", "slope", "ecdf", "density", "boxplot", "strip", "violin", "ranged-dots", "candlestick",
         "heatmap", "calendar", "pie", "donut", "rose", "radar"]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    cells, seen = [], set()
    for name in SHOWN:
        spec = ROOT / f"examples/{name}.json"
        if not spec.exists():
            continue
        kind = json.loads(spec.read_text())["chart_spec"]["chartType"]
        run = subprocess.run([ROOT / "flint", spec, "--check", "-o", OUT / f"{name}.svg"], capture_output=True, text=True)
        if run.returncode:
            sys.exit(f"{name}: {run.stderr}")
        seen.add(kind)
        cells.append(f'**{kind}**<br><a href="examples/{name}.json"><img src="docs/images/gallery/{name}.svg" alt="Example of a {kind}" width="270"></a>')
    every = {json.loads(f.read_text())["chart_spec"]["chartType"] for f in (ROOT / "examples").glob("*.json")}
    if every != seen:
        sys.exit(f"no example is shown of: {', '.join(sorted(every - seen))}")
    cells += [""] * (-len(cells) % COLUMNS)
    rows = [cells[i:i + COLUMNS] for i in range(0, len(cells), COLUMNS)]
    table = "\n".join("| " + " | ".join(r) + " |" for r in [[""] * COLUMNS, ["---"] * COLUMNS, *rows])
    readme = ROOT / "README.md"
    before, _, rest = readme.read_text().partition(START)
    _, found, after = rest.partition(END)
    if not found:
        sys.exit("README.md has no place for the gallery")
    readme.write_text(f"{before}{START}\n\n{table}\n\n{END}{after}")
    print(f"{len(seen)} chart types")


main()
