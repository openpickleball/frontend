import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import {
	MyRatings,
	PlayerStatsView,
	myCode,
	type PlayerStats
} from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import { statesFromSearch } from '../filter.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import HomeView from './home-view.svelte';

// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMatches: vi.fn(),
	listAwaitingConfirmation: vi.fn(),
	listMyHolds: vi.fn()
}));
const mocked = vi.mocked(services);

// The ratings come from the players feature, which has its own tests. Here they are a stand-in.
const fetchRatings = vi.fn<(code: string) => Promise<typeof RATINGS | null>>();
const RATINGS = {
	demonstration: true,
	ratings: [
		{
			format: 'singles' as const,
			value: 3.05,
			reliability: 72,
			importedReliability: null,
			established: true,
			provisional: false,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: 31,
			lastPlayed: '2026-11-15'
		}
	]
};

// The stats come from the players feature too. Made up: doubles with a tie, then singles.
const fetchStats = vi.fn<(code: string) => Promise<PlayerStats | null>>();
const figures = { gamesPlayed: 9, pointsWon: 90, pointsLost: 80 };
const none = {
	averagePointsWonPerGame: null,
	averagePointsLostPerGame: null,
	pointsWonPercentage: null,
	averagePartnerRating: null,
	averagePartnerReliability: null,
	averageOpponentRating: null,
	averageOpponentReliability: null
};
const STATS: PlayerStats = {
	demonstration: true,
	formats: [
		{
			format: 'doubles',
			matchesPlayed: 5,
			wins: 3,
			losses: 1,
			...figures,
			...none,
			demonstration: true
		},
		{
			format: 'singles',
			matchesPlayed: 2,
			wins: 1,
			losses: 1,
			...figures,
			...none,
			demonstration: true
		}
	]
};

const code = (random: string) => buildCode('match', random) as MatchCode;
const NEEDS = code('7QK2H9WD3NF');
const NEEDS_TOO = code('3FTB8ZRMK6P');
const WAITING = code('X4NC2GHJ9VQ');
const RECENT = code('D9PW5KXE7RM');
const DISPUTED = code('R5GK9WBD2XF');
const HELD = code('H2ZA6TQN4CJ');
const HELD_TOO = code('N3QH7DFR5KZ');

// To confirm: one played on 14 November, one on 12 November.
const needs = viewerMatch({ b: true }, { code: NEEDS });
const needsToo = viewerMatch({}, { code: NEEDS_TOO, playedOn: '2026-11-12' });
const waiting = viewerMatch(
	{ a: true, decision: 'confirm' },
	{ code: WAITING, playedOn: '2026-11-10' }
);
const done = viewerMatch(
	{ a: true, b: true, decision: 'confirm' },
	{ code: RECENT, status: 'confirmed', playedOn: '2026-11-08' }
);

// Tamsin disputed this one, so she can withdraw it, from the match page.
const myDispute = viewerMatch(
	{ decision: 'dispute' },
	{ code: DISPUTED, status: 'disputed', playedOn: '2026-11-03' }
);

// Held. Tamsin's side has not vouched for the first, and has for the second.
const held = viewerMatch(
	{ a: true, b: true, decision: 'confirm' },
	{ code: HELD, status: 'confirmed', playedOn: '2026-11-07', viewerState: 'needs-you' }
);
const heldToo = viewerMatch(
	{ a: true, decision: 'confirm' },
	{ code: HELD_TOO, playedOn: '2026-10-27', viewerState: 'needs-you' }
);

/** A paged list: each call answers with the slice its offset and limit ask for. */
function paged<T>(items: T[], remember: (items: T[]) => void) {
	return async (offset = 0, options?: { limit?: number }) => {
		const slice = items.slice(offset, offset + (options?.limit ?? 20));
		remember(slice);
		return { items: slice, count: items.length };
	};
}

function serveHolds(holds: { match: Match; vouched: boolean }[]) {
	mocked.listMyHolds.mockImplementation(paged(holds, (page) => matchCache.rememberHolds(page)));
}

function serveAwaiting(awaiting: Match[]) {
	mocked.listAwaitingConfirmation.mockImplementation(
		paged(awaiting, (page) => matchCache.rememberAll(page))
	);
}

