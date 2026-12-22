import type { MatchFormat } from '#lib/domain/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import markSvg from '#lib/assets/mark.svg?raw';
import { FORMAT_LABELS, formatRating } from './ratings.js';
import type { Rating, RatingFormat, Streaks, WonAndLost } from './types.js';

/** The picture's size: 4:5, which fits feeds and stories. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

/** The one address the picture links to. It carries no player code. */
export const SHARE_URL = 'https://openpb.org';
export const SHARE_HOST = 'openpb.org';

const ADULT_AGE = 18;
const HOUR = 3_600_000;

function lastDay(year: number, month: number): number {
	if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
	return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * Whole years old, counting the birth from the last day of the birth month, as the backend does
 * (`age_on`): a player is never counted older than they are. `on` is a UTC date.
 */
export function ageOn(birthYear: number, birthMonth: number, on: Date): number {
	const year = on.getUTCFullYear();
	const month = on.getUTCMonth() + 1;
	const day = on.getUTCDate();
	const years = year - birthYear;
	const before =
		month < birthMonth || (month === birthMonth && day < lastDay(birthYear, birthMonth));
	return before ? years - 1 : years;
}

/**
 * Whether the share card is offered: the player is 18 or over, by the backend's end-of-month rule,
 * judged on the date at UTC-12 (the earliest date on Earth), so a birthday has begun everywhere.
 * No birth year or month known means no card. This only hides a control. The picture is drawn
 * and shared on the device and nothing is sent to the backend.
 */
export function canShareCard(
	birthYear: number | null | undefined,
	birthMonth: number | null | undefined,
	now: Date = new Date()
): boolean {
	if (!Number.isInteger(birthYear) || !Number.isInteger(birthMonth)) return false;
	if ((birthMonth as number) < 1 || (birthMonth as number) > 12) return false;
	const earliest = new Date(now.getTime() - 12 * HOUR);
	return ageOn(birthYear as number, birthMonth as number, earliest) >= ADULT_AGE;
}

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

export type CardSpec = RatingCardSpec | StatCardSpec;

/** One card in the share dialog: its words, and the picture with a name or without. */
export type ShareCard = {
	/** Names the button and the dialog. */
	title: string;
	/** The picture's file name. Never a name or a code. */
	fileName: string;
	/** Goes with the picture in a share sheet. No link in it: `SHARE_URL` is sent beside it. */
	text: string;
	/** What the picture says. `name` is the display name, or null to leave it off. */
	spec: (name: string | null) => CardSpec;
};

const FOOTER = ['Free, open-source pickleball', 'ratings. Join in the app.'] as const;

/** The name to draw: null for none, or for a blank one. */
const nameOrNull = (name: string | null) => name?.trim() || null;

const LEVEL_WORDS: Readonly<Record<ReliabilityLevel, string>> = {
	new: 'New',
	building: 'Building',
	reliable: 'Reliable'
};

export function cardSpec({ format, value, level, name }: CardInput): RatingCardSpec {
	const trimmed = nameOrNull(name);
	const formatLabel = FORMAT_LABELS[format];
	const rating = formatRating(value);
	const pill = 'Demonstration rating';
	return {
		name: trimmed,
		format: formatLabel,
		rating,
		level,
		levelLabel: LEVEL_WORDS[level],
		pill,
		footer: FOOTER,
		host: SHARE_HOST,
		description: [
			trimmed,
			`${formatLabel} rating ${rating}`,
			`Reliability: ${LEVEL_WORDS[level]}`,
			pill,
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
	return `My ${FORMAT_LABELS[format]} rating on OPEN. It is a demonstration rating.`;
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

function statSpec(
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
	const probe = document.createElement('span');
	probe.hidden = true;
	root.appendChild(probe);
	try {
		const out = {} as CardColors;
		for (const key of Object.keys(TOKENS) as (keyof CardColors)[]) {
			probe.style.color = '';
			probe.style.color = `var(${TOKENS[key]})`;
			out[key] = getComputedStyle(probe).color;
		}
		return out;
	} finally {
		probe.remove();
	}
}

/** Load the two faces before drawing, so the picture never uses a fallback font. */
export async function loadCardFonts(): Promise<void> {
	await Promise.all([
		document.fonts.load('400 100px "Krona One"', 'OPEN 3.62 openpb.org'),
		document.fonts.load('600 40px "Instrument Sans"', 'Demonstration rating'),
		document.fonts.load('400 40px "Instrument Sans"', 'Free, open-source')
	]);
}

const PAD = 80;
const KRONA = '"Krona One", sans-serif';
const BODY = '"Instrument Sans", sans-serif';

type Mark = { d: string; evenodd: boolean }[];

function parseMark(): Mark {
	const doc = new DOMParser().parseFromString(markSvg, 'image/svg+xml');
	return [...doc.querySelectorAll('path')].map((path) => ({
		d: path.getAttribute('d') ?? '',
		evenodd: path.getAttribute('fill-rule') === 'evenodd'
	}));
}

let mark: Mark | null = null;

function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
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

function setSpacing(ctx: CanvasRenderingContext2D, px: number): void {
	if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

/** The reliability ring: three equal parts with a gap, the same as `ReliabilityMeter`. */
function drawRing(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
	level: ReliabilityLevel,
	colors: CardColors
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
 * has its kicker, figure and caption in the same places, with no ring and no label.
 */
export function drawCard(ctx: CanvasRenderingContext2D, spec: CardSpec, colors: CardColors): void {
	const W = CARD_WIDTH;
	const H = CARD_HEIGHT;
	const [kicker, figure] =
		'figure' in spec ? [spec.kicker, spec.figure] : [spec.format, spec.rating];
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
	ctx.fillText(kicker.toUpperCase(), PAD, y + 34);
	setSpacing(ctx, 0);
	y += kickH;

	y += 21;
	ctx.fillStyle = colors.secondary;
	drawFigure(ctx, figure, y + 232, W - PAD * 2);
	y += 270 + 27;

	if ('figure' in spec) {
		ctx.font = `600 54px ${BODY}`;
		ctx.textBaseline = 'middle';
		ctx.fillText(spec.caption, PAD, y + 42);
		ctx.textBaseline = 'alphabetic';
	} else {
		drawRing(ctx, PAD, y, 80, spec.level, colors);
		ctx.fillStyle = colors.secondary;
		ctx.font = `600 54px ${BODY}`;
		ctx.textBaseline = 'middle';
		ctx.fillText(spec.levelLabel, PAD + 80 + 24, y + 42);
		ctx.textBaseline = 'alphabetic';
		y += relH + 50;

		// The Demonstration label: an outlined pill.
		ctx.font = `600 36px ${BODY}`;
		const textW = ctx.measureText(spec.pill).width;
		const pillW = textW + 2 * 36;
		const h = 84;
		ctx.lineWidth = 6;
		ctx.strokeStyle = colors.line;
		roundRect(ctx, PAD + 3, y + 3, pillW - 6, h - 6, (h - 6) / 2);
		ctx.stroke();
		ctx.fillStyle = colors.secondary;
		ctx.textBaseline = 'middle';
		ctx.fillText(spec.pill, PAD + 36, y + h / 2 + 1);
		ctx.textBaseline = 'alphabetic';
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

/** The big number, as large as fits `max` pixels, and never larger than a rating. */
function drawFigure(
	ctx: CanvasRenderingContext2D,
	text: string,
	baseline: number,
	max: number
): void {
	const at = (size: number) => {
		ctx.font = `400 ${size}px ${KRONA}`;
		setSpacing(ctx, (-5 * size) / 270);
		return ctx.measureText(text).width;
	};
	let size = 270;
	while (at(size) > max && size > 1) size--;
	ctx.fillText(text, PAD - (11 * size) / 270, baseline);
	setSpacing(ctx, 0);
}

/** `text`, cut with an ellipsis until it fits `max` pixels. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
	if (ctx.measureText(text).width <= max) return text;
	let cut = text;
	while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
	return `${cut.trimEnd()}…`;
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
