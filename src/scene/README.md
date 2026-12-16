# Loading a scene

The new path lives alongside `ManifestLoader`. Flat manifests stay on the old loader. An `openlime-asset` or `openlime-scene` document does not go through `mergeManifests`.

## Two documents

`openlime-asset` is the frozen package: a graph of nodes, sources, presets, and lens profiles. The root is always a group, has no `toParent`, and declares `spatial.space.id`.

`openlime-scene` is the camera world: a flat list of instances, each with its own placement. The same asset can appear more than once. Scene space matches the camera: origin at the center, x to the right, y up. A CRS is only a label: version 1 does not reproject, and a CRS that differs from the parent's is a load error (`CRS_INCOMPATIBLE`). An `affine2d` transform is rejected (`TRANSFORM_AFFINE_UNSUPPORTED`).

`SceneSession.openLegacy` imports a flat manifest into a synthetic asset. Events, plugins, and connections are dropped. The conversion is one way.

`open` does not fetch `instance.url`: the host passes documents it has already read. A relative URI stays as stored until the host supplies `resolveUrl`. `sources.*.layout.type` (`image`, `deepzoom`, `deepzoom1px`) is forwarded to the layer. The loader does not read the `.dzi`: tile size and overlap come from that file.

## State and graph

The live graph is the interface. A group does not draw: its toggle hides or shows the subtree and leaves the descendants' flags unchanged. Effective visibility is `effective(child) = effective(parent) && enabled(child)`; in an exclusive group a child is active only when it is the selection. If `required` is omitted, the group is required and a missing selection is repaired to the first child.

State is separate from the documents. Each command clones the state and restores it if it throws. A successful command publishes once.

Point order is: the node's local transform, then the ancestors, then the instance placement. `compose` applies this similarity first and then the argument.

## Classes

### `SceneSession`

Opens the documents and owns the graph and the state.

- `SceneSession.open(scene, { assets })` opens a scene. Missing assets are passed in `assets`, indexed by id. An inline `document` on the instance wins and must have the same id.
- `SceneSession.openAsset(asset)` mounts one asset with an identity placement.
- `SceneSession.openLegacy(manifest)` imports a flat manifest.

Qualified ids are `''` for the scene, the instance id, and `instanceId/nodeId` for a node. `getNode`, `getParent`, `getChildren`, `getAncestors`, and `getDescendants` read the graph. `effectiveEnabled` is the effective visibility. `assetTransform` stays inside the asset; `worldTransform` adds the placement. `activeLeaves` lists the visible leaves, from the back to the front.

The commands are `setInstanceEnabled`, `setNodeEnabled`, `selectGroupChild`, `setLayerRendering`, `setLayerControl`, `setLensEnabled`, `selectLensChoice`, `setLensControl`, and `setAssetTransform`. `exportState` and `importState` move a snapshot. `addListener` returns the unsubscribe function and is called after a successful command.

### `SceneProjection`

Projects the session onto a target that has `layers`, usually `viewer.canvas`. On each publish it calls `reconcile` and requests one redraw.

`Canvas.layers` holds the leaves, including the hidden ones (`visible: false`). Two instances of the same source share the cache and remain two distinct `Layer` objects. Groups do not become layers.

A lens profile can name `controller`. The allowed values are `openlime:controller-lens` and `openlime:controller-focus-context`. If the field is omitted, the first one is used. The projection does not import the controllers: it passes the id to `createController`, and to `releaseController` when the lens is unmounted.

Lenses sit above every leaf. The center and the radius stay in scene space; `LayerLens` projects them into the viewport at draw time. A lens `coordinateSpace` must be `"asset"`. A `subtree` foreground becomes one `stack` child: its leaves live on `lens.layers` and are not keys of `Canvas.layers`. While a lens is active, the background choice replaces the host's canvas slot without changing the stored rendering. Slot controls apply to that slot only.

The constructor requires `createLayer`. `createLens`, `createController`, `releaseController`, `resolveUrl`, and `getLocalBounds` are optional. `layer(qualifiedId)` returns the leaf's layer. `fitPolicy` (`active`, `all`, `declared`) computes the bounds; with `viewer.autofit: false` the projection does not move the camera.

### `createOpenLIMELayer`, `createOpenLIMELens`, and `createOpenLIMEController`

`createOpenLIMELayer` is the factory for the WebGL viewer. It copies the similarity onto a `Transform` and builds the `Layer` of the type named by the descriptor (`image`, `rti`, `sc`, `neural`, `brdf`, `hdr`, `multispectral`, `maskedimage`). The fields from `buildLayerFields` (`url`, `layout`, `normals`, …) are passed through as they are. Byte loading stays in the `Layer`. Without `sourceLayer` it is the primary layer and replaces `derive()`, so a second context keeps the tiles and receives a new shader. `createOpenLIMELens` builds the `LayerLens` and requires the camera. `createOpenLIMEController` builds `ControllerLens` or `ControllerFocusContext` from the profile id. The projection caller registers it on the pointer manager.

`SceneProjection` does not import these functions: the tests pass fake factories and stay free of the WebGL modules. In the viewer, pass the three functions exported by the bundle.

### `SceneTree`

Draws the graph into a container and turns the controls into session commands. It redraws on every publish. It does not create layers.

### `Similarity`

`Similarity` is the same math as `Transform` (`P' = z * R(a) * P + T`) and does not import `Transform.js`. The projection copies it onto a `Transform` only in `createOpenLIMELayer`.

### Descriptors

