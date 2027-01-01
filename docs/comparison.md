# Comparison with Flint

blood-flint against Flint 1.2.2, on the 11 specs in [`examples/`](../examples). Measured on 1 January 2027 on an Apple M1 Pro with macOS 27.2.1 and Node 26.13.1.

**In short:** blood-flint starts far faster and is far smaller. On the main example both drawings are free of faults. blood-flint copes better with long labels, crowded axes and repeated rows. Flint draws 39 chart types, and blood-flint draws one.

Flint can be run in two ways, and they differ:

- **`flint-cli`**: the `flint-chart` command in the `flint-chart-mcp` package. It measures text with a real canvas. **This is the fair one to compare with**, and the one meant by "Flint" below.
- **`flint-lib`**: `renderSvg` from the `flint-chart` package in plain Node. Without a canvas, Vega guesses text widths and cuts labels that would have fitted: all four quarters become `2025-…`.

## Main example

`examples/revenue.json`: month ends, four series with long names, values on both sides of zero.

| blood-flint, 640×380 | Flint, 1127×430 |
|---|---|
| ![](images/revenue.blood.svg) | ![](images/revenue.flint-cli.svg) |

No overlaps, clipped text or lost labels in either. The spec asks for a base size of 640×360. Flint applies that to the plot, stretches it, and puts the legend beside it. blood-flint applies it to the whole drawing. Flint's legend runs in the opposite order to its bars.

## Layout faults

Overlaps, clipping and cut labels were measured in Chrome, with the fonts it really uses, and the pictures were then checked by eye.

| Example | blood-flint | Flint |
|---|---|---|
| `revenue`, `all-negative`, `large-amounts`, `one-row` | None | None |
| `long-categories` | None. Names are turned upright | 7 of 8 names cut short, in 7.5 px text |
| `narrow`, limited to 320×320 | Fits, with every label. **But the plot is only about 87 px high**, so small bars are hard to read | 468 px wide, past the limit. All 4 legend names cut short. The plot is much easier to read |
| `duplicates` | None. Adds the rows and says so | 2 bars run past the end of the axis, one up to the title |
| `many-categories`, 90 days × 3 | Draws all 270 bars, each under 2 px wide. Labels every Monday | Draws the first 18 days and leaves out 72, with a warning. Those 18 are easy to read |
| `missing-values` | None. Names the missing series | The bar with no series has a colour but no legend entry |
| `all-zeros` | None. Zeros get a small mark | None, but a zero looks the same as a missing value |
| `no-rows` | An empty chart saying "No data" | Refuses, with a clear message |

These examples were chosen to be awkward, and blood-flint was adjusted while looking at them. Flint was not. Expect a smaller lead on specs neither has seen.

## Values, domains and ticks

Bar values were read back from the drawn shapes.

- **Values agree** in the eight examples where both draw the same bars. The difference is under 0.01%, except in `narrow`, where it is 1% (a third of a pixel).
- **`duplicates` differs on purpose.** Flint stacks repeated rows, so 15, −20 and 4 become a bar from −20 to 19. blood-flint draws their sum, −1. Flint works out its axis before stacking, which is why its bars leave it.
- **`many-categories` differs** because Flint leaves days out. That also gives it other ticks: every 25 from −75 to 100, against every 50 from −100 to 100.
- **Ticks agree** in the other ordinary cases, with two exceptions. In `large-amounts` Flint ends the axis at −150k, between steps, where blood-flint goes on to −0.5M: Flint wastes less space. In `narrow` blood-flint has room for only 4 ticks, against 8.
- **Dates:** both treat them as evenly spaced categories in time order. Flint mostly prints `2026-01-31`; blood-flint prints `Jan 31`, with the year where it changes.

## Time

Median milliseconds from starting the command to the finished SVG of the main example. 25 runs each, taking turns, after 3 that were not counted.

| | Median | Fastest | Slowest |
|---|---|---|---|
| **blood-flint** | **3.5** | 3.0 | 6.1 |
| Flint CLI | 436 | 423 | 481 |
| Flint CLI with Node's compile cache | 382 | 375 | 423 |
| Flint library in one bundled file | 183 | 179 | 193 |
| The same with the compile cache | 131 | 126 | 147 |
| Node doing nothing | 32 | 31 | 34 |

**Once warm, Flint is fast:** 17 ms a chart as its CLI draws, and 8 ms with guessed text widths (200 charts, after 200 to warm up). blood-flint takes 2.3 ms to start and stop, so roughly 1 ms is reading, drawing and writing.

So the gain is about 125 times against the CLI as shipped, 37 times against the best setup tried here, and little that anyone would notice inside a server that is already running.

## Size

| | MB |
|---|---|
| **blood-flint**, one file | **0.7** |
| Flint library, `node_modules` | 169 |
| Flint CLI, `node_modules` | 236 |
| Flint library bundled and minified, without a canvas | 3.8 |
| Node itself, needed by all three | 147 |

## Is it worth continuing?

**Yes, but only as a small tool for static charts where there is no Node process running**: CI, docs builds, command lines and agents.

- The plan said to stop without a clear win. Time and size are clear wins, even against a carefully bundled Flint.
- Layout is a smaller win. Flint is good on ordinary charts, and the main example is a draw. blood-flint is better at the edges, and it can test its own layout.
- **Breadth is Flint's, and will stay so.** One chart type took about 1,300 lines without tests. Much of that is shared, but each new type brings its own work.
- **Use Flint instead** for a Node or browser app, for interaction or themes, or for more than a few chart types.

Suggested next step: plain and stacked bars, then lines, and nothing more until those are in real use. If nobody needs charts without Node, stop here.

## Run it again

```sh
blood build cli.main --release -o ./flint
cd tests/compare && npm ci
node compare.mjs   # drawings and faults, in dist/compare/. Needs Chrome
node bench.mjs     # about 40 seconds
```

Call the Flint command as `node …/flint-chart-mcp/dist/flint-chart.js`. Through the link npm makes in `node_modules/.bin`, version 1.2.2 exits without drawing or saying anything.
