/** The gap from a popover's button to the popover. */
export const OFFSET = 4;
/** How close to the screen edge a popover may come. */
export const EDGE = 16;
/** How close to the top the button may be scrolled: below the phone's top bar (64px). */
const TOP = 80;

/** The height a popover's whole content needs, not the capped box it may be in. */
export const fullHeight = (content: HTMLElement) =>
	content.scrollHeight + content.offsetHeight - content.clientHeight;

/**
 * A popover opens below its button, over the content it belongs to, not over the page heading.
 * When there is no room below, Bits UI flips it above. Before that, this scrolls the page up just
 * enough to make room, while the button stays on screen. Bits UI moves the popover back below
 * as the page scrolls. With no page left to scroll, it stays above. A popover taller than the
 * room it has is capped there and scrolls, so this measures all of its text.
 * `bottom` is the room to leave under the popover.
 */
export function makeRoomBelow(
	trigger: HTMLElement | null,
	content: HTMLElement | null,
	bottom = EDGE
) {
	if (!trigger || !content) return;
	const rect = trigger.getBoundingClientRect();
	const height = fullHeight(content);
	// A few pixels to spare, so a popover that only just fits is not flipped by rounding.
	const short = rect.bottom + OFFSET + height + bottom + 8 - window.innerHeight;
	const scroll = Math.min(short, rect.top - TOP);
	if (scroll > 0) window.scrollBy({ top: scroll, behavior: 'instant' });
}
