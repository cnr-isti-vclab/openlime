import { HDRjs } from './HDRjs.js';

/**
 * Raster16Bit data loader for a Radiance RGBE file.
 * Returns float RGBA plus the statistics LayerHDR reads after load.
 * @param {{ url: string }} tile
 * @param {Object} [_gl]
 * @param {{ percentile?: number }} [options]
 * @returns {Promise<Object>}
 */
async function radianceDataLoader(tile, _gl, options = {}) {
	const percentile = Number.isFinite(options.percentile) ? options.percentile : 0.99;
	const result = await HDRjs.load(tile.url);
	if (typeof result === 'string') throw new Error(result);
	const { rgbFloat, width, height } = result;
	const pixelCount = width * height;
	const floatData = new Float32Array(pixelCount * 4);
	const luminances = new Float32Array(pixelCount);
	let maxValue = 0;
	let sumLuminance = 0;
	for (let i = 0; i < pixelCount; i++) {
		const r = rgbFloat[i * 3];
		const g = rgbFloat[i * 3 + 1];
		const b = rgbFloat[i * 3 + 2];
		floatData[i * 4] = r;
		floatData[i * 4 + 1] = g;
		floatData[i * 4 + 2] = b;
		floatData[i * 4 + 3] = 1;
		const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		luminances[i] = luminance;
		sumLuminance += luminance;
		if (r > maxValue) maxValue = r;
		if (g > maxValue) maxValue = g;
		if (b > maxValue) maxValue = b;
	}
	const sorted = Array.from(luminances).sort((a, b) => a - b);
	const percentileIndex = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * percentile)));
	return {
		data: floatData,
		width,
		height,
		channels: 4,
		statistics: {
			maxValue,
			avgLuminance: pixelCount ? sumLuminance / pixelCount : 0,
			percentileLuminance: sorted.length ? sorted[percentileIndex] : 0
		}
	};
}

export { radianceDataLoader };
