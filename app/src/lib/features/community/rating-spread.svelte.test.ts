import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import RatingSpreadSection from './rating-spread.svelte';
import { toRatingSpreads } from './rating-spread.js';
import type { OwnRatings, RatingSpread, RoundedCount } from './types.js';

// "How ratings are spread" on the Community page (frontend#792). Made-up counts and a made-up
// player.

const CODE = 'P-4RWN-8TQ';
const OTHER = 'P-9HJD-3XK';
const QUILL = 'quill@example.com';
const WREN = 'wren@example.com';
const [SPARSE_SINGLES, DOUBLES] = toRatingSpreads(COMMUNITY_INSIGHTS);
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

type Rating = NonNullable<OwnRatings>['ratings'][number];
const rated = (value: number, more: Partial<Rating> = {}): OwnRatings => ({
	ratings: [
		{
			format: 'doubles',
			value,
			reliability: 66,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			updatedAt: '2026-12-20T09:00:00Z',
			matchesPlayed: 40,
			lastPlayed: '2026-12-19',
			percentile: null,
			...more
		}
	],
	demonstration: true
});

type Seams = {
	format: 'doubles' | 'singles';
	fetch: () => Promise<RatingSpread[]>;
	readCode: () => Promise<string | null>;
	readRatings: (code: string) => Promise<OwnRatings>;
};
const props = (more: Partial<Seams> = {}): Seams => ({
	format: 'doubles',
	fetch: async () => [SPARSE_SINGLES, DOUBLES],
	readCode: async () => CODE,
	readRatings: async () => rated(3.41),
	...more
});
const show = (more: Partial<Seams> = {}) => render(RatingSpreadSection, props(more));

const section = () => page.getByRole('region', { name: 'How ratings are spread' });
const chart = () => section().getByTestId('rating-spread');
const text = (words: string) => section().getByText(words, { exact: true });
const badges = () => page.getByRole('button', { name: 'Demonstration, what this means' });
const loading = () => section().getByRole('status');
const box = (selector: string) =>
	chart().element().querySelector(selector)?.getBoundingClientRect() ?? null;
const bars = () =>
	[...chart().element().querySelectorAll('[data-testid="spread-band"] rect')].map((bar) =>
		bar.getBoundingClientRect()
	);
const marker = () => box('[data-testid="spread-marker"] rect');

const HOW =
	"To get a settled doubles rating, play doubles matches in a tournament, a league or verified recreational play. Matches you record yourself can count toward your rating too, once a player on each team confirms them, but they can't settle it on their own.";
const YOURS =
	'Your doubles rating is in the 3.0 to 3.5 range, which has 120 or more OPEN players. Only you see where you are on this chart.';

beforeEach(() => session.apply({ status: 'signed_in', email: QUILL }));

afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('the full chart', () => {
	it('has the summary, your place, how to read it, the note and one badge', async () => {
		await show();
		await expect
			.element(section().getByTestId('chart-summary'))
			.toHaveTextContent(
				'The tallest bar in the doubles chart is 3.0 to 3.5, with 120 or more OPEN players.'
			);
		await expect.element(text(YOURS)).toBeVisible();
		await expect.element(chart()).toBeVisible();
		await expect
			.element(
				text(
					'A taller bar has more players. A wider bar covers a wider range of ratings, because a range with too few players is joined with the one next to it.'
				)
			)
			.toBeVisible();
		await expect
			.element(section().getByText('As of 21 Dec 2026. Numbers are rounded down', { exact: false }))
			.toBeVisible();
		expect(badges().elements()).toHaveLength(1);
		expect(section().getByRole('alert').elements()).toHaveLength(0);
		// No share, and nothing that calls the number an OPEN rating.
		expect(section().element().textContent).not.toMatch(/%|percent|pickleball players|OPEN rating/);
	});

	it('says how to read the chart right above it, after your place', async () => {
		await show();
		await expect.element(chart()).toBeVisible();
		const how = section().getByText('A taller bar has more players.', { exact: false }).element();
		const follows = (first: Element, second: Element) =>
			!!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
		expect(follows(text(YOURS).element(), how)).toBe(true);
		expect(follows(how, chart().element())).toBe(true);
		expect(how.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			chart().element().getBoundingClientRect().top
		);
	});

	it('draws each bar as wide as its band and as high as its count, from one base', async () => {
		await show();
		await expect.poll(() => bars()).toHaveLength(DOUBLES.bands.length);
		const drawn = bars();
		const perRating =
			(drawn.at(-1)!.right - drawn[0].left) / (DOUBLES.bands.at(-1)!.to - DOUBLES.bands[0].from);
		DOUBLES.bands.forEach((band, index) => {
			const bar = drawn[index];
			// A small gap keeps neighbours apart.
			expect(Math.abs(bar.width - (band.to - band.from) * perRating)).toBeLessThan(4);
			expect(Math.abs(bar.left - drawn[0].left - (band.from - 2) * perRating)).toBeLessThan(4);
			expect(bar.height / drawn[1].height).toBeCloseTo(band.atLeast! / 120, 1);
			expect(bar.bottom).toBeCloseTo(drawn[0].bottom, 0);
		});
	});

	it.each([2, 3.41, 3.496, 3.5, 8])('puts the marker at %d, as sent', async (value) => {
		await show({ readRatings: async () => rated(value) });
		await expect.poll(marker).not.toBeNull();
		const drawn = bars();
		const perRating = (drawn.at(-1)!.right - drawn[0].left) / 6;
		const mark = marker()!;
		const middle = (mark.left + mark.right) / 2;
		expect(Math.abs(middle - drawn[0].left - (value - 2) * perRating)).toBeLessThan(2);
		expect(chart().element().textContent).toContain('You are here');
	});

	it('gives the marker another tone than the bars', async () => {
		await show();
		await expect.poll(marker).not.toBeNull();
		const fill = (selector: string) =>
			getComputedStyle(chart().element().querySelector(selector)!).fill;
		expect(fill('[data-testid="spread-marker"] rect')).not.toBe(
			fill('[data-testid="spread-band"] rect')
		);
	});

	it('has a table that opens by keyboard and names your range', async () => {
		await show();
		await expect.element(section().getByTestId('chart-numbers')).toBeVisible();
		section().element().querySelector('summary')!.focus();
		await userEvent.keyboard('{Enter}');
		const table = section().getByRole('table', { name: 'OPEN players by doubles rating' });
		await expect.element(table).toBeVisible();
		const cells = [...table.element().querySelectorAll('tbody tr')].map((row) =>
			[...row.children].map((cell) => cell.textContent?.trim())
		);
		expect(cells).toEqual([
			['2.0 to 3.0', '40 or more'],
			['3.0 to 3.5 (you are here)', '120 or more'],
			['3.5 to 4.0', '80 or more'],
			['4.0 to 4.5', '30 or more'],
			['4.5 to 8.0', '10 or more']
		]);
	});

	it('hides the drawing from screen readers behind its caption, with no tab stop', async () => {
		await show();
		await expect.poll(() => bars()).toHaveLength(DOUBLES.bands.length);
		expect(chart().element().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		expect(chart().element().querySelector('a, [tabindex]')).toBeNull();
		expect(chart().element().querySelector('figcaption')?.textContent).toContain('See the numbers');
	});

	it('has no badge when the API does not call it a demonstration', async () => {
		await show({ fetch: async () => [{ ...DOUBLES, demonstration: false }] });
		await expect.element(chart()).toBeVisible();
		expect(badges().elements()).toHaveLength(0);
	});
});

describe('with no settled rating', () => {
	it.each<[string, Partial<Seams>, string]>([
		[
			'no rating in the format',
			{ readRatings: async () => ({ ratings: [], demonstration: true }) },
			"You don't have a doubles rating yet, so the chart doesn't show where you are."
		],
		[
			'no ratings to show',
			{ readRatings: async () => null },
			"You don't have a doubles rating yet, so the chart doesn't show where you are."
		],
		[
			'a rating that is not established',
			{ readRatings: async () => rated(3.41, { established: false }) },
			"Your doubles rating is still settling, so the chart doesn't show where you are."
		]
	])('shows the chart, no marker, and how to get one: %s', async (_, more, why) => {
		await show(more);
		await expect.element(text(why)).toBeVisible();
		await expect.element(text(HOW)).toBeVisible();
		await expect.poll(() => bars()).toHaveLength(DOUBLES.bands.length);
		expect(marker()).toBeNull();
		expect(section().element().textContent).not.toMatch(/you are here/i);
		expect(section().getByRole('link').elements()).toHaveLength(0);
	});

	it('reads no ratings for an account with no player', async () => {
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ readCode: async () => null, readRatings });
		await expect.element(text(HOW)).toBeVisible();
		await expect.element(chart()).toBeVisible();
		expect(marker()).toBeNull();
		expect(readRatings).not.toHaveBeenCalled();
	});

	it('says nothing about a settled rating outside the bands', async () => {
		await show({ readRatings: async () => rated(8.5) });
		await expect.element(chart()).toBeVisible();
		expect(marker()).toBeNull();
		expect(section().element().textContent).not.toMatch(/Your doubles rating|You don't have/);
	});
});

