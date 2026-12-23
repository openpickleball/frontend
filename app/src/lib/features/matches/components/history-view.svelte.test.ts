import { beforeEach, afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { matchCache } from '../cache.svelte.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import type { StateFilter } from '../filter.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import HistoryView from './history-view.svelte';
import { MADE_UP_PICTURE } from '#lib/mocks/test-pictures.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the 320px test needs the app styles

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMatches: vi.fn(),
	listMyMatches: vi.fn(),
	listMyHolds: vi.fn(),
	listMyVoidDisputes: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
const mocked = vi.mocked(services);
const renderView = (props: {
	page: number;
	states?: StateFilter[];
	format?: 'doubles' | 'singles' | null;
}) => render(HistoryView, props);

/** A format pick in the Filter popover, by name. */
const formatPill = (name: string) =>
	page.getByRole('group', { name: 'Format' }).getByRole('radio', { name, exact: true });

/** A status pill in the Filter popover, by name. Needs you takes its count into its name. */
const pill = (name: string | RegExp) =>
	page.getByRole('group', { name: 'Status' }).getByRole('button', { name, exact: true });

/** Opens the Filter popover, where the status pills are. */
async function openFilter() {
	await page.getByRole('button', { name: 'Filter' }).click();
	await expect.element(page.getByRole('dialog', { name: 'Filter matches' })).toBeVisible();
}

/** The tags of the nth row, as drawn. */
async function tagsOf(row = 0): Promise<string[]> {
	const tags = page.getByTestId('match-tags').nth(row);
	await expect.element(tags).toBeVisible();
	return [...tags.element().querySelectorAll('[data-slot="badge"]')].map(
		(badge) => badge.textContent?.trim() ?? ''
	);
}

/** The backend's `show=needs-you`, newest first, as `needsYou.load()` reads it. */
function needsYouList(matches: readonly Match[]): void {
	const newest = [...matches].sort((a, b) => b.playedOn.localeCompare(a.playedOn));
	mocked.listMyMatches.mockImplementation(async (states, offset = 0, options) => {
		expect(states).toEqual(['needs-you']);
		const items = newest.slice(offset, offset + (options?.limit ?? 20));
		options?.cache?.rememberAll(items);
		return { items, count: newest.length };
	});
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.listMyVoidDisputes.mockResolvedValue({ items: [], count: 0 });
});

afterEach(() => {
	session.reset();
});

describe('HistoryView title', () => {
	it('says how many pages there are for a page in range', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 26 });
		await renderView({ page: 2 });

		await expect.element(page.getByTestId('range')).toBeVisible();
		await vi.waitFor(() => expect(document.title).toBe('Matches, page 2 of 2 · OPEN Pickleball'));
	});

	it('does not read "page 99 of 2" for a page past the end', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [], count: 26 });
		await renderView({ page: 99 });

		await expect
			.element(page.getByRole('heading', { name: 'There are no matches on this page' }))
			.toBeVisible();
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, no matches on this page · OPEN Pickleball')
		);
	});
});

describe('HistoryView back link', () => {
	it('has a Home link above the title, as other pages do', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });

		const back = page.getByRole('link', { name: 'Home' });
		await expect.element(back).toHaveAttribute('href', '/');
		const title = page.getByRole('heading', { level: 1, name: 'Matches' });
		expect(
			back.element().compareDocumentPosition(title.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});
});

describe('HistoryView header', () => {
	it('keeps a plain Matches title until the player name is known', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });
		await expect.element(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
	});

	it("shows the player's name as the title, with Matches as the kicker", async () => {
		myCode.displayName = 'Sample Player';
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });

		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Sample Player' }))
			.toBeVisible();
		await expect.element(page.getByText('Matches', { exact: true })).toBeVisible();
		expect(document.title).toMatch(/^Matches/);
	});

	it("shows the player's own picture in the header avatar when there is one", async () => {
		myCode.displayName = 'Sample Player';
		myCode.picture = { small: MADE_UP_PICTURE, large: MADE_UP_PICTURE };
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });

		await expect
			.poll(() => document.querySelector('[data-avatar-image]')?.getAttribute('src'))
			.toBe(MADE_UP_PICTURE);
	});
});

