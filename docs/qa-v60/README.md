# Drive Maniac V60 — six visual upgrades

V60 integrates all six user-approved items from V59's audit. It preserves the existing race simulation and V59 AA, car shape/livery, full-screen and audio, course layouts and bridges. The aim is an animated, detailed miniature, not a switch to a different rendering pipeline.

## 1. Seasons throughout the maps
Explicit semantic material roles replace legacy hero-only name checks. Snow collects on upward surfaces of generated terrain, horizon, vegetation, rocks, shoulders and appropriate structures; branch silhouettes are retained. Rain darkens wet leaves without turning all biomes into autumn. Existing procedural and authored assets, texture count and draw calls are preserved. All nine generated circuits and legacy roles checked. [Season shader evidence](season-native.log).

## 2. Car weathering
Eight persistent floats per physical car encode water, snow, dirt, heat, runoff direction and speed. Snow melts and sheds under heat/airflow; runoff is projected onto body normals and responds to speed, direction and slip. Dirt derives from actual surface contact. Render bindings follow real LOD instance order, not vehicle index order; atlas masks and locked supplied liveries retain their original colors. Replay stores compressed weather state per car and restores seek history. No new texture sampler or draw. Six exact native Three car shaders with both weather and local reflections linked. [Combined shader result](car-weather-reflections-native.log).

## 3. Real precipitation
Fixed world-space pools of 690 desktop / 360 mobile particles follow size-dependent terminal rain speed (2.7–8.6 m/s), drag, wind and camera relative motion; snow keeps soft flakes, slower flutter. One instanced draw, at most 22,080/11,520 bytes wet upload per frame; zero dry uploads. Depth occlusion and local road-plane recycling are rendering approximations, not per-triangle collision or CFD. [Actual native shader particle diagnostic](native-precipitation.jpg) and [particle results](native-results.json).

## 4. Retained road water
Independent film and standing-water reservoirs persist after rain; the existing basin atlas controls puddles. Damped expanding rings and eight bounded recent tyre contacts perturb existing road normals, with deck-height guard and derivative filtering. Dry/snow and handling remain unchanged; replay uses a separate water history. [Native material comparison](road-water-native.png) and [result](road-water-native.log).

## 5. Offline hydraulic, wind and thermal geometry erosion
- Seven natural generated circuits re-baked from the actual V59 terrain, 26,109 modified vertices, maximum 2.3 m; urban Neon and Harbour Rush evaluated but their existing impervious/paved geometry is intentionally protected. Custom track geometry is unchanged.
- All 50,000 road/shoulder contact samples exactly matched; 29,338 protected wet/shore vertices unchanged; all road/bridge mesh and instance hashes unchanged. Fixed topology, material UVs and facies retained. All 18 light fields and five water packages re-baked against the actual amended geometry, with content/fingerprint validation. Same world draw submissions; existing slope-dependent instance selection changes triangles slightly.
- The original authored Cascade is treated separately: 428 of 56,160 terrain vertices altered by up to 0.333 m in the safe unoccupied upland pockets. All 55,044 protected terrain vertices stay exact and all 120 unrelated GLTF accessors remain exact. Actual loader verified all 47 meshes, only terrain geometry changed. Conservative guard avoids moving independent rock, road, water, waterfall, railway, tree or meadow placements. Source GLB retained; modified GLB loads under existing weighted task. The effect is deliberately subtle because Cascade's separate AO, water and props are authored. No large simulated erosion runs in-game.
- [Terrain report](terrain-combined.json), [reproducible procedural bake recipe](terrain-recipe.md), [Cascade source verification](cascade-erosion.json), [Cascade diagnostic](cascade-actual-height-diagnostic.jpg), [Alpine actual mesh comparison](alpine-native-compare.jpg) and [Canyon actual mesh comparison](canyon-native-compare.jpg). Images use inspection lighting and are not gameplay screenshots.

## 6. Local scenic reflection
1,035 offline route-position probes from 13,850 real terrain/scenery proxies across all ten circuits (rebaked on final V60 terrain, including Cascade). Six directional color/visibility lobes per car, smoothly interpolated and used in existing physical specular response; sky HDRI remains and response tracks weather. This is low-frequency local reflected coloration, not mirror-sharp cubemaps or ray tracing. No extra sampler/draw/pass. Custom tracks use the existing HDRI fallback. [Material diagnostic](probe-diagnostic.png), [final bake](reflection-final-bake.log).

## Integrated validation and limits
The combined V60 source assembled and linked 86 native Three terrain, seasonal, water and road shader variants (maximum 11 active sampler slots), and six combined car-weather/reflection variants. All 619 JS tests passed on the final build, including exact water/light identities. The complete 10-world contact comparison also passed, and all source and active build files were retained. Cloud Chrome cannot create WebGL contexts, so diagnostic images are explicitly not gameplay captures. Physical phone/PC frame times remain unmeasured. GPU work remains bounded and no new full-screen passes are introduced.

Reproduce from the repository root:
```sh
npm ci
npm run build
npm test
node tools/qa-cascade-erosion-v60.mjs
node tools/qa-terrain-erosion-v60.mjs /absolute/path/to/V59/src/circuit-world.js /tmp/drive-v60-terrain
node tools/season-native-programs-v60.mjs > /tmp/drive-v60-shaders.json
python tools/validate_circuit_gl.py /tmp/drive-v60-shaders.json
python tools/validate_car_weather_gl.py
python tools/validate_road_water_v60_gl.py
node tools/bake-local-reflections.mjs
```
