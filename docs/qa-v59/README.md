# V59 antialiasing and visual audit

## What was wrong
V58 enabled WebGL canvas MSAA, and used two samples on mobile and four on desktop in both the HDR post-processing and tilt-shift targets. That did not eliminate adaptive undersampling, especially on high-DPR phones or at very low scene resolution. The final car-only local unsharp filter could also make undersampled detail look harsh. Texture mipmaps, trilinear filtering, anisotropy and foliage alpha-to-coverage were already implemented.

## Implemented
- Request four samples in both scene and tilt-shift render targets, intersecting the actual GPU's supported RGBA16F and depth-24 sample counts instead of relying on generic MAX_SAMPLES. The Auto governor drops bloom, then on slow mobile frames reduces the sample count before reducing scene resolution. When a device has no common suitable multisample count, use the bounded directional spatial AA fallback in the existing composite. Reallocation occurs offscreen; no canvas resize/flicker introduced. One recovery attempt per graphics selection avoids repeated buffer reallocations.
- Mobile Auto retains its original startup workload, raises the healthy-device ceiling to 91% native or 1.65 MP (formerly 84%/1.35 MP), and modestly raises the normal lower bound. Sustained slow mobile frames can still use the previous 0.85 CSS lower bound. Explicit Performance and fixed benchmark budgets are retained. Ultra keeps its prior density cap.
- Replace the previous clamped unsharp reconstruction with bounded bicubic reconstruction only in protected vehicle regions when upscaling. Native-resolution multisampled frames remain unfiltered. Tested and rejected the initially proposed always-on FXAA-style pass because it increased edge error and blurred the actual supplied livery fixture. This is not simply more blur; no new full-screen pass or new sampler.
- All 593 JS tests passed. Real Mesa GLES checked the supported HDR/depth sample format, complete 4x framebuffer, analytic and baked grade shaders, and native finish-shader fixture. At the respective mobile Auto ceilings, reference-edge error on the matched diagonal/livery fixture falls 13.18%. Same-scale results are comparable, not a claimed dramatic resolution increase. Cloud Chrome reports disabled WebGL, so the updated 3D game is not visually verified there; physical phone FPS and clarity require actual-device testing.

[Native shader fixture (not gameplay)](aa-native-fixture.jpg) · [MSAA format test](msaa-native-test.log) · [Shader edge metrics](aa-native-test.log).

## Next visual enhancements, in order (audit only)
Rally World V115/V116 are useful reusable precedents, not drop-in replacements. Keep Drive Maniac's bright miniature identity and the existing performance budget.

1. **Seasonal consistency.** `weather-detail.js` uses legacy hero-material name checks. `circuit-world.js` generated terrain and new far botanical materials do not share all those names; distant horizon terrain reuses terrain material, distant foliage separate. Tag material semantics for terrain, bark, canopy, rock and ground cover. Respect biome and existing alpine frost, darken rather than orange-tint wet leaves. No added draw/texture.
2. **Dynamic car snow/wetness.** `car-finish.js` currently changes material roughness and procedural lower-body flecks, not retained per-vehicle snow/surface water. Reuse bounded weather/speed/heat accumulation, actual car-local normal/part masks, livery-safe runoff; no added sampler or draw.
3. **Physically moving precipitation.** `weather-detail.js` has analytic wrapping rain positions and fixed streak direction, not actual diameter-dependent drag/wind/relative camera motion. Reuse V116 pooling, same 360/690 drop budget and existing instanced draw. Preserve snow and weather overlays; ~22KB upload cap.
4. **Puddle memory and impacts.** `road-surface.js` makes wet film/puddles appear with the instant weather mode. Preserve existing basin atlas, decay standing water, model expanding impact rings and nearby wheel wakes using existing material channels; no extra render pass.
5. **Real terrain relief.** `circuit-world.js` uses analytic ridges/terraces and existing V37 material relief. Bake hydraulic/wind/thermal geometry on each generated circuit, with road/bridge/lake guards and re-seat scenery; regenerate matching light/water bake fingerprints. No runtime erosion.
6. **Local reflection probes.** `main.js` uses a single Cascade corner probe and weather HDRIs. Offline per-region probes for tunnels, docks or shaded forest improve car paint locality; no real-time cube refresh or SSR.

Already present and worth preserving: scanned PBR wear, mipmaps/aniso, shadows/AO and light fields, height fog, foliage coverage/LOD/wind, spectral water/shore foam, wheel spray, baked grades and trackside lamps. Prioritize seasonal masks and dynamic surface/weather upgrades before terrain/probes.

## Reproduce
```sh
npm ci
npm test
npm run build
git show fe2c0ef814eaaebd80384f19cf81d3ad09a9f926:src/post-fx.js > /tmp/drive-v58-post-fx.js
python tools/validate_antialias_v59_gl.py /tmp/drive-v58-post-fx.js
python tools/validate_msaa_v59_gl.py
python tools/validate_color_grade_v37_gl.py /tmp/drive-v58-post-fx.js
```
