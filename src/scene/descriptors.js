/**
 * Registry of renderer descriptors for the main canvas projection.
 * Each type lives in its own Descriptor file. This module keeps the shared
 * checks and the source key. None of these files import Layer or Transform,
 * so the scene tests can run without the WebGL modules.
 *
 * Contract:
 * - `sourceBinding: 'single'` uses `renderer.source` → one entry in `asset.sources`
 * - `sourceBinding: 'channels'` uses `renderer.sources` → role → source id map
 * - `sourceFingerprint(ctx)` folds into the share/derive key (pixel-affecting options)
 * - `buildLayerFields(ctx)` returns Layer constructor fields beyond the common shell
 * - `validateOptions` is optional. Types with no extra checks omit it.
 * - `validateChannels` is optional. A channels descriptor uses it when the sources must agree.
 */

import { imageDescriptor } from './DescriptorImage.js';
import { rtiDescriptor } from './DescriptorRTI.js';
import { scDescriptor } from './DescriptorSC.js';
import { neuralDescriptor } from './DescriptorNeural.js';
import { brdfDescriptor } from './DescriptorBRDF.js';
import { hdrDescriptor } from './DescriptorHDR.js';
import { multispectralDescriptor } from './DescriptorMultispectral.js';
import { maskedImageDescriptor } from './DescriptorMaskedImage.js';
import { layoutOf } from './descriptorFields.js';

const descriptors = [imageDescriptor, rtiDescriptor, scDescriptor, neuralDescriptor, brdfDescriptor, hdrDescriptor, multispectralDescriptor, maskedImageDescriptor];

/** @returns {Object|null} The descriptor for a manifest renderer type. */
function descriptorFor(type) {
	return descriptors.find(descriptor => descriptor.type === type) || null;
}

/** Reject options the descriptor does not know. Unknown options are not passed through. */
function validateRendererOptions(descriptor, options = {}, path, diagnostics) {
	for (const key of Object.keys(options)) {
		if (!descriptor.knownOptions.includes(key)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/' + key,
				message: `Renderer "${descriptor.type}" does not accept option "${key}".`
			});
		}
	}
	if (typeof descriptor.validateOptions === 'function') {
		descriptor.validateOptions(options, path, diagnostics);
	}
}

/** Reject a preset the descriptor cannot apply. Modes the shader knows but the document omits stay unavailable. */
function validatePreset(descriptor, preset, path, diagnostics) {
	if (!preset) return;
	const shader = preset.shader || descriptor.defaultShader;
	if (descriptor.shaders && !descriptor.shaders.includes(shader)) {
		diagnostics.push({
			severity: 'error',
			code: 'PRESET_SHADER',
			path: path + '/shader',
			message: `Renderer "${descriptor.type}" has no shader "${shader}".`
		});
	}
	if (preset.mode && !(descriptor.modes || []).includes(preset.mode)) {
		diagnostics.push({
			severity: 'error',
			code: 'PRESET_MODE',
			path: path + '/mode',
			message: `Mode "${preset.mode}" is not offered by "${descriptor.type}".`
		});
	}
	for (const name of Object.keys(preset.parameters || {})) {
		if (!descriptor.parameters || !Object.prototype.hasOwnProperty.call(descriptor.parameters, name)) {
			diagnostics.push({
				severity: 'error',
				code: 'PRESET_PARAMETER',
				path: path + '/parameters/' + name,
				message: `Renderer "${descriptor.type}" has no parameter "${name}".`
			});
		}
	}
	for (const name of Object.keys(preset.controls || {})) {
		if (!(descriptor.controls || []).includes(name)) {
			diagnostics.push({
				severity: 'error',
				code: 'PRESET_CONTROL',
				path: path + '/controls/' + name,
				message: `Renderer "${descriptor.type}" has no control "${name}".`
			});
		}
	}
}

/**
 * Resolve renderer → source binding for a descriptor.
 * @returns {{ kind: 'single', source: Object } | { kind: 'channels', channels: Object } | null}
 */
