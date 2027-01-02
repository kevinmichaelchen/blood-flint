# Round charts

This package draws `Pie Chart`, `Donut Chart`, `Rose Chart` and `Radar Chart`.

Radar charts here use **one scale for all spokes**, with the outer ring's value
and the three inner rings written as round numbers halfway between two spokes,
over the emptiest part of the circle and under the data. Flint's Vega-Lite radar
template scales each spoke on its own, using a nice ceiling of the values on
that spoke and printing that ceiling in the spoke's name, so a value on one
spoke is not directly comparable with one on another in Flint.

Slices or wedges too thin to see (under 1 px) get a note. Only a part the SVG
cannot show at all (under 0.02 px) is left out. Negative values are refused by
name and value. Titles that have no place on a round chart are reported by their
spec name and text.
