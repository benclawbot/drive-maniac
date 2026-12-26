# V12: headlight illumination and coherent road contact

## Night
The old night mode left the daylight hemisphere at 0.79 and showed no direct vehicle lights. V12 uses dark navy sky, subdued moonlight, cool hemisphere 0.18565 and diminished HDR environment 0.09. Real shadowless low-beam spotlights illuminate asphalt, curbs, terrain and other vehicles. Their source positions and aiming follow each vehicle's sprung pose, with individual left/right beams for the default five-car field and combined-beam fallback on the largest grids/low graphics profile. No dynamic shadow maps or extra beam geometry. Daylight has zero active headlamps.

In actual WebGL at the exact same portrait camera/pose (411×807 output, 75% render scale), V11 submitted 569,514 triangles / 141 draws and V12 569,582 / 142, including new tire-contact shadows. The default five cars had 10 true spotlight beams; single car had two. Software-renderer frame times are not physical mobile FPS. Switching only spotlight intensity to zero reduced mean luminance within the sampled central forward-road image region from 83.0 to 8.1 on an 8-bit scale (over 10×); 32,323 screen pixels brightened by over 20. This establishes actual surface illumination, not a fake decal or overlay.

[Matched night before and after](night-before-after.jpg) · [Headlights temporarily off](dm-v12-combined-night-lamps-off.png).

## Vehicle grounding
The road slope and banking were previously applied in the car's yaw frame rather than the track frame. At sideways drift angles, a car could pitch across the road instead of conforming to it. The true surface normal now derives from the authored world-space road tangent and cross-slope, with ramp/lateral grade corrections. The car's horizontal heading is solved against that plane, then suspension is applied locally. Wheel pivots, headlamps and contact shadows use the same basis. Physics, camera freedom and original car geometry are unchanged. The body is slightly closer to the road with tight tire-shadow anchors.

[Matched sideways ramp frame](road-angle-before-after.jpg) uses an identical camera and car yaw in V11/V12. The corrected vehicle follows the actual 14.7° ramp grade even when facing perpendicular to it. A 3,000-case route/heading test verifies a consistent world-plane normal; additional tests cover ramp slope, airborne pitch, angle wrap, paired lights and daylight restoration.

Source screenshots are actual game frames, not reference images or offline render. Browser check: zero page/GLSL errors. Real device 60 FPS remains unverified.
