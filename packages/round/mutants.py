TESTS = "round"
MUTANTS = [
    ("pie.blood", "if v.value < 0.0 {", "if v.value < -1.0e300 {"),
    ("pie.blood", "let a1 = start + (done + v.value) / total * TAU", "let a1 = start + (done + v.value) / (total + 1.0) * TAU"),
    ("pie.blood", "let start = -std.f64.HALF_PI", "let start = 0.0"),
    ("pie.blood", "let full = span >= TAU - 1.0e-9", "let full = false"),
    ("pie.blood", "let large = span > std.f64.PI", "let large = false"),
    ("pie.blood", "fill: .Series(k.to_u32())", "fill: .Series(0)"),
    ("pie.blood", "if std.f64.min(radial, span * p.radius) < VISIBLE { hidden += 1 }", "if std.f64.min(radial, span * p.radius) < -1.0 { hidden += 1 }"),
    ("pie.blood", "if names.len() > COLOURS {", "if names.len() > 1000 {"),
    ("pie.blood", "if pairs > 0 { notes.push(\"$pairs neighbouring slices share a colour.\") }", "if pairs > 100 { notes.push(\"$pairs neighbouring slices share a colour.\") }"),
    ("pie.blood", "segs.push(.Arc { rx: r0, ry: r0, large, sweep: false, x: inner.0, y: inner.1 })", "segs.push(.Arc { rx: r0, ry: r0, large, sweep: true, x: inner.0, y: inner.1 })"),
    ("pie.blood", "priv const HOLE: f64 = 50.0", "priv const HOLE: f64 = 0.0"),
    ("rose.blood", "let radius = p.radius * std.f64.sqrt(v / max)", "let radius = p.radius * (v / max)"),
    ("rose.blood", "TAU / names.len().to_f64()", "TAU / (names.len() + 1).to_f64()"),
    ("rose.blood", "let start = -std.f64.HALF_PI", "let start = 0.0"),
    ("rose.blood", "fill: .Series(i.to_u32())", "fill: .Series(0)"),
    ("rose.blood", "let segs = slice_path(p.cx, p.cy, 0.0, radius, a0, step)", "let segs = slice_path(p.cx, p.cy, 0.0, radius, a0, step / 2.0)"),
]