describe('the two reads', () => {
	it('reads the ratings of the code it is given', async () => {
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ readRatings });
		await expect.element(chart()).toBeVisible();
		expect(readRatings.mock.calls).toEqual([[CODE]]);
	});

	it.each(['charts', 'ratings'])('is loading until both settle, the %s first', async (first) => {
		const charts = Promise.withResolvers<RatingSpread[]>();
		const ratings = Promise.withResolvers<OwnRatings>();
		await show({ fetch: () => charts.promise, readRatings: () => ratings.promise });
		const answers = [() => charts.resolve([DOUBLES]), () => ratings.resolve(rated(3.41))];
		if (first === 'ratings') answers.reverse();
		await expect.element(loading()).toHaveTextContent('Loading how ratings are spread…');
		answers[0]();
		// Long enough for the answer to be taken.
		await new Promise((done) => setTimeout(done));
		await expect.element(loading()).toBeVisible();
		expect(chart().elements()).toHaveLength(0);
		expect(badges().elements()).toHaveLength(0);
		answers[1]();
		await expect.element(chart()).toBeVisible();
		await expect.element(text(YOURS)).toBeVisible();
		expect(loading().elements()).toHaveLength(0);
	});

	it('follows the pick with no new read', async () => {
		const fetch = vi.fn(async () => [SPARSE_SINGLES, DOUBLES]);
		const readRatings = vi.fn(async () => rated(3.41));
		const screen = await show({ fetch, readRatings });
		await expect.element(chart()).toBeVisible();
		await screen.rerender({ format: 'singles' });
		await expect
			.element(
				text("There aren't enough OPEN players with a settled singles rating for this chart yet.")
			)
			.toBeVisible();
		expect(chart().elements()).toHaveLength(0);
		await screen.rerender({ format: 'doubles' });
		await expect.element(text(YOURS)).toBeVisible();
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(readRatings).toHaveBeenCalledTimes(1);
	});

	it('shows the chart when the ratings fail, and Try again reads only them', async () => {
		const fetch = vi.fn(async () => [DOUBLES]);
		const second = Promise.withResolvers<OwnRatings>();
		const readRatings = vi
			.fn<Seams['readRatings']>()
			.mockRejectedValueOnce(failure())
			.mockReturnValueOnce(second.promise);
		await show({ fetch, readRatings });
		await expect
			.element(text("Your rating didn't load, so the chart can't show where you are."))
			.toBeVisible();
		await expect.element(chart()).toBeVisible();
		expect(marker()).toBeNull();
		expect(section().element().textContent).not.toMatch(/You don't have|still settling/);

		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(loading()).toHaveTextContent('Loading your rating…');
		// The chart stays while only the ratings load again.
		await expect.element(chart()).toBeVisible();
		second.resolve(rated(3.41));
		await expect.element(text(YOURS)).toBeVisible();
		await expect.poll(marker).not.toBeNull();
		await expect.element(section()).toHaveFocus();
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(readRatings).toHaveBeenCalledTimes(2);
	});

	it('leaves focus where the player moved it while the ratings load again', async () => {
		const second = Promise.withResolvers<OwnRatings>();
		const readRatings = vi
			.fn<Seams['readRatings']>()
			.mockRejectedValueOnce(failure())
			.mockReturnValueOnce(second.promise);
		await show({ readRatings });
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(loading()).toBeVisible();
		const numbers = section().element().querySelector('summary')!;
		numbers.focus();
		second.resolve(rated(3.41));
		await expect.element(text(YOURS)).toBeVisible();
		// Long enough for the section to take focus, if it did.
		await new Promise((done) => setTimeout(done, 50));
		expect(document.activeElement).toBe(numbers);
	});

	it('says the same when the code can not be read, and asks for it again', async () => {
		const readCode = vi
			.fn<Seams['readCode']>()
			.mockRejectedValueOnce(failure('network'))
			.mockResolvedValue(CODE);
		await show({ readCode });
		await expect
			.element(section().getByText('Your rating needs a connection.', { exact: false }))
			.toBeVisible();
		await expect.element(chart()).toBeVisible();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(text(YOURS)).toBeVisible();
	});

	it('says a failure of the charts, then reads both again and moves focus to the section', async () => {
		const fetch = vi
			.fn<Seams['fetch']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue([DOUBLES]);
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ fetch, readRatings });
		await expect.element(text("How ratings are spread didn't load.")).toBeVisible();
		expect(section().getByRole('alert').elements()).toHaveLength(1);
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(chart()).toBeVisible();
		await expect.element(section()).toHaveFocus();
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(readRatings).toHaveBeenCalledTimes(2);
	});

	it('has one alert when both fail, in its own words when offline', async () => {
		const offline = () => Promise.reject(failure('network'));
		await show({ fetch: offline, readRatings: offline });
		await expect
			.element(section().getByText('How ratings are spread needs a connection.', { exact: false }))
			.toBeVisible();
		expect(section().getByRole('button', { name: 'Try again' }).elements()).toHaveLength(1);
	});

	it.each<[string, Partial<Seams>]>([
		['the charts', { fetch: () => Promise.reject(failure()) }],
		['the ratings', { readRatings: () => Promise.reject(failure()) }]
	])('moves no focus when the page is left while %s load again', async (_, failing) => {
		const again = Promise.withResolvers<never>();
		const once = <T>(real: () => Promise<T>) => {
			let calls = 0;
			return () => (++calls === 1 ? real() : again.promise);
		};
		const [[name, real]] = Object.entries(failing) as [keyof Seams, () => Promise<never>][];
		const screen = await show({ [name]: once(real) });
		await section().getByRole('button', { name: 'Try again' }).click();
		await screen.unmount();
		again.reject(failure());
		await again.promise.catch(() => {});
		expect(document.activeElement).toBe(document.body);
	});
});