function serve(history: Match[], awaiting: Match[] = []) {
	mocked.listMatches.mockImplementation(async (_player, _offset, options) => {
		options?.cache?.rememberAll(history);
		return { items: history, count: history.length };
	});
	serveAwaiting(awaiting);
}

/** `count` matches to confirm, made up, played on 1, 2, 3 ... November. */
function manyToConfirm(count: number): Match[] {
	return Array.from({ length: count }, (_, index) =>
		viewerMatch(
			{ b: true },
			{
				code: code(String(index + 1).padStart(11, '0')),
				playedOn: `2026-11-${String(index + 1).padStart(2, '0')}`
			}
		)
	);
}

// State is reset before each test, not after: the rendered view is still mounted when afterEach
// runs, and a reset code store would make it start loading the code.
beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	serveHolds([]);
	fetchRatings.mockReset();
	fetchRatings.mockResolvedValue(RATINGS);
	fetchStats.mockReset();
	fetchStats.mockResolvedValue(STATS);
});

afterEach(() => {
	session.reset();
});

/** HomeView's props, with the ratings and the stats from the stand-ins. */
const home = () => ({
	ratings: new MyRatings(fetchRatings),
	stats: new PlayerStatsView(fetchStats)
});

const heading = (name: string) => page.getByRole('heading', { level: 2, name });
const needsList = () => page.getByRole('list', { name: 'Needs you' });
const titles = (container: HTMLElement) =>
	[...container.querySelectorAll('h2, h3')].map((h) => h.textContent?.trim());
/** The tags of each row in Needs you, in order, joined by commas. */
const rowTags = () =>
	needsList()
		.getByTestId('match-tags')
		.elements()
		.map((tags) =>
			[...tags.querySelectorAll('[data-slot="badge"]')]
				.map((badge) => badge.textContent?.trim())
				.join(', ')
		);

