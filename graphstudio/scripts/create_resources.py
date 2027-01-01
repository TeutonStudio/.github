"""Index local Create mods. The preview reads the requested assets from the JARs."""
import base64
import json
import os
import re
import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, BadZipFile

try:
    import tomllib
except ImportError:
    tomllib = None

PREFIX = '/copycat/mod-resources/'
ASSET = re.compile(r'assets/([a-z0-9_.-]+)/(?:blockstates/[a-z0-9_./-]+\.json|models/(?!item/)[a-z0-9_./-]+\.(?:json|obj|mtl)|textures/(?!gui/|item/|font/|particle/)[a-z0-9_./-]+\.png)')
VEHICLE_MODS = {'create', 'aeronautics', 'simulated', 'offroad', 'aeroworks', 'cc_aeroworks', 'tracks',
                'create_new_age', 'create_connected', 'createpropulsion', 'cavwb', 'teutonlib'}
MAX_ASSET = 16 * 1024 * 1024
ERRORS = (BadZipFile, OSError, ValueError, RuntimeError, EOFError)


def mod_folder():
    override = os.environ.get('GRAPHSTUDIO_MODS_DIR')
    if override:
        return Path(override).expanduser()
    home = Path.home()
    for base in (home / '.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher',
                 home / '.local/share/PrismLauncher', home / 'Library/Application Support/PrismLauncher',
                 Path(os.environ.get('APPDATA', home)) / 'PrismLauncher'):
        for name in ('minecraft', '.minecraft'):
            folder = base / 'instances/TerrA' / name / 'mods'
            if folder.is_dir():
                return folder
    return None


def candidates():
    override = os.environ.get('GRAPHSTUDIO_CREATE_JAR')
    if override:
        yield Path(override).expanduser(), 3
    folder = mod_folder()
    if folder:
        for path in sorted(folder.glob('*.jar')):
            yield path, 2
    if os.environ.get('GRAPHSTUDIO_MODS_DIR'):
        return
    root = Path(__file__).resolve().parent
    for directory in (root / 'mods', root.parent / 'mods'):
        for path in sorted(directory.glob('*.jar')):
            yield path, 1
    if not folder:
        for directory in (root.parents[1] / 'HeliRelease/dependencies',
                          root.parents[2] / 'HeliRelease/dependencies', Path.home() / '.minecraft/mods'):
            for path in sorted(directory.glob('create-1.21.1-*.jar')):
                yield path, 0


def metadata(z):
    for name in ('META-INF/neoforge.mods.toml', 'META-INF/mods.toml'):
        if name not in z.NameToInfo or z.getinfo(name).file_size > 1024 * 1024:
            continue
        text = z.read(name).decode('utf-8-sig', 'replace')
        if tomllib:
            try:
                data = tomllib.loads(text)
                ids = {m['modId'] for m in data.get('mods', []) if 'modId' in m}
                deps = {d.get('modId') for group in data.get('dependencies', {}).values() for d in group
                        if str(d.get('type', d.get('mandatory', 'required'))).lower() in ('true', 'required')}
                return ids, deps
            except (ValueError, KeyError, TypeError, AttributeError):
                pass
        sections = re.split(r'\[\[dependencies\.', text)
        ids = lambda s: set(re.findall(r'(?m)^\s*modId\s*=\s*["\']([\w.-]+)', s))
        return ids(sections[0]), ids(' '.join(sections[1:]))
    return set(), set()


