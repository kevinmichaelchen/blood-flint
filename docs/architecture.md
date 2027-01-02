# Architecture and plan

## Why

Flint compiles a short spec into Vega-Lite, ECharts, Chart.js, Plotly or Excel, and those draw the chart. This project goes straight from the spec to SVG. The gains, [measured against Flint](comparison.md): no JavaScript runtime, much faster startup, and full control of layout, so that overlapping or clipped text can be tested for.

It is for static charts in reports, docs and CI. It is not a full Flint replacement.

## The goals

**A chart renderer that is never wrong, and fast enough to redraw on every keystroke.**

| # | Goal | Done when | So far |
|---|---|---|---|
| 1 | **No broken charts, by exhaustive check** | Every small chart up to a stated size, and random large ones, keep every promise below, and planted bugs are caught | Done for the types here, apart from the gap below |
| 2 | **Flint's bugs are our tests** | Every layout bug in Flint's tracker is a property our charts pass | Started: 9 issues and 3 pull requests that apply to the types here are tests in `tracker_tests.blood`. Still to do: percentages (154), ranks as bars (85), missing cells of a heatmap (189), and the layout faults described only in pull requests |
| 3 | **Layout worked out from the promises** | A search picks the best layout that keeps them all, and says which one it gave up if none can. The 320×320 example is as readable as Flint's | Done for bars: the data gets 152 px of height there, and 151 in Flint |
| 4 | **All 39 of Flint's chart types from a small core** | Each new type takes about 50 lines on top of shared marks, scales and stacking | 29 of 39. The first eight: five bar types in 123 lines together, lines in 80, scatter plots in 36, and areas in 147, well past the target |
| 5 | **A million rows in under 100 ms** | Measured from spec to SVG | The limit is 100,000 rows |
| 6 | **Live in the browser** | The same renderer, as WebAssembly, redraws as you type | [Works](../README.md#in-the-browser). A first visit is 268 KB with Brotli, over the aim of 150. How fast it redraws is not measured yet |

These are targets, not claims, and goal 4 is the least certain. "No broken charts" means checked for every case up to a stated size, not a mathematical proof.

## The promises

`audit` reads a finished drawing back as a person would: values from the printed ticks, series from the legend's colours, names from the labels. It compares them with the data and never asks the layout code.

**A known gap:** for bars, lines, areas, dots, histograms, waterfalls, lollipops and pyramids, it takes the grouped numbers from `data`, as the drawing does, and all dates from the same parser. So a wrong total passes. Every checker has to work from the raw rows, and the rest will be moved over.

| Promise | Meaning |
|---|---|
| `Clear` | Text overlaps no text and no bar, and nothing leaves the drawing |
| `Size` | The drawing keeps to its size limits, or a note says it could not |
| `Axis` | Ticks are even, all different, and span every value. One is zero, except in scatter plots, range areas and bump charts, where only places matter. One line marks zero, all across the plot, where zero means something. A bump chart has 1 at the top. A streamgraph has a bar of a stated amount in place of an axis |
| `Bars` | Every value has one bar or part of a stack, in its own place, as long as the axis says. A bar is at least 1 px. Parts of a stack keep their true size, and a note counts those under 1 px. The rows in each bin of a histogram are counted again from the spec, and a waterfall's steps are added up again. A sideways bar shows a whole pixel of its thickness wherever there is room, and a note counts those that do not. Each row of a Gantt chart has a bar with its own task, series, start and end |
| `Sticks` | Every value of a lollipop chart is a dot at its own height, on a line from zero |
| `Goals` | Every goal of a bullet chart has a mark at its value. The colour and the legend say whether the bar reaches it, to the last digit |
| `Lines` | Every value is a point on its series' line, at its own height and its true place in time. A line breaks only where a row has no value. A value alone gets a dot. A note counts values without a date, and lines hidden by one drawn later: that has a point at each of the same places, within half a pixel, and none between. ECDF steps and bump lines are lines too, and a density curve is checked against the curve worked out from the rows |
| `Areas` | At every place along x, each series is as thick as its value there, and rests on those before it on the same side of zero. Nothing is drawn beside a row without a value. Checked at five cuts between each two dates. A value with no neighbour is a box 2 px wide on top of the rest. Notes count values estimated between two others, and areas under 1 px. A band of a range area lies between its two values. A density curve that is more than 5% off in size when written, or too small to see, is noted |
| `Points` | Every row of a scatter plot is a dot at its own values, and all dots are the same size. A note counts rows without a place, and dots exactly on others |
| `Round` | Every slice, wedge and spoke is at its share of the circle, in order and in its colour, and as large as its value: pies by angle, roses by area, radars by distance on one scale. The outline of a radar breaks only at a spoke without a value. Notes count slices under 1 px and outlines that others hide |
| `Spread` | Every row of a strip plot is a dot, and so is every outlier of a box plot and every value of a group too small to sum up. Boxes, whiskers and violins are where the rows put them. Dots are side by side only where they would touch |
| `Candles` | Every row of a candlestick chart is a candle at its own place: a wick from the low to the high, and a body from the open to the close. It is hollow if the price rose, filled if it fell, and a line if neither. Notes count rows left out, and candles too small to show which they are |
| `Slopes` | Every name of a slope chart is a line from its value on the left to that on the right, or a dot if it has only one. The numbers and names at the ends are those of the rows |
| `Cells` | Every value of a heatmap is in the cell of its own place, in a colour that the legend gives for it. Cells are the same size, and empty ones are white and counted by a note |
| `Ranged` | Every value of a ranged dot plot is a dot at its own place and in its colour, with a grey line from the lowest to the highest of its name. A note counts dots that cover each other |
| `Paint` | Every mark has the paint and the thickness of its kind, and there is no mark of an unknown kind. Round charts check this themselves |
| `Order` | A larger value never has a shorter bar, among those that can be seen |
| `Names` | Every name is shown in full beside what it names, or a note says it was not. Dates may be thinned to two or more without a note. On a time scale the labels are read back as dates, and every point has to agree with them |
| `Distinct` | Different names never look the same, nor do those that only differ in how Unicode writes a letter, such as "é" as one character or as two. Letters of two scripts that happen to look alike, such as a Latin and a Cyrillic "a", are not found |
| `Colour` | A bar has its legend entry's colour. Two entries share one only if a note says so |
| `Readable` | The data fills at least a quarter of the drawing's height, or of its width if it is sideways, or a note says it does not. No text is under 10 px |

Tests in `packages/flint/sweep_tests.blood` draw and check about 2,271,000 charts:

- every pattern of 6 values and a gap in 3 categories × 2 series, grouped and stacked, and in ten smaller charts of every form
- the same for lines, areas and dots over 3 uneven dates × 2 series, for areas over 2 dates × 3 series, and for lines and areas over 5 uneven dates. For lines and areas, one of the values is a row without one
- every set of up to 3 points from 7 places and 7 heights, as dots, lines and areas, at 2 widths
- numbers along x of 41 sizes, 5 offsets and 40 spans, as dots, lines and areas, at 3 widths
- every waterfall of up to 6 steps from 7 sizes
- every histogram of up to 4 numbers from 12, and of 41 sizes, 5 offsets and 40 spans
- lines over spans of up to 360 seconds, minutes, days, months, quarters and years, at 5 widths
- every choice of up to 3 categories and 2 series from 10 awkward names, at 4 widths, and of 3 or 4 series at 6 widths
- every set of 10 dates of mixed precision, at 4 widths, as bars, lines, areas and dots
- every width from 160 to 1000 px and every height limit from 160 to 700, for 6 crowded charts, as grouped and stacked bars, lines, areas and dots
- every count up to 60 categories × 12 series, at 4 widths, in every form
- the same kinds of sweep for sideways bars, lollipops, pyramids, Gantt and bullet charts, in `side_tests.blood`, for round charts in `round_tests.blood`, and for the curves in `curve_tests.blood`, and for the other types in a file of their own each, which are not in the count above
- every range from 1 to 99 times 24 powers of ten, at 4 heights

`packages/data/group_tests.blood` compares the grouping of all 191,956 tables of up to 3 rows with a slow version. `mutant_tests.blood` breaks drawings on purpose, so that a check that stops working is noticed.

What the promises do not cover yet:

- **Everything that makes a chart easy to read.** Bars 1 px wide still pass, and so does a tangle of a hundred lines.
- **Lines and dots that partly cover each other.** A note counts a line only if one later line goes through the same places all the way, and a dot only if it is exactly on another. So a line hidden by several others together, or by one with other places, goes unnoted, and so does a narrow band under a wider one.
- **Thin parts of an area.** A note counts areas with less than a pixel to see as a whole. Part of a visible area can be too thin to see without one.
- **Real fonts.** Text widths come from `scene`'s Helvetica table, so a viewer's fallback font can differ.

## The layout search

`plot.frame` tries these and draws the layout that costs the reader least:

- five looks, from 12 px text with wide spacing to 10 px text with tight spacing
- a legend in one, two or three columns, taking the best for each look
- category names level, or upright at up to four lengths
- every tick step that leaves room for the labels

The costs are in `look.blood`, in points: a cut name costs about 20, a turned one 6, small text up to 17, and a squashed plot up to hundreds. What counts for the plot is the height the *data* gets, so ticks that leave half the axis empty lose. The weights are judgement. They only order layouts that should all keep the promises, and the sweep checks the one that is drawn.

A plan costs at least as much as its look, so the search stops as soon as no later look can win. Ordinary charts stop at the first or second.

With a height limit, charts that give the data less than a quarter of the height fell from 1,415 to 758 of 8,292. Those left are forced into very little height, and say so.

## The core

A chart type turns the grouped data into marks and says nothing about layout, axes, legends or text. `bar/span.blood` draws the first kind of mark, a span from one value to another in a slot of a category. `bar/bar.blood` holds the types, each a function from a table to spans. Where a type does not draw its rows as they are, `data/derive.blood` works out the table first: the bins of a histogram, and which steps of a waterfall are totals.

`line/line.blood` draws the second kind, a line through values in order. It puts dates on a time scale, where `bar` gives each an equal band, and it keeps zero on the value axis, as Flint does for the field types supported here. `line` and `point` put numbers on x in the same way as dates. Two rules decide where a line goes:

- **A row with no value breaks the line.** Nothing is known there, and a line would claim otherwise.
- **A date with no row does not.** Series are often measured at different times, and breaking every line at every other series' dates would leave only dots.

`line/area.blood` fills lines down to zero and stacks them, by the same two rules. Stacking adds two more:

- **A missing date is estimated.** The areas above need something to rest on, so the value is read off the straight line between its neighbours, as in Flint. A note counts these.
- **An area that crosses zero changes sides there.** Each stretch between two dates is cut where any series crosses, so that values above and below zero never overlap.

Flint's 39 types, by the mark they seem to need. This is a guess until each is built:

| Mark | Types | Built |
|---|---|---|
| Span | Bar, Grouped Bar, Stacked Bar, Lollipop, Waterfall, Histogram, Bullet, Pyramid, Candlestick, Gantt, Bar Table | 10 of 11 |
| Line and area | Line, Sparkline, Bump, Slope, Area, Streamgraph, Range Area, Density, Ridgeline, ECDF, Violin | 9 of 11 |
| Point | Scatter, Regression, Connected Scatter, Ranged Dot, Strip, Boxplot, Marginal | 4 of 7 |
| Slice and spoke | Pie, Donut, Rose, Radar | 4 of 4 |
| Cell | Heatmap, Calendar Heatmap, Table, KPI Card | 2 of 4 |
| Map | Map, Choropleth | 0 of 2. They need outlines of countries, which no other type does |

`plot/side.blood` is the same frame on its side, for bars whose measure is on `x`.

## Flow

`spec` → `data` → `scale` → `plot` and a chart package → `scene` → SVG

| Package | Holds | When |
|---|---|---|
| `spec` | Reads and validates the JSON subset | First |
| `data` | Rows, field types, dates, grouping, aggregation | First |
| `scene` | Shapes, measured and wrapped text, SVG, and a check for what leaves the page | First |
| `scale` | Linear and category scales; ticks; number and date formats; a time scale | First |
| `plot` | Axes, legend, titles, label fitting, plot area, and the check for overlapping text | First |
| `unicode` | Which characters are the same as others: a table from Unicode, written by `tests/compare/unicode.py` | With round charts |
| `bar` | Spans, and the chart types made of them: plain, grouped, stacked, histogram, waterfall, lollipop, pyramid, candlestick, ranged dots, Gantt and bullet | First |
| `line` | Lines through values in order, slopes, areas under and between them, and curves worked out from the rows | After bars |
| `point` | A dot for each row | After lines |
| `round` | Slices, wedges and spokes round a circle: pies, donuts, roses and radars | After dots |
| `spread` | How the values of a group lie: box plots, strip plots and violins | After round charts |
| `heat` | Cells coloured by their value, in a table or a calendar, and the legend for a colour scale | After round charts |
| `flint` | Picks the chart type, returns SVG | First |
| `audit` | Checks a finished drawing against its data. Used by tests and `--check`, never to draw | With goal 1 |
| `cli` | Command-line tool | First |
| `web` | The renderer as WebAssembly, and a page with an editor | With goal 6 |
| `theme` | | Only if the first chart proves itself |

`scene` began as the one in blood-pele, which draws Mermaid diagrams and so also reads HTML, entities, icons and links. Ours has only what charts use, in 560 lines. It reads nothing in a text as markup, and its one dependency is Blood's `xml`, which escapes every text. It has 8 series colours, and later series repeat them, with a note. `plot.check` looks for text over text or over bars, which `scene.check` does not.

## First milestone

A grouped bar chart with dates, negative values and long labels, drawn from a spec that Flint also accepts. Compare the two on layout faults, time and size. If this project does not clearly win, stop. **Done:** see the [comparison](comparison.md).

## Left out

Excel, other backends, and most interactions. Maps come last, if at all.
