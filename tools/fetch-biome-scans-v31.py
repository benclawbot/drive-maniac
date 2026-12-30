#!/usr/bin/env python3
"""Verify and regenerate the CC0 Poly Haven textures with the recorded exact source bytes.
Run from the repository root. The final published JPEGs remain version-controlled."""
import hashlib, json, io
from pathlib import Path
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]/'assets'/'pbr'/'ground-v31'
records=json.loads((ROOT/'sources.json').read_text())

def download(record):
    with urlopen(Request(record['original_url'],headers={'User-Agent':'Drive Maniac CC0 texture pipeline'}),timeout=45) as response:
        raw=response.read()
    assert hashlib.md5(raw).hexdigest()==record['original_md5'], record['asset']
    name=record['filename']
    size=512 if name in ('plaster.jpg','roof.jpg') else 1024
    image=Image.open(io.BytesIO(raw)).convert('RGB').resize((size,size),Image.Resampling.LANCZOS)
    out=io.BytesIO()
    image.save(out,format='JPEG',quality=80,optimize=True,subsampling=0)
    data=out.getvalue()
    # Different Pillow/libjpeg releases may encode the same pixels differently;
    # keep the checked-in artifact if a new local encoding has a different hash.
    assert hashlib.sha256(data).hexdigest()==record['derived_sha256'], f'{name}: encoder output differs from published bytes'
    (ROOT/name).write_bytes(data)
    return name

if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name in pool.map(download,records):
            print('Verified',name)
