import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { matchCache } from '../cache.svelte.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import type { MatchFilter } from '../filter.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import HistoryView from './history-view.svelte';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the 320px test needs the app styles

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMatches: vi.fn(),
	listMyMatches: vi.fn(),
	listAwaitingConfirmation: vi.fn(),
	listMyHolds: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
const mocked = vi.mocked(services);
const renderView = (props: { page: number; show?: MatchFilter }) => render(HistoryView, props);

/** The tags of the nth row, as drawn. */
async function tagsOf(row = 0): Promise<string[]> {
	const tags = page.getByTestId('match-tags').nth(row);
	await expect.element(tags).toBeVisible();
	return [...tags.element().querySelectorAll('[data-slot="badge"]')].map(
		(badge) => badge.textContent?.trim() ?? ''
	);
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.listMyHolds.mockResolvedValue({ items: [], count: 0 });
});

afterEach(() => {
	session.reset();
});

describe('HistoryView title', () => {
	it('says how many pages there are for a page in range', async () => {
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 26 });
		await renderView({ page: 2 });

		await expect.element(page.getByTestId('range')).toBeVisible();
		await vi.waitFor(() => expect(document.title).toBe('Matches, page 2 of 2 · OPEN Pickleball'));
	});

	it('does not read "page 99 of 2" for a page past the end', async () => {
		mocked.listMatches.mockResolvedValue({ items: [], count: 26 });
		await renderView({ page: 99 });

		await expect
			.element(page.getByRole('heading', { name: 'There are no matches on this page' }))
			.toBeVisible();
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, no matches on this page · OPEN Pickleball')
		);
	});
});

describe('HistoryView holds', () => {
	it('reads the holds list so a held row asks for a vouch', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		const held = viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed' });
		mocked.listMatches.mockImplementation(async (_player, _offset, options) => {
			options?.cache?.remember(held);
			return { items: [held], count: 1 };
		});
		mocked.listMyHolds.mockImplementation(async () => {
			matchCache.rememberHolds([{ match: held, vouched: false }]);
			return { items: [{ match: held, vouched: false }], count: 1 };
		});
		await renderView({ page: 1 });

		await vi.waitFor(async () => expect(await tagsOf()).toEqual(['Confirmed', 'Needs your vouch']));
		expect(mocked.listMyHolds).toHaveBeenCalledWith(0, { limit: 100 });
	});

	it('still shows the history when the holds list fails', async () => {
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		mocked.listMyHolds.mockRejectedValue(new Error('down'));
		await renderView({ page: 1 });
		await expect.element(page.getByTestId('match-row')).toBeVisible();
		expect(await tagsOf()).toEqual(['Needs your confirmation']);
	});
});

describe('HistoryView count', () => {
	it('gives the count in the paging range only, with no line of its own', async () => {
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch({ b: true })], count: 1 });
		await renderView({ page: 1 });
		await expect.element(page.getByTestId('range')).toHaveTextContent('1–1 of 1');
		await expect.element(page.getByText(/newest first/)).not.toBeInTheDocument();
		// Who sees the matches is said on the Match history switch in the profile settings.
		await expect.element(page.getByText(/signed-in players/)).not.toBeInTheDocument();
	});
});

