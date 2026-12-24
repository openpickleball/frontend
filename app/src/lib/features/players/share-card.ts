import type { MatchFormat } from '#lib/domain/index.js';
import { RATING_KIND, RATING_KIND_LABEL } from '#lib/ui/demonstration-badge/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import markSvg from '#lib/assets/mark.svg?raw';
import { FORMAT_LABELS, formatRating } from './ratings.js';
import type { Comebacks, Rating, RatingFormat, Streaks, WonAndLost } from './types.js';

/** The picture's size: 4:5, which fits feeds and stories. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

/** The one address the picture links to. It carries no player code. */
export const SHARE_URL = 'https://openpb.org';
export const SHARE_HOST = 'openpb.org';

/** What the picture says. Nothing here but what the tile shows, plus the name when it is on. */
export type CardInput = {
	format: RatingFormat;
	/** The rating as the backend sent it. Shown to two decimals, as on the tile. */
	value: number;
	/** The backend's reliability level, never one worked out here. */
	level: ReliabilityLevel;
	/** The player's display name, or null to leave it off. */
	name: string | null;
};

export type RatingCardSpec = {
	name: string | null;
	format: string;
	rating: string;
	level: ReliabilityLevel;
	levelLabel: string;
	pill: string;
	footer: readonly string[];
	host: string;
	/** What a screen reader hears for the picture. */
	description: string;
};

/** A card of one number and one line. A count from matches, so it has no Demonstration label. */
export type StatCardSpec = {
	name: string | null;
	/** The line over the number. */
	kicker: string;
	figure: string;
	/** The line under the number. */
	caption: string;
	footer: readonly string[];
	host: string;
	/** What a screen reader hears for the picture. */
	description: string;
};

/** One of the two ratings on a season or month recap's card, with its own reliability level. */
export type RecapCardRating = {
	/** When it is from, such as "Before 2026" or "Before September". */
	label: string;
	rating: string;
	level: ReliabilityLevel;
	levelLabel: string;
};

/**
 * A card of the ratings around one year or month, side by side (frontend#807): one or two. OPEN
 * sends no difference between them, and the picture shows none.
 */
export type RecapRatingCardSpec = {
	name: string | null;
	/** The format, with the month's name and year on a month's card. */
	format: string;
	ratings: readonly RecapCardRating[];
	pill: string;
	footer: readonly string[];
	host: string;
	/** What a screen reader hears for the picture. */
	description: string;
};

export type CardSpec = RatingCardSpec | StatCardSpec | RecapRatingCardSpec;

/**
 * A card that draws itself (frontend#922), so its drawing code is in its own file and only the page
 * that offers it downloads it.
 */
export type PaintedSpec = {
	/** What a screen reader hears for the picture. It holds every word on it. */
	description: string;
	/** Draw the whole picture on a 1080 x 1350 canvas. */
	paint: (ctx: CanvasRenderingContext2D, colors: CardColors) => void;
};

/** One card in the share dialog: its words, and the picture with a name or without. */
export type ShareCard<Spec extends CardSpec | PaintedSpec = CardSpec> = {
	/** Names the button and the dialog. */
	title: string;
	/** The picture's file name. Never a name or a code. */
	fileName: string;
	/** Goes with the picture in a share sheet. No link in it: `SHARE_URL` is sent beside it. */
	text: string;
	/**
	 * The name of the event the card is about (frontend#915). It can show where the player was, so it
	 * is on the picture only while the player has it on, and never in `text` or `fileName`.
	 */
	event?: string;
	/**
	 * What the picture says. `name` is the display name and `event` the event's name. Each is left off
	 * when it is null.
	 */
	spec: (name: string | null, event?: string | null) => Spec;
};

const FOOTER = ['Free, open-source pickleball', 'ratings. Join in the app.'] as const;

/** The name to draw: null for none, or for a blank one. */
export const nameOrNull = (name: string | null) => name?.trim() || null;

export const LEVEL_WORDS: Readonly<Record<ReliabilityLevel, string>> = {
	new: 'New',
	building: 'Building',
	reliable: 'Reliable'
};

export function cardSpec({ format, value, level, name }: CardInput): RatingCardSpec {
	const trimmed = nameOrNull(name);
	const formatLabel = FORMAT_LABELS[format];
	const rating = formatRating(value);
	return {
		name: trimmed,
		format: formatLabel,
		rating,
		level,
		levelLabel: LEVEL_WORDS[level],
		pill: RATING_KIND_LABEL,
		footer: FOOTER,
		host: SHARE_HOST,
		description: [
			trimmed,
			`${formatLabel} rating ${rating}`,
			`Reliability: ${LEVEL_WORDS[level]}`,
			RATING_KIND_LABEL,
			SHARE_HOST
		]
			.filter(Boolean)
			.join('. ')
	};
}

