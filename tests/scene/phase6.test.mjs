import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SceneSession, SceneValidationError } from '../../src/scene/SceneSession.js';
import { SceneProjection } from '../../src/scene/SceneProjection.js';
import { descriptors } from '../../src/scene/descriptors.js';

function scene(instances, overrides = {}) {
	return {
		format: 'openlime-scene',
		formatVersion: '1.0.0',
		id: 'urn:example:wall',
		root: { spatial: { space: { id: 'urn:example:frame:wall:root', type: 'cartesian2d' } } },
		assets: instances,
		...overrides
	};
}

function project(session, options = {}) {
	const target = { layers: {}, redraws: 0, requestRedraw() { this.redraws += 1; } };
	const created = [];
	const projection = new SceneProjection(session, target, {
		createLayer(layerOptions) {
			created.push(layerOptions);
			return { ...layerOptions, transform: { ...layerOptions.transform } };
		},
		...options
	});
	return { target, created, projection };
}

/** Ephemeral channels descriptor used only by these tests (not a real LayerBRDF). */
const testChannelsDescriptor = {
	type: 'openlime:test-channels',
	layerType: 'test-channels',
	sourceBinding: 'channels',
	channelRoles: { required: ['kd', 'normals'], optional: ['ks'] },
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
		const channels = {};
		for (const [role, source] of Object.entries(ctx.channels || {})) {
			channels[role] = {
				url: ctx.resolveUrl(source),
				layout: source.layout?.type || source.layout || 'image'
			};
		}
		return { channels };
	}
};

function channelsAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:channels',
		sources: {
			kd: { id: 'urn:example:source:kd', uri: 'kd.jpg', bounds: { width: 64, height: 64 } },
			n: { id: 'urn:example:source:n', uri: 'n.jpg', revision: '1', bounds: { width: 64, height: 64 } },
			ks: { id: 'urn:example:source:ks', uri: 'ks.jpg', bounds: { width: 64, height: 64 } }
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['mat'],
				spatial: { space: { id: 'urn:example:frame:channels:root', type: 'cartesian2d' } }
			},
			mat: {
				type: 'layer',
				renderer: {
					type: 'openlime:test-channels',
					sources: { kd: 'kd', normals: 'n', ks: 'ks' }
				},
				renderings: [{ id: 'shade' }],
				defaultRendering: 'shade'
			}
		},
		...overrides
	};
}

function withTestChannels(run) {
	descriptors.push(testChannelsDescriptor);
	try {
		return run();
	} finally {
		const index = descriptors.indexOf(testChannelsDescriptor);
		if (index >= 0) descriptors.splice(index, 1);
	}
}