describe('HistoryView tags', () => {
	it('shows one tag per row, from viewer_state, without reading the holds list', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		const held = viewerMatch(
			{ a: true, b: true, decision: 'confirm' },
			{ status: 'confirmed', viewerState: 'on-hold' }
		);
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			options?.cache?.remember(held);
			return { items: [held], count: 1 };
		});
		await renderView({ page: 1 });

		await vi.waitFor(async () => expect(await tagsOf()).toEqual(['On hold']));
		expect(mocked.listMyHolds).not.toHaveBeenCalled();
	});
});

describe('HistoryView Demonstration label', () => {
	const badge = () => page.getByRole('button', { name: 'Demonstration, what this means' });

	async function showWith(ratingChange: Match['ratingChange']) {
		matchCache.setOwnerSource(() => myCode.code);
		const first = viewerMatch(
			{ a: true, b: true, decision: 'confirm' },
			{ status: 'confirmed', viewerState: 'confirmed', ratingChange }
		);
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			options?.cache?.remember(first);
			return { items: [first], count: 1 };
		});
		await renderView({ page: 1 });
		await expect.element(page.getByTestId('matches-section')).toBeVisible();
	}

	it('shows one badge when a row shows a change the backend calls a demonstration', async () => {
		await showWith({ delta: 0.04, provisional: false, demonstration: true });
		await expect.element(page.getByTestId('row-rating')).toBeVisible();
		await expect.element(badge()).toBeVisible();
		expect(badge().elements()).toHaveLength(1);
	});

	for (const width of [320, 375]) {
		it(`keeps the title, badge and Filter button apart at ${width}px`, async () => {
			await page.viewport(width, 700);
			onTestFinished(() => page.viewport(1280, 800));
			await showWith({ delta: 0.04, provisional: false, demonstration: true });
			await expect.element(badge()).toBeVisible();
			const rect = (el: Element) => el.getBoundingClientRect();
			const title = rect(page.getByRole('heading', { level: 2 }).element());
			const mark = rect(badge().element());
			const filter = rect(page.getByRole('button', { name: 'Filter' }).element());
			for (const box of [title, mark, filter]) {
				expect(box.left).toBeGreaterThanOrEqual(0);
				expect(box.right).toBeLessThanOrEqual(width);
			}
			const apart = (a: DOMRect, b: DOMRect) =>
				a.right <= b.left + 1 ||
				b.right <= a.left + 1 ||
				a.bottom <= b.top + 1 ||
				b.bottom <= a.top + 1;
			expect(apart(title, mark)).toBe(true);
			expect(apart(title, filter)).toBe(true);
			expect(apart(mark, filter)).toBe(true);
		});
	}

	it('shows no badge when no row shows a change', async () => {
		await showWith(null);
		await expect
			.element(page.getByTestId('row-rating'))
			.toHaveTextContent('Rating change not available');
		expect(badge().elements()).toHaveLength(0);
	});

	it('shows no badge when the backend says the change is not a demonstration', async () => {
		await showWith({ delta: 0.04, provisional: false, demonstration: false });
		await expect.element(page.getByTestId('row-rating')).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});
});

describe('HistoryView count', () => {
	it('gives the count in the paging range only, with no line of its own', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });
		await expect.element(page.getByTestId('range')).toHaveTextContent('1–1 of 1');
		await expect.element(page.getByText(/newest first/)).not.toBeInTheDocument();
		// Who sees the matches is said on the Match history switch in the profile settings.
		await expect.element(page.getByText(/signed-in players/)).not.toBeInTheDocument();
	});
});

