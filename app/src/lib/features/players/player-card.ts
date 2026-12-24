import type { MatchFormat } from '#lib/domain/index.js';
import { RATING_KIND, RATING_KIND_LABEL } from '#lib/ui/demonstration-badge/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import { initials } from './player-profile.svelte.js';
import { FORMAT_LABELS, formatRating } from './ratings.js';
import {
	BODY,
	CARD_HEIGHT,
	CARD_WIDTH,
	KRONA,
	LEVEL_WORDS,
	SHARE_HOST,
	drawMark,
	drawRing,
	fit,
	nameOrNull,
	resolveColors,
	setSpacing,
	type CardColors,
	type PaintedSpec,
	type ShareCard
} from './share-card.js';
import type { FormatStats, PlayerStats, Rating } from './types.js';

/**
 * The player card (frontend#922): one picture of who a player is, with their ratings and main
 * stats. Apart from `share-card.ts`, so the other cards' pages don't download its drawing code.
 */

/** The stats a card shows: the player's own, and the best run of wins in each format on it. */
export type PlayerCardStats = PlayerStats & { bestRuns: Partial<Record<MatchFormat, number>> };

/** A decoded picture. */
export type CardPicture = HTMLImageElement | HTMLCanvasElement;

/** What the card shows. What the player turned off is null here, so the card never holds it. */
export type PlayerCardInput = {
	/** The Doubles and Singles ratings the player has, in the order to draw them: one or two. */
	ratings: readonly Rating[];
	stats: PlayerCardStats | null;
	name: string | null;
	place: string | null;
	picture: CardPicture | null;
};

type Column = {
	format: string;
	rating: string;
	level: ReliabilityLevel;
	levelLabel: string;
};

/** One line of the stats, with a value per column. Null where that format has none. */
type Row = { label: string; values: (string | null)[] };

export type PlayerCardSpec = {
	picture: CardPicture | null;
	/** Drawn when there is no picture. Null with no name, and the OPEN mark is drawn instead. */
	initials: string | null;
	name: string | null;
	place: string | null;
	columns: Column[];
	rows: Row[];
	/** The Demonstration words. */
	label: string;
	host: string;
	/** What a screen reader hears for the picture, in its order. */
	description: string;
};

/** One figure of a format's stats: its row, its value there, and its words in the description. */
type Figure = { label: string; value: string; words: string };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A format's figures as sent. The best run comes from another read, which doesn't always count the
 * same matches, so one longer than the wins shown is left out.
 */
function figures(entry: FormatStats, bestRun: number): Figure[] {
	const { matchesPlayed, wins, losses, pointsWonPercentage: points } = entry;
	const all: (Figure | null)[] = [
		{
			label: 'Matches',
			value: String(matchesPlayed),
			words: count(matchesPlayed, 'match', 'matches')
		},
		{ label: 'Won-Lost', value: `${wins}-${losses}`, words: `${wins} won, ${losses} lost` },
		points === null
			? null
			: {
					label: 'Points won',
					value: `${points.toFixed(0)}%`,
					words: `${points.toFixed(0)}% of points won`
				},
		bestRun < 1 || bestRun > wins
			? null
			: {
					label: 'Best run',
					value: String(bestRun),
					words: `best run ${count(bestRun, 'win', 'wins')}`
				}
	];
	return all.filter((one) => one !== null);
}

const ROWS = ['Matches', 'Won-Lost', 'Points won', 'Best run'];

/** The figures of each rating's format, empty for one with no counted match. */
function figuresByRating(ratings: readonly Rating[], stats: PlayerCardStats | null): Figure[][] {
	return ratings.map(({ format }) => {
		const entry = stats?.formats.find((one) => one.format === format);
		if (!stats || !entry || entry.matchesPlayed === 0) return [];
		return figures(entry, stats.bestRuns[format as MatchFormat] ?? 0);
	});
}

/** Whether the stats add anything to a card of these ratings. */
export function hasCardStats(ratings: readonly Rating[], stats: PlayerCardStats | null): boolean {
	return figuresByRating(ratings, stats).some((one) => one.length > 0);
}

