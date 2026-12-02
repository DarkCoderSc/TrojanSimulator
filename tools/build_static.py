#!/usr/bin/env python3
"""Export reviewed browser sources to a portable, backend-free static directory."""
import argparse
import hashlib
import html
import json
import os
import re
import sys
import tempfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from security_policy import META_CSP, hosting_headers

DIST = ROOT / 'dist'
INVENTORY = ROOT / 'runtime-sources.json'
MANIFEST = ROOT / 'public-manifest.json'
SHARED_ROOTS = ('web', 'shared/web')
EXCLUDED = {'provenance.json', 'sub7notes-source.webp', '.DS_Store'}
SOURCE_ONLY = {'projects/subseven/2.2/web/netstat-model.js'}  # Node compatibility entry, not a browser module.
# Exact source-package notices that also accompany the hosted simulator. Do not
# discover files under licenses/: it includes source material and provenance.
HOSTED_NOTICES = (
    'fontawesome-free/NOTICE.txt', 'fontawesome-free/LICENSE.txt',
    'microsoft-windows-xp/NOTICE.txt',
    'modplug-visuals/NOTICE.txt',
    'netbus/cf/NOTICE.txt',
    'trojan-simulator/NOTICE.txt',
    'werewolf/windows-xp-msgbox/LICENSE.txt',
    'wine-fonts/NOTICE.txt', 'wine-fonts/WINE-LICENSE', 'wine-fonts/COPYING.LIB',
)
EXTENSIONS = {'.html', '.js', '.css', '.json', '.png', '.jpg', '.jpeg', '.svg',
              '.gif', '.webp', '.woff', '.woff2', '.ttf', '.mp3', '.wav', '.xm',
              '.mod', '.wasm', '.txt', '.bundled-libopenmpt', '.chiptune',
              '.libopenmpt', '.miniz', '.stb_vorbis'}
NATIVE_SIGNATURES = (b'MZ', b'\x7fELF', *(bytes.fromhex(magic) for magic in (
    'feedface', 'cefaedfe', 'feedfacf', 'cffaedfe', 'cafebabe', 'bebafeca', 'cafebabf', 'bfbafeca')))
