# Working in parallel

One agent plans and merges (the orchestrator), several build a batch of chart types at once, and a different model reviews the batch. They share one laptop with 10 cores, 16 GB of memory and little free disk, and other projects use it too.

## Rules for a worker

1. **Stay in your files.** Your brief names them. In a shared file, only add what registers your chart type: a `Form`, a line in `form_of`, a case in `flint.draw` and `audit.check`, a `Promise`, a dependency. If you need more, describe it in your report.
2. **Take turns.** Start every `blood` command with `scripts/turn.py light` or `scripts/turn.py heavy`. Run it alone to see which is which, or with `status` to see what runs. Most work needs only `light`, with `-k` for your own tests. Do not finish while a job of yours still runs.
3. **Heavy jobs are for the end.** Run these once, when you think you are done, from your worktree with all work committed: all tests, and the broken versions of the files you changed with `scripts/turn.py heavy python3 scripts/mutants.py --since BASE`, where BASE is the branch you started from. The orchestrator runs the rest once for each batch: every broken version, and 1,000 seeds.
4. **Do not benchmark,** and do not claim a speed. The orchestrator measures when nothing else runs.
5. **Write the check with the chart.** Each chart type needs:
   - a promise in `packages/audit/NAME.blood`, which reads the finished drawing and compares it with the data. It never calls the drawing code, **nor anything in `packages/data` that the drawing uses**: it works every number out again from the cells of the spec. Reviews found wrong totals, ranks and goals that passed because both sides shared them
   - sizes judged as the SVG writes them, as a mark can be visible in the scene and vanish when rounded
   - specs with the smallest and largest numbers, missing and repeated rows, and no types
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
- Reads each diff and merges it into the branch of the batch, with all tests, `--check` on every example, and the browser tests. These are never left for later, as a fault is hard to trace once other types stand on it.
- Runs the long checks once for each batch: every broken version, and 1,000 seeds. These can run on another machine, from a pushed commit.
- Sends the whole batch to the reviewer, and the findings back to the workers, before it goes to `main`.
- Keeps the docs to what was measured.