describe('HistoryView filter', () => {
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
			{ code: buildCode('match', 'H2ZA6TQN4CJ') as MatchCode, playedOn: '2026-10-30' }
		);
		mocked.listAwaitingConfirmation.mockImplementation(async (_offset, options) => {
			options?.cache?.rememberAll(toConfirm);
			return { items: toConfirm, count: 20 };
		});
		mocked.listMyHolds.mockImplementation(async (_offset, options) => {
			const holds = [{ match: held, vouched: false }];
			(options?.cache ?? matchCache).rememberHolds(holds);
			return { items: holds, count: 1 };
		});
		await renderView({ page: 2, show: 'needs-you' });

		// Oldest first, so the 21st is the newest one to confirm.
		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 21');
		await expect
			.element(page.getByTestId('match-row'))
			.toHaveAttribute('href', `/matches/${toConfirm[19].code}`);
		expect(mocked.listMatches).not.toHaveBeenCalled();
		await expect.element(page.getByRole('radio', { name: /^Needs you/ })).toBeChecked();
		await expect.element(page.getByRole('list', { name: 'Your matches, Needs you' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', '/matches?show=needs-you');
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Needs you, page 2 of 2 · OPEN Pickleball')
		);
	});

	it('puts a held match to vouch for first when it is the oldest', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		const toConfirm = viewerMatch({ b: true });
		const held = viewerMatch(
			{ a: true, decision: 'confirm' },
			{ code: buildCode('match', 'H2ZA6TQN4CJ') as MatchCode, playedOn: '2026-10-30' }
		);
		mocked.listAwaitingConfirmation.mockImplementation(async (_offset, options) => {
			options?.cache?.rememberAll([toConfirm]);
			return { items: [toConfirm], count: 1 };
		});
		mocked.listMyHolds.mockImplementation(async (_offset, options) => {
			const holds = [{ match: held, vouched: false }];
			(options?.cache ?? matchCache).rememberHolds(holds);
			return { items: holds, count: 1 };
		});
		await renderView({ page: 1, show: 'needs-you' });

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–2 of 2');
		const rows = page.getByTestId('match-row');
		await expect.element(rows.nth(1)).toBeVisible();
		expect(await tagsOf(0)).toEqual(['Pending', 'Needs your vouch']);
		expect(await tagsOf(1)).toEqual(['Needs your confirmation']);
	});

	it('says so when nothing needs the player, with a way to all matches', async () => {
		mocked.listAwaitingConfirmation.mockResolvedValue({ items: [], count: 0 });
		await renderView({ page: 1, show: 'needs-you' });

		await expect
			.element(page.getByRole('heading', { name: 'Nothing to confirm or vouch for' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See all matches' }))
			.toHaveAttribute('href', '/matches');
	});

	it('goes to the chosen filter, from its first page, and keeps focus', async () => {
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch()], count: 26 });
		await renderView({ page: 2 });

		await expect.element(page.getByTestId('range')).toBeVisible();
		const needs = page.getByRole('radio', { name: /^Needs you/ });
		await needs.click();
		expect(goto).toHaveBeenCalledWith('/matches?show=needs-you', { reset: false });
		await expect.element(needs).toBeChecked();
		await expect.element(needs).toHaveFocus();

		// The arrow keys move along the pills and choose as they go.
		await userEvent.keyboard('{ArrowLeft}');
		const all = page.getByRole('radio', { name: 'All', exact: true });
		await expect.element(all).toHaveFocus();
		expect(goto).toHaveBeenLastCalledWith('/matches', { reset: false });
	});

	it('shows the filter as a group named Show, with one pill per filter', async () => {
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });

		const group = page.getByRole('group', { name: 'Show' });
		await expect.element(group).toBeVisible();
		await expect.element(group.getByRole('radio', { name: 'All' })).toBeChecked();
		const names = group
			.getByRole('radio')
			.elements()
			.map((radio) => radio.textContent?.trim());
		expect(names).toEqual([
			'All',
			'Needs you',
			'Waiting',
			'Disputed',
			'On hold',
			'Confirmed',
			'Voided'
		]);
	});

	it('gives Needs you the same count as the nav badge, and none at 0', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		const toConfirm = [viewerMatch({ b: true })];
		mocked.listAwaitingConfirmation.mockImplementation(async (_offset, options) => {
			options?.cache?.rememberAll(toConfirm);
			return { items: toConfirm, count: 1 };
		});
		await renderView({ page: 1 });
		const pill = page.getByRole('radio', { name: /^Needs you/ });
		await expect.element(pill).toHaveAccessibleName('Needs you');

		// The layout loads the list for the badge.
		await needsYou.load();
		await expect.element(pill).toHaveAccessibleName('Needs you, 1');
		await expect.element(pill.getByTestId('pill-count')).toHaveTextContent('1');
		expect(needsYou.count).toBe(1);
	});
});

describe('HistoryView state pills', () => {
	// The 320px test narrows the page. Widen it again even when that test fails.
	afterEach(async () => {
		await page.viewport(1280, 800);
	});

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
		await renderView({ page: 2, show: 'disputed' });

		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 21');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['disputed'], 20, expect.anything());
		expect(mocked.listMatches).not.toHaveBeenCalled();
		await expect.element(page.getByRole('radio', { name: 'Disputed' })).toBeChecked();
		await expect.element(page.getByRole('list', { name: 'Your matches, Disputed' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', '/matches?show=disputed');
		await vi.waitFor(() =>
			expect(document.title).toBe('Matches, Disputed, page 2 of 2 · OPEN Pickleball')
		);
	});

	it('links to the next page of the same state', async () => {
		mocked.listMyMatches.mockResolvedValue({
			items: Array.from({ length: 20 }, (_, index) => disputed(index)),
			count: 21
		});
		await renderView({ page: 1, show: 'on-hold' });

		await expect.element(page.getByTestId('range')).toHaveTextContent('1–20 of 21');
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['on-hold'], 0, expect.anything());
		await expect
			.element(page.getByRole('link', { name: 'Older' }))
			.toHaveAttribute('href', '/matches?show=on-hold&page=2');
	});

	it.each([
		['waiting', 'No matches waiting on the other team'],
		['disputed', 'No disputed matches'],
		['on-hold', 'No matches on hold'],
		['confirmed', 'No confirmed matches'],
		['voided', 'No voided matches']
	] as const)('names %s when it has no matches, with a way to all matches', async (show, title) => {
		mocked.listMyMatches.mockResolvedValue({ items: [], count: 0 });
		await renderView({ page: 1, show });

		await expect.element(page.getByRole('heading', { name: title })).toBeVisible();
		await expect
			.element(page.getByRole('heading', { name: 'Nothing to confirm or vouch for' }))
			.not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'See all matches' }))
			.toHaveAttribute('href', '/matches');
	});

	it('says when its list did not load', async () => {
		mocked.listMyMatches.mockRejectedValue(new Error('down'));
		await renderView({ page: 1, show: 'voided' });

		await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	it('wraps the pills inside a 320px column', async () => {
		await page.viewport(320, 640);
		mocked.listMatches.mockResolvedValue({ items: [viewerMatch()], count: 1 });
		await renderView({ page: 1 });

		const group = page.getByRole('radiogroup');
		await expect.element(group).toBeVisible();
		const track = group.element() as HTMLElement;
		expect(track.scrollWidth).toBeLessThanOrEqual(track.clientWidth);
		expect(track.getBoundingClientRect().right).toBeLessThanOrEqual(320);
		for (const pill of page.getByRole('radio').elements()) {
			expect(pill.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		}
	});
});
