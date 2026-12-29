# Bloodshot liquid-sheet bake pilot
The unmodified computational body of Bloodshot's `src/sim/fluid/liquid_web.blood`
(MIT, source commit recorded in report.json) runs in a small isolated Blood package.
The type shim is only vector and mesh storage; no rendering host is required.
This models thin sheet tearing and optical thickness, not a full 20-m waterfall CFD.
The original authored island, waterfall mesh and game effects remain intact.
Reproduce with Blood 0.0.23, a working Clang and Python NumPy/Pillow/SciPy:
```
cd tools/bloodshot-waterfall
mkdir -p water-bake
blood run --release
python rasterize.py water-bake ../../assets/pbr/bloodshot-waterfall-v1.png
```
The compositor projects native solver mesh samples, mixes different repeat periods
and generates a paired water-film colour/opacity and normal PNG. No runtime solver.
