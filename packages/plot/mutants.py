TESTS = ["sideways frame", "one date and rows with no date"]
MUTANTS = [
    ("plot.blood", "{ -p.across(v) }", "{ p.across(v) }"),
    ("plot.blood", "Rect { x: -r.bottom(), y: r.x,", "Rect { x: -r.y, y: r.x,"),
    ("plot.blood", "{ (-y, x) }", "{ (-y, x + 1.0) }"),
    ("plot.blood", "return side_frame(r, m)", ""),
    ("side.blood", "std.f64.max(left, half[0] + 4.0)", "left"),
    ("side.blood", "std.f64.max(k.pad, half[last] + 4.0)", "k.pad"),
    ("side.blood", "if turned { 1.0 } else { TICK_APART } > w / last.to_f64()", "-40.0 > w / last.to_f64()"),
    ("side.blood", "if scene.widest_word(literal(drawable(names[i])), k.label, m) > room { 1 } else { lines }", "lines"),
    ("side.blood", "if part >= line { 1 } else {", "if part >= 0.5 * line { 1 } else {"),
    ("side.blood", "std.f64.max(k.gap, (k.line() - part) / 2.0 + 1.0)", "k.gap"),
    ("side.blood", "if close && n + 1 < choices.len() { continue }", ""),
    ("side.blood", "filled < width * LEAST_SHARE || ", ""),
    ("side.blood", " || h < all * LEAST_SHARE", ""),
    ("side.blood", "cost += TOO_HIGH + all - limit", "cost += 0.0"),
    ("side.blood", "if fits { 0.0 } else { TOO_HIGH } + squashed", "squashed"),
    ("axis.blood", "moments.len() + (if undated { 1 } else { 0 })", "moments.len()"),
]
