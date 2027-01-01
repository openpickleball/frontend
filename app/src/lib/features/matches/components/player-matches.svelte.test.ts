import { describe, expect, it, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode, type MatchPage } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { PlayerMatchFeed, type PlayerPageFetcher } from '../player-feed.svelte.js';
import { OREN, sampleMatch } from '../testing.js';
import PlayerMatches from './player-matches.svelte';
import { feedRowId } from './player-match-row.svelte';

// Made-up matches, each with its own code. Oren is on team A, so he won each one.
const match = (index: number): Match =>
	sampleMatch({
		code: buildCode('match', `FEED${String(index).padStart(7, '0')}`) as MatchCode,
		status: 'confirmed'
	});
const range = (from: number, to: number) =>
	Array.from({ length: to - from }, (_, index) => match(from + index));
const page26 = (offset: number): MatchPage =>
	offset === 0 ? { items: range(0, 20), count: 26 } : { items: range(20, 26), count: 26 };
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

async function show(fetch: PlayerPageFetcher) {
	const feed = new PlayerMatchFeed(fetch);
	// The profile page loads the first page and waits for it before it shows the section.
	await feed.load(OREN);
	const screen = await render(PlayerMatches, { feed, player: OREN, name: 'Oren Quill' });
	return { feed, screen };
}