describe('who is signed in', () => {
	const LEAVING: [string, () => void, () => void][] = [
		['a sign out', () => session.beginSignOut(), () => session.endSignOut()],
		['a deletion', () => (session.deleting = true), () => (session.deleting = false)]
	];
	const signIn = (email: string) => session.apply({ status: 'signed_in', email });
	const waiting = () => expect.element(loading()).toHaveTextContent('Loading your rating…');
	const noPlace = () => {
		expect(marker()).toBeNull();
		expect(section().element().textContent).not.toMatch(/your doubles rating|you are here/i);
		expect(section().getByRole('button', { name: 'Try again' }).elements()).toHaveLength(0);
	};

	it.each(LEAVING)('stops holding the chart back once %s begins', async (_, begin) => {
		const code = Promise.withResolvers<string | null>();
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ readCode: () => code.promise, readRatings });
		await expect.element(loading()).toHaveTextContent('Loading how ratings are spread…');
		begin();
		await expect.element(chart()).toBeVisible();
		await waiting();
		code.resolve(CODE);
		await new Promise((done) => setTimeout(done));
		noPlace();
		expect(readRatings).not.toHaveBeenCalled();
	});

	it.each(LEAVING)('keeps your place, with no new read, when %s fails', async (_, begin, end) => {
		const readCode = vi.fn(async () => CODE);
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ readCode, readRatings });
		await expect.element(text(YOURS)).toBeVisible();
		begin();
		flushSync();
		await expect.element(text(YOURS)).toBeVisible();
		end();
		flushSync();
		await new Promise((done) => setTimeout(done));
		await expect.element(text(YOURS)).toBeVisible();
		expect(marker()).not.toBeNull();
		expect(readCode).toHaveBeenCalledTimes(1);
		expect(readRatings).toHaveBeenCalledTimes(1);
	});

	it.each(LEAVING)('reads your rating by itself after %s fails, if it had none', async (...row) => {
		const [, begin, end] = row;
		const readRatings = vi
			.fn<Seams['readRatings']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(rated(3.41));
		await show({ readRatings });
		await expect.element(section().getByRole('button', { name: 'Try again' })).toBeVisible();
		begin();
		await waiting();
		noPlace();
		expect(readRatings).toHaveBeenCalledTimes(1);
		end();
		await expect.element(text(YOURS)).toBeVisible();
		expect(readRatings).toHaveBeenCalledTimes(2);
	});

	it("shows nothing of the player before, then the new player's place", async () => {
		const second = Promise.withResolvers<OwnRatings>();
		const readCode = vi
			.fn<Seams['readCode']>()
			.mockResolvedValueOnce(CODE)
			.mockResolvedValue(OTHER);
		const readRatings = vi.fn((code: string) =>
			code === CODE ? Promise.resolve(rated(3.41)) : second.promise
		);
		await show({ readCode, readRatings });
		await expect.element(text(YOURS)).toBeVisible();
		signIn(WREN);
		await waiting();
		noPlace();
		await expect.element(chart()).toBeVisible();
		second.resolve(rated(3.79));
		await expect
			.element(section().getByText('Your doubles rating is in the 3.5 to 4.0', { exact: false }))
			.toBeVisible();
		expect(readRatings.mock.calls).toEqual([[CODE], [OTHER]]);
	});

	it('says that an account with no player has no rating, after a switch', async () => {
		const readCode = vi.fn<Seams['readCode']>().mockResolvedValueOnce(CODE).mockResolvedValue(null);
		const readRatings = vi.fn(async () => rated(3.41));
		await show({ readCode, readRatings });
		await expect.element(text(YOURS)).toBeVisible();
		signIn(WREN);
		await expect
			.element(
				text("You don't have a doubles rating yet, so the chart doesn't show where you are.")
			)
			.toBeVisible();
		expect(marker()).toBeNull();
		expect(readRatings).toHaveBeenCalledTimes(1);
	});

	it.each([
		['after a while', true],
		['at once', false]
	])('reads again when the same player signs in again %s', async (_, pause) => {
		const readRatings = vi
			.fn<Seams['readRatings']>()
			.mockResolvedValueOnce(rated(3.41))
			.mockResolvedValue(rated(3.79));
		await show({ readRatings });
		await expect.element(text(YOURS)).toBeVisible();
		session.apply({ status: 'signed_out' });
		if (pause) {
			await waiting();
			noPlace();
			expect(readRatings).toHaveBeenCalledTimes(1);
		}
		signIn(QUILL);
		await expect
			.element(section().getByText('Your doubles rating is in the 3.5 to 4.0', { exact: false }))
			.toBeVisible();
		expect(readRatings).toHaveBeenCalledTimes(2);
	});

	it.each<[string, (answer: PromiseWithResolvers<OwnRatings>) => void]>([
		['answer', (answer) => answer.resolve(rated(3.41))],
		['failure', (answer) => answer.reject(failure())]
	])('drops a late %s for the player before', async (_, settle) => {
		const first = Promise.withResolvers<OwnRatings>();
		const readRatings = vi
			.fn<Seams['readRatings']>()
			.mockReturnValueOnce(first.promise)
			.mockResolvedValue(rated(3.79));
		await show({ readRatings });
		await expect.poll(() => readRatings.mock.calls.length).toBe(1);
		signIn(WREN);
		const place = section().getByText('Your doubles rating is in the 3.5 to 4.0', { exact: false });
		await expect.element(place).toBeVisible();
		settle(first);
		await new Promise((done) => setTimeout(done));
		await expect.element(place).toBeVisible();
		expect(section().getByRole('button', { name: 'Try again' }).elements()).toHaveLength(0);
	});
});