/** What the picture says. */
export function playerCardSpec(input: PlayerCardInput): PlayerCardSpec {
	const { ratings, stats, picture } = input;
	const name = nameOrNull(input.name);
	const place = nameOrNull(input.place);
	const columns = ratings.map(({ format, value, reliabilityLevel: level }) => ({
		format: FORMAT_LABELS[format],
		rating: formatRating(value),
		level,
		levelLabel: LEVEL_WORDS[level]
	}));
	const byColumn = figuresByRating(ratings, stats);
	const rows = ROWS.map((label) => ({
		label,
		values: byColumn.map((all) => all.find((one) => one.label === label)?.value ?? null)
	})).filter(({ values }) => values.some((value) => value !== null));
	const label = columns.length === 1 ? RATING_KIND_LABEL : `${RATING_KIND_LABEL}s`;
	return {
		picture,
		initials: name && initials(name),
		name,
		place,
		columns,
		rows,
		label,
		host: SHARE_HOST,
		description: [
			picture && 'Profile picture',
			name,
			place,
			...columns.flatMap(({ format, rating, levelLabel }, index) => [
				`${format} rating ${rating}`,
				`Reliability: ${levelLabel}`,
				byColumn[index].map(({ words }) => words).join(', ')
			]),
			label,
			SHARE_HOST
		]
			.filter(Boolean)
			.join('. ')
	};
}

/** The card in the share dialog. The switches decide `input`, so the dialog's own name is unused. */
export function playerCard(input: PlayerCardInput): ShareCard<PaintedSpec> {
	const spec = playerCardSpec(input);
	return {
		title: 'Share your player card',
		fileName: 'open-player-card.png',
		text:
			spec.columns.length === 1
				? `My player card on OPEN. The rating is a ${RATING_KIND} rating.`
				: `My player card on OPEN. The ratings are ${RATING_KIND} ratings.`,
		spec: () => ({
			description: spec.description,
			paint: (ctx, colors) => paint(ctx, spec, colors)
		})
	};
}

/** The ball in one theme. It is paint in a picture, not a color of the app, so these are no tokens. */
type Ball = {
	/** The light on it: a radial gradient's center and radius, and its stops. */
	light: { y: number; r: number; stops: [number, string][] };
	hole: string;
	/** Quieter words on the ball. */
	muted: string;
	/** The empty parts of a reliability ring. */
	empty: string;
};

const GREEN: Ball = {
	light: {
		y: 1310,
		r: 1130,
		stops: [
			[0.7, '#bad446'],
			[1, '#d3e874']
		]
	},
	hole: '#5d7010',
	muted: '#2f3512',
	empty: '#8fa62f'
};

const DARK: Ball = {
	light: {
		y: 1380,
		r: 1180,
		stops: [
			[0.66, '#050505'],
			[0.73, '#1d1d1d'],
			[0.82, '#8b8b8b'],
			[0.93, '#d2d2d2'],
			[1, '#e8e8e8']
		]
	},
	hole: '#000000',
	muted: '#bdbdbd',
	empty: '#4a4a4a'
};

const CENTER = CARD_WIDTH / 2;
const MARGIN = 64;
/** The widest line of a name or a place, centered. */
const LINE = 920;
/** No text on the card is smaller, so it can be read on a phone. */
const SMALLEST = 34;
const PICTURE = { y: 418, r: 140 };

type Paint = {
	ctx: CanvasRenderingContext2D;
	ink: string;
	surface: string;
	ball: Ball;
	ring: Pick<CardColors, 'confirmed' | 'warning' | 'line'>;
};

