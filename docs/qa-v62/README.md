# V62 architecture finish
The Neon Midnight screenshot exposed very stretched plaster UVs, untextured concrete/metal trim and bright solid window colors. The scene already included CC0 scanned plaster, brick, pavers and metal; V62 reuses those same texture objects with meter-scale projection, a deterministic per-instance material mix, panel seams, mineral/grime staining, derivative normal relief and roughness. All four window roles now have dark reveals, mullions/transoms, glazing gradients and varying interior blinds; only illuminated windows receive night emission. Generated houses and warehouses use the same surface layer. Existing landscaping, track, cars, lighting and physics are not changed.

Sources: `assets/pbr/ground-v31/sources.json` and `assets/pbr/detail-v32/sources.json` record the original CC0 Poly Haven assets and byte provenance. No new texture downloads, geometry or passes. The shader uses two existing scan textures per wall/trim draw, with a maximum six active samplers in the actual expanded architecture variants.

Validation:
- 629/629 tests passed, including four new material/scene tests.
- All 24 unique expanded Three.js architecture programs from actual circuit scenes compiled and linked with Mesa GLES 3.2. Max six active samplers.
- Exact baseline geometry, draw counts, instanced matrices and instance colors in 18 generated circuit/profile combinations (nine circuits, desktop and mobile).
- Native matched front-elevation material fixture from the actual Neon tower and 13 window instances. It uses the shipped material functions and real scans with isolated lighting, not an actual driving screenshot; 21.97% of pixels changed. Physical GPU FPS remains unmeasured.

![Matched actual building material fixture](neon-facade-native.png)
