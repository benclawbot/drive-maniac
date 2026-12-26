# V1 release gate

## Verified
- 431.24 m closed route with distinct upper/lower crossings. 5,000 offline terrain clearance samples, no violations. Exact 227-source-mesh GT3 geometry preserved; high-detail export retains every face (234,765); separate 58,994-face distance LOD.
- Three 20-car, five-lap full simulation tests completed: dry 274.65 s (97 launches and 97 landings), wet 310.77 s (96/96), snow grip 359.07 s (96/96). Recovery preserves progress; reverse cannot award laps. Twenty distinct finishing ranks.
- 24 automated tests, including GLTF decoding and original-car group checks. NPM build completes.
- Countdown, throttle, speed/time HUD, rank, pause/resume checked on the actual hosted preview entry point in the cloud browser's 2D fallback.
- Real dynamic waterfall sheet UV flow, moving droplets, impact foam rings / mist / water motion, foliage vertex wind, pooled drift particles, tire marks, rain/snow, sound, graphics settings, camera/zoom, touch/gamepad/keyboard.

## Remaining hardware verification
The cloud browser reports GL_VENDOR Disabled, so the 3D WebGL execution path and physical mobile FPS have not been verified there. The native Chromium binary is unavailable in this environment. The public V1 is a first hardware-testing release, not a claim of verified 60 FPS or finished photorealistic water. The browser includes a genuine functional 2D compatibility mode where WebGL fails. Assets decode successfully and original scene proofs were rendered in Blender; the stronger real-time water pipeline awaits hardware validation.

## Scope
One complete race track and five-lap race. The broader track editor, additional circuits, multiplayer and advanced roles/cups remain future releases.
