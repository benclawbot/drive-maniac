# Bloodshot offline-rendering pilot — not a renderer replacement

Source: https://github.com/anomalyco/bloodshot, commit c5612c0df46951f28f5bdbe543177db1345400e1 (MIT). Blood 0.0.23 and Clang 19 executed native offline bakes. Existing game remains Three.js/WebGL2. Original geometry, texture scans, scenery, course, camera, physics and audio are preserved.

- Ocean: native two-cascade TMA FFT loop, real terrain coast/bathymetry raster, vertex displacement, wave slope normals, crest and shoreline foam. The 2.25 MiB raw texture data is loaded before entry; fallback remains analytic. Software GLES matched 960×540 material fixture: 46.65 ms old, 46.71 ms new; not hardware FPS. True spectral atlas coarse Hs 1.151 m and its ±1.1 m peaks before weather weights. Road safe clearance tested.
- Waterfall: original authored geometry and flow augmented by Bloodshot LiquidWeb3D optical thickness/normal raster maps. The final composite preserves the original flow filaments and follows water IOR 1.333. This is not full-scene CFD, and existing impact particles remain.
- Car and terrain: three procedural 512×512 material maps with subtle local roughness/relief modulation over current livery and scan textures. Loaded before gameplay. This does not change shape or fundamentally solve low-polygon silhouettes.
- Tests and picture evidence: actual native solver output, texture checksums and portable source stored in `tools/`; matching controlled preview renders isolate specific materials. Full physical-device rendering performance/handling remains unverified. No native Blood code executes in the game browser.

The purpose is to evaluate offline asset production and visual QA; no claim of a photorealistic whole-game result.
