import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the pictures need the app's fonts and tokens
import { playerCard, type PlayerCardInput } from './player-card.js';
import {
	DOUBLES,
	SINGLES,
	cardInput,
	cardRating,
	cardStats,
	shape
} from './player-card-testing.js';
import { CARD_HEIGHT, CARD_WIDTH, loadCardFonts, readCardColors } from './share-card.js';
import { formatStats } from './stats-testing.js';

// The drawn player card (frontend#922): where its words are, and what is gone when it is off.
// Every name, place and number is made up, and the picture is one flat color.

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];
const LONG = 'Maximiliana Featherstonehaugh-Montgomery Wolfeschlegelsteinha';
const LONG_PLACE = 'Llanfairpwllgwyngyll-on-the-Hollow-Water, Newfoundland and Labrador';
const MAGENTA = 'rgb(255, 0, 255)';

type Box = { text: string; left: number; right: number; top: number; bottom: number; px: number };

beforeAll(() => loadCardFonts());
afterEach(() => {
	vi.restoreAllMocks();
	delete document.documentElement.dataset.theme;
});

/** Draw a card in a theme. Gives the pixels, and the box each text was painted in. */
function draw(input: PlayerCardInput, theme: Theme = 'light') {
	document.documentElement.dataset.theme = theme;
	const canvas = document.createElement('canvas');
	canvas.width = CARD_WIDTH;
	canvas.height = CARD_HEIGHT;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	const boxes: Box[] = [];
	const paint = ctx.fillText.bind(ctx);
	vi.spyOn(ctx, 'fillText').mockImplementation((text, x, y) => {
		const size = ctx.measureText(text);
		boxes.push({
			text,
			left: x - size.actualBoundingBoxLeft,
			right: x + size.actualBoundingBoxRight,
			top: y - size.actualBoundingBoxAscent,
			bottom: y + size.actualBoundingBoxDescent,
			px: Number(/([\d.]+)px/.exec(ctx.font)![1])
		});
		paint(text, x, y);
	});
	playerCard(input).spec(null).paint(ctx, readCardColors());
	return { data: ctx.getImageData(0, 0, CARD_WIDTH, CARD_HEIGHT).data, boxes };
}

const box = (boxes: Box[], text: string) => boxes.find((one) => one.text === text)!;
const middle = ({ left, right }: Box) => (left + right) / 2;

type Area = { x: number; y: number; w: number; h: number };
/** How many pixels of an area are within a few steps of a color. */
function pixels(data: Uint8ClampedArray, [r, g, b]: number[], { x, y, w, h }: Area): number {
	let found = 0;
	for (let row = y; row < y + h; row++) {
		for (let column = x; column < x + w; column++) {
			const i = (row * CARD_WIDTH + column) * 4;
			const off = Math.max(
				Math.abs(data[i] - r),
				Math.abs(data[i + 1] - g),
				Math.abs(data[i + 2] - b)
			);
			if (off <= 4) found++;
		}
	}
	return found;
}
const WHOLE = { x: 0, y: 0, w: CARD_WIDTH, h: CARD_HEIGHT };
const HOLE = { x: 400, y: 278, w: 280, h: 280 };
const NAME_BAND = { x: 0, y: 566, w: CARD_WIDTH, h: 124 };
const PLACE_BAND = { x: 0, y: 692, w: CARD_WIDTH, h: 94 };
const INK = { light: [23, 21, 15], dark: [255, 255, 255] };
const MUTED = { light: [47, 53, 18], dark: [189, 189, 189] };

const wide = (more: Parameters<typeof formatStats>[0] = {}) =>
	formatStats({
		matchesPlayed: 364,
		wins: 188,
		losses: 176,
		pointsWonPercentage: 100,
		...more
	});
const WIDE = {
	ratings: [
		cardRating({ value: 18.88 }),
		cardRating({ format: 'singles', value: 18.88, reliabilityLevel: 'building' })
	],
	stats: cardStats({
		formats: [wide(), wide({ format: 'singles' })],
		bestRuns: { doubles: 188, singles: 188 }
	}),
	name: LONG,
	place: LONG_PLACE
};

