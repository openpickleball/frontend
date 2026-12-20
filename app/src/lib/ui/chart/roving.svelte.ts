/**
 * Keyboard focus among a chart's marks (a roving tabindex). The marks a player can act on share
 * one tab stop: Tab enters on one, and the arrow keys, Home and End move between them, so a long
 * history is not hundreds of tab stops.
 */

/**
 * The mark a key moves to among `stops` (mark indexes, in order) from mark `at`, or undefined
 * for any other key. Right and Up go to the next one, Left and Down to the one before, and
 * neither goes past the ends.
 */
export function roveKey(key: string, stops: readonly number[], at: number): number | undefined {
	const here = stops.indexOf(at);
	return key === 'ArrowRight' || key === 'ArrowUp'
		? stops[Math.min(here + 1, stops.length - 1)]
		: key === 'ArrowLeft' || key === 'ArrowDown'
			? stops[Math.max(here - 1, 0)]
			: key === 'Home'
				? stops[0]
				: key === 'End'
					? stops.at(-1)
					: undefined;
}

/**
 * `E` is the element a mark is focused through, such as a `ChartLink`'s (`HTMLAnchorElement`, as
 * Svelte types an SVG link).
 */
export class RovingFocus<E extends { focus(): void } = HTMLAnchorElement> {
	/** The mark with keyboard focus, if any. */
	focused = $state<number | null>(null);
	/** The mark that last had focus: it keeps the tab stop while it is still a stop. */
	rover = $state<number | null>(null);
	/** The elements to move focus to, by mark index. Bind each one. */
	readonly elements = $state<(E | null | undefined)[]>([]);

	/** The mark that has the tab stop among `stops`: the last one focused, else the last one. */
	stop(stops: readonly number[]): number | null {
		return this.rover !== null && stops.includes(this.rover) ? this.rover : (stops.at(-1) ?? null);
	}

	enter(index: number) {
		this.focused = index;
		this.rover = index;
	}

	leave() {
		this.focused = null;
	}

	/** Moves focus for an arrow, Home or End key on mark `index`. Other keys pass through. */
	keydown(event: KeyboardEvent, stops: readonly number[], index: number) {
		const next = roveKey(event.key, stops, index);
		if (next === undefined) return;
		event.preventDefault();
		this.rover = next;
		this.elements[next]?.focus();
	}

	/** Forgets the focused mark and the tab stop, for a chart that now shows other marks. */
	reset() {
		this.focused = null;
		this.rover = null;
	}
}
