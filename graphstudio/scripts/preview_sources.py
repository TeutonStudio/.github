"""Rebuild the web preview's range index from the matching public releases.

Run python3 -B scripts/preview_sources.py [mods-directory]. Only the URLs,
offsets and digests are published. No mod files are copied into Graphstudio.
"""
import base64
import hashlib
import json
import sys
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile

from create_resources import ASSET, mod_folder


BUNDLE = 'oWaK0Q19/versions/44pLdPGg/create-aeronautics-bundled-1.21.1-1.3.2.jar'
RELEASES = {
    'create': 'LNytGWDc/versions/UjX6dr61/create-1.21.1-6.0.10.jar',
    'create_connected': 'Vg5TIO6d/versions/tSy3IGxT/create_connected-1.2.0-mc1.21.1.jar',
    'tracks': 'E8eHF2Yl/versions/CGM0K9KX/tracks_plus-1.0.4.jar',
    'offroad': BUNDLE,
    'simulated': BUNDLE,
    'aeronautics': BUNDLE,
    'aeroworks': 'P26k79kP/versions/6kk7ruR3/aeroworks-1.5.0.jar',
    'createpropulsion': 'ApkoHNO9/versions/hTnJ29I0/createpropulsion-1.1.4.jar',
    'create_new_age': 'FTeXqI9v/versions/eQ9rbApE/create-new-age-1.1.7c%2Bneoforge-mc1.21.1.jar',
}


def ranges(path, namespace, nested):
    # Keep complete local ZIP entries including any data descriptor. Merge
    # nearby entries to avoid a separate network request for every sprite.
    spans = []
    with ZipFile(path) as archive:
        entries = sorted(archive.infolist(), key=lambda entry: entry.header_offset)
        ends = [entry.header_offset for entry in entries[1:]] + [archive.start_dir]
        for entry, end in zip(entries, ends):
            name = entry.filename
            if nested:
                if not (name.startswith('META-INF/jarjar/') and f'.{namespace}-neoforge-' in name):
                    continue
            else:
                match = ASSET.fullmatch(name.removesuffix('.mcmeta'))
                if not match or match[1] != namespace:
                    continue
            start = entry.header_offset
            if spans and start - spans[-1][1] <= 48000:
                spans[-1][1] = end
            else:
                spans.append([start, end])
    if not spans:
        raise ValueError(f'No resources for {namespace} in {path}')
    with path.open('rb') as handle:
        for start, end in spans:
            handle.seek(start)
            digest = hashlib.sha256(handle.read(end - start)).digest()
            yield [start, end - 1, 'sha256-' + base64.b64encode(digest).decode()]


if __name__ == '__main__':
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else mod_folder()
    output = Path(__file__).resolve().parents[1] / 'adapters/copycat/web/src/data/preview-sources.json'
    sources = {}
    for ns, release in RELEASES.items():
        file = folder / unquote(release.split('/')[-1])
        sources[ns] = {'url': 'https://cdn.modrinth.com/data/' + release,
                       'ranges': list(ranges(file, ns, release == BUNDLE))}
    output.write_text(json.dumps(sources, indent=2) + '\n')
