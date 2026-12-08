"""Provision an isolated runtime. No AnkiWeb secrets or collection edits here."""
import json
import os
import pathlib
import shutil
import sys
import subprocess
import fcntl
import aqt

root = pathlib.Path('/data')
lock = open(root / 'runtime.lock', 'a')
fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
# Bootstrap preferences through Anki's API, never by editing collection tables.
if not (root / 'prefs21.db').exists():
    from aqt.profiles import ProfileManager
    pm = ProfileManager(root)
    pm.setupMeta()
    pm.create('Server')
    pm.load('Server')
    pm.meta['defaultLang'] = 'en'
    pm.meta['check_for_updates'] = False
    pm.meta['check_for_addon_updates'] = False
    pm.profile['autoSync'] = False
    pm.save()
    pm.db.close()
addon = root / 'addons21' / '2055492159'
shutil.copytree('/opt/ankiconnect', addon, dirs_exist_ok=True)
config = json.loads((addon / 'config.json').read_text())
config.update(apiKey=pathlib.Path('/run/secrets/anki-key').read_text().strip(), webBindAddress='127.0.0.1', webCorsOriginList=[])
(addon / 'config.json').write_text(json.dumps(config))
# AnkiConnect config is global to this dedicated Anki base directory.
os.chmod(addon / 'config.json', 0o600)
# Temporary operator console: only publish 6080 to host loopback and use SSH.
if os.environ.get('ANKI_ADMIN_CONSOLE') == '1':
    subprocess.Popen(['x11vnc', '-display', os.environ['DISPLAY'], '-auth', os.environ['XAUTHORITY'], '-localhost', '-nopw', '-forever', '-shared'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.Popen(['websockify', '--web', '/usr/share/novnc', '6080', '127.0.0.1:5900'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
sys.argv = ['anki', '-b', str(root), '-p', 'Server', '-l', 'en']
aqt.run()