test('channels binding resolves roles into layer fields', () => {
	withTestChannels(() => {
		const document = channelsAsset();
		const session = SceneSession.open(scene([
			{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
		]));
		const { target, created } = project(session, {
			resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
		});
		assert.equal(target.layers['only/mat'].type, 'test-channels');
		assert.deepEqual(created[0].channels, {
			kd: { url: 'https://cdn.example/kd.jpg', layout: 'image' },
			normals: { url: 'https://cdn.example/n.jpg', layout: 'image' },
			ks: { url: 'https://cdn.example/ks.jpg', layout: 'image' }
		});
	});
});

test('channels binding rejects a missing required role', () => {
	withTestChannels(() => {
		const document = channelsAsset();
		delete document.nodes.mat.renderer.sources.normals;
		assert.throws(
			() => SceneSession.open(scene([
				{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
			])),
			(error) => error instanceof SceneValidationError
				&& error.diagnostics.some(item => item.code === 'MISSING_CHANNEL')
		);
	});
});

test('channels source key changes when a channel uri or revision changes', () => {
	withTestChannels(() => {
		const document = channelsAsset();
		const session = SceneSession.open(scene([
			{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
		]));
		const { projection } = project(session);
		const firstKey = projection.sourceRecord('only/mat').key;

		document.sources.n.revision = '2';
		const revised = SceneSession.open(scene([
			{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
		]));
		const revisedKey = project(revised).projection.sourceRecord('only/mat').key;
		assert.notEqual(firstKey, revisedKey);

		document.sources.n.revision = '1';
		document.sources.kd.uri = 'kd-v2.jpg';
		const moved = SceneSession.open(scene([
			{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
		]));
		assert.notEqual(firstKey, project(moved).projection.sourceRecord('only/mat').key);
	});
});

function scAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:sc',
		sources: {
			sc: {
				id: 'urn:example:source:sc',
				uri: 'info.json',
				layout: { type: 'deepzoom' },
				bounds: { width: 128, height: 128 }
			}
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['base'],
				spatial: { space: { id: 'urn:example:frame:sc:root', type: 'cartesian2d' } }
			},
			base: {
				type: 'layer',
				renderer: { type: 'openlime:sc', source: 'sc' },
				renderings: [
					{ id: 'relight', mode: 'light' },
					{ id: 'edges', mode: 'edge' }
				],
				defaultRendering: 'relight'
			}
		},
		...overrides
	};
}

test('SC descriptor projects url, layout, and light presets', () => {
	const document = scAsset();
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/base'].type, 'sc');
	assert.equal(target.layers['only/base'].url, 'https://cdn.example/info.json');
	assert.equal(target.layers['only/base'].layout, 'deepzoom');
	assert.equal(created[0].normals, undefined);
	assert.equal(projection.sourceRecord('only/base').type, 'openlime:sc');

	session.setLayerRendering('only', 'base', 'edges');
	assert.equal(target.layers['only/base'].mode, 'edge');
});

test('SC rejects modes the descriptor does not offer', () => {
	const document = scAsset();
	document.nodes.base.renderings.push({ id: 'bogus', mode: 'relief' });
	document.nodes.base.defaultRendering = 'bogus';
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(session),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'PRESET_MODE')
	);
});

test('two SC instances share one source record', () => {
	const document = scAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/base'], target.layers['right/base']);
	assert.equal(projection.sourceRecord('left/base'), projection.sourceRecord('right/base'));
});

function neuralAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:neural',
		sources: {
			neural: {
				id: 'urn:example:source:neural',
				uri: 'config.json',
				layout: { type: 'deepzoom' },
				bounds: { width: 256, height: 256 }
			}
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['base'],
				spatial: { space: { id: 'urn:example:frame:neural:root', type: 'cartesian2d' } }
			},
			base: {
				type: 'layer',
				renderer: { type: 'openlime:neural', source: 'neural' },
				renderings: [
					{ id: 'relight', shader: 'neural', controls: { light: [0.2, 0.1] } },
					{ id: 'rgb', shader: 'standard' }
				],
				defaultRendering: 'relight'
			}
		},
		...overrides
	};
}

test('Neural descriptor projects url, layout, and optional tuning fields', () => {
	const document = neuralAsset();
	document.nodes.base.renderer.options = { convergenceSpeed: 1.1, maxTiles: 20 };
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/base'].type, 'neural');
	assert.equal(target.layers['only/base'].url, 'https://cdn.example/config.json');
	assert.equal(target.layers['only/base'].layout, 'deepzoom');
	assert.equal(created[0].convergenceSpeed, 1.1);
	assert.equal(created[0].maxTiles, 20);
	assert.equal(projection.sourceRecord('only/base').type, 'openlime:neural');

	session.setLayerRendering('only', 'base', 'rgb');
	assert.equal(target.layers['only/base'].shaderId, 'standard');
});

