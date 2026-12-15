import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match, Player, PlayerCode } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import {
	BEA,
	OREN,
	TAMSIN,
	bea,
	games,
	kit,
	oren,
	privatePlayer,
	sampleMatch,
	tamsin,
	team
} from '../testing.js';
import PlayerMatchRow from './player-match-row.svelte';

// Made-up players. The sample match: Tamsin and Oren beat Bea and Kit 11-7, 9-11, 11-4.
const CONFIRMED = sampleMatch({ status: 'confirmed' });

async function renderRow(
	match: Match,
	player: PlayerCode | null,
	props: { href?: string; ratingChange?: boolean } = {}
) {
	const screen = await render(PlayerMatchRow, { match, player, ...props });
	await expect.element(page.getByTestId('feed-row')).toBeVisible();
	return screen;
}

// The text as a browser draws it: runs of white space read as one space.
const text = (testId: string) =>
	page.getByTestId(testId).element().textContent?.replace(/\s+/g, ' ').trim();

describe('PlayerMatchRow', () => {
	it("reads the match from the profile player's side, not the viewer's", async () => {
		// Tamsin is signed in and on team A. The profile is Bea's, on team B.
		await renderRow({ ...CONFIRMED, viewerSide: 'a' }, BEA);
		expect(text('feed-result')).toBe('Lost');
		expect(text('feed-score')).toBe('7-11, 11-9, 4-11');
		expect(text('feed-players')).toBe('With Kit Ashdown vs Tamsin Vale & Oren Quill');
	});

	it('shows a win for a profile player the viewer did not play with or against', async () => {
		await renderRow({ ...CONFIRMED, viewerSide: null }, OREN);
		expect(text('feed-result')).toBe('Won');
		expect(text('feed-score')).toBe('11-7, 9-11, 11-4');
		expect(text('feed-players')).toBe('With Tamsin Vale vs Bea Marlowe & Kit Ashdown');
	});

	it('leads with the players, then the format and short date, and drops the points', async () => {
		await renderRow(CONFIRMED, OREN);
		expect(text('feed-players')).toBe('With Tamsin Vale vs Bea Marlowe & Kit Ashdown');
		await expect.element(page.getByText('Doubles · Sat 14 Nov', { exact: true })).toBeVisible();
		expect(page.getByTestId('feed-row').element().textContent).not.toMatch(/points?\b/);
	});

	it('shows the partner and opponents as plain text, with no link on a public profile', async () => {
		await renderRow(CONFIRMED, TAMSIN);
		expect(page.getByRole('link').elements()).toHaveLength(0);
		expect(text('feed-players')).toBe('With Oren Quill vs Bea Marlowe & Kit Ashdown');
		expect(page.getByTestId('feed-row').element().tagName).toBe('ARTICLE');
	});

	it('reads "Vs" in singles, and leaves a private player as plain text', async () => {
		const singles = sampleMatch({
			status: 'confirmed',
			format: 'singles',
			bestOf: 1,
			teamA: team('a', tamsin),
			teamB: team('b', privatePlayer),
			games: games([11, 5])
		});
		await renderRow(singles, TAMSIN);
		expect(text('feed-players')).toBe('Vs Private player');
		expect(page.getByRole('link').elements()).toHaveLength(0);
		expect(text('feed-result')).toBe('Won');
	});

	it('names the event with a map pin, and nothing without one', async () => {
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		const club = { code: 'C-TEST-0001', name: 'Larkspur Courts' };
		const first = await renderRow({ ...CONFIRMED, club, event }, OREN);
		expect(text('feed-event')).toBe('Autumn Ladder');
		expect(page.getByTestId('feed-event').element().querySelector('svg')).not.toBeNull();
		await first.unmount();
		await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('feed-event')).not.toBeInTheDocument();
	});

	it("shows the rating change as sent on the player's own matches only", async () => {
		const gain = {
			...CONFIRMED,
			ratingChange: { delta: 0.04, provisional: false, demonstration: true }
		};
		const first = await renderRow(gain, TAMSIN, { ratingChange: true });
		expect(text('feed-rating')).toBe('Rating +0.04');
		await first.unmount();
		const second = await renderRow(
			{ ...CONFIRMED, ratingChange: { delta: -0.03, provisional: false, demonstration: true } },
			TAMSIN,
			{ ratingChange: true }
		);
		expect(text('feed-rating')).toBe('Rating \u22120.03');
		await second.unmount();
		// Someone else's profile never shows it, even when the match carries one.
		const third = await renderRow(gain, TAMSIN);
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
		await third.unmount();
		// Not counted: null, or never sent.
		const fourth = await renderRow({ ...CONFIRMED, ratingChange: null }, TAMSIN, {
			ratingChange: true
		});
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
		await fourth.unmount();
		await renderRow(CONFIRMED, TAMSIN, { ratingChange: true });
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
	});

	it('shows the event and the rating change together', async () => {
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		await renderRow(
			{
				...CONFIRMED,
				event,
				ratingChange: { delta: 0.04, provisional: false, demonstration: true }
			},
			TAMSIN,
			{ ratingChange: true }
		);
		expect(text('feed-event')).toBe('Autumn Ladder');
		expect(text('feed-rating')).toBe('Rating +0.04');
	});

	it('tags a match that is not confirmed, and none that is', async () => {
		const first = await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('match-tags')).not.toBeInTheDocument();
		await first.unmount();
		await renderRow(sampleMatch({ status: 'disputed' }), OREN);
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent('Disputed');
	});

	it('lists both teams with no result when the player is in neither', async () => {
		await renderRow(
			sampleMatch({ status: 'confirmed', teamA: team('a', bea), teamB: team('b', kit, oren) }),
			TAMSIN
		);
		expect(text('feed-players')).toBe('Bea Marlowe vs Kit Ashdown & Oren Quill');
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
	});

	it('is not a link to the match page without an href', async () => {
		await renderRow(CONFIRMED, OREN);
		const hrefs = (page.getByRole('link').elements() as HTMLAnchorElement[]).map((a) =>
			a.getAttribute('href')
		);
		expect(hrefs.some((href) => href?.startsWith('/matches/'))).toBe(false);
	});

	it('makes the whole row the link to the match page with an href, names still plain', async () => {
		const href = `/matches/${CONFIRMED.code}`;
		await renderRow(CONFIRMED, TAMSIN, { href });
		const links = page.getByRole('link').elements() as HTMLAnchorElement[];
		expect(links).toHaveLength(1);
		const row = page.getByTestId('feed-row');
		expect(row.element()).toBe(links[0]);
		await expect.element(row).toHaveAttribute('href', href);
		const inside = links[0].textContent?.replace(/\s+/g, ' ');
		for (const part of [
			'Oren Quill',
			'Bea Marlowe',
			'Kit Ashdown',
			'Doubles · Sat 14 Nov',
			'Won'
		]) {
			expect(inside).toContain(part);
		}
		expect(text('feed-players')).toBe('With Oren Quill vs Bea Marlowe & Kit Ashdown');
	});

	it('fits long names and five games in a 320px column', async () => {
		await page.viewport(320, 800);
		const long = (one: Player) => ({ ...one, displayName: `${one.displayName}${'W'.repeat(80)}` });
		const wide = sampleMatch({
			status: 'confirmed',
			bestOf: 5,
			teamA: team('a', tamsin, long(oren)),
			teamB: team('b', long(bea), long(kit)),
			games: games([11, 9], [9, 11], [12, 10], [10, 12], [13, 11]),
			event: { code: 'E-TEST-0001', name: 'X'.repeat(120), organizer: 'O-TEST-0001' },
			ratingChange: { delta: -0.03, provisional: false, demonstration: true }
		});
		const screen = await renderRow(wide, TAMSIN, { ratingChange: true });
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});

