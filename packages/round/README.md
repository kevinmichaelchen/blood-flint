# Round charts

This package draws `Pie Chart`, `Donut Chart`, `Rose Chart` and `Radar Chart`.

Radar charts here use **one scale for all spokes**, with the outer ring's value
and the three inner rings written as round numbers along one spoke. Flint's
Vega-Lite radar template scales each spoke on its own, using a nice ceiling of
the values on that spoke and printing that ceiling in the spoke's name, so a
value on one spoke is not directly comparable with a value on another in Flint.

Slices or wedges too thin for the SVG (under 1 px, or whose coordinates round
away) are left out and counted in a note. Negative values are refused by name
and value. Titles that have no place on a round chart are reported by their spec
name and text.
