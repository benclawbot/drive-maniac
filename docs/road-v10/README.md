# Cascade Cove road study

The user’s references were comparison material only. No pixels from them ship. All captures here come from the existing browser game rendered through WebGL2, not Blender, an image generator or a replacement scene.

## Construction

- Preserve the exported road mesh, its five cross-section vertices per station, the racing surface, GT3, collision envelope and controls. Validate all 1,000 cross-sections against the route before installing the fast station mapping. Nonstandard roads project by elevation. The raised ramp uses its own explicit span of stations rather than the lane beneath it.
- A deterministic, circuit-specific **2048 × 256 RGBA field** stores finite rubber streaks, bank/gradient-aware water retention, resurfacing/seal repairs and paint abrasion. It wraps continuously across the lap line. It is generated off-line and is not rewritten while driving. Dynamic tyres remain free to write new tracks through the existing effects system.
- Dry asphalt is a rough dielectric with two frequencies of the existing scanned aggregate, not car paint. Slim worn warm edge lines sit inside the curbs. The jump retains its central arrow and receives short hazard hashes on its shoulders.
- Rain darkens porous aggregate; cling-wet film persists on inclines, while thicker puddles favor flatter profiles and the low side of a bank. A puddle smooths the aggregate normal and reflects the game’s HDR environment, with a baked circuit probe near the reference bend. There is no screen-space tracing, hardware ray tracing or runtime environment-cube update. A single probe cannot reflect every passing car and tree; we do not simulate full fluid dynamics.
- Snow uses a visibly different surface: lighter powder at the margins and denser blue-gray tyre compaction through turns. Directional scuffs do not become the same two equal-width black lines everywhere.
- Fragments use mipmapped anisotropic sampling and continuous angular derivatives at the lap seam. Shader injection keeps the bridge visibility pass’s geometry/alpha hooks intact.

## Asset provenance and rebuilding

The field is original and derived solely from this project’s Cascade Cove route geometry. To regenerate from the repository root, run `python docs/road-v10/bake-road-fields.py` (NumPy, SciPy, Pillow). It uses a fixed seed. Existing materials use Poly Haven’s CC0 [Asphalt Track](https://polyhaven.com/a/asphalt_track) and [Meadow 2](https://polyhaven.com/a/meadow_2); per-file provenance is in `assets/pbr/manifest.json`. The existing near-corner probe was baked from the game scene itself. No externally sourced photographs or reference screenshots were added.

## Verification

`node --test tests/road-surface-v10.test.js tests/road-wear.test.js`: eight tests cover every production road cross-section, continuous lap seam, height-aware fallback, two-row ramp overlay, shader composition, mip-compatible packed data, observed grade drainage and bank-side water bias, the retained batching/instancing and no extra material draw just for the field.

The matched screenshots use the same simulation tick, car, optics and camera transforms before and after. Improvements are localized: the running track is still the original course rather than the reference game's map. Real device pixel appearance and GPU speed vary. These visual snapshots from software-rendered Chromium are not a 780M frame-rate certification.

### Actual WebGL frames

[Rain, side-by-side](compare-rain.jpg) · [Snow, side-by-side](compare-snow.jpg) · [Rain, full buffer](rain-corner-gameplay.jpg) · [Capture geometry and counters](capture-stats.json). These are isolated material comparisons, not screenshots of the later integrated scenery pass. The rain capture uses a 1920×1080 output viewport with a 1440×810 (75%) render buffer. A repeated 1,435-tick rain rollout feeds the original perspective camera; the snow comparison uses 1,100 ticks at the same state for both versions.