describe('HomeView Needs you', () => {
	it('lists what to confirm and what to vouch for, oldest first, each with its tag', async () => {
		serve([needs, needsToo, waiting, done], [needs, needsToo]);
		serveHolds([{ match: held, vouched: false }]);
		const screen = await render(HomeView, home());

		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(3);
		const rows = needsList().getByTestId('match-row').elements();
		expect(rows.map((row) => row.getAttribute('href'))).toEqual([
			`/matches/${HELD}`,
			`/matches/${NEEDS_TOO}`,
			`/matches/${NEEDS}`
		]);
		expect(rowTags()).toEqual([
			'Needs your vouch',
			'Needs your confirmation',
			'Needs your confirmation'
		]);
		// Needs you is the section title. There is no In progress any more.
		await expect.element(page.getByTestId('record')).toBeVisible();
		expect(titles(screen.container)).toEqual(['Needs you', 'Ratings', 'Your record']);
	});

	it('shows 3, then See all with the total in Matches, which opens the Needs you pill', async () => {
		serve([done], manyToConfirm(5));
		serveHolds([{ match: heldToo, vouched: false }]);
		await render(HomeView, home());

		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(3);
		const seeAll = page.getByRole('link', { name: 'See all 6 in Matches' });
		await expect.element(seeAll).toHaveAttribute('href', '/matches?show=needs-you');
		// Matches reads it as the Needs you pill alone.
		const href = seeAll.element().getAttribute('href') ?? '';
		expect(statesFromSearch(new URL(href, 'https://example.org').searchParams)).toEqual([
			'needs-you'
		]);
		// The oldest first: the held match played on 27 October.
		await expect
			.element(needsList().getByTestId('match-row').first())
			.toHaveAttribute('href', `/matches/${HELD_TOO}`);
	});

	it('reads the awaiting-confirmation list to its end, past the first page', async () => {
		serve([done], manyToConfirm(130));
		await render(HomeView, home());
		await expect.element(page.getByRole('link', { name: 'See all 130 in Matches' })).toBeVisible();
		expect(mocked.listAwaitingConfirmation).toHaveBeenCalledWith(0, expect.anything());
		expect(mocked.listAwaitingConfirmation).toHaveBeenCalledWith(100, expect.anything());
	});

	it('has no See all when everything fits', async () => {
		serve([needs, done], [needs]);
		await render(HomeView, home());
		await expect.element(needsList()).toBeVisible();
		await expect.element(page.getByTestId('see-all-needs')).not.toBeInTheDocument();
	});

	it('shows exactly 3, with no See all, when 3 need the player', async () => {
		serve([done], manyToConfirm(3));
		await render(HomeView, home());
		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(3);
		await expect.element(page.getByTestId('see-all-needs')).not.toBeInTheDocument();
	});

	it('shows no Needs you group and no empty line when nothing needs the player', async () => {
		serve([waiting, myDispute, done], []);
		serveHolds([{ match: heldToo, vouched: true }]);
		await render(HomeView, home());
		await expect.element(heading('Ratings')).toBeVisible();
		await expect.element(needsList()).not.toBeInTheDocument();
		await expect.element(page.getByTestId('see-all-needs')).not.toBeInTheDocument();
		await expect.element(heading('Needs you')).not.toBeInTheDocument();
		await expect.element(page.getByText(/Nothing to confirm or vouch for/)).not.toBeInTheDocument();
	});

	it('drops a match once its cached copy is confirmed, and a held one once its side vouches', async () => {
		serve([done], [needs]);
		serveHolds([{ match: held, vouched: false }]);
		await render(HomeView, home());
		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(2);

		matchCache.remember(
			viewerMatch({ a: true, b: true, decision: 'confirm' }, { code: NEEDS, status: 'confirmed' })
		);
		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(1);
		matchCache.markVouched(HELD);
		await expect.element(heading('Needs you')).not.toBeInTheDocument();
	});

	it('still shows the rest, with a notice and Try again, when Needs you fails', async () => {
		serve([waiting, done]);
		mocked.listAwaitingConfirmation.mockRejectedValueOnce(new Error('down'));
		const screen = await render(HomeView, home());
		await expect.element(page.getByTestId('needs-error')).toBeVisible();
		await expect.element(page.getByText("We couldn't check what needs you.")).toBeVisible();
		await expect.element(heading('Needs you')).toBeVisible();
		await expect.element(page.getByText("Your matches didn't load.")).not.toBeInTheDocument();
		// The notice leads Home, above the ratings.
		const [first] = screen.container.querySelectorAll('section');
		expect(first.contains(page.getByTestId('needs-error').element())).toBe(true);

		serveAwaiting([needs]);
		await page.getByTestId('needs-error').getByRole('button', { name: 'Try again' }).click();
		await expect.element(needsList()).toBeVisible();
		await expect.element(page.getByTestId('needs-error')).not.toBeInTheDocument();
	});
});

describe('HomeView loading hold', () => {
	it('shows only the loading line until Needs you settles, then everything at once', async () => {
		serve([needs, done], [needs]);
		const release = Promise.withResolvers<void>();
		const inner = mocked.listAwaitingConfirmation.getMockImplementation();
		mocked.listAwaitingConfirmation.mockImplementationOnce(async (...args) => {
			await release.promise;
			return inner!(...args);
		});
		await render(HomeView, home());
		await expect.element(page.getByText('Loading your matches…')).toBeVisible();
		await expect.element(heading('Ratings')).not.toBeInTheDocument();
		await expect.element(heading('Your record')).not.toBeInTheDocument();
		await expect.element(heading('Needs you')).not.toBeInTheDocument();

		release.resolve();
		await expect.element(heading('Needs you')).toBeVisible();
		await expect.element(heading('Ratings')).toBeVisible();
		await expect.element(heading('Your record')).toBeVisible();
		await expect.element(page.getByText('Loading your matches…')).not.toBeInTheDocument();
	});
});

