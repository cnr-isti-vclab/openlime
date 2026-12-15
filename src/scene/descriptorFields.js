/** Layout type stored on a source, or a single image when it is omitted. */
function layoutOf(source) {
	return source?.layout?.type || source?.layout || 'image';
}

/** URL and layout for a renderer that reads one source. */
function singleCtxFields(ctx) {
	const source = ctx.source;
	return {
		url: ctx.resolveUrl(source),
		layout: layoutOf(source)
	};
}

export { layoutOf, singleCtxFields };
