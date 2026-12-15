import { singleCtxFields } from './descriptorFields.js';

/** `openlime:rti` → LayerRTI. `normals` changes the rasters, so it is part of the source key. */
const rtiDescriptor = {
	type: 'openlime:rti',
	layerType: 'rti',
	sourceBinding: 'single',
	knownOptions: ['normals'],
	defaultShader: 'rti',
	shaders: ['rti'],
	modes: ['light', 'normals', 'diffuse', 'gray_diffuse', 'specular'],
	parameters: { specularExponent: 'setSpecularExp' },
	controls: ['light'],
	validateOptions(options = {}, path, diagnostics) {
		if (options.normals !== undefined && typeof options.normals !== 'boolean') {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/normals',
				message: 'RTI option "normals" must be a boolean.'
			});
		}
	},
	sourceFingerprint(ctx) {
		return { normals: ctx.renderer?.options?.normals === true };
	},
	buildLayerFields(ctx) {
		return {
			...singleCtxFields(ctx),
			normals: ctx.renderer?.options?.normals === true
		};
	}
};

export { rtiDescriptor };
