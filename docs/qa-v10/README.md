# Cascade Cove · V10 visual QA

**Primary defect reproduced.** At the lower crossing, a camera can see either the opaque cliff, or a translucent upper road in front of opaque scenery, instead of the red player car and the lower driving surface. A camera below the upper deck can work; testing only one orbit or reading the deck's fade flag did not catch the failure. V9 reference: `029385111a51ee6b3baa936d1681e4e5ec0fdaac` (Sites source snapshot).

![Matched pre/post game captures at the cliff approach](underpass-first.jpg)

## What changed in the image

1. A local camera-to-road cutaway reveals the **actual** lower asphalt, edges and car. At an extreme near-horizontal angle a cut section of rock is visible around the opening. This is a deliberate visibility tradeoff; the world itself is not physically removed.
2. The old road was close to a uniform polished strip in many views, with very bright repeating curbs. The new asphalt uses spatially varying rubber, restrained aggregate, narrow edge paint and wetter/drier patches. Look at surface response in both wide and near views, not just the saturation of a still.
3. Weather used to change the road while leaving summer-colored surroundings. Snow needs to accumulate on verge, branches and barriers; wet roads need a varied reflected sky, not a uniform gloss. Layered planting, seasonal ground cover and rock relief support the miniature look. The supplied photos remain **private artistic targets**, not gameplay captures or a claim of a 1:1 match.

## Reproduce

Build the runtime (`npm ci && npm run build`). Install Python `playwright` and `Pillow`, then `playwright install chromium`, or pass `--chromium /path/to/chromium`. From the project root:

```sh
# Actual game rendering, matched fixed poses, pixel oracle, honest GPU-fenced static-render timings.
python tools/qa-v10-reference.py --dist dist --out /tmp/dm-v10 --settled-sweep
# Run separately on a suitable physical target for actual game frame intervals / frame-time distribution.
python tools/qa-v10-reference.py --dist dist --out /tmp/dm-native --hardware --cases desktop-1080 --frames 120
```

The harness owns a loopback server and browser. `--settled-sweep` uses a local test-only pose setter and advances the real cutaway to its settled state before capture, without changing simulation rules, lighting, shaders, camera mathematics or the renderer. The FPS label is hidden on these photo fixtures because time is deliberately stepped; these captures are not timing evidence. It does not modify the source or publish anything. Run the same sweep against a built V9 archive to reproduce the comparison. V9 lacks URL-driven camera poses, so the separate ordinary-frame mode there needs `--baseline-shim`. Composer layouts are fixed; GPU and shadow configuration are recorded, not assumed.

**Oracle.** At the exact same camera and car pose, render white/black unlit IDs through the *actual depth and material compositing*, then render in isolation. Report the fraction of available pixel contrast that survives occlusion. Three rows of small diagnostic markers lie 12 cm above the road from 4 m behind to 8 m ahead, sampling left, center and right; points obscured by the physical GT3 body may legitimately regress. No markers or replacement materials appear in the screenshots. This tests the sampled poses, not every frame or every possible camera angle. Geometry and draw totals are for the normal scene before diagnostics.

**Remaining priorities.** Improve wide-area grass silhouette and distant tree variety, refine steep rock texture scale and edge softness at extreme cutaway angles, and measure sustained play on a real 780M/Android GPU. A software GPU or a pretty static frame cannot validate the 60 FPS hardware target.

## Measured results

The tests below are point samples, not a claim that every camera angle has been validated. Percentage is retained foreground/road-probe contrast, as defined above.

| Fixture | Car: V9 → V10 | Lane probes: V9 → V10 | V10 triangles | V10 draws |
|---|---:|---:|---:|---:|
| under-cliff | 0.0% → 100.0% | 0.0% → 98.6% | 604,081 | 116 |
| under-pier | 0.0% → 99.9% | 0.0% → 97.7% | 592,854 | 203 |
| under-steep | 70.4% → 99.9% | 57.1% → 96.9% | 514,553 | 127 |
| under-portrait | 47.6% → 99.9% | 65.3% → 98.9% | 533,617 | 116 |
| under-landscape | 100.0% → 100.0% | 98.1% → 98.1% | 560,637 | 93 |
| upper-control | 99.9% → 99.9% | 88.7% → 88.6% | 564,465 | 144 |

On the upper control and after leaving the crossing, the cutaway returned to zero. No JavaScript exceptions or WebGL shader errors were recorded in these captures. The apparent culvert edges in very low side shots are an artistic compromise, not a change to the road physics.

The stationary wet five-car starting-grid fixture used **976,388 triangles and 149 calls** at 1920×1080 output and 1440×810 internal resolution (old build: 986,986 and 136). Sunset/wet/snow are not interchangeable workloads: at the waterfall bend, dry used 620,737 triangles and 118 calls; wet/snow used 622,117 and 119.

On the cloud's **software-only ANGLE/SwiftShader**, five hardware-fence-completed V10 static draws at 1440×810 took 3.60–6.21 s each (median 5.85 s; V9 median 5.97 s across three draws). The two software runs shared a host and these samples are **not physical iGPU FPS**. Buffered browser callbacks can also race ahead of the GPU, so a short burst of 16.7 ms callback intervals is not proof of 60 FPS. **The 60 FPS/780M target remains unverified.**

![Two real game cameras before and after](bridge-comparison.jpg)

![Three weather conditions, same engine, track and camera](surface-comparison.jpg)

[Per-case dimensions, device, frame samples and oracle results](measured.json). These are matched gameplay-engine photographic poses, not Blender renders, device captures or replays of the user's private screenshot. After these paired renders, a final derivative-based cliff-shader refinement was independently rechecked at the primary occlusion pose (604,081 triangles / 116 calls), with no change in branch or road handling; see [the cliff comparison](../scenery-v10/cliff-before-after.webp).
