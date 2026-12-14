"""Local firm calculator service for the dashboard (port 3062).

GET  /meta                      policies, current law, form options, examples
POST /examples   {policies}     each example firm's totals under the policies
POST /calculate  {inputs, policies, sweep}
"""
import json, sys, traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import firm_api

class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers(); self.wfile.write(data)
    def do_OPTIONS(self): self._send(204, {})
    def do_GET(self):
        if self.path.startswith("/meta"): return self._send(200, firm_api.meta())
        if self.path.startswith("/health"): return self._send(200, {"ok": True})
        self._send(404, {"error": "not found"})
    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            if not isinstance(body, dict):
                raise ValueError("The request body must be a JSON object")
            if not isinstance(body.get("policies") or {}, dict):
                raise ValueError("policies must be an object")
            if self.path.startswith("/calculate"):
                return self._send(200, firm_api.calculate(body.get("inputs", {}), body.get("policies") or {}, body.get("sweep", "profit")))
            if self.path.startswith("/examples"):
                return self._send(200, {"examples": firm_api.example_cards(body.get("policies") or {})})
            self._send(404, {"error": "not found"})
        except ValueError as e:
            self._send(400, {"error": str(e)})
        except Exception as e:
            traceback.print_exc(); self._send(500, {"error": str(e)})
    def log_message(self, fmt, *args): sys.stderr.write("%s\n" % (fmt % args))

if __name__ == "__main__":
    firm_api.warm()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3062
    print(f"Firm calculator service on http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
