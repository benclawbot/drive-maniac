# V21: chase-camera visibility regression repair

**Root cause.** The old cutaway was gated by the player's proximity to an elevated road or an exact elevated deck sightline. A near tree crown could occupy the entire camera view on an ordinary turn, but neither condition could open a cutaway. While a bridge was fading, the separate car visibility guard was also suppressed, and partially transparent opaque meshes could still write foreground depth.

**Change.** Leaf/bark, terrain and weathered stone materials now have independent chase-view foreground clearance. A near-camera distance feather protects against entering a tree crown. The projected full-width road corridor also removes actual foreground scenery above the sampled lane, not terrain at the player's level or fragments behind the target. Road materials still require an actual elevated deck/sightline; same-branch protection remains. Fully revealed fragments are discarded immediately; the feather uses depth-correct coverage dithering, rather than blending opaque foreground depth. No mesh, physics, AI, water, sound, vehicle assets or camera framing changes. Overview disables the effect.

**Verification.**

- Regression on the shipping botanical GLB and exact regenerated branch leaf cards, 245 intercepted elevated leaf triangles across 160 candidate camera poses outside the bridge gate, 74 within 3m. Station 325, azimuth pi, elevation 0.655 rad, 22m reproduction.
- Native GLES diagnostic with the shipping course and GT3 geometry, runtime leaf cards and actual opacity mask; simplified illumination, not a screenshot of the full Three.js game. Central 160×100 pixel area matches the obscuring-leaf-free reference at 100% after, 4.35% before in the 960×590 desktop fixture; 100% after, 0.6875% before in 480×840 portrait.
- The full expanded Three.js material programs (30 combinations including instanced leaves, terrain, road, ramp, car, environment and night shadows) compiled and linked in Mesa GLES 3.2.
- All game tests including bridge approach, exit, same-height preservation, and camera-angle sweeps pass.
- The managed preview browser cannot create a WebGL context and runs the existing 2D fallback; actual end-to-end browser rendering and the user's physical GPU remain unverified. The diagnostic is an isolated native graphics test, not a claim about full-game FPS or graphical fidelity.

Reproduce: `npm ci && npm test`; `python tools/validate_visibility_gl.py`; `VIS_WIDTH=960 VIS_HEIGHT=590 python tools/preview_visibility_v21.py`; `VIS_WIDTH=480 VIS_HEIGHT=840 python tools/preview_visibility_v21.py`. The last script requires the V20 source commit in Git history (or VIS_BASELINE pointing to the exact original bridge module). Generated images are diagnostic artifacts and are not deployed by the game.