describe('HomeView without In progress', () => {
	it('has no counts line and no info button for disputed or held matches', async () => {
		serve([needs, myDispute, held, heldToo, done], [needs]);
		serveHolds([
			{ match: held, vouched: false },
			{ match: heldToo, vouched: true }
		]);
		await render(HomeView, home());
		await expect.poll(() => needsList().getByTestId('match-row').elements()).toHaveLength(2);
		await expect.element(heading('In progress')).not.toBeInTheDocument();
		await expect.element(page.getByTestId('in-progress')).not.toBeInTheDocument();
		await expect.element(page.getByText(/\d+ disputed/)).not.toBeInTheDocument();
		// Home's compact rating tiles have no info button either.
		expect(page.getByRole('button', { name: /mean\?/ }).elements()).toHaveLength(0);
	});
});

describe('HomeView order, ratings and the record', () => {
	it('shows Needs you, then Ratings, then Record, with no code strip and no Recent matches', async () => {
		serve([needs, waiting, done], [needs]);
		const screen = await render(HomeView, home());
		await expect.element(heading('Needs you')).toBeVisible();
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		await expect.element(page.getByTestId('record')).toBeVisible();
		expect(titles(screen.container)).toEqual(['Needs you', 'Ratings', 'Your record']);
		await expect.element(page.getByTestId('my-code')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Copy code' })).not.toBeInTheDocument();
		await expect.element(heading('Recent matches')).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Record a match' }))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: 'All matches' })).not.toBeInTheDocument();
	});

	it('has no match count next to Needs you: See all and the nav lead to Matches', async () => {
		serve([needs, waiting, myDispute, done], [needs]);
		await render(HomeView, home());
		await expect.element(heading('Needs you')).toBeVisible();
		await expect.element(page.getByTestId('all-matches')).not.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: /\d+ match/ })).not.toBeInTheDocument();
	});

	it('shows the record per format under the ratings, as sent, with no total', async () => {
		serve([done]);
		const screen = await render(HomeView, home());
		const record = page.getByTestId('record');
		await expect.element(record).toBeVisible();
		expect(
			record
				.getByRole('listitem')
				.elements()
				.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())
		).toEqual(['Singles Wins 1 Losses 1 Played 2', 'Doubles Wins 3 Losses 1 Played 5']);
		await expect
			.element(page.getByRole('region', { name: 'Your record' }).getByText('Demonstration'))
			.toBeVisible();
		expect(screen.container.textContent).not.toMatch(/total/i);
		expect(fetchStats).toHaveBeenCalledWith(TAMSIN);
		const [ratings, strip] = screen.container.querySelectorAll('section');
		expect(ratings.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('leaves the record out, with no word about why, when the stats are hidden (404)', async () => {
		fetchStats.mockResolvedValue(null);
		serve([needs, done], [needs]);
		const screen = await render(HomeView, home());
		await expect.element(needsList()).toBeVisible();
		await expect.element(heading('Your record')).not.toBeInTheDocument();
		expect(titles(screen.container)).toEqual(['Needs you', 'Ratings']);
	});

	it('keeps the matches when the record fails, and says so in one line', async () => {
		fetchStats.mockRejectedValue(new Error('down'));
		serve([needs, done], [needs]);
		await render(HomeView, home());
		await expect.element(page.getByText("We can't load your record right now.")).toBeVisible();
		await expect.element(needsList()).toBeVisible();
	});

	it('shows only the Singles and Doubles ratings, with no breakdown tiles (frontend#415)', async () => {
		const tile = (
			format: 'singles' | 'doubles' | 'mixed_doubles' | 'doubles_women',
			value: number
		) => ({
			...RATINGS.ratings[0],
			format,
			value
		});
		fetchRatings.mockResolvedValue({
			demonstration: true,
			ratings: [
				tile('singles', 3.05),
				tile('doubles', 3.41),
				tile('mixed_doubles', 3.42),
				tile('doubles_women', 3.31)
			]
		} as unknown as typeof RATINGS);
		serve([done]);
		await render(HomeView, home());
		const ratings = page.getByTestId('ratings');
		await expect.element(ratings.getByText('3.41')).toBeVisible();
		await expect.element(ratings.getByText('3.05')).toBeVisible();
		await expect.element(ratings.getByText('3.42')).not.toBeInTheDocument();
		await expect.element(ratings.getByText('3.31')).not.toBeInTheDocument();
		await expect.element(ratings.getByRole('listitem')).toHaveLength(2);
		// Details still opens the Ratings tab, which has the breakdown.
		await expect
			.element(page.getByRole('link', { name: 'Details' }))
			.toHaveAttribute('href', '/ratings');
	});

	it('shows the ratings with the demonstration sentence and a Details link to Ratings', async () => {
		serve([done]);
		await render(HomeView, home());
		const ratings = page.getByTestId('ratings');
		await expect.element(ratings.getByText('3.05')).toBeVisible();
		await expect
			.element(
				page.getByText('These are demonstration numbers while the rating method is being built.')
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Details' }))
			.toHaveAttribute('href', '/ratings');
		// Compact tiles: no reliability lines, and so no popover to explain them.
		await expect.element(ratings.getByText('Demonstration', { exact: true })).toBeVisible();
		await expect.element(ratings.getByText(/Reliability/)).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: 'What does reliability mean?' }))
			.not.toBeInTheDocument();
		expect(fetchRatings).toHaveBeenCalledWith(TAMSIN);
	});

	it('keeps the matches when the ratings fail, and says so in the Ratings section', async () => {
		fetchRatings.mockRejectedValue(new Error('down'));
		serve([needs, done], [needs]);
		await render(HomeView, home());
		await expect.element(page.getByText(/We can't load your ratings right now/)).toBeVisible();
		await expect.element(needsList()).toBeVisible();
	});

	it('does not say "pending matches" or hedge about who confirmed', async () => {
		serve([needs, waiting], [needs]);
		await render(HomeView, home());
		await expect.element(needsList()).toBeVisible();
		await expect.element(page.getByText(/pending matches/i)).not.toBeInTheDocument();
		await expect.element(page.getByText(/If you already confirmed/)).not.toBeInTheDocument();
	});

	it('shows the empty state, with its one Record a match, when the player has no matches', async () => {
		serve([], []);
		await render(HomeView, home());
		await expect.element(page.getByText('No matches yet')).toBeVisible();
		await expect.element(heading('Needs you')).not.toBeInTheDocument();
		expect(page.getByRole('link', { name: 'Record a match' }).elements()).toHaveLength(1);
		await expect.element(heading('Ratings')).toBeVisible();
	});
});

