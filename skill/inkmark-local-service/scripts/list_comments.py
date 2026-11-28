#!/usr/bin/env python3
"""Print InkMark comments from the local service as JSON."""
import json
import os
import sys
import urllib.parse
import urllib.request

token = os.environ.get("INKMARK_TOKEN", "")
port = os.environ.get("INKMARK_PORT", "8765")
base = os.environ.get("INKMARK_BASE_PATH", "/inkmark/v1").rstrip("/")
query = sys.argv[1] if len(sys.argv) > 1 else "status=open&includeEmpty=false"

url = f"http://127.0.0.1:{port}{base}/annotations?{query}"
request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
with urllib.request.urlopen(request, timeout=5) as response:
    data = json.load(response)
print(json.dumps(data, ensure_ascii=False, indent=2))