/** The file name: the format only, never a name or a code. */
export function cardFileName(format: RatingFormat): string {
	return `open-${format.replaceAll('_', '-')}-rating.png`;
}

/** The text that goes with the picture in a share sheet. No link in it: `url` carries that. */
export function shareText(format: RatingFormat): string {
	return `My ${FORMAT_LABELS[format]} rating on OPEN. It is a ${RATING_KIND} rating.`;
}

export function ratingCard(rating: Rating): ShareCard {
	const { format, value, reliabilityLevel: level } = rating;
	return {
		title: `Share your ${FORMAT_LABELS[format]} rating`,
		fileName: cardFileName(format),
		text: shareText(format),
		spec: (name) => cardSpec({ format, value, level, name })
	};
}

/**
 * What the picture of the ratings around a year or a month says (frontend#807). The ratings are
 * drawn in order. `period` goes beside the format, for a month, whose labels don't say the year.
 */
export function recapRatingSpec(
	name: string | null,
	format: RatingFormat,
	ratings: readonly { label: string; value: number; level: ReliabilityLevel }[],
	period?: string
): RecapRatingCardSpec {
	const trimmed = nameOrNull(name);
	const label = FORMAT_LABELS[format];
	const drawn = ratings.map((one) => ({
		label: one.label,
		rating: formatRating(one.value),
		level: one.level,
		levelLabel: LEVEL_WORDS[one.level]
	}));
	return {
		name: trimmed,
		format: period ? `${label} · ${period}` : label,
		ratings: drawn,
		pill: RATING_KIND_LABEL,
		footer: FOOTER,
		host: SHARE_HOST,
		description: [
			trimmed,
			period ? `${label} rating, ${period}` : `${label} rating`,
			...drawn.map((one) => `${one.label}: ${one.rating}, Reliability: ${one.levelLabel}`),
			RATING_KIND_LABEL,
			SHARE_HOST
		]
			.filter(Boolean)
			.join('. ')
	};
}

/** What the picture of one number and one line says. */
export function statSpec(
	name: string | null,
	words: Pick<StatCardSpec, 'kicker' | 'figure' | 'caption'>
): StatCardSpec {
	const { kicker, figure, caption } = words;
	const trimmed = nameOrNull(name);
	return {
		name: trimmed,
		kicker,
		figure,
		caption,
		footer: FOOTER,
		host: SHARE_HOST,
		description: [trimmed, kicker, `${figure} ${caption}`, SHARE_HOST].filter(Boolean).join('. ')
	};
}

/**
 * The fewest close games that get a card on a season, month or event recap (frontend#807,
 * frontend#915), which send no `state` for them. It is the backend's own minimum for close games on Insights.
 */
export const CLOSE_GAMES_CARD_MINIMUM = 5;

/** Close games (frontend#805). Offered when the backend's `state` for them is `ready`. */
export function closeGamesCard({ won, lost }: WonAndLost, format: MatchFormat): ShareCard {
	const label = FORMAT_LABELS[format];
	const figure = `${won} of ${won + lost}`;
	return {
		title: 'Share your close games',
		fileName: `open-${format}-close-games.png`,
		text: `I won ${figure} close games in my ${label} matches on OPEN.`,
		spec: (name) => statSpec(name, { kicker: label, figure, caption: 'close games won' })
	};
}

/**
 * Matches won after losing game 1 (frontend#918). Offered when their `state` is `ready`. The words
 * name best of 3 and 5, because best of 1 matches aren't counted and no note goes with the picture.
 */
export function comebacksCard({ won, matchesCount }: Comebacks, format: MatchFormat): ShareCard {
	const label = FORMAT_LABELS[format];
	const figure = `${won} of ${matchesCount}`;
	return {
		title: 'Share your comebacks',
		fileName: `open-${format}-comebacks.png`,
		text: `After losing game 1 in a best of 3 or 5, I won ${figure} ${label} matches on OPEN.`,
		spec: (name) =>
			statSpec(name, {
				kicker: label,
				figure,
				caption: 'best of 3 or 5 matches won after losing game 1'
			})
	};
}