A descriptor is the contract for one renderer type. It does not import `Layer`, `Shader`, or `Transform`: it tells the projection which options, shaders, and sources are allowed, and which fields to pass to the layer constructor. There is no base class. Each type is an object in its own file; `descriptors.js` registers them and keeps the shared functions.

| File | Type | Layer | Source |
| --- | --- | --- | --- |
| `DescriptorImage.js` | `openlime:image` | `image` | one URI, shader `standard`, no modes |
| `DescriptorRTI.js` | `openlime:rti` | `rti` | one URI (`info.json`), `normals` option, modes light / normals / diffuse / gray_diffuse / specular |
| `DescriptorSC.js` | `openlime:sc` | `sc` | the same single-URI package as RTI; the modes are those of `ShaderSC`; `normals` is not exposed |
| `DescriptorNeural.js` | `openlime:neural` | `neural` | one URI, shader `neural` or `standard`, options `convergenceSpeed`, `maxTiles`, `adaptiveRelight` |
| `DescriptorBRDF.js` | `openlime:brdf` | `brdf` | `sources` by role: `kd` and `normals` required, `ks` and `gloss` optional; one shared `layout` |
| `DescriptorHDR.js` | `openlime:hdr` | `hdr` | one URI; modes `reinhard`, `aces`, `exposure`, `balanced`; `loader: "radiance"` for an `.hdr` file |
| `DescriptorMultispectral.js` | `openlime:multispectral` | `multispectral` | one `info.json`; `presets` is the id of another source; `ctw` is the name of a preset in that file (without it, RGB is black); modes `rgb` and `single_band` |
| `DescriptorMaskedImage.js` | `openlime:maskedimage` | `maskedimage` | one scalar-image URI; optional `format` (`vec4` when omitted); shader `scalarimage`, no modes |

Image, RTI, SC, neural, HDR, multispectral, and masked image use `sourceBinding: 'single'`: the renderer names `source`, an id in `asset.sources`. BRDF uses `sourceBinding: 'channels'`: `renderer.sources` maps the role to the source id. Channels become URL strings, plus the shared `layout`. If the layouts disagree, loading fails with `CHANNEL_LAYOUT`. Combiner and annotations are not dataset sources.

Descriptor fields:

- `type`, `layerType`, `sourceBinding`, `knownOptions`, `defaultShader`, `shaders`, `modes`, `parameters`, `controls`.
- `sourceFingerprint(ctx)` folds into the share key. RTI puts `normals` there, because it changes the rasters. HDR puts `format` and `loader`. Multispectral puts `colorEncoding`. Masked image puts `format`. The others return `{}`.
- `buildLayerFields(ctx)` returns the extra constructor fields (`url`, `layout`, and the options the layer reads). For a single URI it starts from `singleCtxFields`. BRDF returns `channels` (role → URL) and one `layout`.
- `validateOptions(options, path, diagnostics)` is optional. Image and SC do not declare it. RTI, neural, BRDF, HDR, multispectral, and masked image check the types of their own options.
- `validateChannels(channels, path, diagnostics)` is optional. BRDF uses it to require the same layout on every channel.
- `validateDocument(renderer, sources, path, diagnostics)` is optional and runs at open. Multispectral uses it to require that `presets` names a source with a `uri`.

Shared functions, in `descriptors.js`:

- `descriptorFor(type)` finds the descriptor, or returns `null`.
- `validateRendererOptions` rejects keys that are absent from `knownOptions` (`RENDERER_OPTION`) and, when it exists, calls `validateOptions`.
- `validatePreset` rejects a shader, a mode, a parameter, or a control the descriptor does not offer (`PRESET_SHADER`, `PRESET_MODE`, `PRESET_PARAMETER`, `PRESET_CONTROL`). The visible presets remain only those written in the document.
- `resolveRendererSources` binds the renderer to the asset sources. For `single`, `renderer.source` must have a `uri`. For `channels`, the roles in `channelRoles.required` are required; optional ones are skipped when missing. If the descriptor has `validateChannels`, it is called there.
- `buildSourceKey` is the cache key: type, resolved URI, revision, layout, and fingerprint. Two instances with the same key share the record and remain two `Layer` objects.
- `buildSourceRecord` is the same content, kept for diagnostics.

`descriptorFields.js` exports `layoutOf` (the source's `layout.type`, or `image`) and `singleCtxFields` (resolved `url` and `layout`). It stays outside the registry so descriptors do not import `descriptors.js`.

A new type is a `Descriptor*.js` file plus one line in the `descriptors.js` list. Extend `createOpenLIMELayer` only when the `layerType` is not already registered on `Layer`.

## Minimal use

```javascript
const session = OpenLIME.SceneSession.open(scene, { assets: { [asset.id]: asset } });
const viewer = new OpenLIME.Viewer('.openlime', { background: '#222' });
new OpenLIME.SceneProjection(session, viewer.canvas, {
	createLayer: OpenLIME.createOpenLIMELayer,
	createLens: OpenLIME.createOpenLIMELens,
	createController(spec) {
		const controller = OpenLIME.createOpenLIMEController(spec);
		viewer.pointerManager.onEvent(controller);
		return controller;
	},
	releaseController: controller => viewer.pointerManager.offEvent(controller)
});
new OpenLIME.SceneTree(session, document.querySelector('.tree'));
```

The example with two copies of the same asset, lenses, and the graph drawer is `dist/examples/scene-viewer/`. The gallery with one dataset per descriptor is `dist/examples/scene-adapters/`. The tests are `npm run test:scene`.
