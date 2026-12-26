# Camera visibility and natural handling

The vertical-footprint condition in V13/V14 was too restrictive: the upper road can intersect an oblique camera sightline even with the vehicle outside the bridge's plan-view footprint. This is a real authored-geometry failure. V15 uses:
- an always-following small screen-space car-silhouette safety cone, evaluated on each actual fragment's world height and relative depth (no extra meshes, draw passes or screen readbacks);
- exact indexed ray/triangle intersection with the elevated, non-adjacent road strip to open a wider lane-shaped window before the bridge and when the camera is behind an upper route;
- a protected local branch and absolute 1.8m vertical floor: the road carrying the car, low curbs and other same-height fragments are never removed; the narrow safety aperture uses a smooth spatial feather with depth-correct coverage dither.

In a full circuit geometry sweep, 126 higher-road triangle intersections were tested, including 104 outside the direct bridge footprint. All corresponding center rays cleared in the new mask, and more than 9,000 same-level probes remained opaque. The captured oblique fixture had 0 central red pixels in V14, 4,555 in V15; draw count and triangles were unchanged at 64 and 422,881. The exposed waterfall comparison retained the exact same 3,375 central red pixels, no extended corridor and the same draw geometry. A high gantry on the upper route can also be locally cleared rather than obscuring the car. The screenshot batch was software-WebGL; no claim of a physical phone frame rate.

The handling review addressed five measured faults: stationary steering no longer creeps, rain/snow braking accounts for reduced grip, the brake opposes actual velocity rather than forced orientation, throttle/braking and road-grade forces no longer accelerate/decelerate the car in air, and reverse is stable. The existing 95 km/h limit, manual input, agile steering and live opponent difficulty are preserved.
