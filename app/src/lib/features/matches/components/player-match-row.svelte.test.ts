import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match, Player, PlayerCode } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import {
	BEA,
	KIT,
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

async function renderRow(match: Match, player: PlayerCode | null) {
	const screen = await render(PlayerMatchRow, { match, player });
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
		expect(text('feed-points')).toBe('−9 points');
		expect(text('feed-players')).toBe('With Kit Ashdown vs Tamsin Vale & Oren Quill');
	});

	it('shows a win for a profile player the viewer did not play with or against', async () => {
		await renderRow({ ...CONFIRMED, viewerSide: null }, OREN);
		expect(text('feed-result')).toBe('Won');
		expect(text('feed-score')).toBe('11-7, 9-11, 11-4');
		expect(text('feed-points')).toBe('+9 points');
		expect(text('feed-players')).toBe('With Tamsin Vale vs Bea Marlowe & Kit Ashdown');
	});

	it('names the format and the date played, with the year', async () => {
		await renderRow(CONFIRMED, OREN);
		const time = page.getByTestId('feed-row').element().querySelector('time');
		expect(time?.getAttribute('datetime')).toBe('2026-11-14');
		expect(time?.textContent).toBe('14 Nov 2026');
		await expect.element(page.getByText('Doubles')).toBeVisible();
	});

	it("links each partner and opponent to their profile, but not the profile's player", async () => {
		await renderRow(CONFIRMED, TAMSIN);
		const links = page.getByRole('link').elements() as HTMLAnchorElement[];
		expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
			['Oren Quill', `/players/${OREN}`],
			['Bea Marlowe', `/players/${BEA}`],
			['Kit Ashdown', `/players/${KIT}`]
		]);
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
		expect(text('feed-points')).toBe('+6 points');
	});

	it('names the club, else the event, else nothing', async () => {
		const club = { code: 'C-TEST-0001', name: 'Larkspur Courts' };
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		const first = await renderRow({ ...CONFIRMED, club, event }, OREN);
		expect(text('feed-facility')).toBe('Larkspur Courts');
		await first.unmount();
		const second = await renderRow({ ...CONFIRMED, event }, OREN);
		expect(text('feed-facility')).toBe('Autumn Ladder');
		await second.unmount();
		await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('feed-facility')).not.toBeInTheDocument();
	});

	it('tags a match that is not confirmed, and none that is', async () => {
		const first = await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('match-tags')).not.toBeInTheDocument();
		await first.unmount();
		await renderRow(sampleMatch({ status: 'disputed' }), OREN);
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent('Disputed');
	});

	it('lists both teams with no result or points when the player is in neither', async () => {
		await renderRow(
			sampleMatch({ status: 'confirmed', teamA: team('a', bea), teamB: team('b', kit, oren) }),
			TAMSIN
		);
		expect(text('feed-players')).toBe('Bea Marlowe vs Kit Ashdown & Oren Quill');
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
		await expect.element(page.getByTestId('feed-points')).not.toBeInTheDocument();
	});

	it('is not a link to the match page', async () => {
		await renderRow(CONFIRMED, OREN);
		const hrefs = (page.getByRole('link').elements() as HTMLAnchorElement[]).map((a) =>
			a.getAttribute('href')
		);
		expect(hrefs.some((href) => href?.startsWith('/matches/'))).toBe(false);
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
			club: { code: 'C-TEST-0001', name: 'X'.repeat(120) }
		});
		const screen = await renderRow(wide, TAMSIN);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});