describe('HistoryView Needs you pill', () => {
	it('lists what needs the player, to confirm or to vouch for, oldest first, with paging', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		// 20 to confirm, played on 1 to 20 November, and one held to vouch for, played earlier.
		const toConfirm = Array.from({ length: 20 }, (_, index) =>
			viewerMatch(
				{ b: true },
				{
					code: buildCode('match', String(index + 1).padStart(11, '0')) as MatchCode,
					playedOn: `2026-11-${String(index + 1).padStart(2, '0')}`
				}
			)
		);
		const held = viewerMatch(
			{ a: true, decision: 'confirm' },
			{
				code: buildCode('match', 'H2ZA6TQN4CJ') as MatchCode,
				playedOn: '2026-10-30',
				viewerState: 'needs-you'
			}
		);
		needsYouList([...toConfirm, held]);
		await renderView({ page: 2, states: ['needs-you'] });
		await openFilter();

		// Oldest first, so the 21st is the newest one to confirm.
		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 21');
		await expect
			.element(page.getByTestId('match-row'))
			.toHaveAttribute('href', `/matches/${toConfirm[19].code}`);
		// The backend's show=needs-you, read in full, not the app's two lists.
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['needs-you'], 0, {
			limit: 100,
			cache: matchCache
		});
		expect(mocked.listMyHolds).not.toHaveBeenCalled();
		await expect.element(pill(/^Needs you/)).toHaveAttribute('aria-pressed', 'true');
		await expect.element(page.getByRole('list', { name: 'Matches · Needs you' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches?show=needs-you`);
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Needs you, page 2 of 2 · OPEN Pickleball')
		);
	});

	it('puts a held match to vouch for first when it is the oldest', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		const toConfirm = viewerMatch({ b: true });
		const held = viewerMatch(
			{ a: true, decision: 'confirm' },
			{
				code: buildCode('match', 'H2ZA6TQN4CJ') as MatchCode,
				playedOn: '2026-10-30',
				viewerState: 'needs-you'
			}
		);
		needsYouList([toConfirm, held]);
		await renderView({ page: 1, states: ['needs-you'] });

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–2 of 2');
		const rows = page.getByTestId('match-row');
		await expect.element(rows.nth(1)).toBeVisible();
		expect(await tagsOf(0)).toEqual(['Needs your vouch']);
		expect(await tagsOf(1)).toEqual(['Needs your confirmation']);
	});

	it('says so when nothing needs the player, with a way to all matches', async () => {
		needsYouList([]);
		await renderView({ page: 1, states: ['needs-you'] });

		await expect
			.element(page.getByRole('heading', { name: 'Nothing to confirm or vouch for' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See all matches' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches`);
	});

	it('gives Needs you the same count as the nav badge, once it has loaded', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		needsYouList([viewerMatch({ b: true })]);
		await renderView({ page: 1 });
		await openFilter();
		const needs = pill(/^Needs you/);
		await expect.element(needs).toHaveAccessibleName('Needs you');
		await expect.element(needs.getByTestId('pill-count')).toHaveTextContent('');

		// The layout loads the list for the badge.
		await needsYou.load();
		await expect.element(needs).toHaveAccessibleName('Needs you, 1');
		await expect.element(needs.getByTestId('pill-count')).toHaveTextContent('1');
		expect(needsYou.count).toBe(1);
	});

	it('lists Needs you with another pill from the backend', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1, states: ['needs-you', 'waiting'] });

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–1 of 1');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['needs-you', 'waiting'], 0, {
			limit: 20,
			cache: matchCache
		});
	});
});

describe('HistoryView one state pill', () => {
	const disputed = (index: number) =>
		viewerMatch(
			{ a: true, decision: 'dispute' },
			{
				status: 'disputed',
				code: buildCode('match', String(index + 1).padStart(11, '0')) as MatchCode,
				playedOn: `2026-11-${String(index + 1).padStart(2, '0')}`
			}
		);

	it('lists the backend list of its state, with paging, a label and a title', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [disputed(0)], count: 21 });
		await renderView({ page: 2, states: ['disputed'] });
		await openFilter();

		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 21');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['disputed'], 20, expect.anything());
		await expect.element(pill('Disputed')).toHaveAttribute('aria-pressed', 'true');
		await expect.element(page.getByRole('list', { name: 'Matches · Disputed' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches?show=disputed`);
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Disputed, page 2 of 2 · OPEN Pickleball')
		);
	});

	it('links to the next page of the same state', async () => {
		mocked.listMyMatches.mockResolvedValue({
			items: Array.from({ length: 20 }, (_, index) => disputed(index)),
			count: 21
		});
		await renderView({ page: 1, states: ['on-hold'] });

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–20 of 21');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['on-hold'], 0, expect.anything());
		await expect
			.element(page.getByRole('link', { name: 'Older' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches?show=on-hold&page=2`);
	});

	it.each([
		['waiting', 'No matches waiting on the other team'],
		['on-hold', 'No matches on hold'],
		['disputed', 'No disputed matches'],
		['confirmed', 'No confirmed matches'],
		['voided', 'No voided matches']
	] as const)(
		'names %s when it has no matches, with a way to all matches',
		async (state, title) => {
			mocked.listMyMatches.mockResolvedValue({ items: [], count: 0 });
			await renderView({ page: 1, states: [state] });

			await expect.element(page.getByRole('heading', { name: title })).toBeVisible();
			await expect
				.element(page.getByRole('heading', { name: 'Nothing to confirm or vouch for' }))
				.not.toBeInTheDocument();
			await expect
				.element(page.getByRole('link', { name: 'See all matches' }))
				.toHaveAttribute('href', `/players/${TAMSIN}/matches`);
		}
	);

	it('says when its list did not load', async () => {
		mocked.listMyMatches.mockRejectedValue(new Error('down'));
		await renderView({ page: 1, states: ['voided'] });

		await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
	});
});

