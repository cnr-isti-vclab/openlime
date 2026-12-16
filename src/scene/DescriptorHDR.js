import { singleCtxFields } from './descriptorFields.js';

/** Formats Raster16Bit can store. Radiance files are uploaded as rgba16f. */
const FORMATS = [
	'r16f', 'rg16f', 'rgb16f', 'rgba16f',
	'r16ui', 'rg16ui', 'rgb16ui', 'rgba16ui',
	'r16i', 'rg16i', 'rgb16i', 'rgba16i',
	'depth16'
];

/**
 * `openlime:hdr` → LayerHDR. One URI.
 * `loader: "radiance"` tells the factory to decode a Radiance .hdr file.
 * Tone-mapping values are preset controls, not constructor options.
 */
const hdrDescriptor = {
	type: 'openlime:hdr',
	layerType: 'hdr',
	sourceBinding: 'single',
	knownOptions: ['format', 'autoWhitePoint', 'loader'],
	defaultShader: 'hdr',
	shaders: ['hdr'],
	modes: ['reinhard', 'aces', 'exposure', 'balanced'],
	parameters: {},
	controls: ['whitePoint', 'shadowLift', 'acesContrast', 'exposure', 'highlightCompression'],
	validateOptions(options = {}, path, diagnostics) {
		if (options.format !== undefined && !FORMATS.includes(options.format)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/format',
				message: `HDR option "format" must be a 16-bit raster format.`
			});
		}
		if (options.autoWhitePoint !== undefined && typeof options.autoWhitePoint !== 'boolean') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/autoWhitePoint',
				message: 'HDR option "autoWhitePoint" must be a boolean.'
			});
		}
		if (options.loader !== undefined && options.loader !== 'radiance') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/loader',
				message: 'HDR option "loader" must be "radiance".'
			});
		}
		if (options.loader === 'radiance' && options.format !== undefined && options.format !== 'rgba16f') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/format',
				message: 'A Radiance HDR file is uploaded as format "rgba16f".'
			});
		}
	},
	sourceFingerprint(ctx) {
		const options = ctx.renderer?.options || {};
		return {
			format: options.format || 'rgba16f',
			loader: options.loader || ''
		};
	},
	buildLayerFields(ctx) {
		const options = ctx.renderer?.options || {};
		const fields = singleCtxFields(ctx);
		if (options.format !== undefined) fields.format = options.format;
		if (options.autoWhitePoint !== undefined) fields.autoWhitePoint = options.autoWhitePoint;
		if (options.loader !== undefined) fields.loader = options.loader;
		return fields;
	}
};

export { hdrDescriptor };
