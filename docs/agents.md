# Working in parallel

One agent plans and merges (the orchestrator), several build, and a different model reviews. They share one laptop with 10 cores, 16 GB of memory and little free disk, and other projects use it too.

## Rules for a worker

1. **Stay in your files.** Your brief names them. In a shared file, only add what registers your chart type: a `Form`, a line in `form_of`, a case in `flint.draw` and `audit.check`, a `Promise`, a dependency. If you need more, describe it in your report.
2. **Take turns.** Start every `blood` command with `scripts/turn.py light` or `scripts/turn.py heavy`. Run it alone to see which is which, or with `status` to see what runs. Most work needs only `light`, with `-k` for your own tests.
3. **Heavy jobs are for the end.** Run these once, when you think you are done: all tests, the fuzz test with `--seeds 0:1000`, and your own broken versions with `scripts/turn.py heavy python3 scripts/mutants.py NAME`.
4. **Do not benchmark,** and do not claim a speed. The orchestrator measures when nothing else runs.
5. **Write the check with the chart.** Each chart type needs:
   - a promise in `packages/audit/NAME.blood`, which reads the finished drawing and compares it with the data, and never calls the drawing code
   - a sweep of every small case in `packages/flint/NAME_tests.blood`, using `chart`, `tally` and `try_chart` from `sweep_tests.blood`, and no longer than 5 seconds
   - drawings broken on purpose, as in `mutant_tests.blood`
   - at least eight breaks in `packages/NAME/mutants.py`, which the tests must catch
   - an example in `examples/`, which you have looked at as a picture
6. **Commit to your own branch** in small steps. Do not push, merge, or change `README.md`, `AGENTS.md`, `docs/`, `scripts/` or blood-pele.
7. **Install nothing,** and publish nothing. Start no agents of your own.

## What a worker reports

The branch and commit, what works, what does not, the exact checks that ran and their results, changes it needs in files it does not own, and anything in the goal it had to shrink, and why.

## What the orchestrator does

- Gives each worker its own worktree, files and acceptance checks. At most four build at once.
- Sends each finished commit to the reviewer, and the findings back to the worker.
- Reads the diff, merges it, and runs every check again on the result before pushing.
- Keeps the docs to what was measured.