class ModResources:
    """Only the indexed declarative assets are served, never executable code."""

    def __init__(self, sources=None):
        self.files = {}
        self.archives = []
        self.priorities = {}
        for path, priority in candidates() if sources is None else sources:
            self._open(path, path.name, priority)
        if sources is None:
            self._minecraft()
        groups = {}
        for key, (archive, source) in sorted(self.files.items()):
            paths = groups.setdefault(source, [])
            paths.append(key)
            if key.endswith('.png') and key + '.mcmeta' in archive.NameToInfo:
                paths.append(key + '.mcmeta')  # Marker for sprite sheets. No need to serve the file.
        self.index = json.dumps(groups, separators=(',', ':')).encode()
        self.priorities.clear()

    def _minecraft(self):
        # Some add-on models explicitly refer to vanilla sprites. Keep these
        # available offline when the linked Faithful repository can't load.
        folder = mod_folder()
        if not folder or len(folder.parents) < 4 or folder.parents[2].name != 'instances':
            return
        client = folder.parents[3] / 'libraries/com/mojang/minecraft/1.21.1/minecraft-1.21.1-client.jar'
        if not client.is_file():
            return
        try:
            archive = ZipFile(client)
            self.archives.append(archive)
            for entry in archive.infolist():
                key = entry.filename
                if (key.startswith('assets/minecraft/textures/block/') and ASSET.fullmatch(key)
                        and '..' not in key and 0 < entry.file_size <= MAX_ASSET):
                    self.files[key] = (archive, client.name)
        except ERRORS as error:
            print(f'Minecraft-Ressourcen nicht lesbar – {error}', file=sys.stderr)

    def _open(self, file, name, priority, nested=False):
        try:
            z = ZipFile(file)
            kept = False
            try:
                ids, deps = metadata(z)
                related = (ids & VEHICLE_MODS or deps & VEHICLE_MODS or
                           any(i.startswith(('create', 'simulated_')) for i in ids) or
                           'create' in name.lower())
                if not nested:
                    for part in z.infolist():
                        if (part.filename.startswith('META-INF/jarjar/') and part.filename.endswith('.jar')
                                and part.file_size <= 64 * 1024 * 1024
                                and re.search(r'create|aeronautics|simulated|offroad|tracks', part.filename, re.I)):
                            self._open(BytesIO(z.read(part)), name + ' → ' + Path(part.filename).name, priority, True)
                if not related:
                    # Some JARs omit ZIP directory records altogether.
                    if not any(path.startswith('assets/') and path.split('/')[1] in VEHICLE_MODS
                               for path in z.NameToInfo):
                        return
                version = tuple(map(int, re.findall(r'\d+', re.split(r'1\.21\.1[-+]', name)[-1])[:6]))
                for entry in z.infolist():
                    key = entry.filename
                    match = ASSET.fullmatch(key)
                    if not match or '..' in key or not 0 < entry.file_size <= MAX_ASSET:
                        continue
                    ns = match[1]
                    if ns in ('minecraft', 'neoforge', 'forge', 'c') or not (ns in ids or ns in VEHICLE_MODS or ns == 'trackwork'):
                        continue
                    # A compatibility model from another mod must not replace the owner's asset.
                    rank = (ns in ids, priority, version)
                    if key not in self.files or rank > self.priorities[key]:
                        self.files[key] = (z, name)
                        self.priorities[key] = rank
                        kept = True
            finally:
                if kept:
                    self.archives.append(z)
                else:
                    z.close()
        except ERRORS as error:
            print(f'Mod-Ressourcen nicht lesbar ({name}) – {error}', file=sys.stderr)

    def read(self, key):
        if key == 'index.json':
            return self.index
        if key not in self.files:
            return None
        try:
            data = self.files[key][0].read(key)
            if key.endswith('.png'):
                if not data.startswith(b'\x89PNG\r\n\x1a\n') or len(data) < 24:
                    return None
                pixels = int.from_bytes(data[16:20], 'big') * int.from_bytes(data[20:24], 'big')
                if not 0 < pixels <= 16777216:
                    return None
            return data
        except ERRORS:
            return None

    def close(self):
        for z in self.archives:
            z.close()


# The Node preview uses the same lookup over a private pipe, in request order.
if __name__ == '__main__':
    resources = ModResources()
    try:
        for key in sys.stdin:
            data = resources.read(key.rstrip('\n'))
            sys.stdout.buffer.write(base64.b64encode(data or b'') + b'\n')
            sys.stdout.buffer.flush()
    finally:
        resources.close()
