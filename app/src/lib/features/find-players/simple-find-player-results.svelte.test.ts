/**
 * Find a player in Simple view (frontend#762): the results. One large link per player, in the
 * backend's order, with only what the backend sent. Made-up players and codes only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { myCode } from '#lib/features/players/index.js';
import type { HitRating, PlayerHit } from './search.js';
import { KIT, ROSA, openSearch } from './testing/simple-find.js';

afterEach(() => {
	myCode.reset();
	vi.restoreAllMocks();
});

const doubles = (value: number, demonstration = true): HitRating => ({
	format: 'doubles',
	value,
	reliabilityLevel: 'building',
	demonstration
});
const singles = (value: number): HitRating => ({
	format: 'singles',
	value,
	reliabilityLevel: 'new',
	demonstration: true
});

/** What a result says, with its spaces made single. */
const text = (link: { element: () => Element }) =>
	(link.element().textContent ?? '').replace(/\s+/g, ' ').trim();

async function searchFor(items: PlayerHit[], text = 'kit') {
	const opened = await openSearch({ ok: true, items });
	await opened.box.fill(text);
	await opened.press();
	await expect.element(page.getByRole('heading', { level: 2 })).toBeVisible();
	return opened;
}

describe('the results of a Simple search', () => {
	it('lists each player as a link to their page, in the order the backend sent', async () => {
		await searchFor([
			{ code: ROSA, name: 'Rosa Quill' },
			{ code: KIT, name: 'Kit Arbel' }
		]);
		await expect
			.element(page.getByRole('heading', { level: 2, name: '2 players found' }))
			.toBeVisible();
		const links = [...document.querySelectorAll('main a, a')].filter((a) =>
			a.getAttribute('href')?.startsWith('/players/')
		);
		expect(links.map((a) => a.getAttribute('href'))).toEqual([
			`/players/${ROSA}`,
			`/players/${KIT}`
		]);
		expect(links[0].textContent).toContain('Rosa Quill');
	});

	it('shows the place and the Doubles rating with its reliability', async () => {
		await searchFor([
			{
				code: KIT,
				name: 'Kit Arbel',
				city: 'Plinthaven',
				region: 'Ostrevain',
				ratings: [doubles(3.4), singles(3.05)]
			}
		]);
		const link = page.getByRole('link', { name: /Kit Arbel/ });
		expect(text(link)).toContain('Plinthaven, Ostrevain');
		expect(text(link)).toContain('Doubles 3.40');
		expect(text(link)).toContain('Building');
		// Only Doubles: Singles is on the player's page.
		expect(text(link)).not.toContain('Singles');
		expect(text(link)).not.toContain('3.05');
	});

	it('shows nothing in place of a hidden place or a missing rating', async () => {
		await searchFor([{ code: KIT, name: 'Kit Arbel', ratings: [singles(3.05)] }]);
		const link = page.getByRole('link', { name: /Kit Arbel/ });
		expect(text(link)).toBe('Kit Arbel');
	});

	it('shows the region alone when only it was sent', async () => {
		await searchFor([{ code: KIT, name: 'Kit Arbel', region: 'Ostrevain' }]);
		expect(text(page.getByRole('link', { name: /Kit Arbel/ }))).toBe('Kit Arbel Ostrevain');
	});

	it('shows one Demonstration notice for demonstration Doubles ratings', async () => {
		await searchFor([
			{ code: KIT, name: 'Kit Arbel', ratings: [doubles(3.4)] },
			{ code: ROSA, name: 'Rosa Quill', ratings: [doubles(3.1)] }
		]);
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it('shows no Demonstration notice when no Doubles rating shown is one', async () => {
		await searchFor([
			{ code: KIT, name: 'Kit Arbel', ratings: [singles(3.05)] },
			{ code: ROSA, name: 'Rosa Quill', ratings: [doubles(3.1, false)] }
		]);
		await expect.element(page.getByText('Demonstration', { exact: true })).not.toBeInTheDocument();
	});

	it('marks the signed-in player own result with You', async () => {
		myCode.status = 'ready';
		myCode.code = KIT;
		await searchFor([
			{ code: KIT, name: 'Kit Arbel' },
			{ code: ROSA, name: 'Rosa Quill' }
		]);
		await expect.element(page.getByRole('link', { name: 'Kit Arbel, You' })).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Rosa Quill', exact: true })).toBeVisible();
	});

	it('shows the name and place of a player found by code, with no rating', async () => {
		const opened = await openSearch(undefined, {
			found: { ok: true, items: [{ code: KIT, name: 'Kit Arbel', city: 'Plinthaven' }] }
		});
		await opened.box.fill(KIT);
		await opened.press();
		await expect
			.element(page.getByRole('heading', { level: 2, name: '1 player found' }))
			.toHaveFocus();
		const link = page.getByRole('link', { name: /Kit Arbel/ });
		await expect.element(link).toHaveAttribute('href', `/players/${KIT}`);
		expect(text(link)).toContain('Plinthaven');
		expect(text(link)).not.toContain('Doubles');
	});
});
