# Cascade Cove | scenery and dressing

**Target.** The reference is a photographed miniature: smooth silhouettes at racing distance, broken leaf clusters, readable yellow and scarlet crowns, marks only where the surfaces wear, and fine vegetation that holds up under zoom. More objects everywhere would have made both the image and the draw budget worse.

## What was actually changed

- Repainted the meadow as individual blades, clover and small shaded soil pockets, with a separate larger-scale rotated sample. Original stone material uses stratification aligned to height and slope, oxide-coloured interbeds, occasional moss and a damp base. Baked terrain AO and track geometry were preserved.
- Replaced circular, repeating tier-shaped rocks with **seven original irregular fracture-plane meshes** made in Blender. Their original footprints, scale slots, and authored transforms are retained. An off-line check compared all fitted vertices of 418 placed cliff/shore meshes to the exported terrain grid; zero were entirely above it at a 6 cm tolerance.
- Painted a four-spray mipmapped crown atlas, adjusted individual branch coverage, and fixed double-sided card normals so a branch reads as one lit crown rather than a cloud of dark points. The seven original species and their wind/LOD system are unchanged.
- Reused the original terrain-grounded planting locations instead of projecting vegetation onto and over raised roads. Instanced bent grass blades and small flower clusters replace sparse triangles and diamond-shaped blossoms, with plant colour variation in patches and some natural clearings. Spline-relative relief in the kerbs and rubber, real cupped maple leaf silhouettes near the road edge, and proper hollow stacked tyres make a close camera more informative. No collision proxy or driving rule changed here.
- No new network-fetched asset or image from the user's references was used in, or bundled with, the release. The new originals regenerate via `python tools/paint_scenery_v10.py` and `blender -b -t 2 -P tools/blender_crags_v10.py`. Existing licensed source maps and HDRI remain as listed in the repository.

## In-game checks

Fixed camera, sunny Cascade Cove, 5-car field, 960×640 viewport / 720×480 internal raster, 75% scale. Camera xyz (54.6272, 63.7244, 21.0400) for every corner image. These are captures of the live Three.js WebGL renderer, not Blender shots or reference pictures. The isolated scenery comparison holds the rest of V9 constant; it is not the combined final V10 release. Browser: headless Chromium / SwiftShader; no physical phone or Radeon 780M was available here.

1. [V9 corner](corner-before-v9.webp): 621,875 triangles / 135 draws. Main gaps: speckled foliage, uniform fuzzy ground, cone-like rocks. Underpass control: 632,239 / 174.
2. [First material pass](corner-first-crown-test.webp): 607,725 / 136. Rock silhouettes and interleaved turf improved; leaf masses were too dark, the lower-face lighting too uniform, and litter still read like plain confetti. Native 3D; no browser/GLSL errors. Underpass: 618,089 / 175.
3. [Second crown iteration](corner-second-crown-test.webp): 621,645 / 136. Flipped the two-sided lighting back to authored crown normals; warmed pigment and cut maple leaf silhouettes. This showed the light-green crowns could be toned down and geological beds could read more clearly. Both are addressed in the final scenery pass.

Software FPS under simultaneous build/test workloads is not a hardware benchmark. The integrated release has its own acceptance tests; a physical hardware check is still needed for the 60 FPS / 16.67 ms target. Four new geometry/LOD/material checks supplement the existing asset tests.

4. [Final isolated scenery capture](corner-accepted.webp), [same-camera before/after](same-camera-scenery.webp): **609,869 triangles, 136 draws** (V9: 621,875, 135). Original route, cars, camera, sky, sun and fixed 75% render scale unchanged. Accepted: connected but not opaque-looking warm crowns, grass and ochre variation in large patches, distinct angular outcrops with oblique rock seams, physically open tyre stacks, curved curb joints, and less confetti-like debris. This is not a claim that every reference has been matched. Terrain contours and water in this isolated test are inherited; the combined release also has separate road and weather passes.
   
The final capture reported **1.63 FPS / 615.24 ms** for the 6-frame startup EMA in shared software rendering; earlier identical-host captures ranged from 2.76 to 5.49 FPS / 362.12 to 182.29 ms. These startup numbers are reported to avoid implying a measured speed gain, **not** an estimate for an integrated or discrete GPU. Visual totals are repeatable for the fixed view; hardware frame time must be measured separately.

5. Independent combined underpass review identified stretched grass on almost vertical cliff faces. A final isolated candidate used rendered-face derivative normals to constrain grass/moss to true upward slopes, preserving smoothly authored normals for lighting and applying slope-limited lichen from the triplanar stone pigment instead of stretched turf. [Matched V10 first/last terrain pass](cliff-before-after.webp) showed the green streaks removed while the lower racing corridor stayed visible; 604,081 triangles / 116 draws, no WebGL errors. The validated shader was integrated in the release.
