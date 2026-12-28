"""Run a page in headless Edge or Chrome with the panel's files, and get back what it posts. Used by E18 and E19."""
import functools
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "extension/panel"
BROWSERS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Google\Chrome\Application\chrome.exe"]


def browse(page, data):
    got, done = [], threading.Event()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            if self.path not in ("/go", "/data"):
                return super().do_GET()
            body = (page if self.path == "/go" else json.dumps(data)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html" if self.path == "/go" else "application/json")
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            got.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            self.send_response(200)
            self.end_headers()
            done.set()

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(WEB)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    profile = tempfile.mkdtemp()
    p = subprocess.Popen([next(b for b in BROWSERS if os.path.exists(b)), "--headless=new", f"--user-data-dir={profile}", "--no-first-run",
                          f"http://127.0.0.1:{server.server_port}/go"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        if not done.wait(1500):
            raise SystemExit("the browser did not finish")
    finally:
        p.terminate()
        p.wait()
        shutil.rmtree(profile, ignore_errors=True)
    if isinstance(got[0], dict) and "error" in got[0]:
        raise SystemExit(got[0]["error"])
    return got[0]