DOCUMENT_ARCHIVE_SIGNATURES = (
    b'%PDF-', b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08',  # includes ZIP-based office formats
    bytes.fromhex('d0cf11e0a1b11ae1'),  # compound office documents
    b'SQLite format 3\x00', b'7z\xbc\xaf\x27\x1c', b'Rar!\x1a\x07',
)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def atomic_write(path, data):
    """Readers see one complete file; the manifest is published after assets."""
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(prefix='.' + path.name + '.', suffix='.tmp',
                                         dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(data)
        os.chmod(temporary, path.stat().st_mode & 0o777 if path.exists() else 0o644)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def relative_path(name):
    if not isinstance(name, str) or not name or re.search(r'[\\\x00-\x1f\x7f]', name):
        raise ValueError('Unsafe source path: ' + repr(name))
    relative = PurePosixPath(name)
    if (relative.is_absolute() or relative.as_posix() != name
            or any(p.startswith('.') for p in relative.parts)):
        raise ValueError('Unsafe source path: ' + name)
    return relative


def local_path(name):
    path = ROOT.joinpath(*relative_path(name).parts)
    if any(p.is_symlink() for p in (path, *path.parents)):
        raise ValueError('Symlink source is not publishable: ' + name)
    return path


def registered_projects():
    registry = json.loads(local_path('projects.json').read_text(encoding='utf-8'))
    if (not isinstance(registry, dict) or registry.get('schema_version') != 1
            or not isinstance(registry.get('projects'), list) or not registry['projects']):
        raise ValueError('Invalid project registry')
    slugs = []
    seen = set()
    for slug in registry['projects']:
        if not isinstance(slug, str) or not re.fullmatch(r'[a-z0-9][a-z0-9-]*/[a-zA-Z0-9][a-zA-Z0-9._-]*', slug):
            raise ValueError('Invalid project slug: ' + repr(slug))
        if slug.casefold() in seen:
            raise ValueError('Duplicate project slug: ' + slug)
        seen.add(slug.casefold())
        slugs.append(slug)
    return tuple(slugs)


def public_roots(slugs=None):
    return SHARED_ROOTS + tuple('projects/' + slug + '/web' for slug in
                                (registered_projects() if slugs is None else slugs))


def source_root(name, roots=None):
    relative_path(name)
    for prefix in public_roots() if roots is None else roots:
        if name.startswith(prefix + '/'):
            return prefix
    raise ValueError('Source outside the reviewed runtime roots: ' + name)


def safe_source(name, roots=None):
    source_root(name, roots)
    path = local_path(name)
    if (path.suffix.lower() not in EXTENSIONS or path.name in EXCLUDED
            or path.name.endswith('provenance.json') or name in SOURCE_ONLY):
        raise ValueError('Unsupported public source: ' + name)
    if not path.is_file():
        raise ValueError('Missing public source: ' + name)
    return path


def inventory():
    files = []
    roots = public_roots()
    for prefix in roots:
        directory = local_path(prefix)
        if not directory.is_dir():
            raise ValueError('Missing runtime root: ' + prefix)
        for path in sorted(directory.rglob('*')):
            if path.is_symlink():
                raise ValueError('Symlink in runtime roots: ' + str(path))
            if (path.is_file() and path.suffix.lower() in EXTENSIONS and path.name not in EXCLUDED
                    and not path.name.endswith('provenance.json')):
                name = path.relative_to(ROOT).as_posix()
                if name in SOURCE_ONLY:
                    continue
                safe_source(name, roots)
                files.append(name)
    return {'schema_version': 1, 'files': sorted(files)}


def output_path(name, roots=None):
    prefix = source_root(name, roots)
    if prefix == 'shared/web':
        return 'shared/' + name[len('shared/web/'):]
    if prefix == 'web':
        return name[4:]
    relative = name[len(prefix) + 1:]
    return prefix[:-3] + ('desktop/index.html' if relative == 'index.html' else relative)


def secure_html(data):
    markup = data.decode('utf-8')
    # HTTP-only frame-ancestors is supplied by the reader and _headers instead.
    meta = '<meta http-equiv="Content-Security-Policy" content="' + html.escape(META_CSP, quote=True) + '">'
    return re.sub(r'(<head\b[^>]*>)', lambda m: m[1] + meta, markup, count=1, flags=re.I).encode()


def hosted_notices():
    sections = [
        b'Trojan Simulator | Component credits and third-party notices',
        b'The original player manual and GPL text accompany its visual resources at\n'
        b'/shared/modplug-player/assets/README-original-player.txt and\n'
        b'/shared/modplug-player/assets/LICENSE-repository-GPL-3.0.txt.\n'
        b'The audio decoder notices are under /shared/modplug-player/vendor/ in\n'
        b'LICENSE.chiptune, LICENSE.libopenmpt, LICENSE.bundled-libopenmpt,\n'
        b'LICENSE.miniz and LICENSE.stb_vorbis.',
    ]
    for name in HOSTED_NOTICES:
        path = 'licenses/' + name
        data = local_path(path).read_bytes()
        if not data.strip() or b'\x00' in data:
            raise ValueError('Invalid text notice: ' + path)
        data.decode('utf-8')
        sections.append(path.encode() + b'\n\n' + data)
    return b'\n\n'.join(sections) + b'\n'


def catalog(slugs=None):
    projects = []
    for slug in registered_projects() if slugs is None else slugs:
        project = json.loads(local_path('projects/' + slug + '/project.json').read_text(encoding='utf-8'))
        if not isinstance(project, dict) or not isinstance(project.get('programs'), list):
            raise ValueError('Invalid project metadata: ' + slug)
        prefix = '/projects/' + slug + '/'
        # Sound Recorder is available on every desktop. SubSeven additionally
        # offers a webcam and location lookup through its own client.
        permissions = ['microphone', 'camera', 'geolocation'] if slug == 'subseven/2.2' else ['microphone']
        project.update(id=slug, url=prefix, desktop_url=prefix + 'desktop/',
                       browser_permissions=permissions)
        if 'icon' in project:
            if not isinstance(project['icon'], str) or not re.fullmatch(r'assets/[a-zA-Z0-9_./-]+', project['icon']) or '..' in project['icon'].split('/'):
                raise ValueError('Invalid project icon path')
            project['icon'] = prefix + project['icon']
        for program in project['programs']:
            if (not isinstance(program, dict) or not isinstance(program.get('icon'), str)
                    or not re.fullmatch(r'assets/[a-zA-Z0-9_./-]+', program['icon'])
                    or '..' in program['icon'].split('/')):
                raise ValueError('Invalid program icon path')
            program['icon'] = prefix + program['icon']
        projects.append(project)
    return json.dumps({'schema_version': 1, 'projects': projects}, indent=2).encode() + b'\n'


def expected_files():
    slugs = registered_projects()
    roots = public_roots(slugs)
    spec = json.loads(INVENTORY.read_text())
    if spec.get('schema_version') != 1 or not isinstance(spec.get('files'), list):
        raise ValueError('Invalid runtime inventory')
    files = {}
    for name in spec['files']:
        path = safe_source(name, roots)
        data = path.read_bytes()
        if data.startswith(NATIVE_SIGNATURES):
            raise ValueError('Native executable detected: ' + name)
        if data.startswith(DOCUMENT_ARCHIVE_SIGNATURES):
            raise ValueError('Unexpected document, archive, or database in runtime files: ' + name)
        target = output_path(name, roots)
        if target in files:
            raise ValueError('Duplicate export: ' + target)
        files[target] = secure_html(data) if path.suffix == '.html' else data
    for name in ('catalog.json', 'third-party-notices.txt'):
        if name in files:
            raise ValueError('Duplicate export: ' + name)
    files['catalog.json'] = catalog(slugs)
    for project in json.loads(files['catalog.json'])['projects']:
        if project.get('icon') and project['icon'].lstrip('/') not in files:
            raise ValueError('Project icon is not in the reviewed runtime inventory: ' + project['icon'])
        for program in project['programs']:
            if program['icon'].lstrip('/') not in files:
                raise ValueError('Program icon is not in the reviewed runtime inventory: ' + program['icon'])
        if project['desktop_url'].strip('/') + '/index.html' not in files:
            raise ValueError('Project desktop is not in the reviewed runtime inventory: ' + project['id'])
        route = project['url'].strip('/') + '/index.html'
        if route in files:
            raise ValueError('Duplicate export: ' + route)
        files[route] = files['index.html']
    files['_headers'] = hosting_headers().encode()
    files['third-party-notices.txt'] = hosted_notices()
    return files


def build(check=False, refresh=False):
    if refresh:
        if check:
            raise ValueError('--check cannot refresh the inventory')
        INVENTORY.write_text(json.dumps(inventory(), indent=2) + '\n')
    expected = expected_files()
    manifest = {'schema_version': 1, 'build': json.loads((ROOT / 'build.json').read_text()),
                'files': {name: {'sha256': digest(data), 'bytes': len(data)}
                          for name, data in sorted(expected.items()) if name != '_headers'}}
    manifest_bytes = (json.dumps(manifest, indent=2) + '\n').encode()
    if DIST.is_symlink():
        raise ValueError('Refusing symlink dist directory')
    actual = set()
    if DIST.exists():
        for path in DIST.rglob('*'):
            if path.is_symlink():
                raise ValueError('Refusing symlink in dist')
            if path.is_file():
                actual.add(path.relative_to(DIST).as_posix())
    if check:
        if actual != set(expected) or not MANIFEST.is_file() or MANIFEST.read_bytes() != manifest_bytes:
            raise ValueError('Static export is missing or stale; run python3 tools/build_static.py')
        for name, data in expected.items():
            if (DIST / name).read_bytes() != data:
                raise ValueError('Static export differs: ' + name)
    else:
        DIST.mkdir(exist_ok=True)
        for name in actual - set(expected):
            (DIST / name).unlink()
        for name, data in expected.items():
            path = DIST / name
            path.parent.mkdir(parents=True, exist_ok=True)
            if not path.is_file() or path.read_bytes() != data:
                atomic_write(path, data)
        for path in sorted(DIST.rglob('*'), key=lambda p: len(p.parts), reverse=True):
            if path.is_dir() and not any(path.iterdir()):
                path.rmdir()
        if MANIFEST.is_symlink():
            raise ValueError('Refusing symlink manifest')
        if not MANIFEST.is_file() or MANIFEST.read_bytes() != manifest_bytes:
            atomic_write(MANIFEST, manifest_bytes)
    print(('Verified' if check else 'Built') + f' {len(manifest["files"])} static files ({sum(x["bytes"] for x in manifest["files"].values()):,} bytes).')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify the export without writing files')
    parser.add_argument('--refresh-inventory', action='store_true', help='Explicitly review/include newly added runtime source paths')
    args = parser.parse_args()
    try:
        build(args.check, args.refresh_inventory)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, str(exc) + '\n')
