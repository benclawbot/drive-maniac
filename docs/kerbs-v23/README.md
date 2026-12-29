# V23 — rounded enamel racing kerbs

The old curb was one narrow four-point flat profile; alternating painted faces had no raised end caps or actual seams. V23 hides that original GLB curb and redundant ramp strips without editing the source asset. Using the actual route, every colored block is a closed indexed mesh with smoothly curved shoulders, a raised crown (up to 0.219 m above the banked surface), end bevels and real 18 mm molded expansion joints. Red and ivory preserve the original linear-color material values; nonmetal dielectric clearcoat (0.92), roughness (0.34) and wet/snow response now model polished enamel. The two colors share materials, no new textures or post-process passes. Road width, exact lateral curb envelopes, ramp footprint and gap, bank, camera and collision/deflection dynamics are unchanged. Arc metres retain branch-aware elevated-road cutaways and the V22 atmospheric shader.

## Geometry and performance budget

542 blocks. Old original GLB 12,000 triangles, of which 10,572 remain after the existing stunt cut. Old ramp/landing kerb strips add 1,200 = 11,772 maximum. Old curbs use 2 regular plus up to 4 ramp draws. New maximum all-near mesh geometry 78,936 triangles; all-far 31,318 (60% less). Eight static spatial sectors share two materials. The far level keeps all exact phase, stripe boundaries, end bevels, ramp elevations and extents; only distant intermediate tessellation is simplified. Curve midpoints are retained when chord deviation exceeds 35 mm. Three's frustum/LOD selection chooses near/far without per-frame mesh reconstruction; distance hysteresis avoids frequent switches. High level retains the full geometry near the car. Clearcoat adds local kerb shading, not a whole-scene render pass.

Measured CPU geometric submission estimate (not FPS): 117 real route camera poses per preset in `tools/measure-kerbs-v23.mjs`. Desktop 22 m median 41,582 tris/11 draws, p95 57,390/16; portrait 38 m median 33,504/8, p95 49,984/16; overview 31,318/16. New portrait median adds roughly 21.7–22.9k kerb triangles over original. For scale, the older V10 five-car wet scene logged 976,388 total triangles and 149 draws: holding everything else constant a hypothetical p95 extrapolation could be about 1.02 M, **not** a measured V23 total. No physical GPU/frame timing was available; retest actual device FPS and end-cutaway. See `budget.json` for exact counts.

## Tests and native proof

188 automated tests; 39 fully expanded Three shader variants compiled/linked in native Mesa GLES3.2, including physical clearcoat, seasonal response, atmosphere and section guard. Actual old GLB vs actual new runtime geometry and production-selected LODs in controlled simplified lighting: close station 325 16.94% of frame pixels changed by >4 levels, follow view 7.85%; native GL errors zero. These are diagnostic images, **not** full gameplay screenshots or physical FPS measurements.

```sh
npm ci
npm test
npm run build
EGL_PLATFORM=surfaceless python tools/validate_visibility_gl.py
node tools/measure-kerbs-v23.mjs
python tools/preview_kerbs_v23.py
KERB_WIDE=1 VIS_OUTPUT=/tmp/kerb-wide python tools/preview_kerbs_v23.py
```
