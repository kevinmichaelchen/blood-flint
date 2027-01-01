# Architecture and plan

## Why

Flint compiles a short spec into Vega-Lite, ECharts, Chart.js, Plotly or Excel, and those draw the chart. This project goes straight from the spec to SVG. Expected gains, all still to be measured: no JavaScript runtime, faster startup, and full control of layout, so that overlapping or clipped text can be tested for.

It is for static charts in reports, docs and CI. It is not a full Flint replacement.

## Flow

`spec` → `data` → `scale` → `plot` and a chart package → `scene` → SVG

| Package | Holds | When |
|---|---|---|
| `spec` | Reads and validates the JSON subset | First |
| `data` | Rows, field types, dates, grouping, aggregation | First |
| `scale` | Linear, time and category scales; ticks; number and date formats | First |
| `plot` | Axes, legend, titles, label fitting, plot area | First |
| `bar` | Grouped bars; later plain, stacked and histogram | First |
| `flint` | Picks the chart type, returns SVG | First |
| `cli` | Command-line tool | First |
| `theme`, `line`, `point`, `box`, `heatmap`, `web` | | Only if the first chart proves itself |

`scene` comes from `packages/scene` in blood-pele, as a Git dependency pinned to a tag:

```blood
Dep { name: "scene", source: .Git { url: "https://github.com/kevinmichaelchen/blood-pele", tag: "v0.1.0", path: "packages/scene" } }
```

## First milestone

A grouped bar chart with dates, negative values and long labels, drawn from a spec that Flint also accepts. Compare the two on layout faults, time and size. If this project does not clearly win, stop.

## Left out

Maps, Excel, other backends, and most interactions.
