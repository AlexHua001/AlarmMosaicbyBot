#!/usr/bin/env python3
"""Tiny static server for the Alarm Mosaic replica (Python 3 standard library only).

- Serves the app folder.
- GET /api/datasource tells the app which Excel file to load:
    1. ../demo-data/alarm_demo_data.xlsx  (prepared by the data/test teammate), if it exists
    2. otherwise app/sample/alarm_demo_data.xlsx (developer sample)
- GET /demo-data/<file> serves files from ../demo-data (read only).
"""
import json, os, sys, webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import unquote, urlparse

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO_DIR = os.path.normpath(os.path.join(APP_DIR, "..", "demo-data"))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript",
                      ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                      ".json": "application/json"}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=APP_DIR, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        if path == "/api/datasource":
            cands = []
            demo = os.path.join(DEMO_DIR, "alarm_demo_data.xlsx")
            if os.path.isfile(demo):
                cands.append({"url": "demo-data/alarm_demo_data.xlsx", "kind": "demo"})
            cands.append({"url": "sample/alarm_demo_data.xlsx", "kind": "sample"})
            body = json.dumps({"candidates": cands, "demoExists": os.path.isfile(demo)}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path.startswith("/demo-data/"):
            name = os.path.basename(path)
            fp = os.path.join(DEMO_DIR, name)
            if not os.path.isfile(fp):
                self.send_error(404, "Not found")
                return
            with open(fp, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", self.extensions_map.get(os.path.splitext(name)[1], "application/octet-stream"))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def log_message(self, fmt, *args):
        sys.stderr.write("[server] " + fmt % args + "\n")

if __name__ == "__main__":
    os.chdir(APP_DIR)
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = "http://localhost:%d/" % PORT
    print("Alarm Mosaic replica running at " + url + "  (Ctrl+C to stop)")
    if "--open" in sys.argv:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
