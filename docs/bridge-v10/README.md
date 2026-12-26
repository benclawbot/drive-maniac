# The lower road, not a translucent car outline

The two roads really are separate meshes/surfaces in space. At the closest crossing (lower route sample 521; upper 997) the lane centre lines are only 0.10 m apart horizontally but approximately 12 m apart vertically. A vertical ray through the export finds the lower driving surface at 7.08 m and the upper at 19.05 m. The road was not missing.

V9 faded a disk of selected deck triangles only when one ray from the camera to the player's centre hit the upper road. Its upper surfaces never became fully transparent. The banked slab has a top and bottom, plus curbs and retaining walls; stacking translucent surfaces made the deck look milky. Different orbits also put **solid hillside, stone, bridge piers, dressing, and separate ramp geometry** in the sight line. Those were not members of the old fade list. The original player's precise pose was not embedded in the submitted image; the same missing-car/road failure is reproduced in the game at the poses below.

## V10 behavior

A cheap, conservative survey of the actual course checks a corridor including the centre and both sides of the driving lane, not just the centre of the car. The cutaway follows the curved, banked lower route approximately eight metres behind and seventeen metres ahead. The shader uses the actual camera matrix every frame; orbit, zoom, aspect ratio and camera motion still work. The centre of an obstructed window becomes clear. A feathered rim expands and retracts smoothly instead of showing all the solid layers at once. Only **foreground** fragments above the driven lane are removed. Road station and height distinguish lower from upper asphalt; a camera following the upper branch sees regular solid road. Under-bridge shade and car contact shadows remain. This is not an X-ray duplicate of the car or a painted lower road.

The cut uses the existing mesh/material draw with unchanged physical geometry and index buffers. It creates no transparent mesh shells and performs no per-frame triangle raycasts or geometry uploads. The height survey is checked approximately 14 times per second while the car/camera is steady, sooner if moving quickly. Both the world overview and ordinary unobstructed sections keep their normal presentation.

## What was actually run

- Chromium/WebGL2 on a **software rasterizer**, using the actual Three.js scene, original GT3, terrain and V10 road material. These are not Blender renders or reference images.
- Matched camera/vehicle snapshots in landscape (845×392 CSS pixels) and portrait (390×844); upper and lower branches, approach/exit, multiple orbit angles, zoom and lane positions. The normalized camera elevation is measured from horizontal.
- `node --test tests/bridge-*.test.js`: seven tests on the actual route and exported terrain, including a truly occluded camera, both edges ahead/behind, phase wrapping, hidden occluders, preservation of the lower road, smooth opening/closing and unchanged collision geometry.
- The following are **renderer draw calls and triangles**, not hardware frame rates, from the camera-isolated comparisons. Scenery/weather changes in the complete release can change these numbers. Three.js counts drawn primitives, not vertices of invisible objects.

| Gameplay camera | V9 calls | V10 calls | V9 triangles | V10 triangles |
|---|---:|---:|---:|---:|
| Lower, 79° landscape | 147 | 107 | 518,160 | 515,109 |
| Lower, 25° landscape | 113 | 113 | 516,083 | 516,083 |
| Upper, normal opacity | 125 | 125 | 554,399 | 554,399 |
| Lower, 70° portrait | 91 | 77 | 501,088 | 498,259 |
| Lower, close portrait | 114 | 114 | 715,023 | 715,023 |

No physical phone or Radeon 780M was used for these isolated screenshots. Diagnostic screenshots settle the camera and animation to compare the same pose; the momentary HUD FPS in those captures is **not a benchmark**.

### Matched gameplay frames

![Same low oblique camera before and after](lower-road-before-after.jpg)

![Same steep camera before and after](high-camera-before-after.jpg)

[Portrait under the crossing](portrait-top.webp) · [Normal upper road and gantry](upper.webp)

To repeat the poses in a QA camera: use progress 521, left/right lane offset 0, yaw 65°, elevation 25°, chase distance 22.44 m for the low view; progress 521, yaw 28°, elevation 79°, chase distance 24.2 m for the overhead. Upper control is progress 997, yaw 145°, elevation 58°, distance 18.7 m. The recorded source-like double obstruction is lower sample 512, yaw 150°, elevation 24°, camera distance 36 m.

### Reproducing the reported failure closely

The 330° orbit places the curb, a structural pier and the grassy bank directly in the sight line. V9 already reports that the upper bridge is fully faded here, yet the car and road are both invisible. At the same camera in V10, the actual red GT3 and both lane edges are visible together. The feathered opening is deliberate: the rest of the bridge is still a solid, spatially readable upper level. This pose uses lower sample 521, yaw 330°, elevation 24° and camera distance 28 m.

![Source-like camera: no player or lane until the terrain and deck are cut together](reported-angle-before-after.jpg)

![A second combination of deck plus terrain](deck-and-cliff-before-after.jpg)
