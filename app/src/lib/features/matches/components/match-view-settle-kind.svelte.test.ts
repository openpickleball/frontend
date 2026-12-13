import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch, voidedMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The settle section is about the dispute the organizer's list gave. Settling changes the match in
// the cache before the page leaves, and that must not turn one kind of dispute into the other.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	resolveDispute: vi.fn(),
	resolveVoidDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const DISPUTED = sampleMatch({ status: 'disputed', event: EVENT });
const VOID = voidedMatch(
	{ open: true, endsOn: '2027-01-11', canDisputeUntil: null },
	{ viewerSide: null, event: EVENT }
);
const UPHELD = voidedMatch(
	{ outcome: 'upheld', canDisputeUntil: null },
	{ viewerSide: null, event: EVENT }
);

let watcher: MutationObserver | null = null;
/** Every text the page showed from now on that matches. */
function watch(pattern: RegExp): string[] {
	const seen: string[] = [];
	watcher = new MutationObserver(() => {
		const found = document.body.textContent?.match(pattern);
		if (found) seen.push(found[0]);
	});
	watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
	return seen;
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${KIT}` : null));
	session.apply({ status: 'signed_in', email: 'a@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.getMatch.mockRejectedValue(
		new AppError({ kind: 'not_found', status: 404, code: 'x', message: 'No.', fields: {} })
	);
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.findOrganizerVoidDispute.mockResolvedValue(null);
	// The page is still here while the organizer area opens.
	vi.mocked(goto).mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
	watcher?.disconnect();
	session.reset();
});

const section = page.getByRole('region', { name: 'Settle this dispute' });

async function settle(button: string, option: RegExp) {
	await section.getByRole('button', { name: button }).click();
	const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
	await dialog.getByRole('radio', { name: option }).click();
	await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
	await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
	await expect.poll(() => vi.mocked(goto).mock.calls.length).toBe(1);
	await expect.element(dialog).not.toBeInTheDocument();
}

/** What the services do: the answer goes in the cache. */
const answer = (match: Match) => async () => {
	matchCache.remember(match);
	return match;
};

describe('the settle section while a settled match leaves the page', () => {
	it('never offers to keep or restore a match that its dispute just voided', async () => {
		mocked.findOrganizerDispute.mockResolvedValue(DISPUTED);
		mocked.resolveDispute.mockImplementation(answer({ ...DISPUTED, status: 'voided' }));
		await render(MatchView, { code: DISPUTED.code });
		await expect.element(section).toBeVisible();
		const seen = watch(/Keep or restore|Keep the void|disputed the void|Record the right result/);

		await settle('Confirm or void', /Void the match/);

		await expect.element(section.getByRole('button', { name: 'Confirm or void' })).toBeVisible();
		await expect.element(section.getByRole('link', { name: 'Correct the score' })).toBeVisible();
		expect(seen).toEqual([]);
	});

	it.each([
		['still has the answer', answer(UPHELD)],
		[
			'has dropped the match',
			async () => {
				matchCache.forget(VOID.code);
				return UPHELD;
			}
		]
	])('never offers to confirm a void that was just kept, when the cache %s', async (_, send) => {
		mocked.findOrganizerVoidDispute.mockResolvedValue(VOID);
		mocked.resolveVoidDispute.mockImplementation(send);
		await render(MatchView, { code: VOID.code });
		await expect.element(section).toBeVisible();
		const seen = watch(/Confirm or void|Confirm the score|Correct the score/);

		await settle('Keep or restore', /Keep the void/);

		await expect.element(section.getByRole('button', { name: 'Keep or restore' })).toBeVisible();
		expect(seen).toEqual([]);
	});
});
