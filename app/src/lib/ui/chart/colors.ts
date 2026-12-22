/**
 * Chart colors, all from the existing tokens in `src/routes/layout.css`: no chart has a color of
 * its own. Each mark tone reaches 3 to 1 against the page and a raised panel in both themes
 * (`colors.test.ts` checks it from the tokens). A tone is never the only cue: a chart says the
 * same in words, in its tooltip, its key or its table.
 *
 * Tailwind finds class names by reading the source, so each one is written out in full here.
 */

/** A mark's tone. `rise` and `fall` are for a change's sign only, never for won and lost. */
export type ChartTone = 'neutral' | 'subtle' | 'rise' | 'fall';

export type ChartToneClasses = {
	/** The token the tone comes from, for the contrast check. */
	readonly token: 'secondary' | 'faint' | 'success' | 'danger';
	readonly fill: string;
	readonly stroke: string;
	/** A swatch in a key, an HTML element's background. */
	readonly swatch: string;
};

export const CHART_TONES: Readonly<Record<ChartTone, ChartToneClasses>> = {
	/** The line and a mark with no other meaning: the text color. */
	neutral: {
		token: 'secondary',
		fill: 'fill-secondary',
		stroke: 'stroke-secondary',
		swatch: 'bg-secondary'
	},
	/** A second series beside `neutral`, such as the other part of a two-part bar. */
	subtle: { token: 'faint', fill: 'fill-faint', stroke: 'stroke-faint', swatch: 'bg-faint' },
	/** A change that went up: the confirmed green. */
	rise: { token: 'success', fill: 'fill-success', stroke: 'stroke-success', swatch: 'bg-success' },
	/** A change that went down. */
	fall: { token: 'danger', fill: 'fill-danger', stroke: 'stroke-danger', swatch: 'bg-danger' }
};

/** The page and raised panel tokens a chart may sit on. */
export const CHART_BACKGROUNDS = ['primary', 'surface'] as const;

/**
 * The parts of a chart that are not marks. The grid uses `line`, which is lighter than 3 to 1 on
 * purpose: it is only a guide, and the value labels carry the scale.
 */
export const CHART_CLASSES = {
	/** Grid lines across the plot. */
	grid: 'stroke-line',
	/** Axis labels. */
	label: 'fill-faint',
	/** The guide down to the active mark. */
	guide: 'stroke-faint',
	/** The ring around a mark that keeps it apart from the line and its neighbours. */
	halo: 'stroke-primary',
	/** The inside of a hollow mark: the page color. */
	hollow: 'fill-primary',
	/** The ring that shows the active mark. */
	active: 'stroke-secondary'
} as const;
