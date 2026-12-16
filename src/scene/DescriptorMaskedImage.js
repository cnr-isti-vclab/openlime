import { singleCtxFields } from './descriptorFields.js';

/** Raster formats the masked-image sampler can declare. The layer still samples the red channel. */
const FORMATS = ['float', 'vec3', 'vec4', 'uvec3', 'uvec4'];

/**
 * `openlime:maskedimage` → LayerMaskedImage. One scalar image.
 * Zero is the mask and is drawn red. The scale and the bilinear sample stay in the layer shader.
 */
const maskedImageDescriptor = {
	type: 'openlime:maskedimage',
	layerType: 'maskedimage',
	sourceBinding: 'single',
	knownOptions: ['format'],
	defaultShader: 'scalarimage',
	shaders: ['scalarimage'],
	modes: [],
	parameters: {},
	controls: [],
	validateOptions(options = {}, path, diagnostics) {
		if (options.format !== undefined && !FORMATS.includes(options.format)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/format',
				message: 'Masked image option "format" must be "float", "vec3", "vec4", "uvec3", or "uvec4".'
			});
		}
	},
	sourceFingerprint(ctx) {
		const options = ctx.renderer?.options || {};
		return { format: options.format || 'vec4' };
	},
	buildLayerFields(ctx) {
		const options = ctx.renderer?.options || {};
		const fields = singleCtxFields(ctx);
		if (options.format !== undefined) fields.format = options.format;
		return fields;
	}
};

export { maskedImageDescriptor };
