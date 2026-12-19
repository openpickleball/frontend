import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode, type MatchPage } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { matchCache } from '../cache.svelte.js';
import { KIT, voidedMatch } from '../testing.js';
import MatchListSection from './match-list-section.svelte';

// The line under the title speaks of "these matches", so it needs matches to speak of. The
// player's section on Matches and the member's in the organizer area are all this one.
const TEXT = 'These matches stay voided.';
const failure = () =>
	new AppError({ kind: 'server', status: 500, code: 'server_error', message: 'x', fields: {} });
const disputedVoid = (last = 'F') =>
	voidedMatch(
		{ open: true, endsOn: '2027-01-11', canDisputeUntil: null },
		{ code: buildCode('match', `7QK2H9WD3N${last}`) as MatchCode }
	);

const fetch = vi.fn<(offset: number) => Promise<MatchPage>>();
beforeEach(() => {
	fetch.mockReset();
	matchCache.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => session.reset());

const open = () =>
	render(MatchListSection, {
		you: KIT,
		title: 'Disputed voids',
		text: TEXT,
		loading: 'Loading disputed voids…',
		pages: 'Disputed void pages',
		fetch
	});
const section = page.getByRole('region', { name: 'Disputed voids' });
const intro = section.getByText(TEXT);
const row = section.getByRole('list').getByRole('link').first();

describe('the line under the title', () => {
	it('is there with the matches it speaks of', async () => {
		fetch.mockResolvedValue({ items: [disputedVoid()], count: 1 });
		await open();
		await expect.element(row).toBeVisible();
		await expect.element(intro).toBeVisible();
	});

	it('is not there when the list did not load, until a retry finds matches', async () => {
		const retry = Promise.withResolvers<MatchPage>();
		fetch.mockRejectedValueOnce(failure()).mockReturnValueOnce(retry.promise);
		await open();
		await expect.element(section.getByRole('alert')).toBeVisible();
		await expect.element(intro).not.toBeInTheDocument();

		await section.getByRole('button', { name: 'Try again' }).click();
		await expect.element(section.getByText('Loading disputed voids…')).toBeVisible();
		await expect.element(intro).not.toBeInTheDocument();

		retry.resolve({ items: [disputedVoid()], count: 1 });
		await expect.element(row).toBeVisible();
		await expect.element(intro).toBeVisible();
	});

	it('goes when a later page does not load', async () => {
		fetch
			.mockResolvedValueOnce({ items: [disputedVoid()], count: 21 })
			.mockRejectedValueOnce(failure());
		await open();
		await expect.element(intro).toBeVisible();
		await section.getByRole('button', { name: 'Older' }).click();
		await expect.element(section.getByRole('alert')).toBeVisible();
		await expect.element(intro).not.toBeInTheDocument();
	});
});
