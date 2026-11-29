"""Prepare a project-only npm cache from lockfile integrity digests; HTTPS stays enabled."""
import base64
import hashlib
import json
import pathlib
import shutil
import subprocess
import urllib.parse
import urllib.request

root = pathlib.Path(__file__).resolve().parents[1]
lock = json.loads((root / 'backend/package-lock.json').read_text(encoding='utf-8'))
shared = pathlib.Path(subprocess.check_output(['npm.cmd', 'config', 'get', 'cache'], text=True).strip()) / '_cacache'
destination = root / 'backend/npm-cache'
verified = []
for name, package in lock['packages'].items():
    if not name or not package.get('integrity') or not package.get('resolved'):
        continue
    if package.get('os') and 'linux' not in package['os']:
        continue
    if package.get('cpu') and 'x64' not in package['cpu']:
        continue
    parsed = urllib.parse.urlparse(package['resolved'])
    if parsed.scheme != 'https' or parsed.hostname != 'registry.npmjs.org' or parsed.username or parsed.password:
        raise RuntimeError('Unexpected package registry')
    algorithm, encoded = package['integrity'].split()[0].split('-', 1)
    if algorithm not in ('sha512', 'sha1'):
        raise RuntimeError('Unsupported integrity algorithm')
    digest = base64.b64decode(encoded, validate=True).hex()
    relative = pathlib.Path('content-v2') / algorithm / digest[:2] / digest[2:4] / digest[4:]
    source = shared / relative
    data = source.read_bytes() if source.is_file() else b''
    if hashlib.new(algorithm, data).hexdigest() != digest:
        print('Downloading locked package: ' + name, flush=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(package['resolved'], timeout=45) as response:
                    data = response.read(100 * 1024 * 1024 + 1)
                if len(data) > 100 * 1024 * 1024 or hashlib.new(algorithm, data).hexdigest() != digest:
                    raise RuntimeError('Package integrity mismatch')
                break
            except Exception:
                if attempt == 2:
                    raise
    target = destination / '_cacache' / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    verified.append({'package': name, 'integrity': package['integrity']})
(destination / 'manifest.json').write_text(json.dumps(verified, indent=2), encoding='utf-8')
print('Verified project packages: ' + str(len(verified)))
