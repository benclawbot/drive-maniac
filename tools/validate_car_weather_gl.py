#!/usr/bin/env python3
"""Compile and link exact Three shader variants using native GLES3."""
from pathlib import Path
import subprocess,json
root=Path(__file__).resolve().parents[1]
exec((root/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
for p in json.loads(subprocess.check_output(['node','tools/car-weather-three-programs.mjs'],cwd=root,text=True)):
    h=program(p['vertex'],p['fragment'])
    print('LINKED:',p['name'])
    G.glDeleteProgram(h)
