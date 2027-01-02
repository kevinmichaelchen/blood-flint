#!/usr/bin/env python3
"""Breaks the source in one place at a time, in copies, and checks that the tests notice each break.

  scripts/turn.py heavy python3 scripts/mutants.py NAME...

Each `packages/NAME/mutants.py` lists `TESTS`, a part of the names of the tests to run or a list of them, and `MUTANTS`: a file in
that package, text that occurs in it once, and what to put in its place.
"""
import concurrent.futures, os, pathlib, runpy, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV = {**os.environ, "PATH": f"{pathlib.Path.home()}/.blood/bin:{os.environ['PATH']}", "BLOOD_JOBS": "2"}
TWO_AT_ONCE = 2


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


with tempfile.TemporaryDirectory() as tmp, concurrent.futures.ThreadPoolExecutor(TWO_AT_ONCE) as pool:
    jobs, controls = [], []
    for path in sorted((ROOT / "packages").glob("*/mutants.py")):
        name = path.parent.name
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        listed = runpy.run_path(str(path))
        file, old, _ = listed["MUTANTS"][0]
        controls.append((name, listed["TESTS"], (file, old, old), tmp, f"{name}-control"))
        jobs += [(name, listed["TESTS"], m, tmp, f"{name}-{i}") for i, m in enumerate(listed["MUTANTS"])]
    if not jobs:
        sys.exit("no broken versions to try")
    for said in pool.map(judge, controls):
        if not said or "SURVIVED" not in said:
            sys.exit(f"the unchanged source does not pass, so nothing here means anything: {said}")
    bad = [said for said in pool.map(judge, jobs) if said]
print("\n".join(bad) or f"all {len(jobs)} broken versions were caught")
sys.exit(bool(bad))
