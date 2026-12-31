# Drive Maniac offline terrain geomorphology

Actual V59 generated terrain was exported from every procedural built-in circuit, including existing road-envelope and ridge-softening passes. The 133 × 133 source grid is the same mesh used by the running Three.js game. Seven natural biomes carry climate-conditioned signed height residuals from 38 hydraulic, 30 directional wind transport and 28 over-repose thermal/talus iterations. Urban Neon and industrial Docks are intentionally impervious. Their original paved geometry remains exact rather than pretending the paved surface is erodible.

All tracks keep the existing indexed geometry, UVs, vertex color, facies, route, crossings, stunts and actual road/bridge support mesh. The guard covers **all** branches, a full terrain-grid diagonal, watershore, modeled structural footprints and horizon perimeter. Procedural scenery receives the same final ground sampler as before; slopes/vegetation eligibility can naturally vary modestly. 26,109 actual terrain vertices changed, up to 2.3 m (Canyon). No runtime erosion simulation, GPU sampler, new pass or ground topology. A selected terrain field is decoded once and guarded by exact Float32 position fingerprints; old light fields rejected with a new terrain-aware key. Both release profiles' light fields and all five bathymetry packages were regenerated on the actual terrain. Water depth and geometry fingerprints are checked in the production loader.

Cascade is an independently authored Blender terrain, with directly aligned hero-course-ao.glb, hero-props-grounded.glb, hero-ocean-depth.glb, hero-water.glb and scene/route metadata. It is **not** derived from the procedural 133-grid. Geometry is deliberately retained; safely eroding it would require an integrated Blender prop/terrain/AO/coast/water rebake. Custom layouts are similarly excluded to preserve saved author intent.

## Regenerate
Use a clean V59 checkout (or the recorded previous implementation with the exact source geometry); preserve production dependencies and assets. Run from checkout root:

    mkdir -p bake
    node tools/export-terrain-v60.mjs
    g++ -O3 -std=c++17 tools/bake-terrain-erosion-v60.cpp -o bake/erosion
    python tools/bake-terrain-erosion-v60.py
    # Applies isolated source/lighting hooks to an unmodified V59 checkout:
    python tools/integrate-terrain-erosion-v60.py
    node tools/bake-circuit-light-fields-v37.mjs
    node tools/bake-circuit-water-v37.mjs
    # A second read-only V59 checkout with dependencies provides reference terrain.
    node tools/qa-terrain-erosion-v60.mjs /absolute/path/to/V59/src/circuit-world.js
    node --test tests/circuit-baked-light-v37.test.js tests/circuit-water-offline-v37.test.js tests/circuit-topology-v30.test.js
    python tools/terrain-erosion-native-v60.py

The final native inspection renders use the actual terrain and road buffers at 1600 × 900 with the same simplified inspection light. They are diagnostic geometry comparisons, not full gameplay screenshots or physical GPU performance measurements. See qa-report.json, erosion-report.json, native-diagnostic.json for exact budgets and regression evidence.
