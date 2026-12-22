/**
 * A player page in Simple view (frontend#762) without what the backend did not send, and when a
 * read fails. A made-up player.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { agreements } from '#lib/features/auth/index.js';
import { BOTH, failure, openPlayer, owner, person, rating } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(() => {
	agreements.status = 'clear';
	vi.restoreAllMocks();
});

const title = () => page.getByRole('heading', { level: 1, name: 'Tamsin Vale', exact: true });

describe('a Simple player page without what was not sent', () => {
	it('has no place line when the place is hidden', async () => {
		await openPlayer({ profile: person({ city: null, region: null }) });
		await expect.element(title()).toBeVisible();
		expect(page.getByText(/Plinthaven|Ostrevain/).elements()).toHaveLength(0);
	});

	it('shows the region alone when only it was sent', async () => {
		await openPlayer({ profile: person({ city: null }) });
		await expect.element(page.getByText('Ostrevain', { exact: true })).toBeVisible();
	});

	it('says the ratings are not shown when the backend does not show them', async () => {
		await openPlayer({ ratings: null });
		await expect
			.element(page.getByText('Ratings for Tamsin Vale are not shown.', { exact: true }))
			.toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
	});

	it('says the player has no rating yet', async () => {
		await openPlayer({ ratings: { demonstration: true, ratings: [] } });
		await expect
			.element(
				page.getByText(
					"Tamsin Vale doesn't have a rating yet. Ratings come from matches that count.",
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
	});

	it('says there is no doubles rating when only Singles was sent', async () => {
		await openPlayer({
			ratings: { demonstration: true, ratings: [rating('singles', 3.2, 'new')] }
		});
		await expect
			.element(page.getByText('Tamsin Vale has no doubles rating yet.', { exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('Singles rating', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
	});
});

describe('a Simple player page when a read fails', () => {
	it('says the ratings did not load, and loads them again on Try again', async () => {
		const { fetchRatings } = await openPlayer({ ratings: new Error('made up') });
		const message =
			"We can't load these ratings right now. Something went wrong on our side. Wait a moment, then try again.";
		await expect.element(page.getByText(message, { exact: true })).toBeVisible();
		await expect.element(title()).toBeVisible();
		fetchRatings.mockResolvedValue(BOTH as never);
		await page.getByRole('button', { name: 'Try again', exact: true }).click();
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(page.getByText(message).elements()).toHaveLength(0);
	});

	it('shows the not found page for a player who is not there', async () => {
		await openPlayer({ profile: null });
		await expect
			.element(page.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toBeVisible();
		expect(page.getByRole('link', { name: /home/i }).elements()).toHaveLength(0);
	});

	it('says the player did not load, with a filled Try again that loads again', async () => {
		const { fetchProfile } = await openPlayer({ profile: failure() });
		await expect
			.element(
				page.getByText(
					"This player didn't load. Something went wrong on our side. Wait a moment, then try again."
				)
			)
			.toBeVisible();
		const again = page.getByRole('button', { name: 'Try again', exact: true });
		await expect.element(again).toHaveClass(/bg-secondary/);
		fetchProfile.mockResolvedValue(person() as never);
		await again.click();
		await expect.element(title()).toBeVisible();
		await expect.element(title()).toHaveFocus();
	});

	it('asks to accept the updated terms when the hold refused the read', async () => {
		agreements.status = 'held';
		await openPlayer({ profile: failure('agreements_required', 403) });
		await expect
			.element(page.getByText(AGREEMENTS_REQUIRED_MESSAGE, { exact: true }))
			.toBeVisible();
	});

	it('says the player did not load when it is not known whose page it is', async () => {
		const who = owner('failed');
		const { fetchProfile } = await openPlayer({}, who);
		await expect
			.element(
				page.getByText(
					"This player didn't load. Something went wrong on our side. Wait a moment, then try again."
				)
			)
			.toBeVisible();
		expect(fetchProfile).not.toHaveBeenCalled();
		await page.getByRole('button', { name: 'Try again', exact: true }).click();
		expect(who.retry).toHaveBeenCalledTimes(1);
	});
});
