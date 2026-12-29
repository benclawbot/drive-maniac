# V22: Atmospheric depth and mountain runoff

Inspired by [the six rendering techniques tutorial](https://youtube.com/shorts/yX46otdY6KE) and [original detailed guide](https://www.itsflxkzy.com/free/jet-prompts/?s=yt-jet), adapting its offline rendering ideas to existing real-time Three.js. The guide's offline render is not FPS evidence.

- `src/atmosphere.js`: weather-specific distance haze with height-dependent extinction, a 43-metre completely clear view-space corridor, a soft 8-metre onset, and reduced haze in elevated overview cameras. Use the existing HDR-compatible fog uniform, one interpolated height and small analytic calculation. No additional render pass, alpha/depth/visibility edits, volumetrics, or texture.
- `tools/bake-erosion-detail.py`: derive runoff from actual 56,160 terrain vertices using multi-directional downhill flow and discharge-dependent sediment transport/deposition. Bake RGB scour/deposition/protection at 256². Protect road and coast (12,310 road texels zero; 8,032 active channel and 4,331 deposition texels); no geometry edits. One additional terrain-only texture sample, 27,868 bytes. The atlas is a material detail approximation, not simulated geometry erosion. Reproduction sha256: `00635619ee0a839e7d7c9aa8efcb976a3882108a397b79ef4d260f289cf2b916`.
- Existing Bloodshot spectral water, physically based car/road and cloud/HDRI environment, exact GT3/terrain source shape and previous bridge/foliage camera cutaway preserved. Physics, controls and route unchanged.

## QA

183 automated tests passed; 33 fully expanded Three GLSL vertex/fragment variants compile/link in native Mesa GLES3.2 llvmpipe (including Bloodshot ocean and weather/visibility combinations). Matched actual course/GT3/foliage/water geometry diagnostic used the exact atmosphere and erosion tint functions with simplified materials/lighting; no claim of a gameplay capture or physical device performance. At 960×540 station 200, the centre of the native fixture is bit-identical with atmosphere enabled, and 12.75% of pixels change by more than four 8-bit levels; runoff changes 0.95% by more than two levels. At 480×840 and portrait follow distance 38 m, centre remains 99.98% identical, and 22.62% change with atmosphere and 6.70% with runoff. In the previous problem canopy pose station 325, the car-centre region matches the no-foreground clear reference 100% after V22; 14.15% of frame shows >2-level runoff changes in this view. Physical-device frame-time and actual browser 3D quality still require verification.

```sh
npm ci
python tools/bake-erosion-detail.py
npm test
npm run build
EGL_PLATFORM=surfaceless python tools/validate_visibility_gl.py
```

Reproduce the matched native material diagnostics (not gameplay screenshots):

```sh
python tools/preview_atmosphere_v22.py
VIS_WIDTH=480 VIS_HEIGHT=840 VIS_DISTANCE=38 VIS_OUTPUT=/tmp/dm22-portrait python tools/preview_atmosphere_v22.py
VIS_STATION=325 VIS_YAW=3.141592653589793 VIS_ELEV=.655 VIS_DISTANCE=22 VIS_FOREST_RADIUS=30 VIS_OCCLUSION=1 VIS_OUTPUT=/tmp/dm22-canopy python tools/preview_atmosphere_v22.py
```
