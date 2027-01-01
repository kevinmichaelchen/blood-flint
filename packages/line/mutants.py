TESTS = "area"
MUTANTS = [
    ("area.blood", "let below = r.left + (r.right - r.left) * (a + b) / 2.0 < 0.0", "let below = false"),
    ("area.blood", "cuts.push(r.left / (r.left - r.right))", "cuts.push(0.5)"),
    ("area.blood", "q.value + (p.value - q.value) * ((t.categories.position(c) - x0) / (x1 - x0))", "(q.value + p.value) / 2.0"),
    ("area.blood", "stack.up = std.f64.max(stack.up, high)", ""),
    ("area.blood", "pieces[i].left == pieces[i - 1].right", "pieces[i].left >= pieces[i - 1].right"),
    ("area.blood", "if i == first || q.from0 != pieces[i - 1].from1 {", "if i == first {"),
    ("area.blood", "x: p.x_of(q.left) - SLIVER,", "x: p.x_of(q.left),"),
]
