#!/usr/bin/env python3
"""Headless test runner for sword_fighting.html.

  python3 tests/run.py              run every suite, diff hashes vs golden.json
  python3 tests/run.py combat       run one suite
  python3 tests/run.py --bless      rewrite golden.json from the current build
  python3 tests/run.py --game=FILE  run the suites against another build

--game is how you re-prove that a refactor preserved the pixels: point it at
tests/baselines/sword_fighting.pre-refactor.html and the hashes must still match
golden.json. It refuses to run together with --bless, so an archived file can
never quietly become the project's baseline.

How it works
------------
The game is one self-contained HTML file with no module system, so each suite
is concatenated INTO the game's <script> scope. That gives the suites bare
access to `player`, `ai`, `WEAPONS`, `update`, `draw`, ... with no changes to
the game and no build step. A throwaway file is written to /tmp; the real file
is never modified.

The game's boot tail is replaced so the render loop does not run: the suites
drive update()/draw() by hand, which is what makes them deterministic.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
GAME = os.path.join(ROOT, "sword_fighting.html")
GOLDEN = os.path.join(HERE, "golden.json")
BASELINES = os.path.join(HERE, "baselines")

SUITES = ["combat", "render", "visual", "keyboard", "soak", "winner"]
BOOT_TAIL = "resetMatch(false);\nrequestAnimationFrame(loop);"

CHROME = next(
    (c for c in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
     if subprocess.run(["which", c], stdout=subprocess.DEVNULL).returncode == 0),
    None,
)


def build(suite, game):
    """Return the chosen build with the harness + one suite spliced in."""
    src = open(game).read()
    harness = open(os.path.join(HERE, "harness.js")).read()
    body = open(os.path.join(HERE, suite + ".js")).read()
    game_dir = os.path.dirname(os.path.abspath(game))

    # The results element must exist BEFORE the game script runs, otherwise
    # getElementById returns null and the suite silently reports nothing.
    src = re.sub(r"<script\b", '<pre id="results">NOT-SET</pre>\n<script', src, count=1)

    replacement = (
        "resetMatch(false);\n"
        "/* test build: the render loop is driven by the suite instead */\n"
        + harness + "\n" + body + "\n"
        # Always report, even if the suite threw part-way through, so a crash
        # yields partial results instead of an empty and misleading page.
        "try { run(); } catch (e) {\n"
        "  T.ok('SUITE THREW: ' + e.message, false, String(e.stack).split('\\n')[1]);\n"
        "}\n"
        "T.report();\n"
    )

    if src.count(BOOT_TAIL) == 1:
        return src.replace(BOOT_TAIL, replacement)

    # Split build: add <base> so the temp HTML inside tests/ resolves relative
    # CSS/JS/image/sound paths against game_dir, then inline the script with BOOT_TAIL.
    if "<base " not in src:
        src = src.replace("<head>", '<head>\n<base href="file://%s/">' % game_dir, 1)

    spliced = False

    def inline_boot_script(m):
        nonlocal spliced
        js_path = os.path.join(game_dir, m.group(1))
        if not os.path.exists(js_path):
            return m.group(0)
        js_src = open(js_path).read()
        if js_src.count(BOOT_TAIL) != 1:
            return m.group(0)
        spliced = True
        return "<script>\n" + js_src.replace(BOOT_TAIL, replacement) + "\n</script>"

    src = re.sub(r'<script\s+src="([^"]+)"\s*>\s*</script>', inline_boot_script, src)
    if not spliced:
        sys.exit("FATAL: could not find the boot tail in %s\n"
                 "       (has the boot sequence changed? update BOOT_TAIL in run.py)" % game)
    return src


def execute(suite, game):
    """Run one suite in headless Chrome, return its raw report text."""
    # Write inside HERE rather than /tmp so Snap-confined Chromium can read it.
    with tempfile.NamedTemporaryFile("w", suffix=".html", dir=HERE, delete=False) as fh:
        fh.write(build(suite, game))
        path = fh.name
    try:
        out = subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--no-sandbox",
             "--disable-dev-shm-usage", "--virtual-time-budget=30000",
             "--dump-dom", "file://" + path],
            capture_output=True, text=True, timeout=600,
        ).stdout
    finally:
        os.unlink(path)

    m = re.search(r'<pre id="results">(.*?)</pre>', out, re.S)
    if not m:
        return None, "no #results element: the page did not load"
    text = (m.group(1)
            .replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&"))
    if text.strip() == "NOT-SET":
        return None, "results never written: the game script threw before the suite ran"
    return text, None


def parse(text):
    """Split a report into (result lines, hash lines, summary)."""
    lines = [l.rstrip() for l in text.splitlines() if l.strip()]
    hashes = []
    if "HASHES-BEGIN" in text:
        block = re.search(r"HASHES-BEGIN(.*?)HASHES-END", text, re.S).group(1)
        hashes = [l.strip() for l in block.splitlines() if l.strip()]
        lines = [l for l in lines
                 if l not in ("HASHES-BEGIN", "HASHES-END") and l not in hashes]
    summary = next((l for l in lines if l.startswith("TOTAL")), "")
    results = [l for l in lines if l.startswith(("PASS", "FAIL"))]
    return results, hashes, summary


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    bless = "--bless" in sys.argv
    suites = args or SUITES

    # --game lets you point the suites at another build, e.g. an archived
    # baseline, to prove the current golden.json still describes it.
    game = GAME
    for a in sys.argv[1:]:
        if a.startswith("--game="):
            game = os.path.abspath(a.split("=", 1)[1])
    if bless and game != GAME:
        sys.exit("FATAL: refusing to --bless from --game=%s.\n"
                 "       golden.json must only ever be recorded from %s."
                 % (game, os.path.relpath(GAME, ROOT)))

    for s in suites:
        if s not in SUITES:
            sys.exit("unknown suite %r (known: %s)" % (s, ", ".join(SUITES)))
    if not CHROME:
        sys.exit("FATAL: no Chrome/Chromium found on PATH")
    if not os.path.exists(game):
        sys.exit("FATAL: no such build: %s" % game)

    print("=" * 72)
    print("%s — %d suite(s): %s" % (os.path.relpath(game, ROOT), len(suites), ", ".join(suites)))
    print("=" * 72)

    total_pass = total_fail = 0
    new_hashes, hash_problems = {}, []

    for suite in suites:
        text, err = execute(suite, game)
        if err:
            print("\n%-9s ERROR  %s" % (suite, err))
            total_fail += 1
            continue
        results, hashes, summary = parse(text)
        p = sum(1 for l in results if l.startswith("PASS"))
        f = sum(1 for l in results if l.startswith("FAIL"))
        total_pass += p
        total_fail += f
        print("\n%-9s %d pass, %d fail   %s" % (suite, p, f,
                                                "(suite summary: %s)" % summary if summary else ""))
        for line in results:
            if line.startswith("FAIL"):
                print("    " + line)

        if suite == "visual":
            for h in hashes:
                name, _, val = h.partition(" ")
                new_hashes[name] = val
            golden = {}
            if os.path.exists(GOLDEN):
                golden = json.load(open(GOLDEN)).get("poses", {})
            moved = [n for n, v in new_hashes.items() if n in golden and golden[n] != v]
            added = [n for n in new_hashes if n not in golden]
            if bless:
                pass
            elif not golden:
                print("    NOTE no golden.json yet — run --bless to record the baseline")
            elif moved:
                hash_problems = moved
                print("    PIXELS CHANGED in %d pose(s): %s" % (len(moved), ", ".join(moved)))
                for n in moved:
                    print("        %s: %s -> %s" % (n, golden[n], new_hashes[n]))
            else:
                print("    pixel hashes match golden.json (%d poses)" % len(new_hashes))
            if added and not bless:
                print("    NEW poses without a baseline: %s" % ", ".join(added))

    if bless and new_hashes:
        json.dump({"poses": new_hashes,
                   "note": "FNV-1a of the RGB canvas for each fixed pose. "
                           "Regenerate with: python3 tests/run.py --bless"},
                  open(GOLDEN, "w"), indent=2, sort_keys=True)
        print("\nblessed %d pose hashes -> tests/golden.json" % len(new_hashes))

    print("\n" + "=" * 72)
    print("TOTAL %d pass, %d fail" % (total_pass, total_fail))
    if hash_problems:
        print("VISUAL REGRESSION: %d pose(s) render differently from golden.json"
              % len(hash_problems))
    print("=" * 72)
    return 1 if (total_fail or hash_problems) else 0


if __name__ == "__main__":
    sys.exit(main())
