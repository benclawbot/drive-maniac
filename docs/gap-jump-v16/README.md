# V16 — over-road gap jump

Cascade Cove's real upper crossing (sample 997) has been cut away, with the lower route (~12 m below the original bridge) preserved. The new launch rises 2.10 m; reception rises 1.55 m and merges into the existing road. The 19-station gap spans 8.19 m along the route. The start/finish moved to station 130 to put the entire selectable grid on solid road.

![Actual real-time WebGL view](gap-jump.jpg)

Validation: 138 automated tests. Dry/wet/snow centered jumps from 43.2–95.0 km/h land, with low-speed and off-axis misses resetting at 0 km/h and flickering exactly 0.5 simulation seconds. All full-race tests complete. The actual elevated footprint is absent over the new opening; nearby raised lips retain true occlusion handling.

Browser evidence: [QA log](browser.log). The screenshot is produced by the playable Three.js renderer on software WebGL. Physical handset FPS is not measured here.
