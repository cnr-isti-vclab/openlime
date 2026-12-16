import { singleCtxFields } from './descriptorFields.js';

/** `openlime:image` → LayerImage. No pixel-changing options and no shader modes. */
const imageDescriptor = {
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

export { imageDescriptor };