/** Draw the whole card, in the theme on screen now. */
function paint(ctx: CanvasRenderingContext2D, spec: PlayerCardSpec, colors: CardColors): void {
	const { surface } = resolveColors({ surface: '--color-surface' });
	const light = onLight(surface);
	const ball = light ? GREEN : DARK;
	const ink = colors.secondary;
	// The usual ring colors don't stand out on green, so there it is in the text color.
	const ring = light
		? { confirmed: ink, warning: ink, line: ball.empty }
		: { ...colors, line: ball.empty };
	const on: Paint = { ctx, ink, surface, ball, ring };

	ctx.save();
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = colors.primary;
	ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
	drawBall(ctx, ball);
	ctx.fillStyle = ink;
	drawMark(ctx, MARGIN, 60, 84);
	write(on, 'OPEN', 168, 120, `400 46px ${KRONA}`, { align: 'left' });
	drawFace(on, spec);
	const bottom = drawWho(on, spec);
	drawRatings(on, spec, bottom);
	drawStats(on, spec);
	write(on, spec.label, MARGIN, 1310, `600 34px ${BODY}`, { align: 'left' });
	write(on, spec.host, CARD_WIDTH - MARGIN, 1310, `400 34px ${KRONA}`, { align: 'right' });
	ctx.restore();
}