describe('with no chart to show', () => {
	it('says that a missing chart is not available, and nothing else', async () => {
		await show({ fetch: async () => [SPARSE_SINGLES], readRatings: async () => null });
		await expect.element(text("This chart isn't available right now.")).toBeVisible();
		expect(section().element().textContent).not.toMatch(/enough|As of|doubles/);
		expect(badges().elements()).toHaveLength(0);
	});

	it.each<[string, RoundedCount, string]>([
		['30 or more', { atLeast: 30, fewerThan: null }, '30 or more so far.'],
		['fewer than 10', { atLeast: null, fewerThan: 10 }, "We're just getting started."]
	])('says what opens a sparse chart, with progress at %s', async (_, soFar, progress) => {
		const sparse = { ...DOUBLES, sparse: true, bands: [], progress: { soFar, minimum: 50 } };
		await show({ fetch: async () => [sparse], readRatings: async () => null });
		await expect
			.element(
				text("There aren't enough OPEN players with a settled doubles rating for this chart yet.")
			)
			.toBeVisible();
		await expect.element(text('It opens at 50 players.')).toBeVisible();
		await expect.element(text(progress)).toBeVisible();
		// How to get a settled rating also brings the chart closer.
		await expect.element(text("You don't have a doubles rating yet.")).toBeVisible();
		await expect.element(text(HOW)).toBeVisible();
		expect(chart().elements()).toHaveLength(0);
		expect(badges().elements()).toHaveLength(0);
	});

	it('gives no number when there are enough players in too few ranges', async () => {
		const sparse = { ...DOUBLES, sparse: true, bands: [], progress: null };
		await show({ fetch: async () => [sparse] });
		await expect
			.element(text("There isn't enough variety in doubles ratings to show this chart yet."))
			.toBeVisible();
		expect(section().getByTestId('chart-unlock').element().children).toHaveLength(1);
		expect(section().element().textContent).not.toMatch(/Your doubles rating/);
	});

	it('leaves a failed read of the ratings alone, with no chart to mark', async () => {
		await show({ format: 'singles', readRatings: () => Promise.reject(failure()) });
		await expect.element(text('It opens at 50 players.')).toBeVisible();
		expect(section().getByRole('alert').elements()).toHaveLength(0);
	});
});

