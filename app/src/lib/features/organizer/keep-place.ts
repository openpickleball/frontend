/**
 * Keeps a section where it is on the screen while focus is in it and something above it changes its
 * height, such as a list that loads. Chromium does that itself (scroll anchoring), but not at the
 * very top of the page, and WebKit may not. So this turns the browser's own way off while focus is
 * in the section, and is the only one that scrolls.
 *
 * It leaves alone a reader who scrolled back up, so that what is above fills the upper half of the
 * screen, and everyone whose focus is somewhere else.
 *
 * Returns what stops it, so it is an attachment too: `<Section {@attach keepPlace}>`.
 */
export function keepPlace(section: HTMLElement): () => void {
	const root = document.documentElement;
	/** Where the section starts on the page, wherever the page is scrolled to. */
	const start = () => section.getBoundingClientRect().top + scrollY;
	const holds = () => section.contains(document.activeElement);

	let from = start();
	let y = scrollY;
	/**
	 * Whether the page was scrolled since focus came. WebKit scrolls to what gets focus some time
	 * after it, so code that focuses something in the section scrolls to it first.
	 */
	let scrolled = false;

	/**
	 * At each scroll and each change of the page's height. A page that gets shorter can scroll by
	 * itself, so the place is worked out from the last scroll before the change.
	 */
	function look() {
		const was = from;
		const moved = start() - was;
		if (Math.abs(moved) < 1) {
			if (scrollY !== y) scrolled = true;
			y = scrollY;
			return;
		}
		from = was + moved;
		if (!holds()) root.style.removeProperty('overflow-anchor');
		else if (!scrolled || was - y <= innerHeight / 2) {
			scrollTo({ top: y + moved, behavior: 'instant' });
		}
		y = scrollY;
	}

	function entered(event: FocusEvent) {
		if (section.contains(event.relatedTarget as Node | null)) return;
		root.style.setProperty('overflow-anchor', 'none');
		from = start();
		y = scrollY;
		scrolled = false;
	}

	/** Focus stays where it is when only the window loses it, as for the dialog that picks a file. */
	function left(event: FocusEvent) {
		if (holds() || section.contains(event.relatedTarget as Node | null)) return;
		root.style.removeProperty('overflow-anchor');
	}

	const size = new ResizeObserver(look);
	size.observe(document.body);
	addEventListener('scroll', look, { passive: true });
	section.addEventListener('focusin', entered);
	section.addEventListener('focusout', left);
	return () => {
		size.disconnect();
		removeEventListener('scroll', look);
		section.removeEventListener('focusin', entered);
		section.removeEventListener('focusout', left);
		root.style.removeProperty('overflow-anchor');
	};
}
