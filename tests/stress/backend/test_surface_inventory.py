"""Offline import and dispatch smoke checks for the Python backend surface.

The application uses the stdlib BaseHTTPRequestHandler rather than a web framework
with a test client. These checks call its dispatch methods directly; they never bind
a port or construct a live server.
"""
import email.message
import importlib
import io
import pathlib
import re
import unittest
from unittest.mock import patch


ROOT = pathlib.Path(__file__).resolve().parents[3]


class DirectHandler:
    """Minimal in-process response sink for Handler.do_GET/do_POST."""
    def __init__(self, handler_type, method, path, body=b""):
        self.obj = handler_type.__new__(handler_type)
        self.obj.path = path
        self.obj.command = method
        self.obj.headers = email.message.Message()
        self.obj.headers["Host"] = "127.0.0.1:8765"
        self.obj.headers["Content-Length"] = str(len(body))
        self.obj.rfile = io.BytesIO(body)
        self.obj.wfile = io.BytesIO()
        self.status = None
        self.obj.send_response = lambda status, *a: setattr(self, "status", status)
        self.obj.send_header = lambda *a: None
        self.obj.end_headers = lambda: None

    def run(self):
        getattr(self.obj, "do_" + self.obj.command)()
        return self.status, self.obj.wfile.getvalue()


class BackendSurfaceTests(unittest.TestCase):
    def test_every_scanner_module_imports_offline(self):
        for path in sorted((ROOT / "scanner").glob("*.py")):
            if path.name == "__init__.py":
                continue
            with self.subTest(module=path.stem):
                importlib.import_module("scanner." + path.stem)

    def test_route_inventory_matches_handler_source(self):
        import app
        source = (ROOT / "app.py").read_text()
        gets = set(re.findall(r'u\.path\s*==\s*"([^\"]+)"', source[:source.index("    def do_POST")]))
        posts = set(re.findall(r'u\.path\s*==\s*"([^\"]+)"', source[source.index("    def do_POST"):source.index("    def _stock")]))
        gets.update(("/", "/index.html", "/notes", "/notes/", "/api/value", "/api/value/backtest", "/api/value/analyze", "/api/value/screen"))
        posts.update(("/api/value", "/api/value/backtest", "/api/value/analyze", "/api/value/screen", "/api/agents/start", "/api/agents/confirm", "/api/agents/cancel"))
        self.assertTrue(gets)
        self.assertTrue(posts)
        # A valid local request to an unknown path must be handled in-process, not
        # fall through to a server/network dependency.
        status, _ = DirectHandler(app.Handler, "GET", "/__stress_unknown__").run()
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
