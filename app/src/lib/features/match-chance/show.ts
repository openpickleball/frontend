/**
 * Focuses an element and scrolls each of `parts` clear of the bars, which the scroll padding in
 * layout.css leaves room for. When they don't all fit, the last one wins. Focus alone would
 * leave an element behind a bar, and scrolls nothing for one that has focus already.
 */
export function show(element: HTMLElement, parts: (Element | null)[]) {
	element.focus({ preventScroll: true });
	for (const part of parts) part?.scrollIntoView({ block: 'nearest' });
}