describe('the drawing', () => {
	/** Counts with a comma, and a narrow band beside a wide one. */
	const LARGE: RatingSpread = {
		...DOUBLES,
		bands: DOUBLES.bands.map((band) => ({ ...band, atLeast: band.atLeast! * 100 }))
	};
	const SIZES = [
		[320, 100],
		[375, 100],
		[1280, 100],
		[320, 200],
		[390, 200]
	] as const;

	it.each(SIZES.flatMap((size) => [2, 2.6, 5, 7.4, 8].map((value) => [...size, value] as const)))(
		'keeps labels apart and inside at %dpx and %d percent text, with you at %d',
		async (width, size, value) => {
			await page.viewport(width, 800);
			document.documentElement.style.fontSize = `${size}%`;
			try {
				// The page's own gutter, there before the chart measures itself.
				document.body.style.paddingInline = '20px';
				await show({ fetch: async () => [LARGE], readRatings: async () => rated(value) });
				await expect.poll(marker).not.toBeNull();
				const wrong = () => {
					const outer = chart().element().getBoundingClientRect();
					const labels = [...chart().element().querySelectorAll('text')].map((label) => ({
						name: label.textContent?.trim(),
						box: label.getBoundingClientRect()
					}));
					const drawn = bars();
					return labels.flatMap(({ name, box }, index) => {
						const over = (other: DOMRect) =>
							box.right > other.left &&
							other.right > box.left &&
							box.bottom > other.top &&
							other.bottom > box.top;
						const out =
							box.left < outer.left - 1 ||
							box.right > outer.right + 1 ||
							box.top < outer.top - 1 ||
							box.bottom > outer.bottom + 1;
						return [
							...(out ? [`${name} out`] : []),
							...labels
								.slice(index + 1)
								.filter((other) => over(other.box))
								.map((other) => `${name} on ${other.name}`),
							...(drawn.some(over) ? [`${name} on a bar`] : []),
							...(over(marker()!) ? [`${name} on the marker`] : [])
						];
					});
				};
				// The room for the labels follows the text size once it is read.
				await expect.poll(wrong).toEqual([]);
				expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
					document.documentElement.clientWidth
				);
			} finally {
				document.body.style.paddingInline = '';
				document.documentElement.style.fontSize = '';
				await page.viewport(1024, 768);
			}
		}
	);
});
