# blood-flint

Draws charts as SVG from a small subset of [Flint](https://github.com/microsoft/flint-chart)'s JSON spec, written in [Blood](https://blood-lang.org). One binary, no JavaScript. Not affiliated with Microsoft.

![A grouped bar chart of net revenue change](docs/images/revenue.blood.svg)

**Goal:** a chart renderer that is never wrong, and fast enough to redraw on every keystroke. See [all six goals](docs/architecture.md#the-goals).

**Status:** an experiment. 29 of Flint's 39 chart types work: lines, areas, range areas, streamgraphs, bump charts, slope charts, ECDF and density plots, scatter plots, strip plots, box plots, violins, ranged dot plots, histograms, waterfalls, lollipops, pyramids, candlesticks, Gantt and bullet charts, heatmaps, calendar heatmaps, pies, donuts, roses, radars, and plain, grouped and stacked bars. Tests draw about 2.3 million small charts and check each against its data. See how it [compares with Flint](docs/comparison.md).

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
| `data` | `values`, up to 100,000 rows, 5,000 bars, 5,000 series and 20,000 cells of a heatmap |
| `chartType` | `Line Chart`, `Area Chart`, `Scatter Plot`, `Histogram`, `Waterfall Chart`, `Bar Chart`, `Grouped Bar Chart`, `Stacked Bar Chart`, `Lollipop Chart`, `Pyramid Chart`, `Gantt Chart`, `Bullet Chart`, `Range Area Chart`, `ECDF Plot`, `Density Plot`, `Streamgraph`, `Bump Chart`, `Slope Chart`, `Boxplot`, `Strip Plot`, `Violin Plot`, `Ranged Dot Plot`, `Candlestick Chart`, `Heatmap`, `Calendar Heatmap`, `Pie Chart`, `Donut Chart`, `Rose Chart` and `Radar Chart`. Bars, waterfalls, lollipops, ranged dots, boxes, strips and violins lie on their side when the measure is on `x` |
| `encodings` | `x`, `y` and `color`, or also `group` for grouped bars, `x2` for the end of a Gantt task, `y2` for the other edge of a range area, `goal` for bullets, `open`, `high`, `low` and `close` for candlesticks, `detail` for slope charts, and `size` and `color` for pies and donuts, each with `field`, `type`, `title` and, on the measure, `aggregate` |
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
- A streamgraph has no value axis, as its zero moves: a bar beside it shows how high an amount is. It refuses negative sizes.
- A density plot picks its bandwidth by Silverman's rule and says so in a note. A bump chart ranks the values only if their semantic type is `Score` or `Level`.
- A heatmap shows amounts from light to dark, and uses two hues that meet at zero if there are values on both sides. Numbers on its `x` or `y` are refused, not put in bins. A calendar starts its weeks on Monday.
- A box plot or violin of a group with fewer than five values shows the values as dots.
- Except in heatmaps, `color` takes names, so a `quantitative` or `temporal` type on it is refused.
- A radar chart has one scale for all its spokes, where Flint gives each its own, so spokes can be compared. Round charts refuse negative values.
- Numbers other than zero must be between 1e-200 and 1e200 in size. They are added up in decimals, so 0.1 and 0.2 make 0.3. Digits after the 15th or so are not kept when a number is read, so two long IDs that differ only at the end can become one name: put those in quotes.
- Dates must be in ISO form, in UTC or without a time zone.
