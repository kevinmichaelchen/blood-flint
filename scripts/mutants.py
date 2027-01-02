#!/usr/bin/env python3
"""Breaks the source in one place at a time, in copies, and checks that the tests notice each break.

  scripts/turn.py heavy python3 scripts/mutants.py [--since REF] [--part K/N] [NAME...]

`--since REF` keeps to the files changed since this branch left REF, which is enough for one change. All of them
run once for each batch of merges, as new tests can also lose a break in an old file. `--part 1/2` and `--part 2/2`
share the work between two machines.

Each `packages/NAME/mutants.py` lists `TESTS`, a part of the names of the tests to run or a list of them, and `MUTANTS`: a file in
that package, text that occurs in it once, and what to put in its place.
"""
import argparse, concurrent.futures, os, pathlib, runpy, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV = {**os.environ, "PATH": f"{pathlib.Path.home()}/.blood/bin:{os.environ['PATH']}", "BLOOD_JOBS": "2"}
# Two leave room for others on a shared laptop. A machine of its own can take more.
AT_ONCE = int(os.environ.get("MUTANTS_AT_ONCE", "2"))


def judge(job) -> str | None:
    """None if the tests fail, as they should."""
    name, tests, (file, old, new), tmp, n = job
    copy = pathlib.Path(tmp) / str(n)
    try:
        shutil.copytree(ROOT / "packages", copy / "packages")
        for other in ("workspace.blood", "package.lock"):
            if (ROOT / other).exists():
                shutil.copy(ROOT / other, copy / other)
        source = copy / "packages" / name / file
        text = source.read_text()
        if text.count(old) != 1:
            return f"{name}/{file}: text not found once: {old}"
        source.write_text(text.replace(old, new))
        check = subprocess.run(["blood", "check"], cwd=copy, env=ENV, capture_output=True, text=True)
        if check.returncode:
            return f"{name}/{file}: does not compile: {old}\n{(check.stdout + check.stderr)[:600]}"
        try:
            run = subprocess.run(["blood", "test", "--engine", "native", "--release", *(part for text in ([tests] if isinstance(tests, str) else tests) for part in ("-k", text))], cwd=copy, env=ENV, capture_output=True, text=True, timeout=300)
        except subprocess.TimeoutExpired:
            return None
        said = run.stdout + run.stderr
        if "picked=0" in said:
            return f"{name}: no test has \"{tests}\" in its name"
        return f"{name}/{file}: SURVIVED: {old}  ->  {new or '(nothing)'}" if run.returncode == 0 else None
    finally:
        shutil.rmtree(copy, ignore_errors=True)


def changed(ref: str) -> set:
    def git(*args):
        return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    base = git("merge-base", ref, "HEAD").strip()
    names = git("diff", "--name-only", base) + git("ls-files", "--others", "--exclude-standard")
    return {str((ROOT / n).resolve()) for n in names.splitlines()}


def part(text: str) -> tuple:
    k, n = map(int, text.split("/"))
    if not 1 <= k <= n:
        raise ValueError
    return k, n


options = argparse.ArgumentParser()
options.add_argument("--since")
options.add_argument("--part", type=part, default=(1, 1))
options.add_argument("names", nargs="*")
options = options.parse_args()
only = changed(options.since) if options.since else None

with tempfile.TemporaryDirectory() as tmp, concurrent.futures.ThreadPoolExecutor(AT_ONCE) as pool:
    jobs, controls = [], []
    for path in sorted((ROOT / "packages").glob("*/mutants.py")):
        name = path.parent.name
        if options.names and name not in options.names:
            continue
        listed = runpy.run_path(str(path))
        wanted = [(i, m) for i, m in enumerate(listed["MUTANTS"]) if only is None or str((path.parent / m[0]).resolve()) in only]
        if not wanted:
            continue
        file, old, _ = wanted[0][1]
        controls.append((name, listed["TESTS"], (file, old, old), tmp, f"{name}-control"))
        jobs += [(name, listed["TESTS"], m, tmp, f"{name}-{i}") for i, m in wanted]
    jobs = jobs[options.part[0] - 1 :: options.part[1]]
    if not jobs:
        print("no broken versions to try")
        sys.exit(0 if only is not None else 1)
    for said in pool.map(judge, controls):
        if not said or "SURVIVED" not in said:
            sys.exit(f"the unchanged source does not pass, so nothing here means anything: {said}")
    bad = []
    for said in pool.map(judge, jobs):
        if said:
            bad.append(said)
            print(said, flush=True)
print(f"{len(jobs) - len(bad)} of {len(jobs)} broken versions were caught" if bad else f"all {len(jobs)} broken versions were caught")
sys.exit(bool(bad))