/** Deciding games (frontend#918). Offered when their `state` is `ready`. */
export function decidingGamesCard({ won, lost }: WonAndLost, format: MatchFormat): ShareCard {
	const label = FORMAT_LABELS[format];
	const figure = `${won} of ${won + lost}`;
	return {
		title: 'Share your deciding games',
		fileName: `open-${format}-deciding-games.png`,
		text: `I won ${figure} deciding games in my ${label} matches on OPEN.`,
		spec: (name) => statSpec(name, { kicker: label, figure, caption: 'deciding games won' })
	};
}

/**
 * The fewest wins in a row that get a card (frontend#805). The app counts here because the API's
 * `state` for streaks counts matches, not the length of the run.
 */
export const STREAK_CARD_MINIMUM = 3;

/** The best run of wins, never the latest one. Null when it is too short for a card. */
export function bestRunCard({ bestWin }: Streaks, format: MatchFormat): ShareCard | null {
	if (bestWin < STREAK_CARD_MINIMUM) return null;
	const label = FORMAT_LABELS[format];
	return {
		title: 'Share your best run',
		fileName: `open-${format}-best-run.png`,
		text: `My best ${label} run on OPEN is ${bestWin} wins in a row.`,
		spec: (name) =>
			statSpec(name, {
				kicker: `Best ${label} run`,
				figure: String(bestWin),
				caption: 'wins in a row'
			})
	};
}

/** The theme's colors, resolved to values a canvas can paint with. */
export type CardColors = {
	primary: string;
	secondary: string;
	muted: string;
	line: string;
	confirmed: string;
	warning: string;
};

const TOKENS: Readonly<Record<keyof CardColors, string>> = {
	primary: '--color-primary',
	secondary: '--color-secondary',
	muted: '--color-muted',
	line: '--color-line',
	confirmed: '--color-confirmed',
	warning: '--color-warning'
};

/**
 * The colors of the theme on screen now. Each token is `light-dark(...)`, which a canvas can't
 * read, so a probe element resolves it to a plain color. Setting `style.color` through the CSSOM
 * is allowed by the app's content security policy.
 */
export function readCardColors(root: HTMLElement = document.body): CardColors {
	return resolveColors(TOKENS, root);
}

/** What each token is in the theme on screen now. */
export function resolveColors<Key extends string>(
	tokens: Readonly<Record<Key, string>>,
	root: HTMLElement = document.body
): Record<Key, string> {
	const probe = document.createElement('span');
	probe.hidden = true;
	root.appendChild(probe);
	try {
		const out = {} as Record<Key, string>;
		for (const key of Object.keys(tokens) as Key[]) {
			probe.style.color = '';
			probe.style.color = `var(${tokens[key]})`;
			out[key] = getComputedStyle(probe).color;
		}
		return out;
	} finally {
		probe.remove();
	}
}

/**
 * Load the two faces before drawing, so the picture never uses a fallback font. `words` are what a
 * card says beyond the usual Latin letters, such as a name with accents.
 */
export async function loadCardFonts(words = ''): Promise<void> {
	await Promise.all([
		document.fonts.load('400 100px "Krona One"', 'OPEN 3.62 openpb.org'),
		document.fonts.load('600 40px "Instrument Sans"', `${RATING_KIND_LABEL}${words}`),
		document.fonts.load('400 40px "Instrument Sans"', `Free, open-source${words}`)
	]);
}

const PAD = 80;
export const KRONA = '"Krona One", sans-serif';
export const BODY = '"Instrument Sans", sans-serif';

type Mark = { d: string; evenodd: boolean }[];

function parseMark(): Mark {
	const doc = new DOMParser().parseFromString(markSvg, 'image/svg+xml');
	return [...doc.querySelectorAll('path')].map((path) => ({
		d: path.getAttribute('d') ?? '',
		evenodd: path.getAttribute('fill-rule') === 'evenodd'
	}));
}

let mark: Mark | null = null;

export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
	mark ??= parseMark();
	ctx.save();
	// The mark's viewBox is -2 -2 104 104.
	ctx.translate(x, y);
	ctx.scale(size / 104, size / 104);
	ctx.translate(2, 2);
	for (const part of mark) {
		ctx.fill(new Path2D(part.d), part.evenodd ? 'evenodd' : 'nonzero');
	}
	ctx.restore();
}