describe('HistoryView Filter', () => {
	it('has a Filter button in the section header, titled Your matches with nothing picked', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });

		await expect.element(page.getByRole('heading', { name: 'Your matches' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Filter' })).toBeVisible();
		// The pills are in the popover, not on the page.
		await expect.element(page.getByRole('group', { name: 'Status' })).not.toBeInTheDocument();
		await openFilter();
		await expect.element(page.getByRole('group', { name: 'Status' })).toBeVisible();
	});

	it('names the picks in the section title, so the popover need not be open', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, states: ['disputed', 'on-hold'] });

		await expect
			.element(page.getByRole('heading', { name: 'Matches · On hold or Disputed' }))
			.toBeVisible();
	});

	it('keeps the Filter button while the list loads, fails or is empty', async () => {
		mocked.listMyMatches.mockRejectedValue(new Error('down'));
		await renderView({ page: 1, states: ['voided'] });
		await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Filter' })).toBeVisible();
	});
});

describe('HistoryView format', () => {
	it('has a Format control above Status, All, Doubles and Singles, with All picked', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });
		await openFilter();

		const names = page.getByRole('group', { name: 'Format' }).getByRole('radio').elements();
		expect(
			names.map((radio) => radio.getAttribute('aria-label') ?? radio.textContent?.trim())
		).toEqual(['All', 'Doubles', 'Singles']);
		await expect.element(formatPill('All')).toBeChecked();
		const dialog = page.getByRole('dialog', { name: 'Filter matches' }).element();
		const format = dialog.querySelector('[role="radiogroup"]')!;
		const status = dialog.querySelector('[data-slot="toggle-group"]')!;
		expect(format.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		await expect.element(page.getByRole('button', { name: /^Clear/ })).not.toBeInTheDocument();
	});

	it('keeps the pick in the address, and leaves All out', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 3, states: ['disputed'] });
		await openFilter();

		await formatPill('Doubles').click();
		expect(goto).toHaveBeenLastCalledWith(
			`/players/${TAMSIN}/matches?format=doubles&show=disputed`,
			{
				reset: false
			}
		);
		await formatPill('All').click();
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches?show=disputed`, {
			reset: false
		});
	});

	it('sends the format to the list, and names it in the section and tab titles', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, format: 'doubles' });

		await expect.element(page.getByRole('heading', { name: 'Matches · Doubles' })).toBeVisible();
		expect(mocked.listMyMatches).toHaveBeenCalledWith([], 0, {
			limit: 20,
			cache: matchCache,
			format: 'doubles'
		});
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Doubles, page 1 of 1 · OPEN Pickleball')
		);
		await openFilter();
		await expect.element(formatPill('Doubles')).toBeChecked();
	});

	it('puts the format before the status picks', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, format: 'singles', states: ['needs-you'] });

		await expect
			.element(page.getByRole('heading', { name: 'Matches · Singles · Needs you' }))
			.toBeVisible();
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Singles, Needs you, page 1 of 1 · OPEN Pickleball')
		);
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['needs-you'], 0, {
			limit: 20,
			cache: matchCache,
			format: 'singles'
		});
	});

	it('keeps the format in the paging links', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 26 });
		await renderView({ page: 1, format: 'doubles' });

		await expect
			.element(page.getByRole('link', { name: 'Older' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches?format=doubles&page=2`);
	});

	it('shows Clear for a format alone, and Clear resets the format and the pills', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, format: 'singles', states: ['disputed'] });
		await openFilter();

		await page.getByRole('button', { name: 'Clear filters' }).click();
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches`, { reset: false });
		await expect.element(formatPill('All')).toBeChecked();
	});

	it('shows Clear when only the format is picked', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, format: 'singles' });
		await openFilter();

		await expect.element(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();
	});

	it('says so when no match has the format, with a way to all matches', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [], count: 0 });
		await renderView({ page: 1, format: 'singles' });

		await expect
			.element(page.getByRole('heading', { name: 'No Singles matches yet' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See all matches' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches`);
	});

	it('leaves the Needs you count as the bell has it, whatever the format', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		needsYouList([viewerMatch({ b: true })]);
		await needsYou.load();
		mocked.listMyMatches.mockClear();
		mocked.listMyMatches.mockResolvedValue({ items: [], count: 0 });
		await renderView({ page: 1, format: 'singles' });
		await openFilter();

		await expect.element(pill(/^Needs you/)).toHaveAccessibleName('Needs you, 1');
	});
});