describe('HomeView history errors', () => {
	it('shows one page-wide error with Try again when the history fails', async () => {
		mocked.listMatches.mockRejectedValue(new Error('down'));
		serveAwaiting([needs]);
		await render(HomeView, home());
		await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(page.getByText(/went wrong on our side/)).toBeVisible();
		await expect.element(page.getByText(/connection/)).not.toBeInTheDocument();
		// The error leads, and the ratings still show below it.
		await expect.element(page.getByTestId('ratings')).toBeVisible();
	});

	it('says the player is offline only for a lost connection', async () => {
		mocked.listMatches.mockRejectedValue(failure('network'));
		serveAwaiting([]);
		await render(HomeView, home());
		await expect.element(page.getByText("You're offline.")).toBeVisible();
		await expect.element(page.getByText("Your matches didn't load.")).not.toBeInTheDocument();
	});

	it('asks the player to wait, with Try again, when there were too many requests', async () => {
		mocked.listMatches.mockRejectedValue(failure('throttled'));
		serveAwaiting([]);
		await render(HomeView, home());
		await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(page.getByText(/Wait a minute, then try again/)).toBeVisible();
		await expect.element(page.getByText(/went wrong on our side/)).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('alert').getByRole('button', { name: 'Try again' }))
			.toBeVisible();
	});

	it('links to sign in, with no Try again, when the player is signed out', async () => {
		mocked.listMatches.mockRejectedValue(failure('unauthenticated'));
		mocked.listAwaitingConfirmation.mockRejectedValue(failure('unauthenticated'));
		await render(HomeView, home());
		await expect.element(page.getByText("You're not signed in.")).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
		await expect
			.element(page.getByRole('alert').getByRole('button', { name: 'Try again' }))
			.not.toBeInTheDocument();
	});
});

function failure(kind: AppErrorKind): AppError {
	return new AppError({ kind, status: null, code: kind, message: 'Backend text', fields: {} });
}