describe('where the words are', () => {
	it.each([
		['two formats', cardInput()],
		['one format', cardInput({ ratings: [DOUBLES] })],
		['one format with the longest words', cardInput({ ...WIDE, ratings: [WIDE.ratings[0]] })],
		['two formats with the longest words', cardInput(WIDE)],
		['a long name with no place', cardInput({ name: LONG, place: null })],
		['a long name of one word', cardInput({ name: 'Wolfeschlegelsteinhausenbergerdorff' })],
		['a long place with no name', cardInput({ name: null, place: LONG_PLACE })],
		['no stats', cardInput({ ...WIDE, stats: null })],
		['nothing but the ratings', cardInput({ name: null, place: null, stats: null })]
	])('keeps %s inside the margins, 34px or more, with nothing touching', (_, input) => {
		const { boxes } = draw(input);
		// The wordmark, a rating with its format and level, and the foot, at least.
		expect(boxes.length).toBeGreaterThanOrEqual(6);
		for (const one of boxes) {
			expect(one.left, one.text).toBeGreaterThanOrEqual(60);
			expect(one.right, one.text).toBeLessThanOrEqual(CARD_WIDTH - 60);
			expect(one.px, one.text).toBeGreaterThanOrEqual(34);
			expect(one.text).not.toContain('…');
			// Nothing but the initials reaches into the hole.
			if (one.top > 500) expect(one.top, one.text).toBeGreaterThan(562);
		}
		for (const [index, a] of boxes.entries()) {
			for (const b of boxes.slice(index + 1)) {
				const apart =
					a.right + 8 <= b.left ||
					b.right + 8 <= a.left ||
					a.bottom + 4 <= b.top ||
					b.bottom + 4 <= a.top;
				expect(apart, `"${a.text}" and "${b.text}"`).toBe(true);
			}
		}
	});

	it('draws every word it says, and centers the name, the place and each column', () => {
		const { boxes } = draw(cardInput());
		expect(boxes.map(({ text }) => text)).toEqual([
			'OPEN',
			'RM',
			'Riley Marsh',
			'Austin, TX',
			...['Doubles', '3.62', 'Reliable', 'Singles', '3.41', 'Building'],
			...['Matches', '48', '12', 'Won-Lost', '29-19', '7-5'],
			...['Points won', '53%', '51%', 'Best run', '6', '3'],
			'Demonstration ratings',
			'openpb.org'
		]);
		for (const text of ['RM', 'Riley Marsh', 'Austin, TX', 'Matches', 'Best run']) {
			expect(Math.abs(middle(box(boxes, text)) - 540), text).toBeLessThan(6);
		}
		expect(Math.abs(middle(box(boxes, '3.62')) - 300)).toBeLessThan(6);
		expect(Math.abs(middle(box(boxes, '3.41')) - 780)).toBeLessThan(6);
	});

	it('puts a long name on two lines, as large as fits', () => {
		const { boxes } = draw(cardInput({ name: LONG }));
		const lines = boxes.filter(({ text }) => LONG.includes(text) && text.length > 3);
		expect(lines.map(({ text }) => text).join(' ')).toBe(LONG);
		expect(lines).toHaveLength(2);
		expect(lines[0].px).toBe(lines[1].px);
		const one = draw(cardInput({ name: 'Maximiliana Oyelaran-Whitfield' })).boxes;
		expect(box(one, 'Maximiliana Oyelaran-Whitfield').px).toBeGreaterThanOrEqual(48);
	});

	it('cuts only a word that fits no line at the smallest size', () => {
		const { boxes } = draw(cardInput({ name: `Riley ${'M'.repeat(60)}` }));
		expect(boxes.some(({ text }) => text === 'Riley')).toBe(true);
		const cut = boxes.find(({ text }) => text.startsWith('MM'))!;
		expect(cut).toMatchObject({ px: 34 });
		expect(cut.text).toMatch(/^M+…$/);
		expect(cut.right).toBeLessThanOrEqual(CARD_WIDTH - 60);
	});

	it('draws both ratings in one size', () => {
		const { boxes } = draw(cardInput({ ratings: [cardRating({ value: 18.88 }), SINGLES] }));
		expect(box(boxes, '18.88').px).toBe(box(boxes, '3.41').px);
	});

	it('moves the ratings to the middle of the free space with no stats', () => {
		const top = (input: PlayerCardInput) => box(draw(input).boxes, 'Doubles').top;
		const { boxes } = draw(cardInput({ stats: null }));
		const above = box(boxes, 'Doubles').top - box(boxes, 'Austin, TX').bottom;
		const below = box(boxes, 'openpb.org').top - box(boxes, 'Reliable').bottom;
		expect(Math.abs(above - below)).toBeLessThan(24);
		expect(top(cardInput({ stats: null }))).toBeGreaterThan(top(cardInput()) + 50);
	});
});

