# Driving weather, V10

The goal was a genuinely soaked autumn bend and an obviously winter circuit without changing the track, car mesh or camera. Compare with the **same moving-car frame**, not with an unrelated Blender render or a reference screenshot.

## What changed

- Rain comes from overlapping, world-anchored layers: fine slanted streaks with tapered edges, variable lengths and distance fade. Straight-line travel on wet tyres now flings droplets and forms two low, feathered spray fans; drifting isn't required. The fan roots follow the rear tyres and the road grade, while the vehicle's velocity determines their trails.
- Snow sticks to the exposed upper sides of terrain, rocks, protective tyres, railings, curbs, vegetation and canopy. Less settles on steep faces, the shore or sheltered branches. The loaded curb mesh has inward/downward normals; only its double-sided paint uses the unsigned orientation. Bridge undersides are **not** coated due to that exception.
- Wheel marks are laid by each rear contact on its current track branch, including banked and elevated roads. Snow remains visibly compressed before slowly filling, wet traces vanish faster, and dry asphalt only receives marks when the car actually slips. Teleports, weather switches, resets and jumps never draw a slash across the scene.
- The rain-season foliage shifts to rich fall colors. Winter darkens sheltered branches while exposing snow on the crown, with a cool reflected fill from the ground. The game controls solar colors; this module only adjusts hemisphere fill.
- No SSR, hardware ray tracing, volumetrics, or extra ground/snow overlays. Precipitation is one pre-seeded instanced draw (360 quads on mobile, 690 on desktop); the ten-car fan batch is at most 200 triangles. Contact particles and tracks are fixed-size pools.

## Reproduce

1. `npm ci && npm run build`.
2. `node --test tests/weather-detail.test.js` checks season masking and shader composition, protected materials, inverted kerb normals, mobile instancing, emission under load vs airborne, real wheel writes, weather switches, reset, and the two wheel-anchored spray fans.
3. With Python Playwright and Chromium installed, run `python docs/weather-v10/capture.py --dist dist --out weather-qa rain snow`. Use `--browser /path/to/chromium` for a specific Chromium. The fixtures load the real game, seed the same five cars at a bend, advance ordinary race physics and weather through 100 fixed steps, hide UI, and capture the actual WebGL canvas. No screenshot is generated or replaced by an image model. The optional QA hook is **not** included in a normal play session.
4. Separate full-game mobile/camera/fixed 1080p measurements are in the integrated release QA. Geometry below distinguishes a normal color pass from a frame that also rebuilds shadow maps. Output here is 1152 × 704, 75% render scale, software Chromium. It does **not** validate a physical 780M or handset frame rate.

## Review passes

- Baseline: snow was mainly a white road bordered by bright red kerbs and summer trees. Rain lacked continuous displacement by tyres unless the car was slipping. Both worlds shared a largely unchanged canopy.
- First in-game comparison: cliff tops improved, but red kerbs remained. The mesh normals explained it, not the light. The sheltered winter foliage also retained colored emissive leaves, and water beads alone weren't readable in a wider shot.
- Second pass: corrected signed normal handling on those kerbs only, restrained emissive leaf color, warmed rainfall foliage, and added a thin, speed-dependent sheet at each rear tyre so spray reads from racing distance while staying transparent. No car shape, physics or camera changes were made by the weather system.

## Matched in-game photographs

![Wet bend: recorded V9 and V10](rain-before-after.jpg)

![Snow bend: recorded V9 and V10](snow-before-after.jpg)

All four comparisons had identical player coordinates and camera positions within each weather/view pair, and all loaded in WebGL 3D without console or shader errors. A “color pass” below is a frame without rebuilding shadow maps. The last column counts the same V10 scene in a frame where those shadows were rebuilt.

| Driving view | V9 color: triangles / draws | V10 color: triangles / draws | V10 frame with shadow update |
| --- | ---: | ---: | ---: |
| Rain close | 893,395 / 135 | 887,269 / 135 | 1,281,207 / 205 |
| Rain wide | 700,209 / 126 | 700,221 / 126 | 1,049,631 / 257 |
| Snow close | 850,218 / 136 | 844,174 / 137 | 1,231,340 / 203 |
| Snow wide | 681,193 / 149 | 681,083 / 150 | 1,028,127 / 279 |

The 1M *visible triangle* and 300-draw budgets are met for these four normal views; shadow-refresh frames can submit over 1M total triangles including shadow casters. [Recorded counters and placements](results.json). These controlled captures are not a real-device frame-rate benchmark. The actual reference uses a different layout and hand-authored set dressing; this is a targeted improvement, not an image-identical remake.
