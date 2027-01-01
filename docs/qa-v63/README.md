# V63 — correctly scaled PBR and new architectural kits
Neon Midnight now has four architectural styles with real beveled shells, distinct street-level masonry podiums, fitted storeys (target 2.65m), raised/recessed pane geometry, sash frames and actual glass shading, tiered roofs/setbacks, balcony decks and rails, parapets and mechanical rooftop fittings. Distant windows retain a simpler geometric LOD. Per-style actual scanned brick, block masonry, painted plaster and metal are applied at designed real-world repeat sizes, with consistent albedo, GL normal and AO/roughness/metalness sampling. Six authentic matching map derivatives for plaster, roof and paving were added from Poly Haven CC0 with URL and hashes in `assets/pbr/ground-v31/architecture-pbr-v63-sources.json`. Existing licensed brick, wood, stone and metal scans are reused. World-projected landmark textures now sample albedo and normal/ARM at the same UV, replacing a mismatch and uniform arbitrary repeat.

The race infrastructure also uses packed PBR at 0.84–2.2m repeats on enamel kerbs, bridges, metal spans, timber sleepers and barrier rubber. See `assets/pbr/race-finish-v63/sources.json`. Previously correct scanned asphalt, terrain relief and car PBR are retained. Specialized transparent, emissive and weather materials are not replaced by inappropriate opaque textures.

- 632 existing tests and 5 new focused architecture tests passed (637 total). Three infrastructure and five architecture tests cover paired scans, physical repeat values, actual scene styles and LOD, source hashes and geometry.
- 222 actual expanded Three.js combined material variants compiled/linked in native Mesa GLES, maximum 8 active samplers. No added full-screen pass.
- Neon world-only visibility fixture peaks at 550,480 triangles and 105 draws (V60/V62 baseline 485,350 and 88), below the existing 700k/135 test gates. Geometry clearance unchanged at 0.534m. Added detail is concentrated near the road; larger floors reduce redundant dense window rows. Existing bridge/road/camera/collision and race tests remain green.
- Complete architectural groups are cut away smoothly only when the actual obstruction sections block the sightline, including windows, roof and trim; 192 tower families and 104 obstructed views verified in the earlier V63 focused test, with final full suite pass. 
- Re-baked 2 Neon light fields and 119 local scenic reflection probes. Other route fields retained. Added roughly 0.48MB matched building maps plus 1.45MB total packed race infrastructure maps; the selected course loads the required subsets.
- Matched native 3D diagnostic uses actual V62/V63 city instance geometry at the same camera with actual scan maps and fixed diagnostic lighting. It is not a gameplay screenshot and not a measured PC FPS claim. The 3D geometry comparison changed 52.39% of fixture pixels.
- Hardware integrated graphics and live motion quality still require physical testing.

![Actual matched city geometry, native diagnostic](urban-native-comparison.jpg)

![Race infrastructure material coupon, native diagnostic](race-pbr-diagnostic.png)

Reproduce with `npm test`; `node tools/architecture-programs-v63.mjs > programs.json && python tools/validate_circuit_gl.py programs.json`. For matched geometry, obtain the V62 baseline `src/circuit-world.js` beside the source modules and pass its file URL to `tools/urban-v63-fixture.mjs`, then run `tools/urban-v63-native.py` on the produced JSON.
