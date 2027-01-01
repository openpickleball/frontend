/**
 * Simple Home (frontend#759): the greeting, the waiting notice, the ratings, three large buttons
 * and the way back to the standard view. Made-up players, codes and ratings only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyClubs } from '#lib/features/clubs/index.js';
import type { NeedsYouView } from '#lib/features/matches/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import SimpleHome from './simple-home.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const OWN = 'P-TEST-0001' as PlayerCode;

type Level = 'new' | 'building' | 'reliable';
function rating(format: 'doubles' | 'singles', value: number, level: Level) {
	return {
		format,
		value,
		reliability: 50,
		reliabilityLevel: level,
		established: false,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: null,
		lastPlayed: null
	};
}
const BOTH = {
	demonstration: true,
	ratings: [rating('doubles', 3.51, 'building'), rating('singles', 3.2, 'new')]
};

type Waiting = Pick<NeedsYouView, 'status' | 'count' | 'matches'>;
const waiting = (codes: string[], status: Waiting['status'] = 'ready'): Waiting =>
	({ status, count: codes.length, matches: codes.map((code) => ({ code })) }) as never;

function open(
	ratings: unknown = BOTH,
	more: { waiting?: Waiting; keptDraft?: (own: string) => boolean } = {}
) {
	const read = new MyRatings(async () => {
		if (ratings instanceof Error) throw ratings;
		return ratings as never;
	});
	return render(SimpleHome, {
		ratings: read,
		clubs: new MyClubs(async () => []),
		waiting: more.waiting ?? waiting([]),
		keptDraft: more.keptDraft ?? (() => false)
	});
}

const button = (name: string) => page.getByRole('link', { name, exact: true });
const filled = () =>
	[...document.querySelectorAll('a, button')]
		.filter((el) => el.classList.contains('bg-secondary'))
		.map((el) => el.textContent?.trim());

beforeEach(() => {
	myCode.status = 'ready';
	myCode.code = OWN;
	myCode.firstName = 'Wren';
	myCode.displayName = 'Wren Hollis';
});
afterEach(() => {
	myCode.reset();
	vi.restoreAllMocks();
});

describe('Simple Home with ratings', () => {
	it('greets the player, then the ratings, the three buttons and the way back, in that order', async () => {
		await open();
		const heading = page.getByRole('heading', { level: 1, name: 'Hello, Wren', exact: true });
		await expect.element(heading).toBeVisible();
		await expect.element(page.getByText('Your doubles rating', { exact: true })).toBeVisible();
		const order = [
			heading.element(),
			page.getByText('Your doubles rating', { exact: true }).element(),
			page.getByText('Your singles rating', { exact: true }).element(),
			button('Record a match').element(),
			button('Find a player').element(),
			button('Get help').element(),
			page
				.getByText(
					'Sharing your profile, insights, charts and organizer tools are in the standard view.'
				)
				.element(),
			page.getByRole('button', { name: 'Use the standard view', exact: true }).element()
		];
		for (let i = 1; i < order.length; i++) {
			expect(
				order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();
		}
	});

	it('shows each rating with its level and what the level means, and one Pilot rating notice', async () => {
		await open();
		await expect.element(page.getByText('3.51', { exact: true })).toBeVisible();
		await expect.element(page.getByText('3.20', { exact: true })).toBeVisible();
		await expect.element(page.getByRole('img', { name: 'Reliability: Building' })).toBeVisible();
		await expect.element(page.getByRole('img', { name: 'Reliability: New' })).toBeVisible();
		await expect
			.element(page.getByText('More matches, still settling.', { exact: true }))
			.toBeVisible();
		await expect
			.element(page.getByText('Only a few matches so far.', { exact: true }))
			.toBeVisible();
		expect(page.getByText('Pilot rating', { exact: true }).elements()).toHaveLength(1);
		expect(
			page
				.getByText(
					'Your pilot rating is calculated from your match results. It is for testing, and it may change as we refine the system. Every match that counts helps build and improve OPEN.',
					{ exact: true }
				)
				.elements()
		).toHaveLength(1);
		expect(document.body.textContent).not.toMatch(/OPEN rating/);
	});

	it('leaves Singles out when the player has no singles rating', async () => {
		await open({ demonstration: true, ratings: [rating('doubles', 3.51, 'reliable')] });
		await expect.element(page.getByText('Your doubles rating', { exact: true })).toBeVisible();
		await expect
			.element(
				page.getByText(
					'Settled, with enough matches from a tournament, a league or verified recreational play.',
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(page.getByText('Your singles rating', { exact: true }).elements()).toHaveLength(0);
	});

	it('says there is no doubles rating yet when there is only a singles one', async () => {
		await open({ demonstration: true, ratings: [rating('singles', 3.2, 'new')] });
		await expect
			.element(page.getByText('You have no doubles rating yet.', { exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('Your singles rating', { exact: true })).toBeVisible();
		expect(page.getByText('Your doubles rating', { exact: true }).elements()).toHaveLength(0);
	});

	it('says there is no rating yet, with no Pilot rating notice, when there is none', async () => {
		for (const none of [{ demonstration: true, ratings: [] }, null]) {
			const screen = await open(none);
			await expect
				.element(
					page.getByText(
						"You don't have a rating yet. Ratings come from your matches that count.",
						{ exact: true }
					)
				)
				.toBeVisible();
			expect(page.getByText('Pilot rating', { exact: true }).elements()).toHaveLength(0);
			expect(page.getByText('Your doubles rating', { exact: true }).elements()).toHaveLength(0);
			await screen.unmount();
		}
	});

	it('says the ratings could not load, and keeps the buttons', async () => {
		await open(new Error('offline'));
		await expect
			.element(
				page.getByText(
					"We can't load your ratings right now. Something went wrong on our side. Wait a moment, then try again.",
					{ exact: true }
				)
			)
			.toBeVisible();
		await expect.element(button('Record a match')).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Use the standard view', exact: true }))
			.toBeVisible();
	});

	it('shows the loading line while the ratings load', async () => {
		const read = new MyRatings(() => new Promise(() => {}));
		await render(SimpleHome, {
			ratings: read,
			clubs: new MyClubs(async () => []),
			waiting: waiting([]),
			keptDraft: () => false
		});
		await expect.element(page.getByText('Loading your ratings…', { exact: true })).toBeVisible();
	});
});

describe('Simple Home buttons', () => {
	it('opens record, players and Get help, with Record a match filled', async () => {
		await open();
		await expect.element(button('Record a match')).toHaveAttribute('href', '/record');
		await expect.element(button('Find a player')).toHaveAttribute('href', '/players');
		await expect.element(button('Get help')).toHaveAttribute('href', '/help');
		expect(filled()).toEqual(['Record a match']);
	});

	it('says Finish the match you started when a draft is kept for the player', async () => {
		const keptDraft = vi.fn((own: string) => own === OWN);
		await open(BOTH, { keptDraft });
		await expect.element(button('Finish the match you started')).toHaveAttribute('href', '/record');
		expect(button('Record a match').elements()).toHaveLength(0);
		expect(keptDraft).toHaveBeenCalledWith(OWN);
	});
});

describe('Simple Home waiting notice', () => {
	it('shows nothing when no match waits', async () => {
		await open();
		await expect.element(button('Record a match')).toBeVisible();
		expect(button('Check the score').elements()).toHaveLength(0);
		expect(document.body.textContent).not.toMatch(/waiting for you/);
	});

	it('says one match waits, right after the greeting, and fills Check the score', async () => {
		await open(BOTH, { waiting: waiting(['M-TEST-0001']) });
		const check = button('Check the score');
		await expect.element(check).toHaveAttribute('href', '/matches/M-TEST-0001');
		const notice = page.getByText('1 match is waiting for you to check.', { exact: true });
		await expect.element(notice).toBeVisible();
		const heading = page.getByRole('heading', { level: 1 }).element();
		const doubles = page.getByText('Your doubles rating', { exact: true });
		await expect.element(doubles).toBeVisible();
		expect(
			heading.compareDocumentPosition(notice.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			notice.element().compareDocumentPosition(doubles.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(filled()).toEqual(['Check the score']);
	});

	it('counts several and opens the oldest', async () => {
		await open(BOTH, { waiting: waiting(['M-TEST-0003', 'M-TEST-0004', 'M-TEST-0005']) });
		await expect
			.element(page.getByText('3 matches are waiting for you to check.', { exact: true }))
			.toBeVisible();
		await expect.element(button('Check the score')).toHaveAttribute('href', '/matches/M-TEST-0003');
	});

	it('shows nothing while the list loads or after it fails', async () => {
		for (const status of ['loading', 'error'] as const) {
			const screen = await open(BOTH, { waiting: waiting(['M-TEST-0001'], status) });
			await expect.element(button('Record a match')).toBeVisible();
			expect(button('Check the score').elements()).toHaveLength(0);
			expect(filled()).toEqual(['Record a match']);
			await screen.unmount();
		}
	});
});

describe('Simple Home greeting', () => {
	it('falls back to the display name, then to Hello', async () => {
		myCode.firstName = '';
		const screen = await open();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Hello, Wren Hollis', exact: true }))
			.toBeVisible();
		await screen.unmount();
		myCode.displayName = null;
		await open();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Hello', exact: true }))
			.toBeVisible();
	});
});

describe('Simple Home when the code cannot be read', () => {
	it('shows the Simple error with a large Try again, and the way back', async () => {
		myCode.reset();
		myCode.status = 'error';
		myCode.errorKind = 'network';
		const load = vi.spyOn(myCode, 'load').mockResolvedValue();
		await open();
		await expect
			.element(
				page.getByText(
					"We can't reach the server, so we can't load your Home. Check your connection and try again.",
					{ exact: true }
				)
			)
			.toBeVisible();
		const retry = page.getByRole('button', { name: 'Try again', exact: true });
		await expect.element(retry).toHaveClass('min-h-16');
		await expect
			.element(page.getByRole('button', { name: 'Use the standard view', exact: true }))
			.toBeVisible();
		await retry.click();
		expect(load).toHaveBeenCalledOnce();
	});
});