describe('PlayerMatchRow on a match an app sent', () => {
	const sent = (name: string): Match => ({ ...CONFIRMED, sentByApp: { name } });

	it('says which app sent it, with no map pin', async () => {
		await renderRow(sent('Marigold Match Desk'), OREN);
		expect(text('feed-app')).toBe('Sent by Marigold Match Desk');
		expect(page.getByTestId('feed-app').element().querySelector('svg')).toBeNull();
		await expect.element(page.getByTestId('feed-event')).not.toBeInTheDocument();
	});

	it('says Sent by an app when the name is empty or blank', async () => {
		for (const name of ['', '   ']) {
			const screen = await renderRow(sent(name), OREN);
			expect(text('feed-app')).toBe('Sent by an app');
			await screen.unmount();
		}
	});

	it("names no app on the organizer's own list", async () => {
		await render(PlayerMatchRow, { match: sent('Marigold'), player: null, organizer: true });
		await expect.element(page.getByTestId('feed-row')).toBeVisible();
		await expect.element(page.getByTestId('feed-app')).not.toBeInTheDocument();
	});

	for (const [label, name] of [
		['many words', 'Northfenwickshire and Oxley Meadows Match Desk '.repeat(8).trim()],
		['one long word', 'Northfenwickshireandoxleymeadows'.repeat(10)]
	] as const) {
		for (const props of [{}, { href: '/matches/x', ratingChange: true }]) {
			it(`cuts a name of ${label} short on one line, ${props.href ? 'in a link' : 'on a profile'}`, async () => {
				await page.viewport(320, 740);
				const ratingChange = { delta: 0.04, provisional: false, demonstration: true };
				// The page's own width with a short name. The row's hover area reaches past its edge.
				const short = await renderRow({ ...sent('Marigold'), ratingChange }, OREN, props);
				const width = document.documentElement.scrollWidth;
				await short.unmount();
				await renderRow({ ...sent(name), ratingChange }, OREN, props);
				const line = page.getByTestId('feed-app').element() as HTMLElement;
				expect(line.scrollWidth).toBeGreaterThan(line.clientWidth);
				expect(line.getBoundingClientRect().height).toBeLessThan(30);
				expect(document.documentElement.scrollWidth).toBe(width);
				if (props.href) {
					// The rating change stays whole next to it.
					const rating = page.getByTestId('feed-rating').element().getBoundingClientRect();
					expect(rating.right).toBeLessThanOrEqual(320);
					expect(text('feed-rating')).toBe('Rating +0.04');
				}
			});
		}
	}
});
