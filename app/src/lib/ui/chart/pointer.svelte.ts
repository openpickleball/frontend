import { nearestIndex, type ChartPosition } from './scale.js';

/**
 * The mark under the pointer. The pointer only has to be nearest a mark, never on it: in x alone,
 * or in x and y when the chart gives both, for marks that can share an x.
 * `ChartFrame` wires these handlers to its SVG and to the document.
 */
export class ChartPointer {
	/** The mark the pointer is on, if any. */
	hovered = $state<number | null>(null);

	/** The pointer that just lifted, so the leave that follows a tap keeps its mark. */
	#lifted: number | null = null;

	/** Each mark's place in the SVG, in mark order. */
	readonly #positions: () => readonly ChartPosition[];

	constructor(positions: () => readonly ChartPosition[]) {
		this.#positions = positions;
	}

	#track(event: MouseEvent) {
		const positions = this.#positions();
		if (positions.length === 0) return;
		const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
		this.hovered = nearestIndex(positions, event.clientX - box.left, event.clientY - box.top);
	}

	/**
	 * A pointer down on the plot sets its mark, so a first tap lands on the mark's link. A mouse
	 * or pen press also blurs whatever had focus, as such a press on a plain area does natively: a
	 * pointer link takes no focus on its mouse down, which would otherwise keep focus where it was.
	 * A touch moves no focus natively (it may be the start of a scroll), so it blurs nothing.
	 */
	press = (event: PointerEvent) => {
		this.#lifted = null;
		this.#track(event);
		if (event.pointerType === 'touch') return;
		const current = document.activeElement;
		if (current instanceof HTMLElement || current instanceof SVGElement) current.blur();
	};

	move = (event: PointerEvent) => {
		this.#lifted = null;
		this.#track(event);
	};

	lift = (event: PointerEvent) => {
		this.#lifted = event.pointerId;
	};

	/**
	 * A pointer that moves off the plot clears its mark. A tap is different: a finger, or a pen
	 * that cannot hover, leaves the plot as it lifts, before the tap's click. So a leave straight
	 * after a lift by the same finger or pen keeps the mark, and so does any touch leave; the mark
	 * then stays until the next press outside the chart. A mouse lift never leaves the plot, so a
	 * mouse leave always clears.
	 */
	leave = (event: PointerEvent) => {
		const tap = event.pointerType !== 'mouse' && this.#lifted === event.pointerId;
		this.#lifted = null;
		if (!tap && event.pointerType !== 'touch') this.hovered = null;
	};

	/** A touch the browser takes for a scroll is cancelled, and that clears the mark. */
	cancel = () => {
		this.hovered = null;
	};

	/** A press anywhere outside `chart` clears the mark a tap left. */
	pressOutside(event: PointerEvent, chart: Element | null) {
		if (this.hovered !== null && !(event.target instanceof Node && chart?.contains(event.target))) {
			this.hovered = null;
		}
	}
}
