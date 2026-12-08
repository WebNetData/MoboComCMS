#!/usr/bin/env python3
"""Read a verified publisher payload. Report entries without extracting archive paths."""

import hashlib
import json
import sys
import tarfile


MANIFESTS = ('package.json', 'package-lock.json')
FILE_LIMIT = 100_000
BYTE_LIMIT = 4 * 1024 ** 3
MANIFEST_LIMIT = 16 * 1024 ** 2


def inventory(payload):
    seen = set()
    files = []
    manifests = {}
    total = 0
    with tarfile.open(payload, 'r|gz') as archive:
        for member in archive:
            name = member.name.rstrip('/')
            parts = name.split('/')
            if (not name or '\\' in name or any(part in ('', '.', '..') for part in parts)
                    or name in seen or not (member.isdir() or member.isreg())
                    or member.sparse or any(key.startswith('GNU.sparse') for key in member.pax_headers)):
                raise ValueError('Unsafe release inventory entry')
            seen.add(name)
            if member.size < 0:
                raise ValueError('Invalid release entry size')
            total += member.size
            if len(seen) > FILE_LIMIT or total > BYTE_LIMIT:
                raise ValueError('Release inventory limit exceeded')
            if member.isdir():
                continue
            if name in MANIFESTS and member.size > MANIFEST_LIMIT:
                raise ValueError('Release manifest limit exceeded')
            digest = hashlib.sha256()
            with archive.extractfile(member) as content:
                if name in MANIFESTS:
                    body = content.read()
                    digest.update(body)
                    manifests[name] = json.loads(body)
                else:
                    for chunk in iter(lambda: content.read(1024 ** 2), b''):
                        digest.update(chunk)
            files.append({'path': name, 'bytes': member.size, 'sha256': digest.hexdigest()})
    if set(manifests) != set(MANIFESTS):
        raise ValueError('Required package manifests missing')
    return {'files': sorted(files, key=lambda row: row['path']), 'manifests': manifests}


if __name__ == '__main__':
    try:
        print(json.dumps(inventory(sys.argv[1]), separators=(',', ':')))
    except (IndexError, ValueError, OSError, tarfile.TarError):
        sys.exit('Release payload could not be inventoried')