export function setSpacing(ctx: CanvasRenderingContext2D, px: number): void {
	if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

/**
 * The reliability ring: three equal parts with a gap, the same as `ReliabilityMeter`. `line` is the
 * color of its empty parts.
 */
export function drawRing(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
	level: ReliabilityLevel,
	colors: Pick<CardColors, 'confirmed' | 'warning' | 'line'>
): void {
	const unit = size / 20;
	const stroke = 4 * unit;
	const radius = 8 * unit;
	const gap = 30;
	const filled = { new: 1, building: 2, reliable: 3 }[level];
	ctx.save();
	ctx.lineWidth = stroke;
	ctx.lineCap = 'butt';
	for (let index = 0; index < 3; index++) {
		const start = ((index * 120 + gap / 2 - 90) * Math.PI) / 180;
		const end = ((index * 120 + 120 - gap / 2 - 90) * Math.PI) / 180;
		ctx.strokeStyle =
			index < filled ? (level === 'reliable' ? colors.confirmed : colors.warning) : colors.line;
		ctx.beginPath();
		ctx.arc(x + size / 2, y + size / 2, radius, start, end);
		ctx.stroke();
	}
	ctx.restore();
}

/**
 * Draw the card on a 1080 x 1350 canvas: the mark and wordmark, then (name, format, rating,
 * reliability, Demonstration label) in the middle, and the line and host at the foot. A stat card
 * has its kicker, figure and caption in the same places, with no ring and no label. A recap's card
 * has its ratings side by side there, each with its ring, and the label under them.
 */
export function drawCard(ctx: CanvasRenderingContext2D, spec: CardSpec, colors: CardColors): void {
	const W = CARD_WIDTH;
	const H = CARD_HEIGHT;
	const kicker = 'figure' in spec ? spec.kicker : spec.format;
	ctx.save();
	ctx.fillStyle = colors.primary;
	ctx.fillRect(0, 0, W, H);
	ctx.textBaseline = 'alphabetic';
	ctx.textAlign = 'left';

	// Top: mark and wordmark.
	ctx.fillStyle = colors.secondary;
	drawMark(ctx, PAD, PAD, 80);
	ctx.font = `400 46px ${KRONA}`;
	ctx.textBaseline = 'middle';
	ctx.fillText('OPEN', PAD + 80 + 24, PAD + 40);
	ctx.textBaseline = 'alphabetic';

	// Middle block heights, the same for every card.
	const nameH = spec.name ? 62 + 47 : 0;
	const kickH = 44;
	const numH = 21 + 270 + 27;
	const relH = 80;
	const pillH = 50 + 84;
	const midH = nameH + kickH + numH + relH + pillH;
	// Foot: a rule, then two lines of text.
	const footH = 3 + 44 + 44 * spec.footer.length;
	const topBottom = PAD + 80;
	const footTop0 = H - PAD - footH;
	const free = footTop0 - topBottom - midH;
	const midTop = topBottom + free / 2;
	let y = midTop;

	if (spec.name) {
		ctx.fillStyle = colors.secondary;
		ctx.font = `600 52px ${BODY}`;
		ctx.fillText(fit(ctx, spec.name, W - PAD * 2), PAD, y + 48);
		y += nameH;
	}

	ctx.fillStyle = colors.muted;
	ctx.font = `600 36px ${BODY}`;
	setSpacing(ctx, 5);
	// An event's name can be longer than the picture is wide.
	ctx.fillText(fit(ctx, kicker.toUpperCase(), W - PAD * 2), PAD, y + 34);
	setSpacing(ctx, 0);
	y += kickH;

	y += 21;
	ctx.fillStyle = colors.secondary;
	if ('ratings' in spec) drawRatings(ctx, spec.ratings, y, colors);
	else drawFigure(ctx, 'figure' in spec ? spec.figure : spec.rating, y + 232, W - PAD * 2);
	y += 270 + 27;

	if ('figure' in spec) {
		ctx.font = `600 54px ${BODY}`;
		ctx.textBaseline = 'middle';
		wrap(ctx, spec.caption, W - PAD * 2).forEach((line, index) =>
			ctx.fillText(line, PAD, y + 42 + 66 * index)
		);
		ctx.textBaseline = 'alphabetic';
	} else {
		if ('level' in spec) drawLevel(ctx, PAD, y, spec, colors);
		y += relH + 50;
		drawPill(ctx, spec.pill, y, colors);
	}

	// Foot.
	const footTop = footTop0;
	ctx.fillStyle = colors.line;
	ctx.fillRect(PAD, footTop, W - PAD * 2, 3);
	ctx.fillStyle = colors.muted;
	ctx.font = `400 34px ${BODY}`;
	spec.footer.forEach((line, index) => ctx.fillText(line, PAD, footTop + 3 + 44 + 44 * index - 10));
	ctx.fillStyle = colors.secondary;
	ctx.font = `400 38px ${KRONA}`;
	ctx.textAlign = 'right';
	ctx.fillText(spec.host, W - PAD, footTop + footH - 14);
	ctx.restore();
}

/** A reliability ring with its level in words. */
function drawLevel(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	{ level, levelLabel }: Pick<RatingCardSpec, 'level' | 'levelLabel'>,
	colors: CardColors
): void {
	drawRing(ctx, x, y, 80, level, colors);
	ctx.fillStyle = colors.secondary;
	ctx.font = `600 54px ${BODY}`;
	ctx.textBaseline = 'middle';
	ctx.fillText(levelLabel, x + 80 + 24, y + 42);
	ctx.textBaseline = 'alphabetic';
}

/** The Demonstration label: an outlined pill. */
function drawPill(
	ctx: CanvasRenderingContext2D,
	text: string,
	y: number,
	colors: CardColors
): void {
	ctx.font = `600 36px ${BODY}`;
	const width = ctx.measureText(text).width + 2 * 36;
	const h = 84;
	ctx.lineWidth = 6;
	ctx.strokeStyle = colors.line;
	roundRect(ctx, PAD + 3, y + 3, width - 6, h - 6, (h - 6) / 2);
	ctx.stroke();
	ctx.fillStyle = colors.secondary;
	ctx.textBaseline = 'middle';
	ctx.fillText(text, PAD + 36, y + h / 2 + 1);
	ctx.textBaseline = 'alphabetic';
}

/** The gap between two ratings side by side. */
const COLUMN_GAP = 60;

/**
 * A recap's ratings, each in its own column: its label, the number and its reliability. All in one
 * size, the largest that fits a column, so neither looks like the one that matters. `y` is the top
 * of the number's place.
 */
function drawRatings(
	ctx: CanvasRenderingContext2D,
	ratings: readonly RecapCardRating[],
	y: number,
	colors: CardColors
): void {
	const room = CARD_WIDTH - PAD * 2;
	const column = (room - COLUMN_GAP * (ratings.length - 1)) / ratings.length;
	const size = Math.min(...ratings.map(({ rating }) => figureSize(ctx, rating, column, 170)));
	ratings.forEach((one, index) => {
		const x = PAD + index * (column + COLUMN_GAP);
		ctx.fillStyle = colors.secondary;
		ctx.font = `600 42px ${BODY}`;
		ctx.fillText(one.label, x, y + 62);
		paintFigure(ctx, one.rating, x, y + 252, size);
		drawLevel(ctx, x, y + 270 + 27, one, colors);
	});
}

/** The big number, as large as fits `max` pixels, and never larger than a rating. */
function drawFigure(
	ctx: CanvasRenderingContext2D,
	text: string,
	baseline: number,
	max: number
): void {
	paintFigure(ctx, text, PAD, baseline, figureSize(ctx, text, max, 270));
}

/** The largest font size, up to `most`, at which a number fits `max` pixels. */
function figureSize(
	ctx: CanvasRenderingContext2D,
	text: string,
	max: number,
	most: number
): number {
	let size = most;
	while (figureWidth(ctx, text, size) > max && size > 1) size--;
	setSpacing(ctx, 0);
	return size;
}

/** Sets the number's font and spacing at `size`, and measures it. */
function figureWidth(ctx: CanvasRenderingContext2D, text: string, size: number): number {
	ctx.font = `400 ${size}px ${KRONA}`;
	setSpacing(ctx, (-5 * size) / 270);
	return ctx.measureText(text).width;
}

/** Draws the number, moved left so that its first digit lines up with the text at `x`. */
function paintFigure(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	baseline: number,
	size: number
): void {
	figureWidth(ctx, text, size);
	ctx.fillText(text, x - (11 * size) / 270, baseline);
	setSpacing(ctx, 0);
}

/** `text` in lines of at most `max` pixels, broken between words. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
	const lines: string[] = [];
	for (const word of text.split(' ')) {
		const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
		if (lines.length > 0 && ctx.measureText(longer).width <= max) lines[lines.length - 1] = longer;
		else lines.push(word);
	}
	return lines;
}

/** `text`, cut with an ellipsis until it fits `max` pixels. */
export function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
	if (ctx.measureText(text).width <= max) return text;
	// By code point, so a letter of two units is never cut in half.
	const letters = [...text];
	while (letters.length > 1 && ctx.measureText(`${letters.join('')}…`).width > max) letters.pop();
	return `${letters.join('').trimEnd()}…`;
}

function roundRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number
): void {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

/** The PNG of a drawn canvas. Null when the browser can't encode it. */
export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
