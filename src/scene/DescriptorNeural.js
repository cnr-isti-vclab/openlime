import { singleCtxFields } from './descriptorFields.js';

/**
 * `openlime:neural` → LayerNeuralRTI. Config JSON + plane tiles (single-uri package).
 * Shader modes are not used; presets pick `neural` or `standard`.
 */
const neuralDescriptor = {
	type: 'openlime:neural',
	layerType: 'neural',
	sourceBinding: 'single',
	knownOptions: ['convergenceSpeed', 'maxTiles', 'adaptiveRelight'],
	defaultShader: 'neural',
	shaders: ['neural', 'standard'],
	modes: [],
	parameters: {},
	controls: ['light'],
	validateOptions(options = {}, path, diagnostics) {
		if (options.convergenceSpeed !== undefined && typeof options.convergenceSpeed !== 'number') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/convergenceSpeed',
				message: 'Neural option "convergenceSpeed" must be a number.'
			});
		}
		if (options.maxTiles !== undefined && typeof options.maxTiles !== 'number') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/maxTiles',
				message: 'Neural option "maxTiles" must be a number.'
			});
		}
		if (options.adaptiveRelight !== undefined && typeof options.adaptiveRelight !== 'boolean') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/adaptiveRelight',
				message: 'Neural option "adaptiveRelight" must be a boolean.'
			});
		}
	},
	sourceFingerprint() {
		return {};
	},
	buildLayerFields(ctx) {
		const options = ctx.renderer?.options || {};
		const fields = singleCtxFields(ctx);
		if (options.convergenceSpeed !== undefined) fields.convergenceSpeed = options.convergenceSpeed;
		if (options.maxTiles !== undefined) fields.maxTiles = options.maxTiles;
		if (options.adaptiveRelight !== undefined) fields.adaptiveRelight = options.adaptiveRelight;
		return fields;
	}
};

export { neuralDescriptor };