/** Whether a resolved color is a light one, which tells the ivory theme from the black one. */
function onLight(color: string): boolean {
	const [red = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return red > 127;
}

function write(
	{ ctx, ink }: Paint,
	text: string,
	x: number,
	y: number,
	font: string,
	{ align = 'center', color = ink }: { align?: CanvasTextAlign; color?: string } = {}
): void {
	ctx.font = font;
	ctx.textAlign = align;
	ctx.fillStyle = color;
	ctx.fillText(text, x, y);
}

function drawBall(ctx: CanvasRenderingContext2D, { light, hole }: Ball): void {
	const shine = ctx.createRadialGradient(640, light.y, 0, 640, light.y, light.r);
	for (const [at, color] of light.stops) shine.addColorStop(at, color);
	ctx.fillStyle = shine;
	ctx.beginPath();
	ctx.arc(CENTER, 1190, 960, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = hole;
	for (const [x, degrees] of [
		[150, -27],
		[930, 27]
	]) {
		ctx.beginPath();
		ctx.ellipse(x, 425, 112, 50, (degrees * Math.PI) / 180, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.beginPath();
	ctx.arc(CENTER, 412, 150, 0, Math.PI * 2);
	ctx.fill();
}

/** The picture in the middle hole, or the initials, or the OPEN mark. */
function drawFace(on: Paint, { picture, initials: letters }: PlayerCardSpec): void {
	const { ctx, ink, surface } = on;
	const { y, r } = PICTURE;
	ctx.save();
	ctx.beginPath();
	ctx.arc(CENTER, y, r, 0, Math.PI * 2);
	if (picture) {
		ctx.clip();
		const [width, height] =
			picture instanceof HTMLImageElement
				? [picture.naturalWidth, picture.naturalHeight]
				: [picture.width, picture.height];
		// Filled to cover, from the middle of the picture.
		const scale = (2 * r) / Math.min(width, height);
		const [w, h] = [width * scale, height * scale];
		ctx.drawImage(picture, CENTER - w / 2, y - h / 2, w, h);
	} else {
		ctx.fillStyle = surface;
		ctx.fill();
		ctx.fillStyle = ink;
		if (letters) write(on, letters, CENTER, y + 38, `600 106px ${BODY}`);
		else drawMark(ctx, CENTER - 75, y - 75, 150);
	}
	ctx.restore();
}

/** The size, up to `most`, at which every line fits `max` pixels. Text grows with its size. */
function sizeFor(
	ctx: CanvasRenderingContext2D,
	lines: readonly string[],
	font: (size: number) => string,
	most: number,
	max: number
): number {
	ctx.font = font(most);
	const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
	return width <= max ? most : Math.floor((most * max) / width);
}

/** `text` in two lines, broken between the words where the longer line is shortest. */
function inTwo(ctx: CanvasRenderingContext2D, text: string): string[] {
	const words = text.split(/\s+/);
	const width = (lines: string[]) => Math.max(...lines.map((line) => ctx.measureText(line).width));
	return words
		.slice(1)
		.map((_, index) => [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')])
		.reduce((best, lines) => (width(lines) < width(best) ? lines : best));
}

/** How large a text may be: on one line, and the size under which it goes on two, up to `two`. */
type Sizes = { most: number; split: number; two: number };

/**
 * `text` centered on one line or two, never under the smallest size. A text too long for its lines
 * at that size is cut, which takes about 100 letters, or one word too wide for a line. `one` is the baseline of a single line, and `first` that of
 * the first of two. Gives how many lines it took.
 */
function writeLines(
	on: Paint,
	text: string,
	font: (size: number) => string,
	{ most, split, two }: Sizes,
	{ one, first, gap, color }: { one: number; first: number; gap: number; color: string }
): number {
	const { ctx } = on;
	let lines = [text];
	let size = sizeFor(ctx, lines, font, most, LINE);
	if (size < split && /\S\s+\S/.test(text)) {
		lines = inTwo(ctx, text);
		size = sizeFor(ctx, lines, font, two, LINE);
	}
	ctx.font = font(Math.max(size, SMALLEST));
	lines.forEach((line, index) => {
		const y = lines.length === 1 ? one : first + index * gap;
		write(on, fit(ctx, line, LINE), CENTER, y, ctx.font, { color });
	});
	return lines.length;
}

/** The name, then the place, under the picture. Gives where they end. */
function drawWho(on: Paint, { name, place }: PlayerCardSpec): number {
	const { ctx, ink, ball } = on;
	let bottom = 562;
	if (name) {
		setSpacing(ctx, -1.5);
		writeLines(
			on,
			name,
			(size) => `600 ${size}px ${BODY}`,
			{ most: 84, split: 48, two: 56 },
			{ one: 672, first: 616, gap: 58, color: ink }
		);
		setSpacing(ctx, 0);
		bottom = 690;
	}
	if (place) {
		// Alone, it sits in the middle of the room for both.
		const y = name ? 728 : 690;
		const lines = writeLines(
			on,
			place,
			(size) => `400 ${size}px ${BODY}`,
			{ most: 40, split: SMALLEST, two: SMALLEST },
			{ one: y, first: y, gap: 42, color: ball.muted }
		);
		bottom = y + 10 + (lines - 1) * 42;
	}
	return bottom;
}

/** Where a column's middle is: two side by side, or one alone. */
const columnX = (count: number, index: number) => (count === 1 ? CENTER : [300, 780][index]);

/** Each rating under its format, with its reliability. `above` is where the name or place ends. */
function drawRatings(on: Paint, { columns, rows }: PlayerCardSpec, above: number): void {
	const { ctx, ring } = on;
	// With no stats under them, they go to the middle of the free space above the foot.
	const [top, end, foot] = [796, 1015, 1284];
	const down = rows.length > 0 ? 0 : Math.round((above + foot - top - end) / 2);
	const krona = (size: number) => `400 ${size}px ${KRONA}`;
	const figures = columns.map(({ rating }) => rating);
	// One size for both, so neither looks like the one that matters.
	const size = sizeFor(ctx, figures, krona, 122, 440);
	columns.forEach((column, index) => {
		const x = columnX(columns.length, index);
		write(on, column.format, x, 826 + down, `600 42px ${BODY}`);
		write(on, column.rating, x, 948 + down, krona(size));
		ctx.font = `600 38px ${BODY}`;
		const [across, gap] = [44, 16];
		const left = x - (across + gap + ctx.measureText(column.levelLabel).width) / 2;
		drawRing(ctx, left, 971 + down, across, column.level, ring);
		write(on, column.levelLabel, left + across + gap, 1006 + down, ctx.font, { align: 'left' });
	});
}

/** The stats: labels between the two formats, or before the values of one. */
function drawStats(on: Paint, { rows }: PlayerCardSpec): void {
	rows.forEach(({ label, values }, index) => {
		const y = 1082 + index * 54;
		const small = `400 36px ${BODY}`;
		const large = `600 42px ${BODY}`;
		const color = on.ball.muted;
		if (values.length === 1) {
			write(on, label, 510, y, small, { align: 'right', color });
			if (values[0]) write(on, values[0], 570, y, large, { align: 'left' });
			return;
		}
		write(on, label, CENTER, y, small, { color });
		values.forEach((value, column) => {
			if (value) write(on, value, [210, 870][column], y, large);
		});
	});
}
