import json
import urllib.request
key = open('/run/secrets/anki-key').read().strip()
request = urllib.request.Request('http://127.0.0.1:8765', data=json.dumps(dict(action='deckNames', version=6, key=key)).encode())
result = json.load(urllib.request.urlopen(request, timeout=5))
if result.get('error') is not None or not isinstance(result.get('result'), list):
    raise SystemExit(1)
