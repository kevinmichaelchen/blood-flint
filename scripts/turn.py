#!/usr/bin/env python3
"""Shares one machine between agents: each command waits for its turn, across all checkouts.

  scripts/turn.py light CMD...   a check, a lint, or your own tests with -k: two at once
  scripts/turn.py heavy CMD...   all tests, long fuzzing, broken versions or a release build: one at a time
  scripts/turn.py bench CMD...   a benchmark: alone, and only on a calm machine. For the orchestrator
  scripts/turn.py status         what runs and waits now, and what ran last

The system lets go of a turn when its process ends, so a crash never blocks the others.
"""
import fcntl, json, os, pathlib, shutil, subprocess, sys, time

# Not the temporary folder, as that can differ from one agent to the next.
DIR = pathlib.Path.home() / ".cache/blood-flint/turns"
LIGHT = ["light0", "light1"]
JOBS = {"light": "2", "heavy": "5"}
LEAST_DISK = 10 * 10**9
# Other projects use this machine too and take no turns, so a heavy job also looks at the load.
BUSY, CALM = float(os.cpu_count() or 8) * 1.2, 3.0


def grab(name: str, wait: bool):
    f = open(DIR / f"{name}.lock", "a+")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
        return f
    except BlockingIOError:
        f.close()


def settle(most: float, seconds: int) -> bool:
    until = time.time() + seconds
    while os.getloadavg()[0] > most and time.time() < until:
        time.sleep(5)
    return os.getloadavg()[0] <= most


def take(kind: str) -> list:
    # Everyone passes the gate. A benchmark keeps it while it waits, so nothing new starts before it.
    gate = grab("gate", True)
    if kind == "bench":
        held = [gate] + [grab(n, True) for n in ["heavy", *LIGHT]]
        if not settle(CALM, 300):
            sys.exit(f"the machine did not get calm in 5 minutes: load {os.getloadavg()[0]:.1f}")
        return held
    gate.close()
    if kind == "heavy":
        held = [grab("heavy", True)]
        # Goes ahead after a while, or other projects could block this one for good.
        settle(BUSY, 180)
        return held
    while True:
        for n in LIGHT:
            if f := grab(n, False):
                return [f]
        time.sleep(0.5)


def status():
    for p in sorted(DIR.glob("*.job")):
        try:
            job = json.loads(p.read_text())
            os.kill(int(p.stem), 0)
        except (ProcessLookupError, FileNotFoundError, ValueError):
            p.unlink(missing_ok=True)
            continue
        print(f"{job['state']:8} {job['kind']:6} {time.time() - job['since']:6.0f} s  {job['where']}  {job['command']}")
    print(f"load {os.getloadavg()[0]:.1f}, {shutil.disk_usage(DIR).free / 1e9:.0f} GB free")
    if (log := DIR / "log").exists():
        print("\n".join(log.read_text().splitlines()[-15:]))


def main():
    DIR.mkdir(parents=True, exist_ok=True)
    if sys.argv[1:] == ["status"]:
        return status()
    if len(sys.argv) < 3 or sys.argv[1] not in ("light", "heavy", "bench"):
        sys.exit(__doc__)
    kind, command = sys.argv[1], sys.argv[2:]
    mine = DIR / f"{os.getpid()}.job"
    about = {"kind": kind, "where": pathlib.Path.cwd().name, "command": " ".join(command)[:120]}
    asked = time.time()
    try:
        mine.write_text(json.dumps({"state": "waiting", "since": asked, **about}))
        held = take(kind)
        if (free := shutil.disk_usage(DIR).free) < LEAST_DISK:
            sys.exit(f"only {free / 1e9:.1f} GB of disk left, so this did not run. Tell the orchestrator.")
        began = time.time()
        mine.write_text(json.dumps({"state": "running", "since": began, **about}))
        env = dict(os.environ)
        if kind in JOBS:
            env.setdefault("BLOOD_JOBS", JOBS[kind])
        code = subprocess.run(command, env=env).returncode
        with open(DIR / "log", "a") as log:
            log.write(f"{time.strftime('%H:%M:%S')} {kind:6} waited {began - asked:4.0f} s, ran {time.time() - began:4.0f} s, exit {code}  {about['where']}  {about['command']}\n")
        del held
        sys.exit(code)
    finally:
        mine.unlink(missing_ok=True)


main()
