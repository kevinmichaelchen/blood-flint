TESTS = "curve"
MUTANTS = [
    # Range bands.
    ("curves.blood", "if a > b { swapped += 1 }", "if a >= b { swapped += 1 }"),
    ("curves.blood", "found.push((code, std.f64.min(a, b) + 0.0, std.f64.max(a, b) + 0.0))", "found.push((code, a + 0.0, b + 0.0))"),
    ("curves.blood", "std.f64.min(t.starts[n - 1], low)", "std.f64.max(t.starts[n - 1], low)"),
    ("curves.blood", "std.f64.max(t.values[n - 1].value, high)", "std.f64.min(t.values[n - 1].value, high)"),
    ("curves.blood", "if rows == 2 { repeated += 1 }", "repeated += 1"),
    ("curves.blood", "} else { holes.push(code) }", "}"),
    ("curves.blood", "if kind is .Some(.Name) | .Some(.Date) {", "if kind is .Some(.Name) {"),
    # Shares of an ECDF.
    ("curves.blood", "below += all[k].rows", "below += 1"),
    ("curves.blood", "below.to_f64() / rows.to_f64()", "0.5 * below.to_f64() / rows.to_f64()"),
    ("curves.blood", "note_left_out(mut notes, c.rows - codes.len(), c.x.field)", ""),
    # Densities.
    ("curves.blood", ".Some(1.06 * (if middle", ".Some((if middle"),
    ("curves.blood", "(q3 - q1) / 1.34", "(q3 - q1)"),
    ("curves.blood", "if middle > SAME * size {", "if true {"),
    ("curves.blood", "if size > 0.0 { size / 10.0 } else { 1.0 }", "1.0"),
    ("curves.blood", "            out.guessed = true\n", ""),
    ("curves.blood", "priv const PAST: f64 = 3.0", "priv const PAST: f64 = 2.0"),
    ("curves.blood", "priv const PER_BANDWIDTH: f64 = 4.0", "priv const PER_BANDWIDTH: f64 = 3.0"),
    ("curves.blood", "if k == 0 || k == n { sum / 2.0 } else { sum }", "sum"),
    ("curves.blood", "sum += p.rows.to_f64() * std", "sum += std"),
    # Streams and standings.
    ("curves.blood", "cell is .Number(n) && n < 0.0", "cell is .Number(n) && n < -2.0"),
    ("curves.blood", "if c.y.aggregate != .Some(.Count) { for", "if true { for"),
    ("curves.blood", 'c.y.semantic == "Score" || c.y.semantic == "Level"', 'c.y.semantic == "Score"'),
    ("curves.blood", "by_size(b.0, a.0)", "by_size(a.0, b.0)"),
    ("curves.blood", "if k == 0 || order[k].0 != order[k - 1].0 { rank = k + 1 }", "rank = k + 1"),
    # What the curves share with all charts.
    ("data.blood", "if k == found.len() || found[k] != holes[h] { gaps", "if true { gaps"),
    ("data.blood", "if h > 0 && holes[h] == holes[h - 1] { continue }", ""),
    ("data.blood", 'else { "$from to $to" }', "else { from }"),
]
