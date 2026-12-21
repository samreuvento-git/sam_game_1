#!/usr/bin/env python3
"""End-to-end test of online play:  python3 tests/online.py [--peer]

Serves the project on a local web server (BroadcastChannel needs a real
origin, not file://), opens tests/online_e2e.html in headless Chrome, and
prints its checks. That page loads the game twice (host + guest) and plays a
short match between them over the two-tabs transport, so no internet is needed.
With --peer it uses the real PeerJS/WebRTC connection instead (needs internet).
Exit code 0 when every check passes.
"""
import functools
import http.server
import os
import re
import subprocess
import sys
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from run import CHROME  # noqa: E402  (same Chrome lookup as the other suites)

WAIT_SECONDS = 30      # the scripted match takes about 15 s


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/tests/online_e2e.html" % server.server_address[1]
    if "--peer" in sys.argv:
        url += "?transport=peer"
    try:
        # Real time (--timeout), not --virtual-time-budget: the two copies talk
        # through BroadcastChannel, which virtual time does not wait for.
        dom = subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--no-sandbox",
             "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required",
             "--virtual-time-budget=%d" % (WAIT_SECONDS * 1000), "--dump-dom", url],
            capture_output=True, text=True, timeout=WAIT_SECONDS * 6).stdout
    finally:
        server.shutdown()
    m = re.search(r'<pre id="results">(.*?)</pre>', dom, re.S)
    text = m and m.group(1).replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    if not text or "TOTAL" not in text:
        sys.exit("online: no results (the test did not finish within %d s)" % WAIT_SECONDS)
    print(text)
    summary = re.search(r"TOTAL (\d+) pass, (\d+) fail", text)
    sys.exit(0 if summary and summary.group(2) == "0" else 1)


if __name__ == "__main__":
    main()
