import { layoutOf } from './descriptorFields.js';

/** Role order LayerBRDF walks when it builds rasters and samplers. */
const CHANNEL_ORDER = ['kd', 'ks', 'normals', 'gloss'];

const COLOR_SPACES = ['linear', 'srgb'];

function isNumber(value) {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNumberList(value, length) {
	return Array.isArray(value) && value.length === length && value.every(isNumber);
}

function reject(diagnostics, path, message) {
	diagnostics.push({
		severity: 'error',
		code: 'RENDERER_OPTION',
		path,
		message
	});
}

/**
 * `openlime:brdf` → LayerBRDF. One layout, several channel URLs.
 * `kd` and `normals` are required. `ks` and `gloss` are optional.
 * Tuning options change the shader, not the tiles, so they stay out of the source key.
 */
const brdfDescriptor = {
	type: 'openlime:brdf',
	layerType: 'brdf',
	sourceBinding: 'channels',
	channelRoles: {
		required: ['kd', 'normals'],
		optional: ['ks', 'gloss']
	},
	knownOptions: ['colorspaces', 'brightness', 'gamma', 'alphaLimits', 'monochromeMaterial', 'kAmbient'],
	defaultShader: 'brdf',
	shaders: ['brdf'],
	modes: ['color', 'diffuse', 'specular', 'normals', 'monochrome'],
	parameters: {},
	controls: ['light'],
	validateOptions(options = {}, path, diagnostics) {
		const colorspaces = options.colorspaces;
		if (colorspaces !== undefined) {
			const base = path + '/options/colorspaces';
			if (!colorspaces || typeof colorspaces !== 'object' || Array.isArray(colorspaces)) {
				reject(diagnostics, base, 'BRDF option "colorspaces" must be an object.');
			} else {
				for (const key of Object.keys(colorspaces)) {
					if (key !== 'kd' && key !== 'ks') {
						reject(diagnostics, base + '/' + key, `BRDF colorspace "${key}" is not used.`);
					} else if (!COLOR_SPACES.includes(colorspaces[key])) {
						reject(diagnostics, base + '/' + key, `BRDF colorspace "${key}" must be "linear" or "srgb".`);
					}
				}
			}
		}
		if (options.brightness !== undefined && !isNumber(options.brightness)) {
			reject(diagnostics, path + '/options/brightness', 'BRDF option "brightness" must be a number.');
		}
		if (options.gamma !== undefined && !isNumber(options.gamma)) {
			reject(diagnostics, path + '/options/gamma', 'BRDF option "gamma" must be a number.');
		}
		if (options.kAmbient !== undefined && !isNumber(options.kAmbient)) {
			reject(diagnostics, path + '/options/kAmbient', 'BRDF option "kAmbient" must be a number.');
		}
		if (options.alphaLimits !== undefined && !isNumberList(options.alphaLimits, 2)) {
			reject(diagnostics, path + '/options/alphaLimits', 'BRDF option "alphaLimits" must be two numbers.');
		}
		if (options.monochromeMaterial !== undefined && !isNumberList(options.monochromeMaterial, 3)) {
			reject(diagnostics, path + '/options/monochromeMaterial', 'BRDF option "monochromeMaterial" must be three numbers.');
		}
	},
	validateChannels(channels, path, diagnostics) {
		const layouts = new Set(Object.values(channels).map(source => layoutOf(source)));
		if (layouts.size > 1) {
			diagnostics.push({
				severity: 'error',
				code: 'CHANNEL_LAYOUT',
				path: path + '/sources',
				message: 'BRDF channels must share one layout type.'
			});
		}
	},
	sourceFingerprint() {
		return {};
	},
	buildLayerFields(ctx) {
		const channels = {};
		let layout = 'image';
		for (const role of CHANNEL_ORDER) {
			const source = ctx.channels?.[role];
			if (!source) continue;
			channels[role] = ctx.resolveUrl(source);
			layout = layoutOf(source);
		}
		const options = ctx.renderer?.options || {};
		const fields = { channels, layout };
		for (const key of ['colorspaces', 'brightness', 'gamma', 'alphaLimits', 'monochromeMaterial', 'kAmbient']) {
			if (options[key] !== undefined) fields[key] = options[key];
		}
		return fields;
	}
};

export { brdfDescriptor };
