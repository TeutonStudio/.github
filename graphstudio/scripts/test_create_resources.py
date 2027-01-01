"""Run with python3 -B scripts/test_create_resources.py. No installed mods needed."""
import json
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from create_resources import ModResources


def jar(mod_id, entries):
    result = BytesIO()
    with ZipFile(result, 'w') as archive:
        archive.writestr('META-INF/neoforge.mods.toml', f'[[mods]]\nmodId="{mod_id}"\n')
        for path, data in entries.items():
            archive.writestr(path, data)
    return result.getvalue()


class ModResourceTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def resources(self, files):
        sources = []
        for name, contents in files.items():
            path = self.folder / name
            path.write_bytes(contents)
            sources.append((path, 2))
        resources = ModResources(sources)
        self.addCleanup(resources.close)
        return resources

    def test_owner_over_compatibility_and_newer_tracks(self):
        path = 'assets/tracks/models/block/cogs.json'
        files = {
            'create-9.jar': jar('create', {path: 'compatibility'}),
            'tracks_plus-1.0.4.jar': jar('tracks', {path: 'current'}),
            'tracks-neoforge-1.21.1-1.0.1.jar': jar('tracks', {path: 'legacy'}),
        }
        for order in [files, dict(reversed(list(files.items())))]:
            resources = self.resources(order)
            self.assertEqual(resources.read(path), b'current')
            self.assertEqual(json.loads(resources.index), {'tracks_plus-1.0.4.jar': [path]})

    def test_nested_mod_only_exposes_block_assets(self):
        model = 'assets/offroad/models/block/wheel.obj'
        material = 'assets/offroad/models/block/wheel.mtl'
        state = 'assets/offroad/blockstates/wheel.json'
        hidden = ['META-INF/neoforge.mods.toml', 'a.class', 'assets/offroad/../../x.json',
                  'assets/offroad/textures/gui/button.png', 'assets/offroad/models/item/wheel.json']
        files = {model: 'mtllib wheel.mtl', material: 'newmtl wheel', state: '{}'}
        nested = jar('offroad', {**files, **{key: 'excluded' for key in hidden[1:]}})
        outer = jar('aeronautics', {'META-INF/jarjar/offroad.jar': nested})
        resources = self.resources({'create-aeronautics.jar': outer})
        self.assertEqual(json.loads(resources.read('index.json')),
                         {'create-aeronautics.jar → offroad.jar': sorted(files)})
        for key, value in files.items():
            self.assertEqual(resources.read(key), value.encode())
        for key in hidden:
            self.assertIsNone(resources.read(key))

    def test_png_validation_and_animation_marker(self):
        path = 'assets/create/textures/block/test.png'
        header = b'\x89PNG\r\n\x1a\n' + bytes(8)
        valid = header + (1).to_bytes(4, 'big') * 2
        files = {path: valid, path + '.mcmeta': '{}', path + '.bad.png': b'invalid',
                 path + '.large.png': header + bytes([255]) * 8}
        resources = self.resources({'create.jar': jar('create', files)})
        self.assertIn(path + '.mcmeta', json.loads(resources.index)['create.jar'])
        self.assertEqual(resources.read(path), valid)
        for suffix in ['.mcmeta', '.bad.png', '.large.png']:
            self.assertIsNone(resources.read(path + suffix))


if __name__ == '__main__':
    unittest.main()
