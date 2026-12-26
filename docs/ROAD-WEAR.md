# Cascade Cove: road wear prototype

Approved GT3 geometry is unchanged. Road geometry and exact 900-point centerline are unchanged. This pass adds the Poly Haven CC0 asphalt scan (albedo, roughness, normal; see assets/pbr/manifest.json), meters-based UVs, curb erosion, tire rubber, faded edge striping, sealant cracks, matching aggregate repair patches, and loose edge gravel/rubber/leaf scatter.

The deterministic generator assets/generate_road_wear.py produces cascade-wear.json, shared by offline Blender and the Three.js prototype. 4,781 placements use just four geometry/material prototypes; runtime uses four InstancedMesh batches. Six consolidated static detail layers and four curb groups replace many separate meshes; old 450 curb draw groups are reduced to four. Existing physics/route topology is unchanged. No physical device FPS claim: browser rendering was not validated on a GPU-equipped client.

The Blender render is a visual proof of the authored scene. The playable prototype has the road scan and shared scatter data, but the complete GT3 runtime integration remains pending. The provided original GT3 assets are retained privately while redistribution provenance is confirmed.

## Wider safety barriers
The original 0.72m red/white curb is now 1.15m wide (60% wider), extending outward from the original inner edge. The 0.52m round rail is replaced by two 0.72m rolled steel beams on a textured concrete extension, with 300 linked posts, 300 vermilion reflectors and 450 kerb expansion joints. The generator uses the exact same 900-point closed route. The original drivable width, track shape, car assets and car dynamics are unchanged. The shared Three.js implementation includes three additional instanced detail batches; closed rail topology and curb offsets are tested. No physical device performance claim.

## Full circuit art-direction preview
The complete current Cascade Cove road is 545.5m long over 900 closed samples, altitude 3.88–15.18m. An offline overview adds 14 more linked GT3s to the six existing cars, six coastal terrain clusters, 214 tree canopies, coastal rock scatter and the actual lap-trigger checkered stripe. This is the full circuit Blender scene, not a claim that all newly rendered terrain or GT3s are already integrated in the browser.
