import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The route keeps this component when the address goes from one match to another, so what it says
// about one match must not show on the next. The services are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const confirmed = (code: MatchCode) =>
	viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed', code });
const FIRST = confirmed(buildCode('match', '7QK2H9WD3NF') as MatchCode);
const NEXT = confirmed(buildCode('match', 'FXD00000001') as MatchCode);
const NEXT_VOIDED: Match = { ...NEXT, status: 'voided', viewerState: 'voided' };

const conflict = new AppError({
	kind: 'conflict',
	status: 409,
	code: 'conflict',
	message: 'Conflict.',
	fields: {}
});

/** Both matches are cached, and a read finds each as it is here. */
function have(...matches: Match[]) {
	matchCache.rememberAll(matches);
	mocked.getMatch.mockImplementation(async (code) => matches.find((m) => m.code === code)!);
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
});

afterEach(() => {
	session.reset();
});

async function dispute() {
	await page.getByRole('button', { name: 'Dispute', exact: true }).click();
	await page.getByRole('button', { name: 'Dispute match' }).click();
	await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
}

const details = (match: Match) =>
	page.getByRole('region', { name: 'Details' }).getByText(match.code, { exact: true });

describe('MatchView going from one match to another', () => {
	for (const [label, answer] of [
		['a used dispute', () => mocked.disputeMatch.mockResolvedValue(FIRST)],
		['a failed dispute', () => mocked.disputeMatch.mockRejectedValue(new Error('network'))]
	] as const) {
		for (const next of [NEXT_VOIDED, NEXT]) {
			it(`leaves the reason of ${label} behind, on a ${next.status} match`, async () => {
				have(FIRST, next);
				answer();
				const screen = await render(MatchView, { code: FIRST.code });
				await dispute();
				await expect.element(page.getByRole('alert')).toBeVisible();

				await screen.rerender({ code: next.code });

				await expect.element(details(next)).toBeVisible();
				await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
			});
		}
	}

	for (const [label, settle] of [
		['is unchanged', (done: PromiseWithResolvers<Match>) => done.resolve(FIRST)],
		['fails', (done: PromiseWithResolvers<Match>) => done.reject(new Error('network'))],
		['is a 409', (done: PromiseWithResolvers<Match>) => done.reject(conflict)]
	] as const) {
		it(`keeps its reason and focus off the next match when a late answer ${label}`, async () => {
			have(FIRST, NEXT);
			const done = Promise.withResolvers<Match>();
			mocked.disputeMatch.mockReturnValue(done.promise);
			const screen = await render(MatchView, { code: FIRST.code });
			await dispute();

			await screen.rerender({ code: NEXT.code });
			await expect.element(details(NEXT)).toBeVisible();
			const back = page.getByRole('link', { name: 'Matches', exact: true });
			(back.element() as HTMLElement).focus();
			const button = page.getByRole('button', { name: 'Dispute', exact: true });
			await expect.element(button).toHaveAttribute('aria-disabled', 'true');
			const reads = mocked.getMatch.mock.calls.length;
			settle(done);

			// The button is ready again once the answer is dealt with.
			await expect.element(button).toHaveAttribute('aria-disabled', 'false');
			await new Promise((resolve) => setTimeout(resolve, 100));
			await expect.element(back).toHaveFocus();
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
			// A 409 rereads the match it is about, never the next one.
			expect(mocked.getMatch).toHaveBeenCalledTimes(reads);
		});
	}

	it('keeps the reason when the same match is read again', async () => {
		have(FIRST);
		mocked.getMatch.mockRejectedValueOnce(new Error('offline'));
		mocked.disputeMatch.mockRejectedValue(new Error('network'));
		await render(MatchView, { code: FIRST.code });
		await expect.element(page.getByText('Showing a saved copy.')).toBeVisible();
		await dispute();
		await expect.element(page.getByRole('alert')).toBeVisible();

		await page.getByRole('button', { name: 'Try again' }).click();

		await expect.element(page.getByText('Showing a saved copy.')).not.toBeInTheDocument();
		await expect.element(page.getByRole('alert')).toBeVisible();
	});
});
