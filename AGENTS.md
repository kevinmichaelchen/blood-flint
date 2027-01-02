# blood-flint

A chart renderer written in Blood 0.0.28. It reads a subset of Flint's JSON spec and writes SVG.

Read [docs/architecture.md](docs/architecture.md) first.

## Rules

- **Blood only.** `packages/web` has the JavaScript a browser needs, and nothing else. Comparison scripts that run Flint may use JavaScript. They live in `tests/compare/` and are never needed to build or use the tool. `scripts/` holds Python that only runs other commands.
- **Write it, do not port it.** Flint and Vega-Lite are references for behaviour. Do not translate their source.
- **Never ignore part of a spec silently.** Report an unsupported chart type, channel or property by name.
- Spec text and data are untrusted. No input may trap, hang, or produce a script or unsafe link. Bound every loop by input size.
- The same input must give the same output. No clocks, randomness, local time zone or unordered iteration.
- `data` and `scale` know nothing about drawing. Test their numbers directly.
- `packages/scene` draws, measures text and writes the SVG, and knows nothing about charts. Text only reaches the SVG through `xml` there. Add only what a chart needs.
- Every chart must keep the promises in docs/architecture.md. A new chart type or option needs its own sweep in `sweep_tests.blood`. Never loosen `audit` to make a chart pass: fix the chart, or write down why the promise was wrong.
- Several agents may share this machine: follow [docs/agents.md](docs/agents.md), and start every build, test and benchmark with `scripts/turn.py`.
- Comments explain why, briefly. No comments that restate code.

## Checks

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test --engine native --release
blood build cli.main --release -o ./flint
```

Language help: `blood guide`, `blood guide std`, `blood guide packages`, `blood show --docs NAME`.
