import { singleCtxFields } from './adapterFields.js';

/** `openlime:image` → LayerImage. No pixel-changing options and no shader modes. */
const imageAdapter = {
	type: 'openlime:image',
	layerType: 'image',
	sourceBinding: 'single',
	knownOptions: [],
	defaultShader: 'standard',
	shaders: ['standard'],
	modes: [],
	parameters: {},
	controls: [],
	sourceFingerprint() {
		return {};
	},
	buildLayerFields(ctx) {
		return singleCtxFields(ctx);
	}
};

export { imageAdapter };
