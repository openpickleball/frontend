/**
 * The share pictures once the pilot is open (frontend#911): what they say, the text sent with them,
 * and that the label fits. Every name, place and number is made up.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the pictures need the app's fonts and tokens
import { playerCard, playerCardSpec } from './player-card.js';
import { DOUBLES, SINGLES, cardInput } from './player-card-testing.js';
import { recapOf } from './season-recap-testing.js';
import { recapRatings } from './season-recap.js';
import {
	CARD_HEIGHT,
	CARD_WIDTH,
	drawCard,
	loadCardFonts,
	ratingCard,
	readCardColors
} from './share-card.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

beforeAll(() => loadCardFonts());

type Words = { text: string; left: number; right: number; y: number; px: number };
/** Every text a card paints, with its place and size. */
function painted(paint: (ctx: CanvasRenderingContext2D) => void): Words[] {
	const canvas = document.createElement('canvas');
	canvas.width = CARD_WIDTH;
	canvas.height = CARD_HEIGHT;
	const ctx = canvas.getContext('2d')!;
	const words: Words[] = [];
	const fill = ctx.fillText.bind(ctx);
	vi.spyOn(ctx, 'fillText').mockImplementation((text, x, y) => {
		const size = ctx.measureText(text);
		words.push({
			text,
			left: x - size.actualBoundingBoxLeft,
			right: x + size.actualBoundingBoxRight,
			y,
			px: Number(/([\d.]+)px/.exec(ctx.font)![1])
		});
		fill(text, x, y);
	});
	paint(ctx);
	return words;
}
const only = (words: Words[], text: string) => {
	const found = words.filter((one) => one.text === text);
	expect(found, text).toHaveLength(1);
	return found[0];
};

const recap = () => recapRatings(recapOf(), 2026)[0].card;

describe('the rating and recap pictures with the pilot open', () => {
	it('say pilot rating in the text sent, the description and the pill', () => {
		const rating = ratingCard(DOUBLES);
		expect(rating.text).toBe('My Doubles rating on OPEN. It is a pilot rating.');
		expect(rating.spec('Riley Marsh').description).toBe(
			'Riley Marsh. Doubles rating 3.62. Reliability: Reliable. Pilot rating. openpb.org'
		);
		expect(recap().text).toBe('My Doubles rating on OPEN in 2026 so far. It is a pilot rating.');
		expect(recap().spec(null).description).toMatch(/\. Pilot rating\. openpb\.org$/);
		for (const card of [rating, recap()]) {
			const words = painted((ctx) => drawCard(ctx, card.spec(null), readCardColors()));
			const label = only(words, 'Pilot rating');
			expect(label.px).toBeGreaterThanOrEqual(34);
			expect(label.right).toBeLessThanOrEqual(CARD_WIDTH - 80);
			expect(JSON.stringify([words, card.text, card.spec(null)])).not.toMatch(/demonstration/i);
		}
	});
});

describe('the player card with the pilot open', () => {
	it.each([
		['one rating', [DOUBLES], 'Pilot rating', 'The rating is a pilot rating.'],
		['two ratings', [DOUBLES, SINGLES], 'Pilot ratings', 'The ratings are pilot ratings.']
	])('labels %s, in front of openpb.org', (_, ratings, label, sentence) => {
		const input = cardInput({ ratings });
		const card = playerCard(input);
		expect(card.text).toBe(`My player card on OPEN. ${sentence}`);
		expect(playerCardSpec(input).description).toMatch(new RegExp(`\\. ${label}\\. openpb\\.org$`));
		const words = painted((ctx) => card.spec(null).paint(ctx, readCardColors()));
		const drawn = only(words, label);
		const host = only(words, 'openpb.org');
		expect(drawn.px).toBeGreaterThanOrEqual(34);
		expect(drawn.left).toBeGreaterThanOrEqual(60);
		expect(drawn.right + 8).toBeLessThanOrEqual(host.left);
		expect(words.map(({ text }) => text).join()).not.toMatch(/demonstration/i);
	});
});