describe('PlayerMatches', () => {
	it('lists the matches under "Matches", with the count', async () => {
		await show(async (_code, offset) => page26(offset));
		await expect.element(page.getByRole('heading', { level: 2, name: 'Matches' })).toBeVisible();
		await expect.element(page.getByTestId('feed-count')).toHaveTextContent('26 matches');
		const list = page.getByRole('list', { name: 'Matches of Oren Quill' });
		await expect.element(list).toBeVisible();
		expect(list.getByTestId('feed-row').elements()).toHaveLength(20);
		await expect.element(page.getByTestId('feed-shown')).toHaveTextContent('Showing 20 of 26');
	});

	it('with a cap shows "Recent matches", only that many rows, All matches and no Show more', async () => {
		const feed = new PlayerMatchFeed(async (_code, offset) => page26(offset));
		await feed.load(OREN);
		await render(PlayerMatches, {
			feed,
			player: OREN,
			name: 'Oren Quill',
			cap: 5,
			allHref: '/matches'
		});
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Recent matches' }))
			.toBeVisible();
		expect(page.getByTestId('feed-row').elements()).toHaveLength(5);
		await expect
			.element(page.getByRole('link', { name: 'All matches' }))
			.toHaveAttribute('href', '/matches');
		await expect.element(page.getByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
		await expect.element(page.getByTestId('feed-shown')).not.toBeInTheDocument();
	});

	it('leaves the line under its rows to the section that follows', async () => {
		const feed = new PlayerMatchFeed(async (_code, offset) => page26(offset));
		await feed.load(OREN);
		const props = { feed, player: OREN, name: 'Oren Quill', cap: 5 };
		const screen = await render(PlayerMatches, { ...props, followed: false });
		const list = page.getByRole('list', { name: 'Matches of Oren Quill' });
		await expect.element(list).toHaveStyle({ borderBottomWidth: '1px' });
		await screen.rerender({ ...props, followed: true });
		await expect.element(list).toHaveStyle({ borderBottomWidth: '0px' });
	});

	describe('Pilot rating label', () => {
		const badge = () => page.getByRole('button', { name: 'Pilot rating, what this means' });
		const withChange = (index: number, demonstration: boolean): Match =>
			sampleMatch({
				code: buildCode('match', `FEED${String(index).padStart(7, '0')}`) as MatchCode,
				status: 'confirmed',
				viewerSide: 'a',
				ratingChange: { delta: 0.04, provisional: false, demonstration }
			});

		async function own(items: Match[]) {
			const feed = new PlayerMatchFeed(async () => ({ items, count: items.length }));
			await feed.load(OREN);
			await render(PlayerMatches, {
				feed,
				player: OREN,
				name: 'Oren Quill',
				cap: 5,
				allHref: '/matches',
				linkRows: true
			});
			await expect.element(page.getByTestId('feed-row').first()).toBeVisible();
		}

		it('shows one badge on the own list when a row shows a demonstration change', async () => {
			await own([withChange(1, true), withChange(2, true)]);
			await expect.element(page.getByTestId('feed-rating').first()).toBeVisible();
			expect(badge().elements()).toHaveLength(1);
		});

		for (const width of [320, 375]) {
			it(`keeps the title, badge and All matches apart at ${width}px`, async () => {
				await page.viewport(width, 700);
				onTestFinished(() => page.viewport(1280, 800));
				await own([withChange(1, true)]);
				await expect.element(badge()).toBeVisible();
				const rect = (el: Element) => el.getBoundingClientRect();
				const title = rect(page.getByRole('heading', { level: 2 }).element());
				const mark = rect(badge().element());
				const all = rect(page.getByRole('link', { name: 'All matches' }).element());
				for (const box of [title, mark, all]) {
					expect(box.left).toBeGreaterThanOrEqual(0);
					expect(box.right).toBeLessThanOrEqual(width);
				}
				const apart = (a: DOMRect, b: DOMRect) =>
					a.right <= b.left + 1 ||
					b.right <= a.left + 1 ||
					a.bottom <= b.top + 1 ||
					b.bottom <= a.top + 1;
				expect(apart(title, mark)).toBe(true);
				expect(apart(title, all)).toBe(true);
				expect(apart(mark, all)).toBe(true);
			});
		}

		it('shows none when no row shows a change', async () => {
			await own([match(1), match(2)]);
			expect(page.getByTestId('feed-rating').elements()).toHaveLength(0);
			expect(badge().elements()).toHaveLength(0);
		});

		it('shows none when the backend says the change is not a demonstration', async () => {
			await own([withChange(1, false)]);
			await expect.element(page.getByTestId('feed-rating')).toBeVisible();
			expect(badge().elements()).toHaveLength(0);
		});

		describe("on another player's profile", () => {
			// What a viewer who did not play in it gets.
			const theirs = (index: number, ratingChange?: Match['ratingChange']): Match => ({
				...match(index),
				...(ratingChange === undefined ? {} : { ratingChange })
			});
			const change = (demonstration: boolean) => ({
				delta: 0.04,
				provisional: false,
				demonstration
			});

			it('shows one badge after the title, for the rows that have a change', async () => {
				await show(async () => ({
					items: [theirs(1, change(true)), theirs(2, change(true)), theirs(3, null)],
					count: 3
				}));
				await expect.element(badge()).toBeVisible();
				expect(badge().elements()).toHaveLength(1);
				expect(page.getByTestId('feed-rating').elements()).toHaveLength(3);
			});

			it.each([
				['a null change', null, 1],
				['a change that was not sent', undefined, 0],
				['a change that is no demonstration', change(false), 1]
			])('shows none for %s', async (_what, ratingChange, lines) => {
				await show(async () => ({ items: [theirs(1, ratingChange)], count: 1 }));
				await expect.element(page.getByTestId('feed-row')).toBeVisible();
				expect(page.getByTestId('feed-rating').elements()).toHaveLength(lines);
				expect(badge().elements()).toHaveLength(0);
			});

			it('comes with a change that only Show more brings', async () => {
				await show(async (_code, offset) =>
					offset === 0
						? { items: range(0, 20), count: 21 }
						: { items: [theirs(20, change(true))], count: 21 }
				);
				await expect.element(page.getByTestId('feed-row').first()).toBeVisible();
				expect(badge().elements()).toHaveLength(0);
				await page.getByRole('button', { name: 'Show more' }).click();
				await expect.element(page.getByTestId('feed-rating')).toHaveTextContent('Rating +0.04');
				expect(badge().elements()).toHaveLength(1);
			});

			it('keeps the title, badge and count apart at 320px', async () => {
				await page.viewport(320, 700);
				onTestFinished(() => page.viewport(1280, 800));
				await show(async () => ({ items: [theirs(1, change(true))], count: 1234 }));
				await expect.element(badge()).toBeVisible();
				const boxes = [
					page.getByRole('heading', { level: 2 }),
					badge(),
					page.getByTestId('feed-count')
				].map((one) => one.element().getBoundingClientRect());
				for (const [index, a] of boxes.entries()) {
					expect(a.left).toBeGreaterThanOrEqual(0);
					expect(a.right).toBeLessThanOrEqual(320);
					for (const b of boxes.slice(index + 1)) {
						const apart =
							a.right <= b.left + 1 ||
							b.right <= a.left + 1 ||
							a.bottom <= b.top + 1 ||
							b.bottom <= a.top + 1;
						expect(apart).toBe(true);
					}
				}
			});
		});
	});

	it('with a cap leaves All matches out when there is no match', async () => {
		const feed = new PlayerMatchFeed(async () => ({ items: [], count: 0 }));
		await feed.load(OREN);
		await render(PlayerMatches, {
			feed,
			player: OREN,
			name: 'Oren Quill',
			cap: 5,
			allHref: '/matches'
		});
		await expect.element(page.getByText('No matches yet.')).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'All matches' })).not.toBeInTheDocument();
	});

	it('opens each match page from its row only with linkRows', async () => {
		const feed = new PlayerMatchFeed(async (_code, offset) => page26(offset));
		await feed.load(OREN);
		const plain = await render(PlayerMatches, { feed, player: OREN, name: 'Oren Quill' });
		await expect.element(page.getByTestId('feed-row').first()).toBeVisible();
		expect(page.getByRole('link').elements()).toHaveLength(0);
		await plain.unmount();
		await render(PlayerMatches, {
			feed,
			player: OREN,
			name: 'Oren Quill',
			cap: 5,
			linkRows: true
		});
		const links = page.getByTestId('feed-row');
		expect(links.elements()).toHaveLength(5);
		for (const row of links.elements()) expect(row.tagName).toBe('A');
		await expect.element(links.first()).toHaveAttribute('href', `/matches/${feed.items[0].code}`);
	});

	it('adds the next page with Show more by keyboard, then focuses the first new row', async () => {
		const { feed } = await show(async (_code, offset) => page26(offset));
		const more = page.getByRole('button', { name: 'Show more' });
		(more.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByTestId('feed-row').nth(25)).toBeVisible();
		expect(document.activeElement?.id).toBe(feedRowId(feed.items[20].code));
		await expect.element(more).not.toBeInTheDocument();
		await expect.element(page.getByTestId('feed-shown')).not.toBeInTheDocument();
	});

	it('shows no Show more when every match fits on the first page', async () => {
		await show(async () => ({ items: range(0, 3), count: 3 }));
		expect(page.getByTestId('feed-row').elements()).toHaveLength(3);
		await expect.element(page.getByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
	});

	it('says "No matches yet." for a player with none', async () => {
		await show(async () => ({ items: [], count: 0 }));
		await expect.element(page.getByText('No matches yet.')).toBeVisible();
		await expect.element(page.getByTestId('feed-count')).not.toBeInTheDocument();
	});

	it('leaves the section out on a 404, and never says the matches are private', async () => {
		const { screen } = await show(async () => null);
		await expect.element(page.getByTestId('player-matches')).not.toBeInTheDocument();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('shows a failure with Try again, which by keyboard loads and focuses the section', async () => {
		let fail = true;
		await show(async (_code, offset) => {
			if (fail) throw failure();
			return page26(offset);
		});
		await expect.element(page.getByText("These matches didn't load.")).toBeVisible();
		expect(document.body.textContent).not.toMatch(/your matches/i);
		fail = false;
		(page.getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByTestId('feed-row').first()).toBeVisible();
		await expect.element(page.getByTestId('player-matches')).toHaveFocus();
	});

	it('moves focus to the page title when Try again ends in a 404', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		title.textContent = 'Oren Quill';
		document.body.prepend(title);
		onTestFinished(() => title.remove());
		let fail = true;
		await show(async () => {
			if (fail) throw failure();
			return null;
		});
		fail = false;
		(page.getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByTestId('player-matches')).not.toBeInTheDocument();
		expect(document.activeElement).toBe(title);
	});

	it('moves no focus when the retry was dropped because the page went away', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		document.body.prepend(title);
		onTestFinished(() => title.remove());
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		let fail = true;
		const { feed } = await show(async (_code, offset) => {
			if (fail) throw failure();
			await held;
			return page26(offset);
		});
		fail = false;
		const button = page.getByRole('button', { name: 'Try again' }).element() as HTMLElement;
		button.focus();
		await userEvent.keyboard('{Enter}');
		feed.cancel();
		release();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(document.activeElement).not.toBe(title);
		expect(document.activeElement).not.toBe(page.getByTestId('player-matches').element());
	});

	it('keeps the rows and Show more when the next page fails, and says so', async () => {
		let fail = true;
		await show(async (_code, offset) => {
			if (offset > 0 && fail) throw failure('network');
			return page26(offset);
		});
		const more = page.getByRole('button', { name: 'Show more' });
		await more.click();
		await expect.element(page.getByText("You're offline.")).toBeVisible();
		await expect.element(page.getByText(/More matches need a connection/)).toBeVisible();
		expect(page.getByTestId('feed-row').elements()).toHaveLength(20);
		fail = false;
		await more.click();
		await expect.element(page.getByTestId('feed-row').nth(25)).toBeVisible();
		await expect.element(page.getByText("You're offline.")).not.toBeInTheDocument();
	});

	it.each([
		['unauthenticated', "You're not signed in.", 'Sign in to see more matches.'],
		['not_found', "More matches didn't load.", "These matches can't be shown now."]
	] as const)('says what to do when Show more fails as %s', async (kind, title, line) => {
		await show(async (_code, offset) => {
			if (offset > 0) {
				if (kind === 'not_found') return null;
				throw failure(kind);
			}
			return page26(offset);
		});
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(page.getByText(title)).toBeVisible();
		const alert = page.getByRole('alert').element();
		expect(alert.textContent?.replace(/\s+/g, ' ')).toContain(line);
		expect(document.body.textContent).not.toMatch(/on our side|private/i);
	});

	it('keeps focus in the section when Show more finds the list got shorter', async () => {
		await show(async (_code, offset) =>
			offset === 0 ? { items: range(0, 20), count: 21 } : { items: [], count: 20 }
		);
		(page.getByRole('button', { name: 'Show more' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
		await expect.element(page.getByTestId('player-matches')).toHaveFocus();
	});

	it.each([
		['throttled', 'Too many requests in a short time.'],
		['server', 'Something went wrong on our side.']
	] as const)('says why Show more failed as %s', async (kind, line) => {
		await show(async (_code, offset) => {
			if (offset > 0) throw failure(kind);
			return page26(offset);
		});
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(page.getByText("More matches didn't load.")).toBeVisible();
		await expect.element(page.getByText(line, { exact: false })).toBeVisible();
	});

	it('shows the loading state in the section while Try again loads', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		let fail = true;
		await show(async (_code, offset) => {
			if (fail) throw failure();
			await held;
			return page26(offset);
		});
		fail = false;
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect
			.element(page.getByTestId('player-matches').getByText('Loading matches…'))
			.toBeInTheDocument();
		release();
		await expect.element(page.getByTestId('feed-row').first()).toBeVisible();
	});

	it('marks Show more busy while the next page loads', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		await show(async (_code, offset) => {
			if (offset > 0) await held;
			return page26(offset);
		});
		const more = page.getByRole('button', { name: 'Show more' });
		await more.click();
		await expect.element(more).toHaveAttribute('aria-busy', 'true');
		await expect.element(more).toHaveAttribute('aria-disabled', 'true');
		release();
		await expect.element(page.getByTestId('feed-row').nth(25)).toBeVisible();
	});

	it('fits a 320px column without scrolling sideways', async () => {
		await page.viewport(320, 800);
		const { screen } = await show(async (_code, offset) => page26(offset));
		await expect.element(page.getByRole('button', { name: 'Show more' })).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});