function resolveRendererSources(descriptor, renderer, assetSources, path, diagnostics) {
	const binding = descriptor.sourceBinding || 'single';
	if (binding === 'channels') {
		const roles = descriptor.channelRoles || { required: [], optional: [] };
		const required = roles.required || [];
		const optional = roles.optional || [];
		const map = renderer.sources || {};
		if (!renderer.sources || typeof renderer.sources !== 'object') {
			diagnostics.push({
				severity: 'error',
				code: 'MISSING_SOURCES',
				path: path + '/sources',
				message: `Renderer "${descriptor.type}" needs a sources map.`
			});
			return null;
		}
		const channels = {};
		for (const role of required) {
			const sourceId = map[role];
			if (!sourceId) {
				diagnostics.push({
					severity: 'error',
					code: 'MISSING_CHANNEL',
					path: path + '/sources/' + role,
					message: `Renderer "${descriptor.type}" requires channel "${role}".`
				});
				continue;
			}
			const source = assetSources?.[sourceId];
			if (!source || !source.uri) {
				diagnostics.push({
					severity: 'error',
					code: 'MISSING_SOURCE',
					path: path + '/sources/' + role,
					message: `Channel "${role}" needs a source with a uri.`
				});
				continue;
			}
			channels[role] = source;
		}
		for (const role of optional) {
			const sourceId = map[role];
			if (!sourceId) continue;
			const source = assetSources?.[sourceId];
			if (!source || !source.uri) {
				diagnostics.push({
					severity: 'error',
					code: 'MISSING_SOURCE',
					path: path + '/sources/' + role,
					message: `Channel "${role}" needs a source with a uri.`
				});
				continue;
			}
			channels[role] = source;
		}
		if (typeof descriptor.validateChannels === 'function') {
			descriptor.validateChannels(channels, path, diagnostics);
		}
		if (diagnostics.some(item => item.severity === 'error')) return null;
		return { kind: 'channels', channels };
	}

	const source = assetSources?.[renderer.source];
	if (!source || !source.uri) {
		diagnostics.push({
			severity: 'error',
			code: 'MISSING_SOURCE',
			path: path + '/source',
			message: 'Layer needs a source with a uri.'
		});
		return null;
	}
	return { kind: 'single', source };
}

/**
 * Stable share/derive key. Fingerprint is descriptor-owned; uri layout is projection-owned.
 * Single-binding keeps the historical `{ type, uri, revision, layout, options }` shape.
 */
function buildSourceKey(descriptor, ctx, binding) {
	const fingerprint = typeof descriptor.sourceFingerprint === 'function'
		? descriptor.sourceFingerprint(ctx)
		: {};
	if (binding.kind === 'channels') {
		const channels = {};
		for (const [role, source] of Object.entries(binding.channels)) {
			channels[role] = {
				uri: ctx.resolveUrl(source),
				revision: source.revision || '',
				layout: layoutOf(source)
			};
		}
		return JSON.stringify({
			type: descriptor.type,
			channels,
			options: fingerprint
		});
	}
	const source = binding.source;
	return JSON.stringify({
		type: descriptor.type,
		uri: ctx.resolveUrl(source),
		revision: source.revision || '',
		layout: layoutOf(source),
		options: fingerprint
	});
}

/** Record stored on bySource (diagnostics / debugging). */
function buildSourceRecord(descriptor, ctx, binding) {
	const fingerprint = typeof descriptor.sourceFingerprint === 'function'
		? descriptor.sourceFingerprint(ctx)
		: {};
	if (binding.kind === 'channels') {
		const channels = {};
		for (const [role, source] of Object.entries(binding.channels)) {
			channels[role] = {
				uri: ctx.resolveUrl(source),
				revision: source.revision || '',
				layout: layoutOf(source)
			};
		}
		return { type: descriptor.type, channels, options: fingerprint };
	}
	const source = binding.source;
	return {
		type: descriptor.type,
		uri: ctx.resolveUrl(source),
		revision: source.revision || '',
		layout: layoutOf(source),
		options: fingerprint
	};
}

export {
	imageDescriptor,
	rtiDescriptor,
	scDescriptor,
	neuralDescriptor,
	brdfDescriptor,
	hdrDescriptor,
	multispectralDescriptor,
	maskedImageDescriptor,
	descriptors,
	descriptorFor,
	validateRendererOptions,
	validatePreset,
	resolveRendererSources,
	buildSourceKey,
	buildSourceRecord,
	layoutOf
};
