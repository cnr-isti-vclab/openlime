# Christ in Pity — scene comparison

Loads HSH / PTM / RBF / SC / Neural encodings of the same capture through
`SceneSession` / `SceneProjection`, stacked with identity transforms.

## Dataset (not in git)

The example expects:

```text
frontend/openlime/dist/assets/ChristInPity/
  t01-hsh27/
  t01-ptm18/
  t01-rbf18/
  sc/
  nrti/
  readme.txt
```

Copy the package from your data store, or symlink it, e.g.:

```bash
cd frontend/openlime/dist/assets
ln -s /path/to/ChristInPity ChristInPity
```

The directory is large (>1 GB) and is gitignored.

## Run

```bash
cd frontend/openlime
npm run build   # or: npm run rollup
npm run dev
# open http://localhost:8080/examples/scene-christ-in-pity/
```

## Note on Neural RTI

Training artifacts under `assets/ChristInPity/nrti/` are not OpenLIME-native.
Convert them with:

```bash
python3 frontend/openlime/scripts/export_nrti_to_openlime.py \
  frontend/openlime/dist/assets/ChristInPity/nrti \
  -o frontend/openlime/dist/examples/scene-christ-in-pity/nrti-openlime
```

That writes `info.json` + `plane_1..3.jpg` for `LayerNeuralRTI`. The scene
already points the neural source at `./nrti-openlime/info.json`.

Default `--colorspace bgr`: training uses OpenCV BGR for GT and planes; OpenLIME
must swizzle the same way or the relight looks cold/blue.

Schema notes / empty template: [`neural-openlime.template.json`](./neural-openlime.template.json).
