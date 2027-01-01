TESTS = "web"
MUTANTS = [
    ("web.blood", "input.len() > MAX_INPUT", "input.len() >= MAX_INPUT"),
    ("web.blood", "u64 = 2_000_000", "u64 = 16_000_000"),
    ("web.blood", "flint.layout(text, .None,", "flint.layout(text, .Some(200.0),"),
    ("web.blood", "notes: drawn.notes.clone()", "notes: []"),
    ("web.blood", "message: e.message()", "message: \"\""),
    ("web.blood", "json.len() != out.len()", "json.len() < out.len()"),
    ("web.blood", "json.len() != out.len()", "json.len() > out.len()"),
    ("web.blood", "out[i] = json[i]", "out[i] = json[0]"),
    ("web.blood", "ok ?? false", "ok ?? true"),
    ("web.blood", "n ?? 0", "n ?? 1"),
    ("web.blood", "std.hot.try_box_drop<Held>(handle)", "handle != 0"),
    ("web.blood", "the input is not UTF-8 text", "The spec is not UTF-8 text."),
]