describe('HistoryView pills', () => {
	// The 320px test narrows the page. Widen it again even when that test fails.
	afterEach(async () => {
		await page.viewport(1280, 800);
	});

	it('shows six pills in one group named Status, in order, none pressed, with no Clear', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });
		await openFilter();

		const group = page.getByRole('group', { name: 'Status' });
		await expect.element(group).toBeVisible();
		const buttons = group.getByRole('button').elements();
		expect(buttons.map((button) => button.textContent?.trim() ?? '')).toEqual([
			'Needs you',
			'Waiting',
			'On hold',
			'Disputed',
			'Confirmed',
			'Voided'
		]);
		for (const button of buttons) expect(button.getAttribute('aria-pressed')).toBe('false');
		// The old two-option switch is gone: the only radios are the Format control's.
		await expect.element(group.getByRole('radio')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /^Clear/ })).not.toBeInTheDocument();
		expect(mocked.listMyMatches).toHaveBeenCalledWith([], 0, expect.anything());
	});

	it('turns pills on and off with a click or the keyboard, keeping each in the address', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 26 });
		await renderView({ page: 2 });
		await openFilter();

		await pill('Disputed').click();
		await expect.element(pill('Disputed')).toHaveAttribute('aria-pressed', 'true');
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches?show=disputed`, {
			reset: false
		});

		// The arrow keys move along the pills, and Space presses the one with focus.
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(pill('On hold')).toHaveFocus();
		await userEvent.keyboard(' ');
		await expect.element(pill('On hold')).toHaveAttribute('aria-pressed', 'true');
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches?show=on-hold&show=disputed`, {
			reset: false
		});

		// Enter does too.
		await userEvent.keyboard('{ArrowRight}');
		await userEvent.keyboard('{Enter}');
		await expect.element(pill('Disputed')).toHaveAttribute('aria-pressed', 'false');
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches?show=on-hold`, {
			reset: false
		});
	});

	it('lists the chosen states from the backend, and pages within them', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 21 });
		await renderView({ page: 2, states: ['disputed', 'on-hold'] });
		await openFilter();

		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 21');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['disputed', 'on-hold'], 20, {
			limit: 20,
			cache: matchCache
		});
		await expect.element(pill('Disputed')).toHaveAttribute('aria-pressed', 'true');
		await expect.element(pill('On hold')).toHaveAttribute('aria-pressed', 'true');
		await expect.element(pill('Waiting')).toHaveAttribute('aria-pressed', 'false');
		await expect
			.element(page.getByRole('list', { name: 'Matches · On hold or Disputed' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches?show=on-hold&show=disputed`);
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, On hold or Disputed, page 2 of 2 · OPEN Pickleball')
		);
	});

	it('lists every match with every pill on, as with none', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 26 });
		const all = ['needs-you', 'waiting', 'on-hold', 'disputed', 'confirmed', 'voided'] as const;
		await renderView({ page: 1, states: [...all] });
		await openFilter();

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–1 of 26');
		expect(mocked.listMyMatches).toHaveBeenCalledWith([], 0, expect.anything());
		await expect.element(page.getByRole('list', { name: 'Your matches' })).toBeVisible();
		await vi.waitFor(() => expect(document.title).toBe('Matches, page 1 of 2 · OPEN Pickleball'));
		// Every pill stays pressed, and Clear turns them all off.
		await expect.element(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();
	});

	it('clears every pill and moves focus to the first pill', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1, states: ['disputed'] });
		await openFilter();

		const clear = page.getByRole('button', { name: 'Clear filters' });
		await clear.click();
		expect(goto).toHaveBeenLastCalledWith(`/players/${TAMSIN}/matches`, { reset: false });
		await expect.element(clear).not.toBeInTheDocument();
		await expect.element(pill('Disputed')).toHaveAttribute('aria-pressed', 'false');
		await expect.element(pill(/^Needs you/)).toHaveFocus();
	});

	it('says so when no match is in the chosen states, with a way to all matches', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [], count: 0 });
		await renderView({ page: 1, states: ['disputed', 'on-hold'] });

		await expect
			.element(page.getByRole('heading', { name: 'No matches with these statuses' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See all matches' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches`);
	});

	it('wraps the pills inside a 320px column, each 44px tall', async () => {
		await page.viewport(320, 640);
		mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });
		await openFilter();

		const group = page.getByRole('group', { name: 'Status' });
		await expect.element(group).toBeVisible();
		const box = group.element() as HTMLElement;
		expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
		expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(320);
		const pills = group.getByRole('button').elements();
		for (const control of pills) {
			expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
			expect(control.getBoundingClientRect().right).toBeLessThanOrEqual(320);
		}
		// Six pills don't fit on one line at 320px, so they wrap.
		const rows = new Set(pills.map((control) => Math.round(control.getBoundingClientRect().top)));
		expect(rows.size).toBeGreaterThan(1);
	});

	// Each pill's box, by name, at the current viewport.
	function boxes(): Map<string, { x: number; y: number; width: number; height: number }> {
		const group = page.getByRole('group', { name: 'Status' }).element();
		return new Map(
			[...group.querySelectorAll<HTMLElement>('[data-slot="toggle-group-item"]')].map((item) => {
				const { x, y, width, height } = item.getBoundingClientRect();
				return [item.getAttribute('data-value') ?? '', { x, y, width, height }];
			})
		);
	}

	for (const width of [320, 375, 1280]) {
		it(`keeps every pill's size and place when any pill is turned on or off at ${width}px`, async () => {
			await page.viewport(width, 800);
			matchCache.setOwnerSource(() => myCode.code);
			mocked.listMyMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
			await renderView({ page: 1 });
			await openFilter();
			const group = page.getByRole('group', { name: 'Status' });
			await expect.element(group).toBeVisible();
			const names = group.getByRole('button').elements().length;
			const before = boxes();

			// The count arriving after load changes nothing.
			await needsYou.load();
			await expect
				.element(group.getByRole('button', { name: 'Needs you, 0', exact: true }))
				.toBeVisible();
			expect(boxes()).toEqual(before);

			const pill = (i: number) => group.getByRole('button').nth(i);
			// A real click is several round trips to the browser, so the test makes one only where the
			// pointer matters. The rest press the pill in the page.
			const press = (i: number) => (pill(i).element() as HTMLElement).click();
			const pressed = (i: number, on: boolean) =>
				expect.element(pill(i)).toHaveAttribute('aria-pressed', String(on));

			// Each pill on, with the pointer on it, then off, with nothing else moving.
			for (let i = 0; i < names; i++) {
				await pill(i).click();
				await pressed(i, true);
				expect(boxes()).toEqual(before);
				press(i);
				await pressed(i, false);
				expect(boxes()).toEqual(before);
			}

			// Every pill on, then every pill off again.
			for (const on of [true, false]) {
				for (let i = 0; i < names; i++) press(i);
				for (let i = 0; i < names; i++) await pressed(i, on);
				expect(boxes()).toEqual(before);
			}
		});
	}
});

describe('HistoryView Try again', () => {
	it.each([
		['loads', () => Promise.resolve({ items: [viewerMatch()], count: 1 })],
		['is empty', () => Promise.resolve({ items: [], count: 0 })],
		['fails again', () => Promise.reject(new Error('still down'))]
	])('keeps focus in the section by keyboard when the list %s', async (_, next) => {
		mocked.listMyMatches.mockRejectedValueOnce(new Error('down')).mockImplementationOnce(next);
		await renderView({ page: 1 });
		const button = page.getByRole('button', { name: 'Try again' });
		await expect.element(button).toBeVisible();
		(button.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('region', { name: 'Your matches' })).toHaveFocus();
		expect(mocked.listMyMatches).toHaveBeenCalledTimes(2);
	});
});
