# V65 — obstruction-safe zoom and orbit

Cascade Cove's actual cliff/terrain, road slabs, rock outcrops and waters can
intersect the camera-to-car sightline at low or distant zoom. The former
bridge-only mask cannot guarantee visibility outside an upper road's true
sightline.

A static spatial index uses the actual authored and generated terrain and road
triangles plus conservative large-solid bounds. It checks the rendered car's
center and four hull offsets, and adjusts the presentation camera only if a
solid blocks that view. The first correction raises the same orbit; a nearby
safe orbit is used only if required. Revalidated corrections return smoothly
to the user's saved view. A small portrait lens widening protects the car at
the tightest zoom. Water and ground stay opaque, and the existing verified
upper-bridge cutaway remains authoritative. No car position, saved camera
preference, circuit shape, physics, fog, or shading changes.

## Validation
Native Node/Three.js geometry sweep (actual Cascade GLB and generated circuit
meshes; not a physical-GPU frame-rate benchmark):
- Cascade: 39,120 camera positions, five zoom settings (0.40–2.20×), four
  elevations and twelve azimuths at six-sample spacing. Detected 2,497
  obstructed views; all corrected; zero unresolved car-sightline hits.
- Nine additional circuits: 15,552 camera positions total, 118 obstructed
  (terrain, shoulder, pier and tower), all corrected; zero unresolved.
- Existing focused camera/bridge/scenery suite: 27/27 passed.
- Close portrait car lens and same-level terrain opacity tests passed.
- Release compiled with esbuild. Final broadphase rejects triangles outside
  the eye-to-car segment AABB; it does not change actual ray intersections.

See [focused log](focused.log) and [all-circuit orbit log](circuit-orbits.log).
Physical device FPS remains unmeasured.
