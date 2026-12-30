# Drive Maniac V31 — Living miniature worlds

User feedback from actual Android gameplay: the Golden Harvest roadside was nearly empty at the first turn and a Neon high-rise obscured the entire racing view. V31 keeps the ten circuits, car models, physics, track surfaces, championship and replay from V30. It addresses both environmental composition and camera obstruction.

## Distinct environments, measured along the route

* The detail planner works outward from the driving route in sections, on both sides, rather than scattering a fixed count across a whole map. Reserved footprints protect motion paths, buildings, water, the running road and every bridge branch.
* New crafted roadside locations (17–22 per built-in generated world) are composed with individually colored houses, shop fronts, terraces, cobbled courtyards, markets, trellises, temple shelters, docks and machinery. Vegetation is clustered around them, not placed through them.
* Vineyard parcels contain terrain-seated long crop rows and field beds extending into the midground, stone edges and tractors. Alpine snow terraces, canyon rocks and desert scrub, rainforest layers, Zen garden patches, autumn groves, island verge palms and urban planters all have their own patterns.
* New camera-aware instancing groups high/low detail and culls unneeded scenery. Existing detailed botanical GLBs remain available at gameplay distances. Distant forests and city districts are real geometry, not a blurred photo.
* Routed, terrain-seated activity bays introduce farm vehicles, hikers, rail carts, forklifts, service traffic, waterwheels, flowing streams, fish, boats, waving flags, drifting leaves, petals and gulls where appropriate. Motion is not on the racing line.

## Surface and background

Ten verified CC0 material maps from Poly Haven are packaged in `assets/pbr/ground-v31`. Only the chosen biome's pair of ground scans and shared building maps are loaded. A texture is reused where selected twice. The shader preserves natural scan variation and the colorful palette with locally layered facies, erosion details and filtered agricultural furrows. Existing road and car material assets are unchanged. See [source and license records](../licenses/polyhaven-biome-scans-v31.md).

The interior terrain's exact perimeter mesh is joined to continuous wider 3D landscape with weather-appropriate distant relief, woodland colonies, city skyline or ocean where applicable. The HDRI remains available for illumination/reflection; it is no longer displayed as a close photographic billboard on generated courses. Clouds, sky, sun and night stars use an angular weather shader which respects camera orientation. Coast and dock water continue beyond the inner map.

## Camera visibility

Low buildings and urban storefronts remain close to the route. Taller towers vary in height, color, texture, glazing, facade trims and crown shapes. Tall geometry is set farther from the road. An independent scenery-only visibility mask samples the actual camera-to-car/road sightline and smoothly reveals the obscured parts of buildings. Tower families include glass, trim and roofs, avoiding detached floating windows; a camera already inside a tower is cleared immediately. Road, kerbs, terrain, cars and elevated bridge cutaway are protected. Restores scenery when unobstructed and does not change physics.

## QA

The original V30 user screenshot was reproduced with the same full route, an approximate portrait chase pose and actual 4.8-second simulated race. The native depth-tested software geometry diagnostic (not full PBR gameplay) measures visible scenery pixels separately from road, terrain, water and sky. It audits a full-lap camera sweep, compares scene draw submissions and tests actual authored assets. It does not establish perceptual quality or hardware FPS. Native expanded GLSL linking tests cover composed scenery masks, bridge cutaways, sky, terrain and headlights; the game cannot be certified on mobile without the player's device.

The source remains a noncommercial hobby game with the previous authorized hosted soundtrack; music distribution policy is unchanged.

Final diagnostic: 478 matched actual-geometry camera views. At the 4.8-second Golden Harvest portrait pose, visible non-road scenery coverage rises from 9.19% to 37.93%; upper-half coverage rises from 3.14% to 25.38%. Median Golden Harvest coverage increases from 7.5% to 43.4%. The prior 206 m sparse-run metric disappears. All nine scenic-placement audits sampled zero vertices piercing the active lanes; the Neon camera diagnostic reproduces an obstructed original view and reveals the cars and roadway in the revised scene. Worst p95 modeled color-scene submissions are approximately 611,000 triangles and 214 draws, before shadows/post effects. These are native software geometry diagnostics and not physical GPU frame-time measurements.
