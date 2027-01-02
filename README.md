# Drive Maniac

![Drive Maniac — original concept/key art](docs/drive-maniac-hero.webp)

[**Play Drive Maniac V66**](https://drive-maniac.benclawbot.chatgpt.site/?v=66) · [Portfolio](https://project-house.benclawbot.chatgpt.site/#/games/drive-maniac)

![V10 real-time reference pass](docs/qa-v10/surface-comparison.jpg)

### V66: desktop graphics and photo mode
High and Ultra graphics tiers, adaptive render resolution, optional photographic lighting and car shadows, improved asphalt and persistent paint scuffs, photo mode and portable custom-track import/export. [Ranked visual roadmap and verification](docs/audit-v66/master-roadmap-ledger.md). Physical integrated-GPU FPS remains unmeasured.

### V65: obstruction-safe chase camera
The camera now checks actual terrain/road triangles and solid scenery at every zoom and orbit, temporarily raising or repositioning the orbit only when necessary. The chosen camera preference, racing physics and existing bridge cutaway remain unchanged. Close portrait shots protect the full vehicle framing. [Camera verification](docs/qa-v65/README.md).

### V64: freeze resilience and frame pacing
Conservative per-instance visibility culling before the renderer's real camera/shadow traversal; no change to visible assets or PBR. Batched startup compilation, bounded asset waves/decodes, staged GPU uploads and exact warm-view reuse. Runtime nonblocking GPU backpressure, bounded fixed-step work, context-loss recovery without resetting the race, single-flight garage previews, capped cache verification, stable night light slots, and release of inactive HDR targets. [Measured geometry, native parity and validation](docs/qa-v64/README.md).

### V63: meter-scale PBR and new urban architecture
Four architectural kits with beveled volumes, realistically spaced stories, masonry storefront podiums, recessed 3D glass, stepped terraces, balconies, parapets and rooftop service details. CC0 scan albedo, normal and AO/roughness/metalness maps use consistent meter-scale coordinates across architecture, wood/metal props, roofs, paving and landmark materials. Kerbs, bridge infrastructure, rail sleepers and barriers receive packed PBR microfinish. The existing scanned terrain/roads and vehicle materials remain; Neon lighting and local reflections are rebaked. [Native matched city geometry and technical verification](docs/qa-v63/README.md).

### V62: detailed architectural materials
Neon Midnight's tower walls now combine real meter-scale plaster and masonry scans, irregular panel joints, runoff staining, roughness and relief; roofs and trim use weathered metal and pavers. Both lit and dark office windows have frames, mullions, interior shade and glass reflections instead of flat luminous blocks. The same finish extends to generated houses and warehouses; original layout and colors remain. [Matched material diagnostic and validation](docs/qa-v62/README.md).

### V61: reliable race launch

Held accelerator input survives the countdown; active gamepads take priority over idle ones. At GO, first gear is shown even at standstill, and reverse is displayed only for actual reverse. Launch timing, mobile auto-throttle and keyboard input are tested without changing physics. [Regression notes](docs/qa-v61/README.md).

### V60: living weather, erosion and scenic reflections
Consistent seasonal shading across the ten circuits; retained car rainwater, snow and dirt; pooled physical rain/snow trajectories; road-film/puddle drainage and wheel wakes; offline hydraulic, wind and thermal terrain relief with baked light/water updates; and 1,035 local directional reflection probes derived from actual scenery. Original layouts, jumps, bridge clearances, car liveries and V59 antialiasing stay intact. [Implementation notes and native diagnostics](docs/qa-v60/README.md).

### V59: sharper cars and anti-aliasing
4× multisample antialiasing in the normal and tilt-shift render targets, subject to GPU capability. Mobile Auto reduces to 2× when frame time demands it, before reducing scene detail; a bounded spatial AA fallback handles hardware without multisampled targets. A sharper bounded bicubic vehicle reconstruction replaces the previous local unsharp filter when dynamic resolution upscales. The Auto mobile scene ceiling is now 91% native density / 1.65 MP; emergency and Performance profiles remain available. No extra full-screen pass. [Validation](docs/qa-v59/README.md).

A miniature drift racer for desktop and mobile with ten built-in courses and a circuit editor. The default race puts five Porsche 911 GT3-inspired cars on the grid. Choose 1–10 entrants, change the lap count, or run a solo time trial.

- Fixed-step race simulation, real forward/backward lap accounting, grade-separated projection, AI rivals, drift, collisions, launches and landings.
- Authentic provided GT3 source shape at close range; independent wheel pivots and distance-only LOD.
- GPU-instanced cars, botanical assets and roadside props, animated water, foam, trees, drift smoke and tire marks.
- Scan-based asphalt, HDRI environment lighting, wet and snow grip conditions, adjustable orbit camera with optional tilt-shift, graphics presets and real FPS display.
- Keyboard, gamepad and floating one-finger touch steering; original procedural soundtrack and sound effects.
- Browser compatibility mode is a genuine race simulation rendered in 2D when WebGL is unavailable, not a substitute for the 3D art target.

## V58 — authentic DEKZTRAX #34 Toyota Supra

Select the Toyota Supra DEKZTRAX #34 from the Garage's vehicle options. The exact artist-authored widebody silhouette, wheel/tire detail, sponsor decals, roll cage, lights and materials are retained in a gameplay-optimized model. It uses the same fair arcade drivetrain as the other models, independent cambered wheel axes, persistent selection and measured lens positions. The original #34 color scheme cannot be accidentally repainted.

![Toyota Supra from its original source model](assets/runtime/garage/supra-thumb.jpg)

Source: [Toyota Supra DEKZTRAX #34 by TRINIKZ](https://sketchfab.com/3d-models/toyota-supra-dekztrax-34-d86f2a93aaac4a79ac06c7f790255de6) ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)). Optimized topology, uniform scale/axis conversion, studio-ground removal and material-group batching; 298,720 triangles, 63 draw primitives, seven original embedded textures. Source-specific materials remain unchanged. This asset is noncommercial and must be attributed.

## V51 — scenery and architecture across all ten tracks

The camera can orbit each building. Cabins, shops and other landmarks now have finished side and rear elevations, framed windows, roof details and foundations fitted to the surrounding ground. Trackside spectators, marshals and hikers have been removed. Flags, wildlife, boats and working machinery still move.

| Track | Scenery |
| --- | --- |
| Red Rock Rally | Solid sandstone outcrops, softer ridges, desert planting and a timber lookout with stairs |
| Glacier Pass | Snow-capped chalet roofs, mountain terraces, pine groves and a sheltered lookout |
| Neon Midnight | Lit window grids, street-level glazing, shopfronts and rooftop fittings |
| Golden Harvest | Trained vines, wheat, orchard edges and working farm buildings |
| Rainforest Run | Dense wet greenery, tropical lodges and streamside details |
| Harbour Rush | Warehouse doors, corrugated containers, quay railings and reflective wheel stops |
| Sakura Gardens | Tiered roofs, timber latticework, lanterns and garden planting |
| Maple Ridge | Detailed hillside cottages, leaf litter and autumn woodland |
| Lagoon Sprint | Beach huts, boardwalks, palms and coastal craft |
| Cascade Cove | Lighthouse gallery, lantern room, sailing boats and deck fittings |

![Red Rock Rally at the same camera angle before and after the scenery update](docs/qa-v51/red-rock-rally.jpg)

[View gameplay captures from all ten tracks](docs/qa-v51/environments.jpg)

The check against V50 compared the generated routes, surface plans and road, shoulder and bridge mesh buffers on desktop and mobile presets. Cascade Cove retains its original route and course models. The lighting fields for the nine generated environments were rebuilt with `node tools/bake-circuit-light-fields-v37.mjs`. Captures use desktop WebGL. Physical phone performance remains unverified.

## V50 — tactile racing, camera studio and personal-best challenge

- Surface-aware haptics default on: dual-motor gamepad output where supported, Android/browser phone vibration where supported, smooth asphalt, wet road, snow, gravel, dirt and mud feedback, kerbs and impact/landing pulses. Haptics stop when stationary, airborne, paused, replaying or unfocused. Independent intensity and on/off controls; no new physics.
- Camera Studio remembers all tilt-shift parameters and enabled state per browser. The live 16:9 preview spans the full modal width, with sliders directly below, a content-height dialog and scrolling only when space is limited. Existing camera compare and reset still work.
- Personal-best ghost replays an actual completed solo time trial on the matching road layout, weather and lap count, not a scripted opponent. Three timed sectors per lap display signed comparison deltas; the finish screen includes a lap/sector breakdown. The cyan non-colliding ghost uses the original GT3 geometry and a minimap marker.
- Controller calibration adds persistent dead zone, response curve and vibration strength with a live input/output meter. Stock controls and V49 AI pacing are preserved. Actual phone/controller motor availability depends on browser and device.

## V49 — difficulty calibrated to an actual player result

- The five-lap wet Rainforest Run reference time is **5:01.6**. Rather than only ranking bots against one another, the existing global difficulty settings are calibrated against that real result.
- Repeatable five-car tests use the shipped terrain, surfaces, hazards, wet grip and 60 Hz race engine. The four opponents' median finish times: Easy 6:02.07 (+20%), Normal 5:29.39 (+9%), Hard 5:01.77 (within 0.2 s of the reference), Expert 4:44.82 (−5.6%). Hard's four finishing times span 5:00.05–5:02.43; no missed jumps in this benchmark.
- The same tuning applies to every track, weather condition and custom circuit. This is a static racecraft calibration, not adaptive rubber-banding or a scripted timing target. An AI-driven fifth car acts as the benchmark field, not a replay of the human's driving. Player controls, engine, traction, boost and stored records are unchanged.

## V48 — full-performance rivals

- Every difficulty was recalibrated again following player feedback. Hard and Expert use the same 86.4 km/h normal engine ceiling, full available throttle, faster legal steering inputs and fewer hesitation events. All tiers keep their distinct cornering, traffic and error behavior.
- Corrected an important performance discrepancy: the rival speed controller previously braked back toward its normal ceiling even during a boost. Rivals now select clear acceleration windows, use their ordinary two-second lap charge and can accelerate above the normal ceiling just as the player can. They still brake for turns, traffic and ramp approaches.
- All difficulties share a safe launch controller for the original gap; Expert uses more of the measured safe landing corridor on continuous crests. No altered engine power, grip, lap credit, rubber band or additional charge. Player physics and controls are unchanged.
- Replay highlights preserve both clean jumps and drifts even in faster, more aggressive races. Matched simulation benchmarks cover all ten circuits and four difficulty settings. The boosted-car parity check applies identical control inputs through the real drivetrain to the human and rival.

## V47 — tougher AI competition

- The four existing choices (Easy, Normal, Hard, Expert) and default Hard are retained. Rivals carry more pace through bends, react more decisively, hesitate less often, and use throttle more effectively to overcome normal drivetrain drag on clear road. Jump approaches remain protected.
- AI and player use the same engine, grip and top-speed limits; no rubber-banding or hidden strength/speed boosts. Player handling, boost allowance and controls are unchanged.
- Five-car fixed-step one-lap benchmarks across all ten circuits and all four levels show faster median opponents and a consistent difficulty ladder. Real-device challenge still depends on player skill.

## V46 — clean flyovers and multi-level custom tracks

- Bridge pillars and caps are checked against every nearby road corridor, not merely distant stations. Elevated shoulders stay attached to the upper deck instead of dropping into the lower roadway; embankment skirts are trimmed clear of overlapping road sections.
- Tight custom hairpins keep their drivable ribbon. Edge paint and tyre stacks wholly inside the same-level road footprint are removed, while the exterior keeps the original rounded glossy kerbs. Elevated crossings remain separate.
- Custom Tracks offers 0–5 auto ramps and three ramp-height presets, plus three road-deck elevation presets (0.8, 8 and 16 m) and fine adjustment for each selected handle. All settings survive save/reopen. Ramps are placed only where there is room for a safe approach and landing; compact tracks can fit fewer. Five clean jumps per lap verified on the starter oval at all three ramp heights.

## V45 — custom track workshop

- Every valid editor document can be saved, including incomplete drawings. Drafts remain editable, and Race only requires a usable closed driving loop. Tight corners, nearby handles, steep sections and crossings no longer block saving. Course generation locally eases excessive curvature and elevation, preserves the saved handles and crossing count, and creates automatic grade-separated flyovers at intersections, checks every deck’s clearance, and keeps exceptionally tangled layouts as editable drafts rather than launching an at-grade overlap.
- **Custom tracks** in the top-level menu opens a dedicated library with actual route previews, weather, distance, race-ready/draft status, Race, Edit, Delete (with confirmation), and New track. Saved drafts are excluded from the regular circuit selector until race-ready. Re-editing overwrites the same saved ID rather than producing duplicates. Original built-in circuits retain their route generator; existing valid saved tracks remain readable.
- A screenshot-derived 13-handle loop with four crossings passed storage, edit/reload, and a complete five-car five-lap simulation (298 seconds, no player respawn). Library data stays in the browser; device storage limits still apply.

## V44 — controller menu navigation

- Navigate the actual menu layout with the left analogue stick or D-pad; hold a direction to repeat. Focus is clearly visible, with A to accept and B to return.
- A opens a controller-friendly option list for dropdowns, or enters slider adjustment. Left/right adjusts a slider; A keeps the change, B restores the previous value. Checkboxes and buttons activate normally. This applies to the main/pause menu, settings, camera studio, championship chooser, track editor controls and replay menu. Results retain their focused Main Menu action.
- Start pauses/resumes an active race. Connected controllers are detected even when the browser assigns a nonzero gamepad index. Inputs must return to neutral on new screens to avoid unintended actions.

## V43 — compact menu and continuous championships

- Main menu now uses a wide dashboard with Race, Battle, Championships and Track editor together at the top. The track map, race setup, start and controls are directly visible. Fixed car information, driver roster and long descriptions are removed. Compact phone and short landscape screens move driving/audio settings to an accessible drawer instead of requiring menu scrolling.
- Championship results add the round points to the cumulative standings. Once saved, the intermediate standings appear for eight seconds before the next circuit loads and starts its countdown automatically. The timer pauses while watching a replay or while the tab is hidden. Main Menu saves and exits; Next race can skip the wait. A failed save never advances.
- At the final flag the result shows the championship position, cumulative points, winner by name, cup medal and full standings, with no automatic transition. The individual last-race classification remains below. Existing tie-breaks and stored championship progress are preserved.

## V42 — Battle, boost and the finish celebration

- Every driver gets one two-second boost per lap in Race and Battle. The gauge drains while the twin exhaust jets burn. Reversing over the line, recovering and pausing cannot recharge it.
- Choose **Battle** for the same five-lap race with two to ten cars. Three lightning crates appear at separate points on each lap. Each goes to the first driver to make contact. The minimap shows unclaimed boxes. Extra weapons queue in pickup order. Race and Battle save separate best times.
- Oil drops behind your car and sends the next rival sliding. A heat seeker follows a rival around bends. The minigun fires a twelve-round burst at nearby cars, including pursuers. Each hit interrupts boost and slows the victim for three seconds. One burst can only slow the same car once. A separate attack restarts the timer.
- At the flag the standings are recorded immediately. A moving camera follows the car through confetti and fireworks before showing results. Choose **Show results** to skip. The race theatre preserves boosts, weapons and their effects when seeking.
- Reduced motion disables camera shake and limits movement of the finish camera.

| Action | Keyboard | Joypad | Touch |
| --- | --- | --- | --- |
| Boost | Shift | A | Boost gauge |
| Use weapon | E | B | Weapon |
| Handbrake | Space | X | — |

## V41 — podium trophies and main-menu return

- The existing return-to-menu action is correctly labelled **Main Menu**, is focused first when results appear, and remains pinned alongside Watch Replay in portrait and landscape.
- Gold, silver and bronze cup artwork identifies actual first-, second- and third-place finishes; time trials and other places show no trophy.
- Arrow keys or controller D-pad/left stick switch results actions. Enter/Space or A confirms, Escape/B returns to the menu. Held race inputs must be released before controller confirmation. Championship progress is saved before returning.

## V40 — responsive race classification

- Race results use a compact motorsport timing board, with ranked drivers, livery markers, highlighted player, actual finish time/gap, and explicit lap progress for unfinished rivals. The board reflects the instant the player finishes, without inventing times for others.
- Five drivers fit at 390 × 780 portrait and 620 × 360 landscape. Ten drivers scroll within the result body at 320 × 568 with Race again / Watch replay still visible. Results retain championship progression and local personal-best behavior; typography is scoped to the appropriate cells rather than the large position display.
- Reproducible local-only responsive fixtures: `tools/qa-race-results-v40.mjs` renders actual simulated races using the production results markup, CSS and renderer. No test-only page or invented race records are deployed.

## V39 — rounded kerbs and adjustable handling balance

- Painted red/ivory road kerbs are 35% narrower, with an elliptical domed cross-section instead of a wide flat crown. The original inside toe, road layout, bridge/kerb collision logic, glossy enamel and distance LODs remain unchanged. The Cascade ramp support remains closed beneath the narrower trim.
- New persistent **Handling balance** slider in the pause/main menu covers −100 (strong understeer) to +100 (strong oversteer), independently of the 75–150% steering sensitivity. Zero is exactly the V38 rear-wheel-drive setup. Front/rear lateral authority and rear-drive traction change progressively, including on touch steering; lifting and countersteering still allow recovery at the extreme drift end.
- Dry, wet and snow tests across 4, 12 and 22 m/s validate the full range. Straight driving, service braking, airborne dynamics and AI input remain unchanged by player setup. In the dry 4 m/s full-throttle fixed-step test, chassis slip spans approximately 4.6° at −100, 17.8° at 0, and 27° at +100 after 0.65 seconds. These are model results, not physical-device measurements.

## V38 — rear-wheel-drive GT3 handling

- A strong throttle input in a tight, slow corner progressively uses up rear lateral traction, allowing the rear to rotate outward while the front still steers. The model fades the extra slip at higher speeds, on a lift or when countersteering; the rear contact patch recovers over time rather than snapping back. Straight-line acceleration, top speed, handbrake, service braking and airborne control retain their original behavior.
- The same model is available to player and rivals on dry, wet and snow surfaces. A controlled dry-road 4 m/s initial-speed turn at 85% steering/full throttle showed chassis slip of 17.8° versus 11.0° after 0.65 s (about 61% more), while still accelerating and turning. This is a fixed-step simulation result, not physical driving validation.

## V37 — baked cinematic material and lighting pass

- The nine generated circuits use deterministic per-route ambient visibility and soft static light fields, baked separately for desktop and mobile scene density. Cascade Cove retains its authored Blender bake. Built-in circuits download and decode only their selected offline atlas instead of casting rays during loading; custom routes receive a bounded one-time approximation.
- CC0-derived packed normal, roughness and multiscale variation maps extend terrain, cliff, masonry and other scenery material detail beyond the existing asphalt and scanned props. Weather mixes retain local material identity.
- Shared spatial, height-weighted GPU vertex wind animates foliage with grounded roots and weather-dependent gusts. Static supports stay still; shadows use matching vertex movement. No extra per-plant CPU animation loop.
- Non-Cascade waterfront circuits reuse the existing baked spectral wave data, with their own pre-baked terrain-derived bathymetry, safe displacement masks, foam and caustic response. Water placement and physical road surfaces are preserved.
- Rain, snow and night use separately calibrated offline HDRI variants (derived from the CC0 original); sunny Cascade retains its previously approved lighting. Vivid colors and clear road silhouettes remain the intent.
- Four 48³ log-HDR filmic color grades use one trilinear LUT sample in the existing finish pass; the shader falls back to an analytic grade if an asset is unavailable. No additional screen pass or hardware ray tracing. Low-quality direct rendering still uses weather-specific filmic exposure.
- Fullscreen toggle remains available in the race HUD, menu and via F. Desktop restores its fullscreen intent after track navigation on the first browser-permitted trusted interaction; deliberate exits are respected. Portrait/landscape remain unlocked.
- Use screen-space hysteresis to reserve the most detailed rival model for genuine close-ups, with original player LOD thresholds unchanged.
- Verification: 448 automated checks, 966 native GLES shader variants linked (11 maximum active fragment samplers), and 956 geometry-only camera checks across desktop/mobile. Desktop p95 visible geometry fell from 1,028,478 to 832,147 triangles with rival-only LOD adjustment; peak 1,025,072, max 252 geometry draws. Mobile peak 709,513 triangles. These are diagnostic geometry counts, not measured device FPS. No lane-volume intrusions detected.
- See [rendering skill](skills/rendering/SKILL.md) and the reproducible scripts in `tools/`. Physical device FPS and visual preference still require a real hardware playtest.

## V36 — see the next corner

- The default follow camera looks down the actual road ahead, smoothly increasing lead with vehicle speed. Real route geometry, sustained reverse motion, jumps, and player framing constrain the shift. The player is kept inside a safe projected margin even when using a close portrait orbit; the lens previews the longer stretch of road as needed.
- User-selected orbit angle, elevation and relative zoom persist locally for the next race. The same circuit restores its exact orbit; another circuit restores the chosen orientation relative to its starting car. Reset view restores the original framing. Replay/overview cameras and QA views remain independent.
- Both optical and linear/radial tilt shift keep the driver as the focus reference, while retaining the adjustable effect. The 2D fallback shares the forward framing. No race physics or world geometry changes.

## V35 — responsive steering, fullscreen, startup readiness

- Player steering defaults to 120% with a persistent 75–150% slider. It expands physical lock and response rather than clipping input; extra yaw authority tapers during a slide. AI, straight-line acceleration, braking and top speed retain their calibration. Deterministic full-lock tests at 5–24 m/s find about 12–16% smaller turning radii at the default, relative to V34.
- Desktop makes a single fullscreen request on the first eligible trusted gesture; the explicit Fullscreen button and F key remain available, and exiting fullscreen is respected. Browser permissions still govern native fullscreen. Handheld orientation stays unlocked.
- Initial level loading applies the selected graphics settings first, prepares actual starting camera and render targets (including post effects), and waits for GPU completion while the loading cover is present. Replay/race counters and countdown cannot progress during preparation. Restart or changed settings receive a fresh preflight; audio graph/sample preparation happens silently behind the loading cover. The compatibility mode remains available if WebGL is unavailable. Physical integrated-GPU startup performance is still to be tested.

## V34 — irregular asphalt weathering

All tarmac circuits use a compact, deterministic 64 m world-space material atlas with multiscale faded aggregate, differently aged repairs, fine branching cracks and a variably worn racing line. Retains the original scanned albedo/normal/roughness, adds one mipmapped texture sample and no new draw pass or geometry. The original wetness, puddles, snow, and dirt-sector masks remain intact; no driving physics changes. The packed 1024 px RGB atlas is reproducible with `tools/bake-asphalt-weathering-v34.py`. Native material comparison: `tools/validate_asphalt_weathering_gl.py`.

## V33 — continuous vineyard ground

Golden Harvest crops now grow directly from the existing textured, furrowed terrain. Removed the separate rectangular soil panels (5,804 mobile / 6,513 desktop in the baseline fixture). Reworked the crops into narrow, elevated, gently curving cordon-trained rows with woody trunks, poles and wires, terrain-conforming slopes, richer near leaf sprays, and soil-furrow shading aligned with the actual parcel directions. Inspired by [Lavaux’s terraced vineyards](https://www.lavaux-unesco.ch/preserver/integrite-paysage/murs-vigne-lavaux). Existing roads, racing, camera and other biomes are unchanged.

## V32 — vivid, living circuits and one-click start

- Selecting a circuit, weather and graphics, then pressing Load starts the countdown automatically after the world is ready. A normal standalone visit or refresh still opens the menu.
- Nine themed circuits receive more detailed plants, architectural fittings, roadside viewing hubs, moving activity, and scanned wood, masonry and metal materials with normal/roughness/occlusion maps. Original CC0 scanned benches, barrels and crates retain their real geometry.
- A hue-preserving cinematic grade strengthens midtone color while controlling highlights and preserving night and snow. All assets are local and instanced/merged where practical. Physical-device performance remains to be measured.
- Existing race physics, car models, music and Cascade Cove layout remain intact. [New CC0 asset provenance](licenses/polyhaven-detail-scans-v32.md).

## V24 — grounded cinematic lighting

- An offline Blender BVH bake adds route-registered ambient occlusion and soft static sunlight where mobile dynamic shadows are disabled. Same-level road and bridge clearance, original car shapes, physics and V23 kerbs are unchanged. The atlas is 1024 × 32, 4.6 KB compressed, and costs one extra road sample; no added pass.
- Weather-calibrated sky fill and sun-driven foliage replace constant leaf glow. Coverage-preserving leaf mip maps reduce distant silhouette loss. Final grade remains vivid, with less vignette, fewer speed-blur taps, no chromatic fringing or grain.
- See [rendering skill](skills/rendering/SKILL.md) for repeatable nine-layer quality gates. Physical GPU FPS remains unmeasured by this build.

## V23 — raised, rounded enamel kerbs

- Real rounded red and ivory molded blocks, caps and recessed expansion joints follow the original banking and ramp geometry. Glossy dielectric clearcoat, weather response, and the same cutoff/handling are preserved. Spatial batches and distance-specific rounded geometry keep nearby close-up detail and reduce distant submissions. [V23 rendering and budget evidence](docs/kerbs-v23/README.md).

## V22 — weather depth and cliff detail

- Height-aware weather haze separates distant terraces without tinting the near player and road, and a protected offline runoff bake adds cliff material variations. The existing spectral ocean and V21 visibility fix remain intact. See [V22 implementation and QA](docs/atmosphere-v22/README.md).

## V19 — driving feel and racecraft

- Progressive analog steering around centre; faster countersteer response and full manual throttle retained at maximum touch travel.
- Stronger service braking with weather-specific grip and front-axle steering under combined loads. Smooth rear grip recovery after handbrake/power drift, rather than snapping yaw or velocity.
- Low-friction glancing vehicle contact, gentler curb deflection, wheel-aligned suspension with bounded weight transfer and a short landing compression impulse.
- Camera previews the approaching road and ramps by widening the lens smoothly while the player remains exactly centred; manual orbit, distance and close zoom stay available.
- Opponents anticipate bends, follow safely, commit to clear overtaking lanes, defend without reactive blocking, and make small repeatable difficulty-dependent mistakes. They use the same driving physics and never receive a catch-up boost.
- V18 adaptive pixel scaling, vehicle LOD, section-wide viaduct cutaway, original scenery and models, soundtrack and sound effects are retained.

## Audio and visual overhaul

- **Soundtrack:** two original pieces composed and synthesised in code (`src/music.js`): "Cascade Run" (138 BPM race theme with a final-lap layer) and "Harbour Lights" (menu). No audio files or third-party samples.
- **Sound:** six-gear flat-six engine model, shift thumps and overrun crackle, rival engines with stereo position and doppler, tyre squeal, rain spray, snow crunch, kerb teeth, impacts, jump and landing, countdown, lap and finish cues, and coast/weather ambience. Effects and music have separate, remembered toggles.
- **Rendering:** multisampled HDR with bloom and a per-weather filmic grade, speed blur, new procedural ocean, floodlit night circuit, gulls, boats, lighthouse, balloons, pennants, start lights, sparks, landing dust, exhaust flames and confetti.
- **HUD:** tachometer with gear, live minimap, lap/position banners.
- The **Performance** graphics preset skips the post-processing. Frame rate on physical devices has not been measured for this branch.
- `python tools/render-audio-demo.py out/` renders the game audio offline (build first and serve `dist/`).

![Before and after](docs/av-overhaul/before-after.jpg)

## Run locally

```sh
npm ci
npm test
npm run build
# Serve dist/ with a static HTTP server.
```

Drive with the arrow keys or WASD and press Escape for the menu. On a joypad, steer with the left stick and use RT and LT for throttle and brake. Move the right stick to orbit or adjust height and press R3 to switch to zoom. On touchscreens, drag to drive and use two fingers to adjust the camera. Portrait and landscape are supported. See the V42 controls above for boost, weapons and the handbrake.

## Testing status

Automated fixed-step tests exercise all twenty AI cars over five real laps, dry/wet/snow grip races, overpass branch recovery, actual launch/landing dynamics, geometry decode and motion helpers. Browser countdown, throttle, timing and pause/resume were checked in the cloud compatibility mode. Subsequent real 3D WebGL mobile-emulation tests confirmed both orientations and in-race rotation. Physical device FPS remains hardware-dependent. The illustrated banner is concept art, not a gameplay screenshot.

## Credits and asset provenance

- Car mesh: user-supplied **Porsche 911 GT3** by ChevroletSS, [Sketchfab listing](https://sketchfab.com/3d-models/porsche-911-gt3-78d5c47ab2554c2592b7e499179a0792), listing marked CC BY 4.0. Geometry retained verbatim for high detail; meshes organized by component and missing materials replaced. Far-distance geometry is a separate LOD. Retain source attribution; source archive itself is not included.
- [Asphalt Track](https://polyhaven.com/a/asphalt_track) and [Meadow 2 HDRI](https://polyhaven.com/a/meadow_2) from Poly Haven, CC0.
- Other environment geometry, livery colors, race code, procedural sound effects and visual key art developed for Drive Maniac.
- Three.js (MIT).

The first course is the V1 scope. More tracks, level editor, full competitive features and additional visual refinement remain on the roadmap.

## Real-time reference-match QA
- [Rendering playbook](skills/rendering/SKILL.md): six reusable visual techniques, existing implementations, and integrated-GPU/visibility acceptance gates.
- Preserve the authored course and original GT3 high-detail model. Regenerate derived assets with the Python scripts in `tools/` (Blender 4.3+ and Python/Pillow/numpy/scipy for procedural maps).
- `npm test` / `npm run build`.
- Full-HD output at fixed 75% render scale (`1440×810` actual). Select **75% fixed (benchmark)** from Graphics, or use `?qa=corner&weather=rain&drive=1200` for the repeatable stationary-camera full-pack scene.
- The FPS HUD reports frame time, renderer-submitted triangles and calls. Shadow redraw frames can differ from regular frames.
- `docs/real-time-qa` contains actual WebGL screenshots and gap notes. No hardware-ray-tracing, screen-space reflection or volumetric passes. The local wet-road reflection is a pre-captured scene cube probe, not a camera-dependent real-time reflection.
- The hardware 60 FPS target and the supplied-reference visual match are not yet verified. The initial QA captures show intermediate renderer revisions, not the current release.

## Mobile driving QA update
- The floating joystick is adapted from [mrdoob/Starter-Kit-Racing](https://github.com/mrdoob/Starter-Kit-Racing), specifically `js/Controls.js` and the directional movement branch of `js/Vehicle.js`. MIT license retained in `licenses/starter-kit-racing-MIT.txt`.
- Touch anywhere to steer toward the screen-space direction (camera rotation is accounted for); move further away from the origin to raise speed; move inward or release to brake. No separate gas/brake buttons. Two-finger twist rotates, pinch zooms and vertical drag changes camera elevation; a single finger drives only. All standard keyboard and gamepad inputs remain; driver-relative steering signs corrected.
- Five total racers by default; choose 1–10 in the menu; 1 is a solo time trial. The player is uniquely red, and the chase starts directly behind the player at 37.5° above horizontal, fitted to the supplied portrait screenshot; follow distance is 22m landscape and approximately 38m portrait. Visible HDRI (existing meadow HDR lighting asset) follows the weather intensity.
- Auto render scaling now climbs back up after sustained headroom rather than permanently dropping from a startup stutter.
- User-facing five-lap direction-input runs (5 entrants) completed in dry, wet and snowy conditions. Soft corner-speed assist reduced collisions in the controlled dry joystick driving test from 62 to 3; wet and snow had 5 each. This is an automated directional-input driving policy, not a claim about human results.
- Browser touchscreen emulation showed actual joystick anchor, captured drag, forward race progress, release-to-brake, no selection on long press, pinch and pause. No physical Android test on this run.

## Precision joystick refinement
- Adaptive physical thumb range 86–116 CSS px (approximately 101 px on the supplied 411×911 CSS viewport), large floating base with an inner precision ring.
- Progressive 2.05-power analog-radius response, progressively softened steering and heading assist at partial deflection; full travel retains the tested high-authority tuning. Half travel commands around one fifth of full speed demand.
- Screenshot-fit 37.5° camera elevation and aspect-aware follow distance, directly behind the red GT3 at race start. Existing free-orbit gestures remain unchanged.
- 43 automated tests; controlled directional full races retain 3 dry / 5 wet / 5 snow collisions with no stuck time.

## Soft curb handling
A curb brush now keeps the along-road component of velocity, redirects outward momentum inward and forward without adding kinetic energy, and progressively corrects outward heading. The road's original solid boundary stays intact; a parked car is not propelled by contact. Tested shallow contacts on both sides, perpendicular impact, sustained motion, 10-car grids, and all weather modes. 49 automated tests pass, including the intentionally oversized 20-car stress simulation (322.4s in dry mode). Five-car directional-input tests complete with no registered hard curb impacts or stuck time.

## GT racing suspension refinement
- Sprung chassis roll is limited to 2.7° relative to the actual banked road; pitch to 1.6°, with critically-damped-style springs (2.7–3 Hz, near-critical damping), rather than a single rigid tilt of more than 6.8°.
- Body roll leans away from the lateral acceleration. Separate wheel and body matrices retain actual road grade/bank at the wheel pivots, independent steering/spin and a body roll center. Jump landing adds bounded compression and recovery.
- No change to steering, power, race timing, road layout or soft curb response; 52 automated tests pass, including full five-lap directional races, suspension/landing limits and wheel/body transform independence.

## Vehicle contacts and transparent underpasses
- Car collision shapes use the actual scaled GT3 footprint (~3.8m × 1.64m) and rotate with the vehicle. SAT contact, overlap centroids, angular impulses, low restitution and friction replace circular center-only collisions. A staged 34cm side overlap in the real browser resolves to zero; five-car full-race post-solve residual overlap is zero, and the ten-car maximum in the deterministic dry test is 2.7cm. Grade-separated cars cannot collide.
- A locally transparent bridge section activates only if a camera ray to the lower car hits the higher road. A spatially partitioned road/deck/kerb/rail index pass changes real alpha from opaque toward 16% and eases back, without dither or clipping the lower road. All unaffected road stays in the opaque depth pass; track physics is untouched. The diagnostic `?qa=bridge&racers=1` reproduces the lower crossing.
- 61 tests pass, including both full pack contact checks, actual fade/restore ray detection, and prior five-lap/weather tests. The mobile WebGL bridge test confirmed car visibility through the upper road and a normal opaque upper road again.

## Manual speed, rival difficulty and orientation
- Full manual joystick travel requests full throttle, never the old curvature-triggered automatic brake. Physics terminal speed on a straight is ~115 km/h (32 m/s), instead of ~85 km/h. Lower joystick radius still permits braking/precision control; optional corner assist can be switched on in the menu (off by default).
- Opponent difficulty: Easy, Normal, Hard, Expert. Pace and straight-line targets are distinct, and harder rivals anticipate occupied lanes and traffic rather than being given extra player power. Deterministic five-racer winner times: approximately 297s / 248s / 226s / 220s, respectively. Player input is independent of difficulty.
- Orientation is unlocked in the install manifest. Real mobile-emulated WebGL test confirmed portrait (411×911) → landscape (844×390) → portrait while running, preserving difficulty, camera yaw/elevation and relative user zoom; active joystick safely resets when rotated.
- 66 automated tests pass; actual browser full-turn input is throttle 1, brake 0 with optional corner assist off.

## V9: fluid, player-centered camera
- The follow target is the rendered car's center, not a speed-dependent look-ahead. Both the model and camera use the same interpolated fixed-step pose, keeping the red car centered through accelerations, drifting, landings and contact.
- Rotate, tilt and zoom with smooth frame-rate-independent damping of the relative orbit. Camera-relative steering uses the actual on-screen angle, including while the orbit is settling. Gamepad camera input uses elapsed time and a stick deadzone.
- Camera perspective and user zoom remain adjustable in both orientations. The 2D compatibility view also follows the player.
- 72 automated tests pass, including a 1,440-pose 3D projection/centering sweep, fixed-step pose interpolation, shortest-angle orbit, recovery and frame-rate invariance at 30/60/90/120 FPS.
- Actual mobile-emulated WebGL integration: 111 rendered frames, 29 moving frames, peak 41.3 km/h, centered target error below 2e-15 normalized screen coordinates, smooth orbit lag during the touch gesture, zero page errors; rotated portrait → landscape → portrait in the same running race. Software-renderer FPS is not a physical-device measurement.

## V10: reference-led miniature track refinement
- Corrected underpass occlusion at the camera level. A branch-locked, smoothly opening window follows the actual lower racing line for 8 m behind and 17.5 m ahead, with full-width road visibility. It cuts away obstructing upper asphalt, cliff/terrain, piers, barriers and upper cars in the sightline, without relocating geometry or changing collision/physics. Upper roadway restores when the view is clear.
- Redesigned asphalt with a unique cyclic, track-space field derived from curvature, grade and banking for worn tire paths, road repairs, drainage, edge details, snow compaction and local puddles. Retains scan-based aggregate/normal/roughness maps, including the real jump surface.
- Improved grass, layered rock silhouettes, matte-rubber segmented tire stacks, curb joints and weather-aware dense autumn foliage with original textures, Blender-generated assets and GPU-instanced detail.
- Rain and snow modify the scenery and road, in addition to existing grip. Rain has cool overcast lighting, fine streaks, transparent wheel-root spray and tracks; snow coats exposed terrain, rocks, foliage, curbs and tire barriers with rutted tire paths and powder. Original GT3 meshes retained with clearcoat, subtle weather-dependent lower-body wear, lens detail and road-aligned contact shadows.
- The waterfall uses a baked, original tileable flowing texture and independent moving water normals, organic shoreline foam, spray and mist sprites. No ray tracing, SSR or volumetric effects.
- Manual terminal speed is now 105.1 km/h on a flat straight (29.2 m/s); full-pad travel continues to command throttle without automatic corner braking.
- 96 automated tests passed at final integration, including fixed-step races, orientation, centered camera, actual grade-separated geometry, weather and rendering-material checks. Matching real-time captures are under `docs/bridge-v10`, `docs/scenery-v10`, `docs/road-v10` and `docs/weather-v10`. Software-rendered GPU statistics are diagnostic only, not a claim of physical device FPS.
- Independent integrated underpass QA retained 99.95% red-car and 98.57% lower-lane probe contrast in the primary formerly invisible landscape view (V9: 0% both). A second view and portrait also restored visibility; upper-deck and exit controls reported zero cutaway. The final cliff refinement removed vertical grass stretching at the same camera without a geometry or draw-count change. See `docs/qa-v10` and `docs/scenery-v10/cliff-before-after.webp`.
- A genuine mobile-emulated five-car rain race loaded in 3D and reached 48.3 km/h with throttle 1 / brake 0, the red car centered to floating-point precision. Mid-race landscape-to-portrait rotation retained game time and released the touch pointer safely. Physical phone frame rate remains a hardware testing task.
- At the independently sampled five-car wet desktop fixture, 1920×1080 output at 75% render scale (1440×810 framebuffer) submitted 976,388 triangles / 149 draws, versus 986,986 / 136 in V9. These are matched software-WebGL render-budget counters, not a measured real GPU 60 FPS guarantee. Underpass primary 604,081 triangles / 116 draws.

## V11: orientation-safe menu and race
- Mobile never requests DOM fullscreen, which could leave some Android in-app browsers in landscape. It fills the actual responsive viewport; installed mode is explicitly `standalone` with `orientation: "any"`, and the startup/focus/fullscreen/orientation handlers release any legacy lock. Desktop retains fullscreen support.
- One scrollable menu has a stacked portrait layout and a compact two-column landscape layout. All running and paused race settings remain accessible, with no sideways scrolling. Native fullscreen controls are desktop-only.
- Renderer, camera, touch input and menu size follow the live CSS layout box using resize, visual viewport, orientation, fullscreen and ResizeObserver events, not the physical display ratio. Rotation preserves race state, settings, camera yaw and user-relative zoom.
- Regression tests reject orientation locks, mobile native fullscreen, and missing manifest orientation; 103 automated tests passed.
- To reproduce the mobile browser integration test: run `npm ci && npm run build`, serve the project directory with `python -m http.server 4189`, install Python Playwright/Chromium, and run `python tools/qa-v11-orientation.py`. Set `CHROMIUM_PATH` if using a specific browser executable. The test uses actual Chromium device orientation overrides; it does not certify Android OS or an older cached installed app's orientation metadata.
- Verified in real WebGL mobile Chromium: 411×911 portrait menu → 844×390 landscape menu → 640×360 short landscape → 320×568 compact portrait → portrait; selected hard difficulty and three racers retained. Start portrait, rotate during race, pause landscape, rotate paused menu to portrait and resume. Every tested core menu fit horizontally; tall phone and both landscape views fit without vertical scrolling, compact portrait scrolled normally. Zero calls to native fullscreen or orientation lock throughout, with successful orientation unlocks and correct 3D camera aspect each time.

## V12: real night mode and road-aligned GT3 presentation
- Night uses subdued moonlight and a much darker environment, with actual moving low-beam spotlights on all racers. Both lamps are separate on the normal five-car grid; the light count is capped at twelve, and a lower-cost mode still lights the road for every car. Emissive headlamps/tail lamps and the actual light beams follow the chassis.
- Wheels and body now align to the authored road's **world-space** normal, independent of the GT3's yaw. Banked turns, steep grades and the jump ramp no longer inherit the wrong sideways pitch when the car drifts. Sprung roll, headlights and contact shadows use the same frame. Existing camera, physics and car geometry retained.
- In the actual matched night WebGL scene, lamps illuminate the forward road over tenfold compared with lamp intensity off (same camera, lighting and materials). Default five-car night view submits 569,582 triangles / 142 draws, compared with 569,514 / 141 in V11. This is a rendering-budget comparison, not a physical device FPS claim.
- 111 tests pass, including 3,000 route/heading combinations and paired-light coverage for all racer counts. The [night comparison](docs/night-ground-v12/night-before-after.jpg) and [same-camera slope comparison](docs/night-ground-v12/road-angle-before-after.jpg) are real in-game images.

## V13: bridge-only cutaway and more responsive racing
- Transparency is restricted to the exact banked footprint of a physically higher, non-adjacent road above the player's car. No terrain cutaway on open road or the upper bridge deck, including the exposed waterfall turn. Within the bridge edge, the existing smooth view-dependent lower-road cutaway still works.
- More agile player steering, with faster left/right response and less delay reversing yaw while preserving suspension limits and precision at small joystick movements. Full travel remains unassisted. Straight-line manual maximum is now 95 km/h (26.4 m/s).
- Stronger opponents use the same car physics and a better traffic-aware racing line. Hard is now default, and all four difficulty levels are selectable without restarting a paused race; settings persist. Mixed-difficulty runs do not overwrite fixed-difficulty personal records.
- All 117 tests pass. In deterministic five-car races, new winning times were Easy 225s, Normal 188s, Hard 177s, Expert 167s (previous Normal 248s). Verified actual WebGL exposed/bridge/upper views and a real paused Hard → Expert change without resetting progress; see [V13 QA](docs/bridge-steering-v13/README.md).

## V14: live tilt-shift camera studio
- Adjustable linear miniature, radial focus and true depth-of-field modes. Tune blur, sharp band/radius, feather, angle and focus position; optical mode exposes depth rather than screen-space angle. Compare the original image without altering saved settings; reset in one tap.
- Actual 3D race-scene preview renders live at a compact 16:9 size (not concept artwork). The race and mobile viewport remain unchanged when closing the studio; settings persist on the device.
- Removed Track View, Recover and bottom descriptive text from the menu. Portrait and landscape remain supported.
- Screen-space modes use separable Gaussian sampling with no extra scene render. Optical mode is a more expensive optional depth pass. The effect is off by default.
- See [real game preview comparison](docs/tilt-studio-v14/live-preview-comparison.jpg) and [mobile camera studio](docs/tilt-studio-v14/mobile-studio.jpg). 122 automated tests passed.

## V15: camera-line visibility and natural handling
- Elevated road occlusion is evaluated along the camera sightline, not only when the car physically enters a bridge footprint. A small per-fragment car visibility aperture protects the car immediately; an exact indexed elevated-road intersection extends the cutaway around the lower racing line. Both masks preserve actual same-height geometry and the player's road branch.
- The real car is visible through overhead roads, gantries and high foreground structures when they actually obstruct the camera. No additional render pass, duplicate geometry or screen readback. The exposed waterfall remains unchanged.
- Natural handling: parked steering no longer moves/rotates the car, brake traction responds to weather and actual velocity, tire force has a combined grip budget, horizontal mid-air motion is ballistic, and reverse is stable.
- [Real matched camera evidence and handling QA](docs/visibility-handling-v15/README.md).
- The former subtle bump is now a full-width 7.76 m asphalt stunt ramp, 1.32 m high, with structural supports, colored curbs, a white direction arrow and yellow lip. Real momentum-driven launch and marked landing zone.
- Missed jumps reset at a clear landing-area location at exactly 0 km/h, without incrementing the lap; the car flickers for 0.5 seconds. Successful landings retain speed. [Actual ramp and QA](docs/stunt-ramp-v15/README.md).
- 136 integrated tests passed; actual WebGL captured the elevated-road fix and verified a missed landing and car flicker. Physical-device FPS is not claimed.

## V16: Cascade Cove over-road gap jump
- The upper route is now physically disconnected across the lower racing road. A 2.10 m raised takeoff and 1.55 m raised receiving ramp flank an 8.2 m air gap; the lower road and its original racing line remain intact.
- Both asphalt decks use the same banked height profiles as the fixed-step simulation, with eased entry/exit, visible kerbs, arrows, hazard stripes and solid end faces. Start/finish and the gantry move to the next solid section.
- Valid landings preserve speed and apply suspension response; a short/off-line jump respawns in a clear receiving-ramp lane at 0 km/h, with a 0.5 second flicker. Camera occlusion uses the real remaining deck footprint, not a virtual bridge across the gap.
- [In-game screenshot and verification](docs/gap-jump-v16/README.md).

## V18: sharper handheld rendering and full lower-road visibility
- Adaptive rendering now considers the display's physical pixel density and a capped pixel budget rather than limiting every phone to one CSS pixel per game pixel. A stable 60 Hz frame cadence counts as healthy; resolution can rise with sustained headroom. For a high-density 390×820 CSS viewport at DPR 2.37, Auto starts near 610×1282 and can rise toward 776×1632, instead of 292×615 at the old starting ratio. Actual device FPS remains hardware-dependent.
- Mobile workload stays bounded: retain the sharper player mesh at close racing distance while capping opponent and distant scenery LOD decisions to CSS-scale screen size, and suspend bloom before sacrificing scene pixels. Existing multisampled scene and mip/trilinear/anisotropic material filtering are retained; the tilt-shift composer also uses multisampled render targets.
- The bridge cutaway follows a 43.5 m lower-route corridor across its full width, detecting true elevated-road intersections along the visible upcoming lane, not just the car's center sightline. The complete roadway is revealed smoothly without a moving circular dither hole. Same-level lower road, cars, exposed waterfall and upper deck when driving on it remain protected. Existing track, assets, physics, camera, steering and audio are unchanged.

### V25 — faster startup and high-speed handling
- Single bundled game entry, concurrent texture/mesh/route preparation, progressive loading phases, and content-verified browser asset caching for repeat visits.
- Smooth top-speed reduction from 95 to 86.4 km/h on level roads; increased high-speed front tyre authority with drift-safe recovery and faster countersteering. Existing visual assets, suspension, tracks, ramp, controls and camera stay intact.
- See [V25 verification](docs/startup-handling-v25/README.md) for comparative fixed-step measurements and browser limitations.

### V27 — Roll With the Tide
The owner-selected Mozart recording plays automatically on the first permitted browser gesture and continues through the menu, countdown and race; the existing Music checkbox still mutes or resumes it. No Personal radio menu or file picker remains. The original score is a fallback only if the authorized MP3 is unavailable (for example in a public source checkout).

Drive Maniac is a personal, noncommercial hobby game. The soundtrack is separately restricted: [music provenance and terms](licenses/mozart-soundtrack.md). The hosted Site includes the authorized copy, but the public GitHub repository intentionally excludes it. For a local source build, use your own authorized copy of the specified MP3 if you have one, or the original score will play.

V27 also adds three RPM-normalized layers from a real Porsche 997 GT3 RS acceleration recording (Edvvc; [CC BY-SA 3.0 provenance](licenses/gt3-engine-sound.md)). Sample pitch and crossfades follow current engine RPM and opponent Doppler. Sequential upshifts cut ignition and drop to the next gear ratio sharply; downshifts blip revs with mechanical clacks. The original synthesized voice is a quiet support/fallback. Simulation, brakes, speeds and graphics are unchanged.

Verification: 203 automated checks passed. Cloud browser actually decoded the three GT3 engine loops and played the selected music continuously from menu through race start and driving; mute/resume preserved the playhead. The cloud browser used the 2D fallback because WebGL is disabled there; physical 3D/audio balance on phone and PC remains for player testing.


### V28 — World Tour and Circuit Workshop

Ten selectable closed circuits with distinct environments, custom circuit editor with terrain themes, elevation, road width, asphalt/gravel, weather/night presets, optional launch ramps and local saved layouts. Circuit maps preview before loading; new courses feature two physically matched continuous jump crests. Independent music volume and frame-start resolution resize fix. See [V28 implementation and verification](docs/drive-maniac-world-tour-v28.md).

### V29 — Racing Season

Five progressing championship cups and trophy cabinet; nine distinct rivals; Race Theatre with actual recorded jumps/drifts, multiple cameras and slow motion; two clearly marked track-specific grip hazards per circuit; animated crowds and themed moving scenery; physical-contact audio and particles. See [V29 details](docs/drive-maniac-season-v29.md).

### V30 — Multi-level World Tour

Nine rebuilt 1.1–1.3 km technical circuits, 27 physical ramp crests, five true grade-separated flyovers, substantial full-width dirt sections, more distinctive terrain and authored botanical detail, mixed surfaces in the editor, layered route maps and measured GT3 headlight origins. See [V30 implementation and verification](docs/drive-maniac-multilevel-v30.md).

### V31 — Living miniature worlds

Continuous close and middle-distance landscaping, ten verified CC0 terrain/architecture textures, crafted colorful roadside districts, animated service life and genuine distant terrain/sky. Scenery cutaway specifically prevents towers and their glass from hiding the racing view while keeping the roadway intact. See [V31 living-world notes](docs/drive-maniac-living-world-v31.md).

### V52 — Garage, livery studio and simplified race setup

- Choose the original Porsche GT3 or six Rally World cars: Subaru Impreza 22B STi, Audi A3 Pegasus 3 Rally, Toyota GR Yaris Rally WRC, Hyundai i20 WRC, BMW M4 F82, LaFerrari. Imported GLBs preserve 1,000,131 source triangles with uniform scale, source atlas textures, independently rotating wheels, measured headlamp mounts and original source author/license credits (see [garage asset manifest](assets/runtime/garage/manifest.json)). Only the chosen player car is loaded on demand; AI vehicles retain their existing performant GT3 LODs and the approved race physics/difficulty remain unchanged.
- Ten selectable procedural graphic designs (Sunset Racer, Bubble Pop, Prism Attack, Heat Wave, Mixtape 90, Turbo Check, Voltage, Tropical Swell, Candy Rally and Cosmic Disco), plus original liveries. Customize three paint colors and optional number; apply/cancel without interrupting a race, persistent browser-local selection. Conservative base coat masks protect original atlas decals, glass, lights and tyres; those masked models retain parts of their original design. Actual 3D preview rotates, and 2D mode shows an explicitly labeled source-model reference and paint sample.
- Race setup now spotlights the course, car and core race settings. Graphics, handling, vibration, camera controls and audio move into a compact Settings dialog. Menu navigation remains gamepad-friendly; fullscreen still available.
- Source renders are model references, not gameplay screenshots. All imported geometry and original atlas checks are recorded in [garage/verification.txt](assets/runtime/garage/verification.txt); original sources and license conditions in [garage credits](assets/runtime/garage/RALLY-CAR-CREDITS.txt) and [street credits](assets/runtime/garage/RALLY-STREET-CREDITS.md).

### V53 — Owner-supplied livery collection
All ten original 1600 × 1600 WebP artworks supplied in the owner's *Car livery patterns.zip* replace the procedural designs on every playable car. Only the chosen full-resolution artwork is loaded; the gallery uses small thumbnails. Default palette shows the actual source colors, with optional selective base/accent/detail tints and race number. Original model geometry, decals, windows, optics, wheels and PBR finish remain protected. The original factory option is unchanged. Provenance and exact file hashes are recorded in `assets/runtime/garage/patterns/provenance.json`.

### V54 — Vehicle clarity and dedicated Time Trial
- Separate scene and presentation resolutions keep the final image at display density on Auto/Ultra while adaptive scene detail controls 3D workload. Desktop Auto starts at 88% instead of 75%, with a 72% floor instead of 55%; the explicit Performance profile retains the low-resolution escape hatch. Bloom is reduced before scene resolution falls.
- Vehicle LOD follows visible output size, not a temporary render-scale drop. Nearby opponents retain detailed meshes within a bounded full-detail roster. Only the chosen livery gets up to 8× anisotropic sampling. All visible cars are excluded from the independent speed blur with a conservative feathered screen-space region; the same region gets bounded local reconstruction on upscale, without another geometry pass. Edge speed blur, lighting, tilt-shift and camera preferences remain available.
- Battle and Race can be selected from the paused menu; switching modes visibly warns that a fresh race will start. Dedicated Time Trial selects a solo best-lap ghost, hides unrelated multiplayer setup, and restores the former racer count on return. Each completed faster lap becomes the next lap's ghost and persists even if the session ends early. Existing full-race personal-best data is kept and eligible legacy flying laps can seed the new format.
- Native Mesa GLES3 post-processing fixture with the actual user-supplied livery: V53 minimum scene scaling and speed blur versus V54 minimum scene scaling and protected presentation. Mean absolute error against the native stationary fixture fell from 14.055 to 8.160 (41.9%). The protected region is pixel-identical at stationary and maximum speed, while the surrounding edge blur remains active. This is a controlled shader diagnostic, not measured hardware FPS or a gameplay capture.

### V55 — persistent fullscreen

The public entry document now owns native fullscreen while the game runs in a same-origin, full-viewport race document. Changing circuit, launching or exiting a championship, or loading a custom circuit replaces only the race document; the fullscreen element is never destroyed. Mode switching, settings, pause/resume and replay preserve the same display mode. The fullscreen controls still explicitly enter or leave fullscreen, and desktop auto-entry requests a trusted initial gesture as required by browsers. Browser-level Escape and mobile orientation remain under the user's control. The public URL retains the selected track and existing save data stays on the same origin.

### V56 — startup trailer

The supplied 60-second 16:9 video fills the startup viewport, preserving its complete frame on desktop and mobile. The existing game initializes behind it; the intro's Skip button is enabled only after assets, renderer/shader warm-up and menu initialization finish. The game reveals automatically at the video's actual end if ready, or waits for initialization if it is still loading. The introduction plays once per browser tab session, not between races. V57 supersedes muted autoplay: audible video and fullscreen are the defaults. A single Play with sound & fullscreen action is offered where browser activation is required. No silent playback fallback. Media failure gracefully falls back to normal game loading. The video itself is stored locally in the published app, not streamed from Drive.

### V57 — sound on and fullscreen by default
The startup trailer requests audible playback at normal volume. When a browser requires a user gesture, one launch button enables sound and native fullscreen together; unsupported browsers still show the full-viewport layout. Desktop and supported mobile browsers auto-enter fullscreen from the first eligible gesture, preserving natural screen rotation and manual fullscreen exits. The original trailer audio does not overlap menu music; game audio unlocks at the reveal. Skip is still available only after game readiness.

## V66 — Desktop graphics and scene craft
Desktop resolution tiers and real nonblocking GPU timings, unchanged vivid miniature default with optional photographic look, source-preserving tree updates and texture/mesh compression pilots, detailed sun/vehicle shadows and contact shading (opt-in), tyre-polished surfaces, directional paint scuffs and contact sparks, portable custom track import/export and photo capture. Read the [release notes](docs/audit-v66/RELEASE.md) and [ranked visual roadmap](docs/audit-v66/master-roadmap-ledger.md) for evidence and limitations.
