# Bloodshot ocean proof and rebuild

The FFT animation was actually baked with **Bloodshot commit
`c5612c0df46951f28f5bdbe543177db1345400e1`** (MIT, Copyright 2026 Anomaly),
Blood compiler 0.0.23-f3fc22cb0, and Clang 19. No Python/JS substitute
generated the wave atlas. The stand-alone baker uses the upstream
`Ocean.new`, `Ocean.evaluate(t)`, `OceanFrame.sample_cascade`, and underlying
Tessendorf complex FFT, TMA spectrum, directional spreading, choppy
displacement normal, and Jacobian foam code. It removes only unreferenced
mesh/map exports and uses minimal V3/error host plumbing and an equivalent
unit clamp. See `tools/bloodshot-ocean-LICENSE.txt`.

The game's coastline field is a separate, deterministic rasterization of
the **actual indexed terrain triangles** in `hero-course-ao.glb`, inspired
by Bloodshot's bathymetry/SDF model. It uses an anisotropic signed Euclidean
distance transform with half-cell boundary correction. This is not
Bloodshot's native OceanCoast solver.

## Asset contract

- `assets/runtime/ocean-fft-v1.bin`: 2,097,152 bytes.
  SHA-256 `5791e1860ed5b9e9f1baefef12df802f8d825aba46d6755786590b261089e14e`.
  64×64×128 RGBA8 (frame interleaved cascade index 0,1; 64 frames over an
  8-second periodic loop at 8 Hz). RG = signed displaced-surface slopes
  ±1.25; B = signed displacement height ±1.6m; A = Jacobian foam source
  0–1. Linear data, not sRGB. Runtime interpolates adjacent frames and uses
  periodic UV wrapping and per-layer mipmaps.
- `assets/runtime/ocean-coast-v1.bin`: 262,144 bytes.
  SHA-256 `ac4f790305c79afe09e3159b27bba7fc650cf425b2db13a2d94cc8c6499ea02c`.
  256×256 RGBA8, cell-centre samples from x=[–100,100]m and z=[–85,85]m.
  R = water depth 0–8m; G = signed distance ±16m (positive in water);
  BA = normalized outward shoreline gradient encoded [0,1].
- Native solver source SHA-256:
  `ocean_fft.blood` = `712d47917f0e3cb693ef4a74c441b71c65118b148dd356263057b90e446c8613`
  `ocean_bake.blood` = `54cc87c0a351d190b27f441329f4e894815fb5e46081b61b5b7a45010e8a3499`
  `ocean_capillary.blood` = `e9f156cfb61c6f182ed1ee4854b9dcc74c7fab36f722ac0768a0a7c15221`.

## Rebuild

Install the compiler/toolchain from Bloodshot's official documented
process. With a local checkout of the pinned version and its compiler,
run:

```sh
python tools/bake_bloodshot_ocean.py --verify \
  --bloodshot /path/to/bloodshot --blood /path/to/blood
```

Require NumPy and SciPy for the geometry raster. `--verify` regenerates
and checks both outputs byte-for-byte instead of writing; drop it to
regenerate. Set `BLOOD_CACHE_DIR` to a writable directory outside the
source checkout if needed. Native compilation requires Clang 16+.
Both output hashes were reproduced by this command with the same pinned
toolchain.

## Verification and bounds

- Actual solver coarse Hs 1.151m, fine Hs .202m. No height saturation;
  coarse spectral peak values –1.136 to +1.023m.
- 429,440 actual ocean mesh/time samples (rain wave multiplier included):
  water surface vertical extrema –1.371 to +1.425m. Dry vertices and
  far low-poly apron stay fixed. Original road minimum elevation 6.967m.
- Five JS tests cover atlas and loop continuity, coast gradients,
  real-geometry displacement/clearance and shared GPU resources/fallback.
- `tools/ocean-three-programs.mjs` asks the real Three 0.188.0
  WebGLProgram machinery for fully expanded shader source. The native
  GLES preview script compiles/links all 30 complete material program
  variants in Mesa GLES3.2: ocean, paint, tyres, rock, terrain, standard
  road, ramp/hazard, and missing-atlas fallback × plain/PMREM/night.
- `tools/preview_bloodshot_ocean.py` draws matching V19 and current
  original island/ocean meshes through the actual water shader blocks
  under a common simple light/fresnel preview. These are **material
  previews, not full game screenshots**. Set `OCEAN_CLOSE=1 OCEAN_QUICK=1`
  to compare close shoreline; default camera is the real game's sample
  700 follow point with an allowed manual orbit. Mesa llvmpipe 960×540
  median 46.65ms original vs 46.71ms new (balanced ABBA, six batches each
  of eight matched frames). This is not physical device FPS, and not the
  complete Three render workload.
- Added textures 2.25 MiB raw and ~2.92 MiB nominal GPU memory with
  wave mipmaps. Per-fragment runtime sampling: two cascades × two
  neighboring frames, one coast lookup. No draw pass, live FFT or
  network service. Original course, road, collisions and ocean geometry
  topology unchanged. Blooms/lighting handled by existing game.
