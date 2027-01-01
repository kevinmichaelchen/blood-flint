# Architecture and plan

## Why

Flint compiles a short spec into Vega-Lite, ECharts, Chart.js, Plotly or Excel, and those draw the chart. This project goes straight from the spec to SVG. The gains, [measured against Flint](comparison.md): no JavaScript runtime, much faster startup, and full control of layout, so that overlapping or clipped text can be tested for.

It is for static charts in reports, docs and CI. It is not a full Flint replacement.

## Flow

`spec` → `data` → `scale` → `plot` and a chart package → `scene` → SVG

| Package | Holds | When |
|---|---|---|
| `spec` | Reads and validates the JSON subset | First |
| `data` | Rows, field types, dates, grouping, aggregation | First |
| `scale` | Linear and category scales; ticks; number and date formats. A time scale comes with `line`, as bars put dates in equal bands | First |
| `plot` | Axes, legend, titles, label fitting, plot area, and the check for overlapping text | First |
| `bar` | Grouped bars; later plain, stacked and histogram | First |
| `flint` | Picks the chart type, returns SVG | First |
| `cli` | Command-line tool | First |
| `theme`, `line`, `point`, `box`, `heatmap`, `web` | | Only if the first chart proves itself |

`scene` comes from `packages/scene` in blood-pele, as a Git dependency pinned to a tag:

```blood
Dep { name: "scene", source: .Git { url: "https://github.com/kevinmichaelchen/blood-pele", tag: "v0.1.0", path: "packages/scene" } }
```

`scene` was made for Mermaid, and three things in it do not suit charts:

- Its labels read HTML tags, entities and `\n`. `plot.literal` escapes them so that data is shown as written.
- It has 8 series colours. Later series repeat them, with a note.
- Its checker does not look for text over text or over bars. `plot.check` does.

## First milestone

A grouped bar chart with dates, negative values and long labels, drawn from a spec that Flint also accepts. Compare the two on layout faults, time and size. If this project does not clearly win, stop. **Done:** see the [comparison](comparison.md).

## Left out

Maps, Excel, other backends, and most interactions.
