import { Layer } from '../Layer.js';
import { LayerLens } from '../LayerLens.js';
import { Transform } from '../Transform.js';
import { ControllerLens } from '../ControllerLens.js';
import { ControllerFocusContext } from '../ControllerFocusContext.js';
import '../LayerImage.js';
import '../LayerRTI.js';
import '../LayerSC.js';
import '../LayerNeuralRTI.js';
import '../LayerBRDF.js';
import '../LayerHDR.js';
import '../LayerMultispectral.js';
import '../LayerMaskedImage.js';
import { radianceDataLoader } from '../RadianceHDRLoader.js';

/** Asset controller ids and the classes that implement them. */
const lensControllers = {
	'openlime:controller-lens': ControllerLens,
	'openlime:controller-focus-context': ControllerFocusContext
};

/**
 * Builds a real OpenLIME layer from a projection description.
 * The scene graph keeps a Similarity. This is the copy onto Transform.
 * Without sourceLayer this is a primary layer. derive() calls this function
 * again with that layer as sourceLayer, so the second context keeps the tiles
 * and owns a new shader for that layer type.
 * Descriptor fields (url, layout, channels, normals, …) pass through as-is.
 * @param {Object} options
 * @returns {Layer}
 */
function createOpenLIMELayer(options) {
	const { transform, sourceLayer, loader, ...fields } = options;
	const spec = {
		...fields,
		transform: new Transform({
			x: transform?.x || 0,
			y: transform?.y || 0,
			a: transform?.a || 0,
			z: transform?.z === undefined ? 1 : transform.z
		})
	};
	if (loader === 'radiance') spec.dataLoader = radianceDataLoader;
	else if (loader) throw new Error(`Unsupported HDR loader "${loader}".`);
	if (sourceLayer) spec.sourceLayer = sourceLayer;
	const layer = new Layer(spec);
	layer.derive = (extra) => createOpenLIMELayer({ ...extra, sourceLayer: layer });
	return layer;
}

/**
 * Builds the lens overlay for one profile. The camera is required by LayerLens.
 * Foreground children are attached later and are not passed to the canvas.
 * @param {Object} spec
 * @returns {LayerLens}
 */
function createOpenLIMELens(spec) {
	return new LayerLens({
		camera: spec.camera,
		overlay: true,
		radius: spec.geometry?.radius ?? 100
	});
}

/**
 * Builds the pointer controller named by a lens profile.
 * The caller registers it with the viewer pointer manager.
 * @param {Object} spec
 * @param {string} spec.type - `openlime:controller-lens` or `openlime:controller-focus-context`
 * @param {Layer} spec.lensLayer
 * @param {Object} spec.camera
 * @param {Object} spec.canvas - Required by the focus-context controller
 * @returns {ControllerLens}
 */
function createOpenLIMEController(spec) {
	const type = spec.type || 'openlime:controller-lens';
	const Controller = lensControllers[type];
	if (!Controller) throw new Error(`Unsupported lens controller "${type}".`);
	return new Controller({
		lensLayer: spec.lensLayer,
		camera: spec.camera,
		canvas: spec.canvas
	});
}

export { createOpenLIMELayer, createOpenLIMELens, createOpenLIMEController, radianceDataLoader };