describe.each(THEMES)('what is on the picture in the %s theme', (theme) => {
	it('has the picture in the hole, filled from edge to edge, only when it is on', () => {
		const picture = shape(MAGENTA);
		const on = draw(cardInput({ picture }), theme);
		// The circle's own area, less its soft edge.
		expect(pixels(on.data, [255, 0, 255], HOLE)).toBeGreaterThan(Math.PI * 138 ** 2);
		expect(on.boxes.some(({ text }) => text === 'RM')).toBe(false);
		const off = draw(cardInput(), theme);
		expect(pixels(off.data, [255, 0, 255], WHOLE)).toBe(0);
		expect(off.boxes.some(({ text }) => text === 'RM')).toBe(true);
	});

	it('has the OPEN mark in the hole with no name and no picture', () => {
		const { data, boxes } = draw(cardInput({ name: null }), theme);
		expect(boxes.some(({ text }) => text === 'RM')).toBe(false);
		expect(pixels(data, INK[theme], HOLE)).toBeGreaterThan(3000);
		// With a picture there is no mark over it.
		const pictured = draw(cardInput({ name: null, picture: shape(MAGENTA) }), theme);
		expect(pixels(pictured.data, INK[theme], HOLE)).toBe(0);
	});

	it('has nothing in the band of a name or a place that is off', () => {
		const on = draw(cardInput(), theme).data;
		expect(pixels(on, INK[theme], NAME_BAND)).toBeGreaterThan(1000);
		expect(pixels(on, MUTED[theme], PLACE_BAND)).toBeGreaterThan(300);
		expect(
			pixels(draw(cardInput({ name: null, place: null }), theme).data, INK[theme], NAME_BAND)
		).toBe(0);
		expect(pixels(draw(cardInput({ place: null }), theme).data, INK[theme], PLACE_BAND)).toBe(0);
	});

	it('has only the background between the ratings and the foot with no stats', () => {
		const stats = { x: 0, y: 1160, w: CARD_WIDTH, h: 110 };
		expect(pixels(draw(cardInput(), theme).data, INK[theme], stats)).toBeGreaterThan(300);
		expect(pixels(draw(cardInput({ stats: null }), theme).data, INK[theme], stats)).toBe(0);
	});
});

describe('the reliability ring', () => {
	const ring = { x: 0, y: 960, w: CARD_WIDTH, h: 66 };
	const one = (reliabilityLevel: 'new' | 'reliable') =>
		cardInput({ ratings: [cardRating({ reliabilityLevel })] });

	it('has the usual colors on the dark ball', () => {
		expect(pixels(draw(one('reliable'), 'dark').data, [186, 212, 70], ring)).toBeGreaterThan(300);
		const { data } = draw(one('new'), 'dark');
		expect(pixels(data, [251, 191, 36], ring)).toBeGreaterThan(100);
		expect(pixels(data, [74, 74, 74], ring)).toBeGreaterThan(200);
	});

	it('has the text color on the green ball, with its empty parts in a darker green', () => {
		const { data } = draw(one('new'), 'light');
		expect(pixels(data, [143, 166, 47], ring)).toBeGreaterThan(200);
		expect(pixels(data, [180, 83, 9], ring)).toBe(0);
		expect(pixels(draw(one('reliable'), 'light').data, [143, 166, 47], ring)).toBe(0);
	});
});

it('leaves the canvas as it was for the next drawing', () => {
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d')!;
	const before = [ctx.font, ctx.textAlign, ctx.letterSpacing, ctx.fillStyle];
	playerCard(cardInput({ picture: shape(MAGENTA) }))
		.spec(null)
		.paint(ctx, readCardColors());
	expect([ctx.font, ctx.textAlign, ctx.letterSpacing, ctx.fillStyle]).toEqual(before);
});
