"""Save the calculator service's answers for the example firms, for the
shared copy that runs without the service (NEXT_PUBLIC_FIRM_STATIC=1).

Asks the running service (api/server.py, by default http://localhost:3062)
for /meta, /examples and, for each example firm, /calculate across each of
the three amounts the charts sweep. Writes them to public/firm-static.

    python api/build_static.py [service URL]
"""
import json
import sys
import urllib.request
from pathlib import Path

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3062"
OUT = Path(__file__).resolve().parent.parent / "public" / "firm-static"


def ask(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(URL + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=600) as response:
        return json.load(response)


def save(name, value):
    (OUT / name).write_text(json.dumps(value, separators=(",", ":")))
    print("wrote", name)


OUT.mkdir(parents=True, exist_ok=True)
meta = ask("/meta")
save("meta.json", meta)
save("examples.json", ask("/examples", {"policies": {}}))
for example in meta["examples"]:
    for sweep in [s["value"] for s in meta["sweeps"]]:
        save(f"calculate-{example['id']}-{sweep}.json", ask("/calculate", {"inputs": example["inputs"], "policies": {}, "sweep": sweep}))
