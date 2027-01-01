# V64 Runtime rendering proof (V63 base Site commit 92c8057d)

## What changed
- `src/static-scenery-culling.js`: static, opaque instanced procedural scenery is conservatively compacted before Three creates its real render list. The complete original transforms, colors, bounds and material/geometry objects remain in memory. A 16m spatial grid culls bounds by the current camera; partially intersecting cells receive an individual instance AABB check. Bounds have a 2.5cm safety margin. Membership keeps the original instance order. GPU updates use merged dirty ranges only, with no update on unchanged membership.
- `src/circuit-world.js`: attaches the scene render hook after complete world generation/baked lighting. The hook runs after Three's scene and camera matrix updates. Native shadow passes receive a union of the current view and every eligible active shadow camera frustum; when shadow maps are retained, their contents are unchanged and off-camera instances do not have to be sent. Unknown array cameras, point/cascaded shadow cameras and moved static groups fail open. Existing terrain, road geometry, player, AI, scene texture/shader settings, material detail, weather and physics are untouched. Nothing is distance-hidden; no visibility refresh timer or LOD cutoff was introduced.
- `src/headlights.js`: night spot-light slots are reserved for the roster, not the temporarily visible cars. A respawn or adaptive lighting economy can park unused slots with exactly zero radiance, without invalidating Three's spot-count shader program specialization. Every real active beam and paired road fan retains V63 values. No shadow maps are introduced. The frame updater should pass the complete roster size as its optional second argument, so intentional roster changes can shrink/grow the reservation. The QA getter should count only visible positive-intensity slots. Holding warmed reserved slots trades some additional zero-radiance shader loop work for avoiding costly scene-wide runtime shader specializations; explicit Performance/Low setup still starts with the lower slot count.

## Actual world geometry: desktop/mobile Neon
Shipped GLB botanical and crag geometries and the real procedural world/LOD logic; representative 400 actual-route follow/orbit/zoom camera settings in each profile, no main scene shadows in these counts. No car, sky/horizon, track dressing, postprocess or effects included in the numbers.

| Profile | V63 submitted world triangles | V64 submitted world triangles | V63 draws | V64 draws |
|---|---:|---:|---:|---:|
| Desktop | 473,557 | 120,475 | 81.98 | 65.43 |
| Mobile | 386,645 | 88,947 | 74.72 | 48.78 |

Node CPU compaction median / P95: desktop 0.150 / 0.295ms; mobile 0.109 / 0.238ms. These are cloud CPU measurements, not phone/PC frame time. World geometry profiles for the eight other authored circuits in `audit/all-world-profiles.txt`; all show lower submitted geometry at matching poses. Custom worlds share the same conservative implementation. Cascade's separately authored original GLB island is not affected by this specific architecture culler.

## Proof
- `tests/static-scenery-culling.test.js`: 240 real Neon camera cuts, 7,228,920 transformed original AABB checks (actual active native shadow camera included on every fourth cut), every selected transform and color exactly identical, idle camera never reuploads, explicit fail-open conditions and eligibility tested. 3/3 pass. Existing architecture, district occlusion, and procedural world tests 17/17 pass.
- `audit/native-export.mjs` + `audit/native-compare.py`: actual full 45 Neon architecture/landmark batches on native GLES3.2 Mesa llvmpipe software GPU, six real 960×540 camera views and two corresponding sun shadow views. All 4,147,200 RGBA pixels identical. Most occupied camera fixture: 144,843 non-background pixels from actual detailed architecture, 325,414→45,134 sent triangles. Native geometry-shading median of view medians, camera only: 11.40→5.31ms, all eight: 10.90→6.83ms. Native renderer uses a fixed diagnostic shader and pre-uploaded instance buffers to isolate rasterization/vertex cost; this does not measure the full game or physical device FPS. Report and image in `audit/native-data`. Native test deliberately omits unrelated scene geometry and complex PBR; unchanged original production shader/material references plus transform/color equality are verified separately.
- `tests/headlights.test.js`: 11/11 pass, 150 actual Three WebGLLights registry transitions (including adaptive economy), unchanged state version/spot topology across respawn, exact active positions/aim/intensity/angle, zero spare radiance, zero spot shadow maps, no changed road beam logic.
- `audit/headlight-slots-native.py`: actual Three r188 spot attenuation GLSL and actual generated renderer light uniforms, six receiver raster tests (10→8→4→2→0→10 active spots vs fixed 10 reserved spots), 3,110,400 identical RGBA pixels, no GL errors. Diagnostic diffuse/specular surface, not full PBR scene.
- Chrome executable wrapper exists but browser binary is missing in this environment. No physical device performance or freeze reproduction claimed. All implemented changes remove verified unnecessary work and reduce verified mid-race program-count changes rather than pretending the user's device has been tested.

## Reproduction
From source checkout with installed dependencies and original assets:
```sh
node --test tests/static-scenery-culling.test.js tests/headlights.test.js
node audit/profile.mjs neon desktop
node audit/candidate-profile.mjs neon desktop
node audit/profile.mjs neon mobile
node audit/candidate-profile.mjs neon mobile
node audit/native-export.mjs audit/native-data
python audit/native-compare.py audit/native-data
python audit/headlight-slots-native.py
```
`profile.mjs` uses the same original instance counts (scene hook not called), `candidate-profile.mjs` invokes the exact production culler before the matching visibility workload. Native shader diagnostics require Python NumPy/Pillow and EGL/GLES; no GPU-specific extension or extra runtime asset was added.
