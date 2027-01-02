# blood-flint

Draws charts as SVG from a small subset of [Flint](https://github.com/microsoft/flint-chart)'s JSON spec, written in [Blood](https://blood-lang.org). One binary, no JavaScript. Not affiliated with Microsoft.

![A grouped bar chart of net revenue change](docs/images/revenue.blood.svg)

**Goal:** a chart renderer that is never wrong, and fast enough to redraw on every keystroke. See [all six goals](docs/architecture.md#the-goals).

**Status:** an experiment. 16 of Flint's 39 chart types work: lines, areas, scatter plots, histograms, waterfalls, lollipops, pyramids, Gantt and bullet charts, pies, donuts, roses, radars, and plain, grouped and stacked bars. Tests draw about 2.3 million small charts and check each against its data. See how it [compares with Flint](docs/comparison.md).

```sh
blood build cli.main --release -o ./flint
./flint examples/revenue.json -o chart.svg
```

| Option | Effect |
|---|---|
| `-o FILE` | Write to a file instead of standard output |
| `--width PX` | Draw no wider than this, from 160 to 4000 |
| `--check` | Also compare the drawing with its data and report faults, such as overlapping text or a bar of the wrong length. Exits with 1 if there are any |

Without a file, or with `-`, it reads standard input. Notes about data or labels that had to change go to standard error.

## Gallery

Drawn by this tool, one for each chart type. Click one to see its spec.

<!-- gallery: scripts/gallery.py writes this -->

|  |  |  |
| --- | --- | --- |
| **Bar Chart**<br><a href="examples/plain.json"><img src="docs/images/gallery/plain.svg" alt="Example of a Bar Chart" width="270"></a> | **Grouped Bar Chart**<br><a href="examples/revenue.json"><img src="docs/images/gallery/revenue.svg" alt="Example of a Grouped Bar Chart" width="270"></a> | **Stacked Bar Chart**<br><a href="examples/stacked.json"><img src="docs/images/gallery/stacked.svg" alt="Example of a Stacked Bar Chart" width="270"></a> |
| **Line Chart**<br><a href="examples/line.json"><img src="docs/images/gallery/line.svg" alt="Example of a Line Chart" width="270"></a> | **Area Chart**<br><a href="examples/area.json"><img src="docs/images/gallery/area.svg" alt="Example of a Area Chart" width="270"></a> | **Scatter Plot**<br><a href="examples/scatter.json"><img src="docs/images/gallery/scatter.svg" alt="Example of a Scatter Plot" width="270"></a> |
| **Histogram**<br><a href="examples/histogram.json"><img src="docs/images/gallery/histogram.svg" alt="Example of a Histogram" width="270"></a> | **Waterfall Chart**<br><a href="examples/waterfall.json"><img src="docs/images/gallery/waterfall.svg" alt="Example of a Waterfall Chart" width="270"></a> | **Lollipop Chart**<br><a href="examples/lollipop.json"><img src="docs/images/gallery/lollipop.svg" alt="Example of a Lollipop Chart" width="270"></a> |
| **Pyramid Chart**<br><a href="examples/pyramid.json"><img src="docs/images/gallery/pyramid.svg" alt="Example of a Pyramid Chart" width="270"></a> | **Gantt Chart**<br><a href="examples/gantt.json"><img src="docs/images/gallery/gantt.svg" alt="Example of a Gantt Chart" width="270"></a> | **Bullet Chart**<br><a href="examples/bullet.json"><img src="docs/images/gallery/bullet.svg" alt="Example of a Bullet Chart" width="270"></a> |
| **Pie Chart**<br><a href="examples/pie.json"><img src="docs/images/gallery/pie.svg" alt="Example of a Pie Chart" width="270"></a> | **Donut Chart**<br><a href="examples/donut.json"><img src="docs/images/gallery/donut.svg" alt="Example of a Donut Chart" width="270"></a> | **Rose Chart**<br><a href="examples/rose.json"><img src="docs/images/gallery/rose.svg" alt="Example of a Rose Chart" width="270"></a> |
| **Radar Chart**<br><a href="examples/radar.json"><img src="docs/images/gallery/radar.svg" alt="Example of a Radar Chart" width="270"></a> |  |  |

<!-- end of gallery -->

## In the browser

The same renderer runs as WebAssembly, in a page that redraws as you type:

```sh
packages/web/build.sh                       # needs Node, and LLVM with wasm-ld
python3 -m http.server -d dist/web 8000     # then open http://localhost:8000
```

Its output is byte for byte that of the command line, in tests with every example and 1,200 random or damaged specs. It takes specs up to 2 MB, and the command line up to 16 MB. Charts are shown as images, so nothing in a spec can run.

## What it reads

| Part of the spec | Supported |
|---|---|
| `data` | `values`, up to 100,000 rows, 5,000 bars and 5,000 series |
| `chartType` | `Line Chart`, `Area Chart`, `Scatter Plot`, `Histogram`, `Waterfall Chart`, `Bar Chart`, `Grouped Bar Chart`, `Stacked Bar Chart`, `Lollipop Chart`, `Pyramid Chart`, `Gantt Chart`, `Bullet Chart`, `Pie Chart`, `Donut Chart`, `Rose Chart` and `Radar Chart`. Bars, waterfalls and lollipops lie on their side when the measure is on `x` |
| `encodings` | `x`, `y` and `color`, or also `group` for grouped bars, `x2` for the end of a Gantt task `goal` for bullets, and `size` and `color` for pies and donuts, each with `field`, `type`, `title` and, on the measure, `aggregate` |
| `chart_spec` | `title`, `baseSize`, `canvasSize`, and `chartProperties.innerRadius` for pies and donuts |
| `semantic_types` | Dates: Date, DateTime, Timestamp, Year, YearMonth, YearQuarter. Measures: Number, Count, Amount, Price, Quantity, Profit. Names: Category, Name, Status, Boolean, ID and places |
| `field_display_names` | Yes |

Anything else, such as facets, sorting, themes, other `chartProperties`, subtitles or `data.url`, is an error that names it.

It differs from Flint in a few ways:

- `baseSize` is the size of the whole drawing, not of the plot.
- Rows with the same category and series are added up, not stacked. A note says so.
- No category is ever left out.
- In little room, text gets smaller, down to 10 px, before the bars get squashed or names get cut.
- Blank names are shown as `(empty)`, accents without a letter on a dotted circle, and names that would look the same are numbered.
- A line chart with two lines in the same place says so.
- Areas are always stacked. Where a row has no value, its area stops and those above it drop down, where Flint leaves a hole. Where a date has no row, both estimate the value between its neighbours, and a note here counts them.
- A scatter plot says how many dots lie exactly on others. Dots cannot vary in size or shape.
- A histogram has at most about ten bins. `binCount` is not supported yet.
- The last bar of a waterfall is a total only if it is within 0.5% of the sum of the others, as in Flint. A note says so.
- A Gantt chart draws tasks in order of their start, and gives those that overlap within one name a lane each.
- A bullet chart says in its legend which bars meet their goal. Different goals in one category are added up, with a note.
- A radar chart has one scale for all its spokes, where Flint gives each its own, so spokes can be compared. Round charts refuse negative values.
- Numbers other than zero must be between 1e-200 and 1e200 in size. They are added up in decimals, so 0.1 and 0.2 make 0.3. Digits after the 15th or so are not kept when a number is read, so two long IDs that differ only at the end can become one name: put those in quotes.
- Dates must be in ISO form, in UTC or without a time zone.

## License

[MIT](LICENSE). The notice for the Unicode data is in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
