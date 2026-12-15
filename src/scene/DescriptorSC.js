import { singleCtxFields } from './descriptorFields.js';

/**
 * `openlime:sc` → LayerSC. Same single-uri package model as RTI (info.json entry).
 * Modes mirror ShaderSC; `normals` is intentionally not exposed.
 */
const scDescriptor = {
	type: 'openlime:sc',
	layerType: 'sc',
	sourceBinding: 'single',
	knownOptions: [],
	defaultShader: 'sc',
	shaders: ['sc'],
	modes: [
		'light',
		'grayscale',
		'edge',
		'response-coherence',
		'response-coherence-normalized',
		'dictionary-response-transfer',
		'dictionary-response-transfer-intensity',
		'atlas-intensity-power',
		'dominant-family',
		'debug',
		'avg',
		'idx00',
		'idx01',
		'coef00',
		'coef01',
		'dictionary'
	],
	parameters: {},
	controls: ['light'],
	sourceFingerprint() {
		return {};
	},
	buildLayerFields(ctx) {
		return singleCtxFields(ctx);
	}
};

export { scDescriptor };
