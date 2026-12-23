/**
 * A player's page in Simple view (frontend#762): the name, the place, the current ratings as
 * Simple Home shows them, then the way to compare and Find another player. A made-up player.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { forgetPlayerName, hintPlayerName, playerNameHint } from '#lib/features/players/index.js';
import { BOTH, CODE, openPlayer, owner, rating } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(() => {
	vi.restoreAllMocks();
});

const filled = () =>
	[...document.querySelectorAll('a, button')]
		.filter((el) => el.classList.contains('bg-secondary'))
		.map((el) => el.textContent?.trim());

/** The page's text in order, its spaces made single. */
const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

describe('a player page in Simple view', () => {
	it('shows the name as the title, the place, then Doubles before Singles', async () => {
		const { fetchProfile, fetchRatings } = await openPlayer();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Tamsin Vale', exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('Plinthaven, Ostrevain', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Singles rating', { exact: true })).toBeVisible();
		const all = text();
		expect(all.indexOf('Doubles rating')).toBeLessThan(all.indexOf('Singles rating'));
		expect(all).toContain('Doubles rating 3.51');
		expect(all).toContain('Singles rating 3.20');
		await expect.element(page.getByRole('img', { name: 'Reliability: Building' })).toBeVisible();
		await expect.element(page.getByRole('img', { name: 'Reliability: New' })).toBeVisible();
		await expect.element(page.getByText('More matches, still settling.')).toBeVisible();
		await expect.element(page.getByText('Only a few matches so far.')).toBeVisible();
		expect(fetchProfile).toHaveBeenCalledTimes(1);
		expect(fetchRatings).toHaveBeenCalledTimes(1);
		await vi.waitFor(() => expect(document.title).toBe('Tamsin Vale · OPEN Pickleball'));
	});

	it('shows one Demonstration notice over the ratings', async () => {
		await openPlayer();
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it('shows no Demonstration notice when the backend says the ratings are not one', async () => {
		await openPlayer({
			ratings: { demonstration: false, ratings: [rating('doubles', 3.51, 'building', false)] }
		});
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
	});

	it('shows Doubles alone when the player has no Singles rating', async () => {
		await openPlayer({ ratings: { demonstration: true, ratings: [BOTH.ratings[1]] } });
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(page.getByText(/Singles/).elements()).toHaveLength(0);
	});

	it('ends with the way to compare, the standard view and a filled Find another player', async () => {
		await openPlayer();
		await expect
			.element(page.getByText('To compare your record with Tamsin Vale, use the standard view.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Use the standard view', exact: true }))
			.toBeVisible();
		const find = page.getByRole('link', { name: 'Find another player', exact: true });
		await expect.element(find).toHaveAttribute('href', '/players');
		expect(filled()).toEqual(['Find another player']);
	});

	it('starts at the title', async () => {
		await openPlayer();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' }))
			.toHaveFocus();
	});
});

describe('your own player page in Simple view', () => {
	it('says it is your profile as other players see it, with no way to compare', async () => {
		await openPlayer({}, owner('ready', true));
		await expect
			.element(page.getByText('This is your profile as other players see it.', { exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(page.getByText(/To compare your record/).elements()).toHaveLength(0);
	});

	it('reads nothing until it knows whose page it is', async () => {
		const { fetchProfile, fetchRatings } = await openPlayer({}, owner('loading'));
		await expect.element(page.getByRole('status')).toHaveTextContent('Loading this player…');
		expect(fetchProfile).not.toHaveBeenCalled();
		expect(fetchRatings).not.toHaveBeenCalled();
	});
});

describe('the title of a player page in Simple view', () => {
	afterEach(() => forgetPlayerName(CODE));

	it('has the name a list had while the page loads (frontend#869)', async () => {
		hintPlayerName(CODE, 'Tamsin Vale');
		openPlayer({}, owner('loading'));
		await expect.poll(() => document.title).toBe('Tamsin Vale · OPEN Pickleball');
	});

	it('drops that name on a 404', async () => {
		hintPlayerName(CODE, 'Tamsin Vale');
		openPlayer({ profile: null, ratings: null });
		await expect.poll(() => document.title).toBe("We couldn't find this page · OPEN Pickleball");
		expect(playerNameHint(CODE)).toBeNull();
	});
});
