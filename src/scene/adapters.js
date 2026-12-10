/**
 * Registry of renderer adapters for the main canvas projection.
 * Each type lives in its own Adapter file. This module keeps the shared
 * checks and the source key. None of these files import Layer or Transform,
 * so the scene tests can run without the WebGL modules.
 *
 * Contract:
 * - `sourceBinding: 'single'` uses `renderer.source` → one entry in `asset.sources`
 * - `sourceBinding: 'channels'` uses `renderer.sources` → role → source id map
 * - `sourceFingerprint(ctx)` folds into the share/derive key (pixel-affecting options)
 * - `buildLayerFields(ctx)` returns Layer constructor fields beyond the common shell
 * - `validateOptions` is optional. Types with no extra checks omit it.
 * - `validateChannels` is optional. A channels adapter uses it when the sources must agree.
 */

import { imageAdapter } from './AdapterImage.js';
import { rtiAdapter } from './AdapterRTI.js';
import { scAdapter } from './AdapterSC.js';
import { neuralAdapter } from './AdapterNeural.js';
import { brdfAdapter } from './AdapterBRDF.js';
import { hdrAdapter } from './AdapterHDR.js';
import { multispectralAdapter } from './AdapterMultispectral.js';
import { maskedImageAdapter } from './AdapterMaskedImage.js';
import { layoutOf } from './adapterFields.js';

const adapters = [imageAdapter, rtiAdapter, scAdapter, neuralAdapter, brdfAdapter, hdrAdapter, multispectralAdapter, maskedImageAdapter];

/** @returns {Object|null} The adapter for a manifest renderer type. */
function adapterFor(type) {
	return adapters.find(adapter => adapter.type === type) || null;
}

/** Reject options the adapter does not know. Unknown options are not passed through. */
function validateRendererOptions(adapter, options = {}, path, diagnostics) {
	for (const key of Object.keys(options)) {
		if (!adapter.knownOptions.includes(key)) {
			diagnostics.push({
				severity: 'error',
				code: 'RENDERER_OPTION',
				path: path + '/options/' + key,
				message: `Renderer "${adapter.type}" does not accept option "${key}".`
			});
		}
	}
	if (typeof adapter.validateOptions === 'function') {
		adapter.validateOptions(options, path, diagnostics);
	}
}

/** Reject a preset the adapter cannot apply. Modes the shader knows but the document omits stay unavailable. */
function validatePreset(adapter, preset, path, diagnostics) {
	if (!preset) return;
	const shader = preset.shader || adapter.defaultShader;
	if (adapter.shaders && !adapter.shaders.includes(shader)) {
		diagnostics.push({
			severity: 'error',
			code: 'PRESET_SHADER',
			path: path + '/shader',
			message: `Renderer "${adapter.type}" has no shader "${shader}".`
		});
	}
	if (preset.mode && !(adapter.modes || []).includes(preset.mode)) {
		diagnostics.push({
			severity: 'error',
			code: 'PRESET_MODE',
			path: path + '/mode',
			message: `Mode "${preset.mode}" is not offered by "${adapter.type}".`
		});
	}
	for (const name of Object.keys(preset.parameters || {})) {
		if (!adapter.parameters || !Object.prototype.hasOwnProperty.call(adapter.parameters, name)) {
			diagnostics.push({
				severity: 'error',
				code: 'PRESET_PARAMETER',
				path: path + '/parameters/' + name,
				message: `Renderer "${adapter.type}" has no parameter "${name}".`
			});
		}
	}
	for (const name of Object.keys(preset.controls || {})) {
		if (!(adapter.controls || []).includes(name)) {
			diagnostics.push({
				severity: 'error',
				code: 'PRESET_CONTROL',
				path: path + '/controls/' + name,
				message: `Renderer "${adapter.type}" has no control "${name}".`
			});
		}
	}
}

/**
 * Resolve renderer → source binding for an adapter.
 * @returns {{ kind: 'single', source: Object } | { kind: 'channels', channels: Object } | null}
 */
function resolveRendererSources(adapter, renderer, assetSources, path, diagnostics) {
	const binding = adapter.sourceBinding || 'single';
	if (binding === 'channels') {
		const roles = adapter.channelRoles || { required: [], optional: [] };
		const required = roles.required || [];
		const optional = roles.optional || [];
		const map = renderer.sources || {};
		if (!renderer.sources || typeof renderer.sources !== 'object') {
			diagnostics.push({
				severity: 'error',
				code: 'MISSING_SOURCES',
				path: path + '/sources',
				message: `Renderer "${adapter.type}" needs a sources map.`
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
					message: `Renderer "${adapter.type}" requires channel "${role}".`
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
		if (typeof adapter.validateChannels === 'function') {
			adapter.validateChannels(channels, path, diagnostics);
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
 * Stable share/derive key. Fingerprint is adapter-owned; uri layout is projection-owned.
 * Single-binding keeps the historical `{ type, uri, revision, layout, options }` shape.
 */
function buildSourceKey(adapter, ctx, binding) {
	const fingerprint = typeof adapter.sourceFingerprint === 'function'
		? adapter.sourceFingerprint(ctx)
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
			type: adapter.type,
			channels,
			options: fingerprint
		});
	}
	const source = binding.source;
	return JSON.stringify({
		type: adapter.type,
		uri: ctx.resolveUrl(source),
		revision: source.revision || '',
		layout: layoutOf(source),
		options: fingerprint
	});
}

/** Record stored on bySource (diagnostics / debugging). */
function buildSourceRecord(adapter, ctx, binding) {
	const fingerprint = typeof adapter.sourceFingerprint === 'function'
		? adapter.sourceFingerprint(ctx)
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
		return { type: adapter.type, channels, options: fingerprint };
	}
	const source = binding.source;
	return {
		type: adapter.type,
		uri: ctx.resolveUrl(source),
		revision: source.revision || '',
		layout: layoutOf(source),
		options: fingerprint
	};
}

export {
	imageAdapter,
	rtiAdapter,
	scAdapter,
	neuralAdapter,
	brdfAdapter,
	hdrAdapter,
	multispectralAdapter,
	maskedImageAdapter,
	adapters,
	adapterFor,
	validateRendererOptions,
	validatePreset,
	resolveRendererSources,
	buildSourceKey,
	buildSourceRecord,
	layoutOf
};
