# Drive Maniac V65 → V66 road and biome identity

Source-only isolated candidate. Main exact baseline commit 2fbedc81c2485927da67016153b7ca97626d30ff. No production edits or publication.

## Audit
V65 already implements true 2K scanned asphalt albedo/normal/roughness, branch-aware 5-point road cross sections and angular derivative seam protection, world-space 64m wear atlas, old rubber, tar/patch variation, terrain-backed wet puddles and wheel wakes, mixed surface sectors, rounded enamel kerbs and 3-channel shared race finish scan packs (aggregate, metal, wood). V63 architecture has scanned normal/ARM material, metric projection, stable per-instance seed, varied city facades; V31 has continuous actual outer topography, forest/urban horizon, exact terrain seam, seeded guarded props and CC0 authored roadside scanned bench/crate/barrel. Existing topography/prop placement logic is deliberately retained and not duplicated.
 
## Delivered
- Wheel-polished asphalt at ±0.75m relative to the existing variable racing line. Moderated dry roughness toward .59, eased high-frequency normal up to 19%, slight surface burnishing, chipped edge paint driven by existing scanned grit/packed material and derivative-filtered to avoid shimmer. Same road, same shader, no extra texture lookup or sampler. Snow-covered road and fully dirt segments are explicitly excluded from the new polish/paint effect, including existing rain and water reservoir/wake behavior.
- One BiomeDef data source for nine generated world themes, near/far/horizon land palettes and height-field profiles, distant forest palette, licensed existing small prop set, regional tree target. Original measured/authored data unchanged; new subtle coordinated region-specific chalet wall/shutter/wood trim colors use the same single RNG draw as before so all locations and shapes remain exactly the same. All source-authored/existing CC0 scans retained.
- Custom circuits inherit the selected biome through the existing catalog/world path and receive the same consistent facade identity, no saved-route or physics changes.
- Trim atlas strategy: keep existing packed 512² scan material trio and already-batched kerb/road trims; a 2048×1024 replacement atlas would raise texture memory and introduces mip bleeding unless each rect is padded/gradded or texture arrays are used. No duplicative atlas, no speculative extra model/draws. Future texture-array/batch upgrade should be driven by measured bind/draw cost; no claim a new atlas shipped.

## Evidence
- Existing road tests 16/16; existing architecture/world/horizon tests 31/31; new biome+road tests 3/3.
- 18 full Three actual expanded road shaders (dry, wet, snow, night, handheld/desktop, mixed grade-separated road with cutaway/dirt/paired headlight hook) linked on native GLES and passed no error.
- Cross-version paired source generation with 9 generated catalog routes and 3 representative editor routes (Alpine, Vineyard, Island) exact JSON route metadata, road/terrain/scenery/horizon position/normal/UV/index/instance matrices; identical object counts, triangles and draws. Only selected facade pigments changed. Fixture uses no real high-detail botanical GLB to limit resources; separate existing world tests actually loaded those authored models. No physical-PC FPS claim.
- Actual browser screenshot evidence uses Chromium 131 + SwiftShader software renderer, 960×540 fixed QA chase camera. Source bundle and real loaded assets. No integrated GPU fps inference.

## Integration
Apply the source diff; include biome-def.js in build.mjs's module copy list (bundle automatically resolves imports). No additional assets or dependency. circuit-horizon.js only changes imports/constant location; merge alongside lighting shader changes. 

Actual matched browser proof accepted: Cascade Cove 159 draws / 646,632 tris before and after, Golden Harvest 138 draws / 402,427 tris before and after. Exact fixed camera coordinates and target; no JS or WebGL error. Golden Harvest shows the new road-polish variation at asphalt/dirt transition and the fully dirt crop has no pixel difference >2/255; adjacent asphalt crop changes ~16.8% of pixels above 2/255. The effect is subtle by design, not artificial painted tyre bands. Screenshot HUD frame rate is not a benchmark (six fixed-camera software frames). No physical Iris Xe GPU claim.
Separate actual generated vineyard chalet geometry + existing scanned PBR fixture at fixed diagnostic light, not gameplay: 1,464 triangles both, subtle region-specific finishes visible. No new low-detail models.
