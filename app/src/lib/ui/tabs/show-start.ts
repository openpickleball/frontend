/**
 * Shows the start of a panel that Tab moves to. Browsers scroll the middle of a tall panel into
 * view when its top is off screen, so a reader could miss its first half without noticing.
 *
 * Only for a panel taller than the room between the page's bars (the root's scroll padding) and
 * only for focus from the keyboard. A panel whose first part is on screen stays where it is, and so
 * does the page after a click, for focus on something inside the panel, and when the window itself
 * gets focus back. Backwards from what follows the panel shows the start as well: the tabs, which
 * are the next stop from there, are right above it.
 *
 * Returns what stops it.
 */
export function showStart(panel: HTMLElement): () => void {
	/** Where the page was before the focus moved, and whether the panel's first part showed. */
	let before: { y: number; shown: boolean } | null = null;
	let windowLeft = false;

	/** Its first part shows when half of the room or more is below its top. */
	function look() {
		const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
		// `auto` is no padding.
		const from = parseFloat(scrollPaddingTop) || 0;
		const room = innerHeight - from - (parseFloat(scrollPaddingBottom) || 0);
		const { top, height } = panel.getBoundingClientRect();
		return {
			tall: height > room,
			shown: top >= from - 1 && top <= from + room / 2
		};
	}

	// Chromium scrolls before the panel's `focus` event and WebKit after it, and both after this.
	function leaving(event: FocusEvent) {
		before = event.relatedTarget === panel ? { y: scrollY, shown: look().shown } : null;
		// Focus from another element is not the window coming back.
		if (before) windowLeft = false;
	}

	function focused() {
		const was = before;
		before = null;
		const back = windowLeft;
		windowLeft = false;
		const { tall, shown } = look();
		if (back || !tall || !panel.matches(':focus-visible')) return;
		// For the browser's own scroll, only the panel's first line has to be in view. It goes at the
		// next blur, because the panel can have another height by the next visit.
		panel.style.scrollMarginBottom = `${1 - panel.offsetHeight}px`;
		if (was?.shown) scrollTo({ top: was.y, behavior: 'instant' });
		else if (was || !shown) panel.scrollIntoView({ block: 'start', behavior: 'instant' });
	}

	/** When the window loses focus, the panel stays the active element. */
	function blurred() {
		windowLeft = document.activeElement === panel;
		panel.style.removeProperty('scroll-margin-bottom');
	}

	document.addEventListener('focusout', leaving);
	panel.addEventListener('focus', focused);
	panel.addEventListener('blur', blurred);
	return () => {
		document.removeEventListener('focusout', leaving);
		panel.removeEventListener('focus', focused);
		panel.removeEventListener('blur', blurred);
		panel.style.removeProperty('scroll-margin-bottom');
	};
}
