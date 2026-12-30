# V30 — Multi-level World Tour

The nine generated routes have been rebuilt as longer, more technical closed loops. Cascade Cove's authored course remains unchanged. Original layouts take inspiration from the user's supplied miniature drift-circuit references, with nested bends, mountain switchbacks, asymmetric hairpins, sweeping city routes and grade-separated intersections rather than perimeter rings.

| Course | Length per lap | New ramps | Flyovers | Surface |
|---|---:|---:|---:|---|
| Glacier Pass | 1,281 m | 3 | 0 | Snow / asphalt |
| Neon Midnight | 1,300 m | 3 | 2 | Asphalt |
| Golden Harvest | 1,290 m | 3 | 0 | Mixed asphalt/dirt |
| Rainforest Run | 1,103 m | 3 | 1 | Mixed wet asphalt/mud |
| Red Rock Rally | 1,146 m | 3 | 0 | Full gravel |
| Harbour Rush | 1,289 m | 3 | 0 | Asphalt |
| Sakura Gardens | 1,164 m | 3 | 0 | Asphalt |
| Maple Ridge | 1,137 m | 3 | 1 | Mixed asphalt/dirt |
| Lagoon Sprint | 1,168 m | 3 | 1 | Mixed asphalt/dirt |

## Road topology and surfaces

- Five new real overpasses across four courses, including two in Neon Midnight. Centerline clearance is 6.60–7.16 m, with separate road decks, girder thickness and guarded piers; terrain is constrained below the lowest driving layer. Cars on different levels keep independent route progression. The existing camera cutaway now works on the new elevated courses.
- Twenty-seven launch and catch crests use actual route heights/grades. Tight bends are measured and smoothed before equal-arc resampling. Rivals anticipate braking and ballistic catch geometry rather than teleporting or receiving hidden extra grip.
- Four mixed courses use full-width physically responsive dirt sectors. A seven-metre smooth transition feeds each wheel's traction, PBR scanned-soil treatment, wet mud, dust, tyre marks and audio. Existing full-gravel behavior remains intact. The editor preserves legacy layouts and supports mixed road surface; arbitrary new grade-separated crossings in the editor are not supported in this version.
- Selectable circuit previews and live minimap show elevated spans in blue/white casing, dirt in tan, jumps in yellow. Personal-best storage keys distinguish redesigned layouts; original Cascade times are preserved.

## Living terrain and light

The generated worlds now reuse the original authored botanical GLBs at camera-appropriate LODs, with textured leaves, fall/cherry/snow palettes, planted clumps, ferns, roadside flower glades and litter. Multi-scale ground scans, irregular water banks and relief, richly dressed themed structures, instanced props and layered scenery replace uniform open grass. Existing art scans and car models remain unchanged. Generated bridge supports, retaining walls and roadside objects avoid active racing corridors.

Measured clear-lens geometry drives both headlights. The real direct lights stay within the existing light budget; a shader-only paired fan starts from the actual front lights, follows suspension and steering orientation, reaches the road/shoulder and falls off smoothly. Deck-height and surface-normal rejection prevent a floating pool on another level. No extra rendered pass or texture is needed for the projected fan.

## Validation and limitations

The real fixed-step race simulation was exercised in 40 standard five-car races and ten maximum-grid ten-car Hard races: 300 finishers, 1,500 laps, strictly ordered difficulty results on every standard course, zero layer/lap discontinuities. 4,197 launches, 4,166 successful landings, 31 misses. Missed landings remain a normal race penalty, not a teleport exploit. Independent tests cover bridge collision separation, branch-aware progression, actual terrain clearance at lane vertices, road topology, mixed grip, stored editor layouts, championship progression, replay and measured headlight lens positions.

Full expanded materials were linked in Mesa GLES software graphics; browser menu and 2D compatibility-mode race were exercised separately. This does not establish actual 3D FPS or final perceptual quality on integrated hardware. Actual mobile/desktop visual confirmation remains required. No soundtrack redistribution in this public source repository; the previously authorized hosted copy remains unchanged.