test('Neural rejects modes and bad option types', () => {
	const withMode = neuralAsset();
	withMode.nodes.base.renderings.push({ id: 'bogus', mode: 'light' });
	withMode.nodes.base.defaultRendering = 'bogus';
	const session = SceneSession.open(scene([
		{ id: 'only', asset: withMode.id, document: withMode, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(session),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'PRESET_MODE')
	);

	const badOpt = neuralAsset();
	badOpt.nodes.base.renderer.options = { maxTiles: 'many' };
	const again = SceneSession.open(scene([
		{ id: 'only', asset: badOpt.id, document: badOpt, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(again),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'RENDERER_OPTION')
	);
});

test('two Neural instances share one source record', () => {
	const document = neuralAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/base'], target.layers['right/base']);
	assert.equal(projection.sourceRecord('left/base'), projection.sourceRecord('right/base'));
});

function brdfAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:brdf',
		sources: {
			kd: { id: 'urn:example:source:kd', uri: 'kd.dzi', layout: { type: 'deepzoom' }, bounds: { width: 512, height: 512 } },
			ks: { id: 'urn:example:source:ks', uri: 'ks.dzi', layout: { type: 'deepzoom' }, bounds: { width: 512, height: 512 } },
			normals: { id: 'urn:example:source:normals', uri: 'normals.dzi', layout: { type: 'deepzoom' }, bounds: { width: 512, height: 512 } },
			gloss: { id: 'urn:example:source:gloss', uri: 'gloss.dzi', layout: { type: 'deepzoom' }, bounds: { width: 512, height: 512 } }
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['mat'],
				spatial: { space: { id: 'urn:example:frame:brdf:root', type: 'cartesian2d' } }
			},
			mat: {
				type: 'layer',
				renderer: {
					type: 'openlime:brdf',
					sources: { kd: 'kd', normals: 'normals', ks: 'ks', gloss: 'gloss' }
				},
				renderings: [
					{ id: 'shade', mode: 'color', controls: { light: [0.2, 0.1] } },
					{ id: 'normals', mode: 'normals' }
				],
				defaultRendering: 'shade'
			}
		},
		...overrides
	};
}

test('BRDF descriptor projects channel urls, one layout, and shader options', () => {
	const document = brdfAsset();
	document.nodes.mat.renderer.options = {
		colorspaces: { kd: 'srgb', ks: 'linear' },
		brightness: 3.14,
		alphaLimits: [0.05, 0.6]
	};
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/mat'].type, 'brdf');
	assert.equal(created[0].layout, 'deepzoom');
	assert.deepEqual(created[0].channels, {
		kd: 'https://cdn.example/kd.dzi',
		ks: 'https://cdn.example/ks.dzi',
		normals: 'https://cdn.example/normals.dzi',
		gloss: 'https://cdn.example/gloss.dzi'
	});
	assert.deepEqual(created[0].colorspaces, { kd: 'srgb', ks: 'linear' });
	assert.equal(created[0].brightness, 3.14);
	assert.deepEqual(created[0].alphaLimits, [0.05, 0.6]);
	assert.equal(projection.sourceRecord('only/mat').type, 'openlime:brdf');
	assert.deepEqual(target.layers['only/mat'].controls, { light: [0.2, 0.1] });

	session.setLayerRendering('only', 'mat', 'normals');
	assert.equal(target.layers['only/mat'].mode, 'normals');
});

test('BRDF rejects a missing channel, a foreign layout, and a bad option', () => {
	const missing = brdfAsset();
	delete missing.nodes.mat.renderer.sources.normals;
	assert.throws(
		() => SceneSession.open(scene([
			{ id: 'only', asset: missing.id, document: missing, transform: { type: 'identity' } }
		])),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'MISSING_CHANNEL')
	);

	const mixed = brdfAsset();
	mixed.sources.gloss.layout = { type: 'image' };
	const mixedSession = SceneSession.open(scene([
		{ id: 'only', asset: mixed.id, document: mixed, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(mixedSession),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'CHANNEL_LAYOUT')
	);

	const bad = brdfAsset();
	bad.nodes.mat.renderer.options = { colorspaces: { kd: 'lab' } };
	const badSession = SceneSession.open(scene([
		{ id: 'only', asset: bad.id, document: bad, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(badSession),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'RENDERER_OPTION')
	);
});

test('two BRDF instances share one source record', () => {
	const document = brdfAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/mat'], target.layers['right/mat']);
	assert.equal(projection.sourceRecord('left/mat'), projection.sourceRecord('right/mat'));
});

function hdrAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:hdr',
		sources: {
			hdr: {
				id: 'urn:example:source:hdr',
				uri: 'memorial.hdr',
				layout: { type: 'image' },
				bounds: { width: 512, height: 768 }
			}
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['base'],
				spatial: { space: { id: 'urn:example:frame:hdr:root', type: 'cartesian2d' } }
			},
			base: {
				type: 'layer',
				renderer: {
					type: 'openlime:hdr',
					source: 'hdr',
					options: { loader: 'radiance', autoWhitePoint: false }
				},
				renderings: [
					{ id: 'reinhard', mode: 'reinhard', controls: { whitePoint: [1] } },
					{ id: 'aces', mode: 'aces', controls: { acesContrast: [1.2] } }
				],
				defaultRendering: 'reinhard'
			}
		},
		...overrides
	};
}

test('HDR descriptor projects url, layout, and the radiance loader', () => {
	const document = hdrAsset();
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/base'].type, 'hdr');
	assert.equal(created[0].url, 'https://cdn.example/memorial.hdr');
	assert.equal(created[0].layout, 'image');
	assert.equal(created[0].loader, 'radiance');
	assert.equal(created[0].autoWhitePoint, false);
	assert.equal(created[0].format, undefined);
	assert.deepEqual(target.layers['only/base'].controls, { whitePoint: [1] });
	assert.equal(projection.sourceRecord('only/base').type, 'openlime:hdr');

	session.setLayerRendering('only', 'base', 'aces');
	assert.equal(target.layers['only/base'].mode, 'aces');
	assert.deepEqual(target.layers['only/base'].controls, { acesContrast: [1.2] });
});

test('HDR rejects a bad format, an unknown loader, and an unknown mode', () => {
	const badFormat = hdrAsset();
	badFormat.nodes.base.renderer.options = { format: 'rgb8' };
	const formatSession = SceneSession.open(scene([
		{ id: 'only', asset: badFormat.id, document: badFormat, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(formatSession),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'RENDERER_OPTION')
	);

	const badLoader = hdrAsset();
	badLoader.nodes.base.renderer.options = { loader: 'plugin' };
	const loaderSession = SceneSession.open(scene([
		{ id: 'only', asset: badLoader.id, document: badLoader, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(loaderSession),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'RENDERER_OPTION')
	);

	const badMode = hdrAsset();
	badMode.nodes.base.renderings.push({ id: 'bogus', mode: 'light' });
	badMode.nodes.base.defaultRendering = 'bogus';
	const modeSession = SceneSession.open(scene([
		{ id: 'only', asset: badMode.id, document: badMode, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(modeSession),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'PRESET_MODE')
	);
});

test('HDR format changes the source key and two instances share one record', () => {
	const document = hdrAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/base'], target.layers['right/base']);
	assert.equal(projection.sourceRecord('left/base'), projection.sourceRecord('right/base'));
	const firstKey = projection.sourceRecord('left/base').key;

	document.nodes.base.renderer.options = { loader: 'radiance', format: 'rgba16f' };
	const revised = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.equal(project(revised).projection.sourceRecord('left/base').key, firstKey);

	document.nodes.base.renderer.options = { format: 'rgb16f' };
	const moved = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.notEqual(project(moved).projection.sourceRecord('left/base').key, firstKey);
});

function multispectralAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:ms',
		sources: {
			info: {
				id: 'urn:example:source:ms:info',
				uri: 'info.json',
				layout: { type: 'image' },
				bounds: { width: 512, height: 512 }
			},
			twist: {
				id: 'urn:example:source:ms:presets',
				uri: 'presets.json'
			}
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['base'],
				spatial: { space: { id: 'urn:example:frame:ms:root', type: 'cartesian2d' } }
			},
			base: {
				type: 'layer',
				renderer: {
					type: 'openlime:multispectral',
					source: 'info',
					options: { presets: 'twist', colorEncoding: 'srgb', defaultMode: 'rgb', ctw: 'true color' }
				},
				renderings: [
					{ id: 'color', mode: 'rgb' },
					{ id: 'band', mode: 'single_band' }
				],
				defaultRendering: 'color'
			}
		},
		...overrides
	};
}

test('multispectral descriptor projects the info url and the presets url', () => {
	const document = multispectralAsset();
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/base'].type, 'multispectral');
	assert.equal(created[0].url, 'https://cdn.example/info.json');
	assert.equal(created[0].layout, 'image');
	assert.equal(created[0].presets, 'https://cdn.example/presets.json');
	assert.equal(created[0].colorEncoding, 'srgb');
	assert.equal(created[0].defaultMode, 'rgb');
	assert.equal(created[0].ctw, 'true color');
	assert.equal(projection.sourceRecord('only/base').type, 'openlime:multispectral');

	session.setLayerRendering('only', 'base', 'band');
	assert.equal(target.layers['only/base'].mode, 'single_band');
});

test('multispectral rejects a missing presets source and a bad mode', () => {
	const missing = multispectralAsset();
	missing.nodes.base.renderer.options.presets = 'absent';
	assert.throws(
		() => SceneSession.open(scene([
			{ id: 'only', asset: missing.id, document: missing, transform: { type: 'identity' } }
		])),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'MISSING_SOURCE')
	);

	const badMode = multispectralAsset();
	badMode.nodes.base.renderings.push({ id: 'bogus', mode: 'falseColor' });
	badMode.nodes.base.defaultRendering = 'bogus';
	const session = SceneSession.open(scene([
		{ id: 'only', asset: badMode.id, document: badMode, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(session),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'PRESET_MODE')
	);
});

test('multispectral color encoding changes the source key', () => {
	const document = multispectralAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/base'], target.layers['right/base']);
	assert.equal(projection.sourceRecord('left/base'), projection.sourceRecord('right/base'));
	const firstKey = projection.sourceRecord('left/base').key;

	document.nodes.base.renderer.options = { presets: 'twist', colorEncoding: 'linear', defaultMode: 'rgb' };
	const moved = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.notEqual(project(moved).projection.sourceRecord('left/base').key, firstKey);
});

function maskedAsset(overrides = {}) {
	return {
		format: 'openlime-asset',
		formatVersion: '1.0.0',
		id: 'urn:example:masked',
		sources: {
			field: {
				id: 'urn:example:source:masked',
				uri: 'temp.png',
				layout: { type: 'image' },
				bounds: { width: 432, height: 581 }
			}
		},
		root: 'root',
		nodes: {
			root: {
				type: 'group',
				activation: { mode: 'stack' },
				children: ['base'],
				spatial: { space: { id: 'urn:example:frame:masked:root', type: 'cartesian2d' } }
			},
			base: {
				type: 'layer',
				renderer: {
					type: 'openlime:maskedimage',
					source: 'field',
					options: { format: 'vec4' }
				},
				renderings: [{ id: 'scalar', shader: 'scalarimage' }],
				defaultRendering: 'scalar'
			}
		},
		...overrides
	};
}

test('masked image descriptor projects the url and the scalar shader', () => {
	const document = maskedAsset();
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	const { target, created, projection } = project(session, {
		resolveUrl(source) { return 'https://cdn.example/' + source.uri; }
	});
	assert.equal(target.layers['only/base'].type, 'maskedimage');
	assert.equal(target.layers['only/base'].shaderId, 'scalarimage');
	assert.equal(created[0].url, 'https://cdn.example/temp.png');
	assert.equal(created[0].layout, 'image');
	assert.equal(created[0].format, 'vec4');
	assert.equal(projection.sourceRecord('only/base').type, 'openlime:maskedimage');
});

test('masked image rejects an unknown format', () => {
	const document = maskedAsset();
	document.nodes.base.renderer.options = { format: 'rgb8' };
	const session = SceneSession.open(scene([
		{ id: 'only', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.throws(
		() => project(session),
		(error) => error instanceof SceneValidationError
			&& error.diagnostics.some(item => item.code === 'RENDERER_OPTION')
	);
});

test('masked image format changes the source key', () => {
	const document = maskedAsset();
	const session = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } },
		{ id: 'right', asset: document.id, document, transform: { type: 'similarity2d', translation: [200, 0] } }
	]));
	const { target, projection } = project(session);
	assert.notEqual(target.layers['left/base'], target.layers['right/base']);
	assert.equal(projection.sourceRecord('left/base'), projection.sourceRecord('right/base'));
	const firstKey = projection.sourceRecord('left/base').key;

	document.nodes.base.renderer.options = {};
	const same = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.equal(project(same).projection.sourceRecord('left/base').key, firstKey);

	document.nodes.base.renderer.options = { format: 'float' };
	const moved = SceneSession.open(scene([
		{ id: 'left', asset: document.id, document, transform: { type: 'identity' } }
	]));
	assert.notEqual(project(moved).projection.sourceRecord('left/base').key, firstKey);
});
