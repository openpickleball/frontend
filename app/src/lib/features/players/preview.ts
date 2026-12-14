/**
 * The address parameter that turns your own Insights pages into what other players see of them. On
 * for `1` only. Your own profile at `/players/[code]` needs none: it is always the preview.
 */
export const PREVIEW_PARAM = 'preview';

/** Whether the address asks for the preview. */
export function isPreview(url: { searchParams: Pick<URLSearchParams, 'get'> }): boolean {
	return url.searchParams.get(PREVIEW_PARAM) === '1';
}

/** `query` (empty, or one such as `?format=singles`) with the preview added when `on`. */
export function previewQuery(query: string, on: boolean): string {
	if (!on) return query;
	return `${query || '?'}${query ? '&' : ''}${PREVIEW_PARAM}=1`;
}
