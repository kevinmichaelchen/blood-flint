TESTS = "sideways"
MUTANTS = [
    ("span.blood", "rect = p.lay(rect)", ""),
    ("span.blood", "let (a, b) = (p.level(s.from), p.level(s.to))\n    if s.stacked", "let (a, b) = (p.y_at(s.from), p.y_at(s.to))\n    if s.stacked"),
    ("span.blood", "- width / 2.0, y)", "+ width / 2.0, y)"),
    ("span.blood", "let y = p.level(f.levels[i - 1])", "let y = p.level(f.levels[i])"),
    ("span.blood", "(f.slots - 1).to_f64() / 2.0) * width, width); continue", "f.slots.to_f64() / 2.0) * width, width); continue"),
    ("span.blood", "let r = std.f64.min(width / 2.0, DOT)", "let r = DOT"),
    ("span.blood", "const DOT: f64 = 4.0", "const DOT: f64 = 9.0"),
    ("span.blood", ".Ellipse { cx: x1, cy: y1,", ".Ellipse { cx: x0, cy: y0,"),
    ("span.blood", "if a != b { p.scene.shape(", "if a < b { p.scene.shape("),
    ("span.blood", "if width < 1.0 && !f.spans.is_empty()", "if width < 0.5 && !f.spans.is_empty()"),
    ("bar.blood", "slot: if several { v.series } else { 0 }", "slot: 0"),
    ("bar.blood", "slots: if several { t.series.len() } else { 1 }", "slots: std.num.max(t.series.len(), 1)"),
    ("bar.blood", "if v.series == 0 { -v.value } else { v.value }", "v.value"),
    ("span.blood", "if s.series == 0 { a } else { a - LEAST }", "a"),
    ("span.blood", "if f.mirrored { plot.describe(", "if f.bins { plot.describe("),
    ("span.blood", "r.mirrored = f.mirrored", ""),
]
