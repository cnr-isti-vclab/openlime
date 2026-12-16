import { singleCtxFields } from './descriptorFields.js';

const MODES = ['rgb', 'single_band'];
const COLOR_ENCODINGS = ['linear', 'srgb'];

/**
 * `openlime:multispectral` → LayerMultispectral. One info.json.
 * The spectral planes are named by that file. `presets` is the id of a
 * second source, the Color Twist Weights JSON. Scene modes are `rgb` and
 * `single_band`. `ctw` names one entry of that JSON; RGB stays black until
 * the layer uploads those weights.
 */
const multispectralDescriptor = {
	type: 'openlime:multispectral',
	layerType: 'multispectral',
	sourceBinding: 'single',
	knownOptions: ['presets', 'colorEncoding', 'defaultMode', 'ctw'],
	defaultShader: 'multispectral',
	shaders: ['multispectral'],
	modes: MODES,
	parameters: {},
	controls: [],
	validateOptions(options = {}, path, diagnostics) {
		if (typeof options.presets !== 'string' || options.presets === '') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/presets',
				message: 'Multispectral option "presets" must name a source.'
			});
		}
		if (options.colorEncoding !== undefined && !COLOR_ENCODINGS.includes(options.colorEncoding)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/colorEncoding',
				message: 'Multispectral option "colorEncoding" must be "linear" or "srgb".'
			});
		}
		if (options.defaultMode !== undefined && !MODES.includes(options.defaultMode)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/defaultMode',
				message: 'Multispectral option "defaultMode" must be "rgb" or "single_band".'
			});
		}
		if (options.ctw !== undefined && (typeof options.ctw !== 'string' || options.ctw === '')) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/ctw',
				message: 'Multispectral option "ctw" must name a preset in the presets file.'
			});
		}
	},
	validateDocument(renderer, sources, path, diagnostics) {
		const id = renderer.options?.presets;
		if (typeof id !== 'string' || id === '') return;
		const source = sources?.[id];
		if (!source?.uri) {
			diagnostics.push({
				severity: 'error',
				code: 'MISSING_SOURCE',
				path: path + '/options/presets',
				message: `Multispectral presets "${id}" need a source with a uri.`
			});
		}
	},
	sourceFingerprint(ctx) {
		const options = ctx.renderer?.options || {};
		return { colorEncoding: options.colorEncoding || 'linear' };
	},
	buildLayerFields(ctx) {
		const options = ctx.renderer?.options || {};
		const fields = singleCtxFields(ctx);
		const presetSource = ctx.asset?.sources?.[options.presets];
		if (presetSource) fields.presets = ctx.resolveUrl(presetSource);
		if (options.colorEncoding !== undefined) fields.colorEncoding = options.colorEncoding;
		if (options.defaultMode !== undefined) fields.defaultMode = options.defaultMode;
		if (options.ctw !== undefined) fields.ctw = options.ctw;
		return fields;
	}
};

export { multispectralDescriptor };
